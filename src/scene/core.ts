/**
 * The renderer, scene and render-on-demand loop for the exploded model.
 *
 * A map that never moves should not burn a phone battery, so frames are drawn
 * only while something is animating: a tween, an orbit, a resize or a theme
 * flip wake the loop, and it sleeps again once quiet. All three.js setup for
 * lights and the ground lives here; `pieces.ts` builds what stands on it.
 *
 * When the GPU string names a software rasteriser — CI runners, machines with
 * a broken driver, cheap devices — antialiasing and soft shadows multiply the
 * cost of every frame enough to starve the frame scheduler, so they are
 * dropped there and the loop stays awake a little longer after each touch.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STAGE } from "@/design/ramps";
import { readToken, onThemeChange } from "@/lib/tokens";
import { setVeilColour } from "./materials";
import { disposeSubtree } from "./pieces";

/** True when the GPU string names a software rasteriser. */
export function softwareRenderer(gpu: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software/i.test(gpu);
}

/**
 * The pause left between frames when there is no GPU.
 *
 * A software rasteriser can spend most of a frame budget inside one render.
 * Asking for the next frame straight away leaves the main thread no room to
 * dispatch a click or present what it just drew, so the page keeps drawing
 * and stops answering — which is what a cheap Android without working
 * drivers does, and what CI sees as a permanent stall. About fifteen frames
 * a second costs smoothness on hardware nobody is running and buys back
 * responsiveness on hardware people are.
 */
export const SOFTWARE_FRAME_GAP_MS = 64;

/** Reads the GPU string before the renderer exists, so antialias can be skipped. */
function gpuString(): string {
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
  if (!gl) return "";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = info
    ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    : String(gl.getParameter(gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
}

/** A long lens: the country reads as an object on a table, not a landscape. */
export const MODEL_FOV = 28;

export interface SceneCore {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  sun: THREE.DirectionalLight;
  /** Keeps drawing for a while, so a tween has frames to run in. */
  wake: () => void;
  /** Redraws the shadows on the next frame; call it when a piece has moved. */
  castShadows: () => void;
  /** The current hover highlight colour, refreshed when the theme flips. */
  accent: () => string;
  dispose: () => void;
}

export interface SceneCoreOptions {
  host: HTMLElement;
  /** Called every animated frame, after the controls update, before the draw. */
  onFrame: (delta: number) => void;
  onResize?: () => void;
  fov?: number;
  minDistance?: number;
  maxDistance?: number;
}

export function createSceneCore({
  host,
  onFrame,
  onResize,
  fov = MODEL_FOV,
  minDistance = 20,
  maxDistance = 700,
}: SceneCoreOptions): SceneCore | null {
  // The poster script (scripts/poster.mjs) wants the full picture however
  // long a frame takes, so it can ask for it on a machine with no GPU.
  const software =
    document.documentElement.dataset.quality !== "full" && softwareRenderer(gpuString());
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !software,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }
  renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Keeps the land's own tints and only rolls off the brightest slopes.
  renderer.toneMapping = THREE.NeutralToneMapping;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    fov,
    host.clientWidth / host.clientHeight,
    0.1,
    1200,
  );
  camera.position.set(0, 110, 135);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.maxPolarAngle = 1.35;
  controls.minPolarAngle = 0.15;
  controls.enablePan = true;

  // Set once the frame loop exists; the first theme is read before it does.
  let themed = () => {};
  const ambient = new THREE.HemisphereLight();
  scene.add(ambient);
  // Light from the upper left, the way maps are shaded, so a ridge reads as
  // a ridge and not as a valley.
  const sun = new THREE.DirectionalLight();
  sun.position.set(-118, 108, -118);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -78,
    right: 78,
    top: 78,
    bottom: -78,
    near: 20,
    far: 420,
  });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.08;
  scene.add(sun);
  // Turning the camera does not move a shadow, so the depth pass only runs
  // when something on the table has.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const castShadows = () => {
    renderer.shadowMap.needsUpdate = true;
  };

  const shade = new THREE.ShadowMaterial();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), shade);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);

  let accent = readToken("--clay");
  const stopTheme = onThemeChange((theme) => {
    accent = readToken("--clay");
    const light = STAGE[theme];
    ambient.color.set(light.sky);
    ambient.groundColor.set(light.ground);
    ambient.intensity = light.ambient;
    sun.color.set(light.sun);
    sun.intensity = light.sunlight;
    shade.color.set(light.shadow);
    shade.opacity = light.shadowOpacity;
    setVeilColour(light.veil);
    renderer.shadowMap.needsUpdate = true;
    themed();
  });

  let frameHandle = 0;
  let gapHandle = 0;
  let previous = performance.now();
  // Software rendering settles slower per frame, so give interactions there a
  // wider window of live frames to land in.
  const awakeMs = software ? 3000 : 1800;
  let activeUntil = previous + awakeMs;

  /** Asks for the next frame, leaving a gap when there is no GPU. */
  const requestFrame = () => {
    if (frameHandle || gapHandle || document.hidden) return;
    if (software) {
      gapHandle = window.setTimeout(() => {
        gapHandle = 0;
        if (!document.hidden) frameHandle = requestAnimationFrame(tick);
      }, SOFTWARE_FRAME_GAP_MS);
    } else {
      frameHandle = requestAnimationFrame(tick);
    }
  };

  const stopFrames = () => {
    cancelAnimationFrame(frameHandle);
    clearTimeout(gapHandle);
    frameHandle = 0;
    gapHandle = 0;
  };

  const wake = () => {
    activeUntil = performance.now() + awakeMs;
    requestFrame();
  };

  themed = wake;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const tick = () => {
    frameHandle = 0;
    const now = performance.now();
    if (document.hidden) return;
    const delta = Math.min((now - previous) / 1000, 0.08);
    previous = now;
    onFrame(reduced ? 1 : Math.min(1, delta * 7));
    controls.update();
    renderer.render(scene, camera);
    if (now <= activeUntil || controls.autoRotate) requestFrame();
  };

  const visibility = () => {
    if (document.hidden) {
      stopFrames();
      previous = performance.now();
    } else wake();
  };
  controls.addEventListener("change", wake);
  document.addEventListener("visibilitychange", visibility);

  // One reallocation of the GL surface per real size change; a repeated
  // size (the observer's first fire after the constructor, or a no-op
  // relayout) would rebuild the surface for nothing, and rebuilding it is
  // the one operation software compositing handles worst.
  let sizedW = host.clientWidth;
  let sizedH = host.clientHeight;
  const resize = new ResizeObserver(() => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || (w === sizedW && h === sizedH)) return;
    sizedW = w;
    sizedH = h;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    onResize?.();
    wake();
  });
  resize.observe(host);
  wake();

  return {
    renderer,
    scene,
    camera,
    controls,
    sun,
    wake,
    castShadows,
    accent: () => accent,
    dispose: () => {
      stopTheme();
      stopFrames();
      resize.disconnect();
      controls.removeEventListener("change", wake);
      document.removeEventListener("visibilitychange", visibility);
      controls.dispose();
      disposeSubtree(scene);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
