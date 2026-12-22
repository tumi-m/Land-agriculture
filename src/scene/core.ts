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
import { softenShadows } from "./shadows";
import { GROUND_GRID, loadGround, sceneBounds } from "./textures";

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
  /** Turns the shadow light on a square of the table, `reach` each way. */
  lightUpon: (x: number, z: number, reach: number) => void;
  /** How dark one piece's shadow is on another, 0 to 1; the table keeps its own. */
  shadeLand: (amount: number) => void;
  /** The current hover highlight colour, refreshed when the theme flips. */
  accent: () => string;
  dispose: () => void;
}

/** Half the width of table the shadow light covers: the whole country, apart. */
export const SHADOW_REACH = 78;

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
  // Fewer pixels while it moves, all of them once it is still.
  const moving = software ? 1 : Math.min(window.devicePixelRatio, 1.75);
  const resting = software ? 1 : Math.min(window.devicePixelRatio, 3);
  renderer.setPixelRatio(moving);
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = !software;
  softenShadows();
  renderer.shadowMap.type = THREE.PCFShadowMap;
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
  controls.dampingFactor = 0.12;
  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.maxPolarAngle = 1.35;
  controls.minPolarAngle = 0.15;
  controls.enablePan = true;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let disposed = false;
  // Set once the frame loop exists; the first theme is read before it does.
  let themed = () => {};
  const ambient = new THREE.HemisphereLight();
  scene.add(ambient);
  // Light from the upper left, the way maps are shaded, so a ridge reads as
  // a ridge and not as a valley.
  const sun = new THREE.DirectionalLight();
  const sunward = new THREE.Vector3(-108, 142, -108);
  sun.position.copy(sunward);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_REACH,
    right: SHADOW_REACH,
    top: SHADOW_REACH,
    bottom: -SHADOW_REACH,
    near: 20,
    far: 420,
  });
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.3;
  // Wide enough to melt the steps out of a long shadow's edge.
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  // Turning the camera does not move a shadow, so the depth pass only runs
  // when something on the table has.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const castShadows = () => {
    renderer.shadowMap.needsUpdate = true;
  };

  /** Spends the whole shadow map on one part of the table, so that what is
   *  seen from close by has a shadow as fine as the view. */
  const lightUpon = (x: number, z: number, reach: number) => {
    const frustum = sun.shadow.camera;
    if (frustum.right === reach && sun.target.position.x === x && sun.target.position.z === z)
      return;
    sun.target.position.set(x, 0, z);
    sun.position.copy(sun.target.position).add(sunward);
    Object.assign(frustum, { left: -reach, right: reach, top: reach, bottom: -reach });
    frustum.updateProjectionMatrix();
    const closer = SHADOW_REACH / reach;
    sun.shadow.normalBias = 0.3 / closer;
    sun.shadow.radius = Math.min(9, 5 * Math.sqrt(closer));
    castShadows();
  };

  const shade = new THREE.ShadowMaterial();
  let tableShade = 0;
  const shadeLand = (amount: number) => {
    sun.shadow.intensity = amount;
    shade.opacity = Math.min(1, tableShade / amount);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), shade);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);

  // The printed chart under everything. It arrives after the land and fades
  // in, so its colours never flash from one theme to the other.
  const chart = sceneBounds(GROUND_GRID);
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(chart.xEast - chart.xWest, chart.zSouth - chart.zNorth),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      visible: false,
    }),
  );
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set((chart.xWest + chart.xEast) / 2, -0.03, (chart.zNorth + chart.zSouth) / 2);
  sheet.renderOrder = -1;
  scene.add(sheet);
  let wanted = "";
  const layChart = (theme: "light" | "dark") => {
    wanted = theme;
    sheet.material.visible = false;
    void loadGround(theme).then((texture) => {
      if (!texture || disposed || wanted !== theme) return texture?.dispose();
      sheet.material.map?.dispose();
      sheet.material.map = texture;
      sheet.material.opacity = reduced ? 1 : 0;
      sheet.material.visible = true;
      sheet.material.needsUpdate = true;
      themed();
    });
  };

  let accent = readToken("--accent");
  const stopTheme = onThemeChange((theme) => {
    accent = readToken("--accent");
    const light = STAGE[theme];
    ambient.color.set(light.sky);
    ambient.groundColor.set(light.ground);
    ambient.intensity = light.ambient;
    sun.color.set(light.sun);
    sun.intensity = light.sunlight;
    shade.color.set(light.shadow);
    tableShade = light.shadowOpacity;
    shadeLand(sun.shadow.intensity);
    setVeilColour(light.veil);
    layChart(theme);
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

  const tick = () => {
    frameHandle = 0;
    const now = performance.now();
    if (document.hidden) return;
    const delta = Math.min((now - previous) / 1000, 0.08);
    previous = now;
    onFrame(reduced ? 1 : Math.min(1, delta * 7));
    if (sheet.material.visible) {
      // Close to, the chart is magnified past what it knows, so it pales.
      const near = THREE.MathUtils.smoothstep(controls.getDistance(), 45, 110);
      const want = 0.3 + 0.7 * near;
      const step = reduced ? 1 : delta * 2.5;
      const opacity = sheet.material.opacity;
      sheet.material.opacity += Math.min(step, Math.max(-step, want - opacity));
    }
    controls.update();
    const live = now <= activeUntil || controls.autoRotate;
    const ratio = live ? moving : resting;
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    renderer.render(scene, camera);
    if (live) requestFrame();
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
    lightUpon,
    shadeLand,
    accent: () => accent,
    dispose: () => {
      disposed = true;
      stopTheme();
      sheet.material.map?.dispose();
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
