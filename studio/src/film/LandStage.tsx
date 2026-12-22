/**
 * The set and its camera. Each layer of the stack here has one job:
 *
 *   React Three Fiber   the scene as React, through Remotion's ThreeCanvas
 *   Drei                the soft boxes the pins' glass heads reflect
 *   Postprocessing      a shallow focus when the camera is close, so the
 *                       model reads as an object on a table, and its tones
 *
 * Remotion forbids animation on a wall clock. Everything drawn is a function
 * of the frame number (shot.ts), applied and drawn here while the frame is
 * held, so it is the same whichever browser tab renders it.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { type DepthOfFieldEffect, type EffectComposer as Composer, ToneMappingMode } from "postprocessing";
import { useDelayRender } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { DepthOfField, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { SCENE, STAGE } from "@/design/ramps";
import { arrange, type Land } from "./land";
import { aim, arrive, ease, openingAt, pinAt, poseAt } from "./shot";
import { HEIGHT, WIDTH, layerNamed } from "./timeline";
import { PALETTE } from "./theme";

const DAY = STAGE.light;
/** Light from the upper left, the way maps are shaded. */
const SUN: [number, number, number] = [-108, 142, -108];
const REACH = 84;

const NEEDLE = 2.9;
const HEAD = 1;
const SHADE = 0.5;

/** The chart melts into open sea before its edge, which no low camera should find. */
const feather = (shader: { fragmentShader: string }) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <map_fragment>",
    `#include <map_fragment>
    vec2 inside = min( vMapUv, 1.0 - vMapUv );
    diffuseColor.a *= smoothstep( 0.03, 0.26, min( inside.x, inside.y * 0.9 ) );`,
  );
};

/**
 * A pin's shadow: a tapering stroke from its point to a soft round, along the
 * light. Painted, because a needle is thinner than the shadow map can hold,
 * and drawn shorter than the sun would have it: a round on its own, a head's
 * height away, belongs to no pin and reads as a stain on the map.
 */
function pinShadow(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ink = canvas.getContext("2d")!;
  const line = ink.createLinearGradient(8, 0, 200, 0);
  line.addColorStop(0, "rgb(0 0 0 / 0.9)");
  line.addColorStop(1, "rgb(0 0 0 / 0.5)");
  ink.fillStyle = line;
  ink.filter = "blur(2px)";
  ink.beginPath();
  ink.moveTo(8, 59);
  ink.lineTo(190, 50);
  ink.lineTo(190, 78);
  ink.lineTo(8, 69);
  ink.fill();
  // Dark where the point goes in.
  ink.fillStyle = "rgb(0 0 0 / 0.9)";
  ink.beginPath();
  ink.ellipse(12, 64, 9, 8, 0, 0, Math.PI * 2);
  ink.fill();
  ink.filter = "blur(5px)";
  ink.fillStyle = "rgb(0 0 0 / 0.6)";
  ink.beginPath();
  ink.ellipse(196, 64, 40, 37, 0, 0, Math.PI * 2);
  ink.fill();
  const length = 3.1;
  const geometry = new THREE.PlaneGeometry(length, length / 2)
    .translate(length / 2 - (length * 8) / 256, 0, 0)
    .rotateX(-Math.PI / 2)
    .rotateY(-Math.PI / 4);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: STAGE.dark.shadow,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      opacity: SHADE,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.renderOrder = 3;
  return mesh;
}

function Pins({ land }: { land: Land }) {
  const parts = useMemo(() => {
    const shadow = pinShadow();
    return {
      needle: new THREE.CylinderGeometry(0.1, 0.06, NEEDLE, 10).translate(0, NEEDLE / 2, 0),
      head: new THREE.SphereGeometry(HEAD, 32, 20).translate(0, NEEDLE + HEAD * 0.7, 0),
      shadow: shadow.geometry,
      shade: land.pins.map(() => (shadow.material as THREE.Material).clone()),
      ring: new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2),
      steel: new THREE.MeshStandardMaterial({ color: "#dfe6e8", roughness: 0.4, metalness: 0.6, transparent: true }),
      glass: new THREE.MeshPhysicalMaterial({
        color: PALETTE.state,
        roughness: 0.42,
        clearcoat: 0.6,
        clearcoatRoughness: 0.25,
        // Drawn after the shadows and ripples, which lie on the ground.
        transparent: true,
      }),
    };
  }, [land]);
  return (
    <>
    <group name="register" visible={false}>
      <mesh geometry={parts.needle} material={parts.steel} />
      <mesh geometry={parts.head} material={parts.glass} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <circleGeometry args={[0.34, 24]} />
        <meshBasicMaterial color={SCENE.foot} transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </group>
    <group name="pins">
      {land.pins.map((at, i) => (
        <group key={i} position={at} visible={false}>
          <group>
            <mesh geometry={parts.needle} material={parts.steel} renderOrder={6} />
            <mesh geometry={parts.head} material={parts.glass} renderOrder={6} />
          </group>
          <mesh geometry={parts.ring} position={[0, 0.35, 0]} renderOrder={5}>
            <meshBasicMaterial color={PALETTE.state} transparent depthTest={false} />
          </mesh>
          <mesh geometry={parts.shadow} position={[0, 0.2, 0]} renderOrder={3}>
            <primitive object={parts.shade[i]} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
    </>
  );
}

interface StageProps {
  land: Land;
  frame: number;
  /** Half the pixels, plain edges and no focus blur: for judging motion. */
  draft: boolean;
}

const composerReady = (composer: Composer | null) => !!composer && composer.passes.length > 1;

function Set({ land, frame, draft }: StageProps) {
  const { advance, camera, scene } = useThree();
  const { delayRender, continueRender } = useDelayRender();
  const composer = useRef<Composer | null>(null);
  const focus = useRef<DepthOfFieldEffect | null>(null);
  const hold = useRef<number | null>(null);

  // Held from the moment the frame is committed until it has been arranged
  // and drawn: the canvas's own draw can run before this.
  useLayoutEffect(() => {
    hold.current = delayRender(`Drawing the land at frame ${frame}`);
    return () => {
      if (hold.current !== null) continueRender(hold.current);
      hold.current = null;
    };
  }, [frame, delayRender, continueRender]);

  useEffect(() => {
    // The composer adds its passes a render after it is built. Waiting for
    // it is a wait, not an animation: what is drawn depends on the frame.
    let wait = 0;
    const draw = () => {
      if (!composerReady(composer.current) || !(draft || focus.current)) {
        wait = requestAnimationFrame(draw);
        return;
      }
      const open = openingAt(frame);
      arrange(land, open);
      // A layer in its neighbour's shadow would change colour, and here the
      // colour is the data.
      const onLand = 1 - 0.68 * open.gaps[0];
      (scene.getObjectByName("sun") as THREE.DirectionalLight).shadow.intensity = onLand;
      ((scene.getObjectByName("table") as THREE.Mesh).material as THREE.Material).opacity =
        Math.min(1, DAY.shadowOpacity / onLand);
      aim(camera as THREE.PerspectiveCamera, frame);

      // The featured district's own advert, on the layer that records it.
      const own = scene.getObjectByName("register")!;
      const size = 0.62 * arrive(frame, layerNamed(3), layerNamed(3) + 20) * ease(open.gaps[2], 0.5, 1);
      own.visible = size > 0;
      own.scale.setScalar(Math.max(0.001, size));
      own.position.copy(land.featured.group.position).add(land.register);

      scene.getObjectByName("pins")!.children.forEach((pin, i) => {
        const state = pinAt(frame, i);
        pin.visible = !!state;
        if (!state) return;
        type Mark = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        const [body, ring, shadow] = pin.children as [THREE.Group, Mark, Mark];
        body.position.y = state.up - 0.5;
        body.scale.setScalar(Math.max(0.001, state.scale));
        body.rotation.z = 0.07 + state.lean;
        // The shadow closes in on the point as the pin comes down.
        shadow.material.opacity = SHADE * (1 - Math.min(1, state.up / 6));
        shadow.position.set(state.up * 0.76, 0.2, state.up * 0.76);
        ring.visible = state.ripple !== null;
        const t = state.ripple ?? 0;
        ring.scale.setScalar(0.6 + 3.6 * (1 - (1 - t) ** 2));
        ring.material.opacity = 0.75 * (1 - t) ** 1.5;
      });

      const pose = poseAt(frame);
      // The haze keeps its distance beyond the land, however far off it is seen.
      Object.assign(scene.fog as THREE.Fog, { near: Math.max(230, pose.distance), far: Math.max(420, pose.distance + 190) });
      const close = ease(-pose.distance, -165, -80);
      if (focus.current) {
        focus.current.cocMaterial.worldFocusDistance = pose.distance;
        focus.current.cocMaterial.worldFocusRange = 150 - 95 * close;
        focus.current.bokehScale = 0.01 + 3.2 * close;
      }
      advance(performance.now());
      if (hold.current !== null) {
        continueRender(hold.current);
        hold.current = null;
      }
    };
    draw();
    return () => cancelAnimationFrame(wait);
  }, [frame, land, draft, advance, camera, scene, continueRender]);

  return (
    <>
      <color attach="background" args={[PALETTE.sea]} />
      <fog attach="fog" args={[PALETTE.sea, 230, 420]} />
      <hemisphereLight args={[DAY.sky, DAY.ground, DAY.ambient]} />
      <directionalLight
        name="sun"
        position={SUN}
        intensity={DAY.sunlight}
        color={DAY.sun}
        castShadow
        shadow-mapSize={draft ? [1024, 1024] : [4096, 4096]}
        shadow-camera-left={-REACH}
        shadow-camera-right={REACH}
        shadow-camera-top={REACH}
        shadow-camera-bottom={-REACH}
        shadow-camera-near={20}
        shadow-camera-far={420}
        shadow-bias={-0.0008}
        shadow-normalBias={0.2}
        shadow-radius={7}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[land.chart.x, -0.03, land.chart.z]} renderOrder={-1}>
        <planeGeometry args={[land.chart.width, land.chart.depth]} />
        <meshBasicMaterial map={land.chart.map} transparent depthWrite={false} onBeforeCompile={feather} />
      </mesh>
      <mesh name="table" rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <shadowMaterial color={DAY.shadow} opacity={DAY.shadowOpacity} />
      </mesh>
      {[...land.provinces, ...land.next, ...land.districts].map((piece) => (
        <primitive key={piece.id} object={piece.group} />
      ))}
      <Pins land={land} />
      <Environment resolution={128} frames={1}>
        <color attach="background" args={["#8fa7ae"]} />
        <Lightformer form="circle" intensity={7} position={[-4, 6, 1]} scale={[3, 3, 1]} target={[0, 0, 0]} />
      </Environment>
      <EffectComposer ref={composer} multisampling={draft ? 0 : 4}>
        {draft ? <></> : <DepthOfField ref={focus} worldFocusDistance={120} worldFocusRange={150} bokehScale={0.01} />}
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </>
  );
}

export function LandStage(props: StageProps) {
  return (
    <ThreeCanvas
      width={WIDTH}
      height={HEIGHT}
      dpr={props.draft ? 0.5 : 1}
      shadows={{ type: THREE.PCFShadowMap }}
      gl={{ antialias: false }}
      camera={{ fov: 28, near: 5, far: 900, position: [0, 110, 135] }}
    >
      <Set {...props} />
    </ThreeCanvas>
  );
}
