/**
 * The state farm pins on the relief model: one for each district that has
 * reviewed adverts, a magenta ring round a white centre so it reads on
 * forest and on bare ground alike. A pin marks a district, not a farm.
 *
 * All of them are one draw call. They keep the same size on screen at any
 * zoom (the caller sets it for the screen), and are part of the scene, so a
 * saved clip carries them too.
 */
import * as THREE from "three";
import { LAYERS, SCENE } from "@/design/ramps";

export interface Pins {
  points: THREE.Points;
  /** Draws exactly these, in scene units. */
  show: (at: THREE.Vector3[]) => void;
}

function pinTexture(): THREE.Texture | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ink = canvas.getContext("2d");
  if (!ink) return null;
  for (const [colour, radius] of [
    [LAYERS.opportunity, 31],
    [SCENE.white, 17],
  ] as const) {
    ink.fillStyle = colour;
    ink.beginPath();
    ink.arc(32, 32, radius, 0, Math.PI * 2);
    ink.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function makePins(most: number): Pins {
  const position = new THREE.BufferAttribute(new Float32Array(most * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setDrawRange(0, 0);
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      map: pinTexture(),
      sizeAttenuation: false,
      transparent: true,
      // A ridge in front of a pin should not hide that the pin is there.
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 10;
  return {
    points,
    show(at) {
      const n = Math.min(at.length, most);
      for (let i = 0; i < n; i++) position.setXYZ(i, at[i].x, at[i].y, at[i].z);
      geometry.setDrawRange(0, n);
      position.needsUpdate = true;
    },
  };
}
