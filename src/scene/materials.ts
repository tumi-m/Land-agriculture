/**
 * What the relief model is painted with. One matte material for every
 * surface: the land-cover skin or a measured raster for colour, the
 * elevation grid's slopes for light, and a veil that lets land outside the
 * current choice fall back to pale, unnamed relief without changing shape.
 */
import * as THREE from "three";
import { SCENE } from "@/design/ramps";
import type { Dem } from "@/lib/dem";
import { reliefNormals } from "./relief";

/** 0 shows a piece as it is, 1 shows it as bare relief. */
export interface Veil {
  value: number;
}

const veilColour = { value: new THREE.Color(SCENE.veil) };

/** The colour quiet land fades to; it follows the stage from day to night. */
export function setVeilColour(colour: string): void {
  veilColour.value.set(colour);
}

function addVeil(material: THREE.MeshLambertMaterial): void {
  const veil: Veil = { value: 0 };
  material.userData.veil = veil;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uVeil = veil;
    shader.uniforms.uVeilColour = veilColour;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uVeil;\nuniform vec3 uVeilColour;",
      )
      .replace(
        "#include <opaque_fragment>",
        `vec3 luma = vec3( 0.2126, 0.7152, 0.0722 );
        // Mostly the light on it, not the colour under the light, or what grew
        // there would show through as stains.
        float landLight = dot( outgoingLight, luma ) * pow( 0.4 / max( 0.02, dot( diffuseColor.rgb, luma ) ), 0.75 );
        outgoingLight = mix( outgoingLight, uVeilColour * ( 0.62 + 0.9 * landLight ), uVeil );
        #include <opaque_fragment>`,
      );
  };
  // Every veiled material compiles to the same program; the values differ.
  material.customProgramCacheKey = () => "asbonge-veil";
}

export function veilOf(mesh: THREE.Mesh): Veil {
  return (mesh.material as THREE.Material).userData.veil as Veil;
}

export function capMaterial(colour: string): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({
    color: colour,
    // The surface is a single sheet with nothing under it; without this the
    // light passes straight through it and only the walls cast a shadow.
    shadowSide: THREE.DoubleSide,
  });
  addVeil(material);
  return material;
}

export function wallMaterial(colour: string): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color: colour, vertexColors: true });
  addVeil(material);
  return material;
}

/** The shade at a piece's foot; its falling off is in the ribbon's own colours. */
export function footMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: SCENE.foot,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export function normalTexture(dem: Dem): THREE.DataTexture {
  const { data, width, height } = reliefNormals(dem);
  const texture = new THREE.DataTexture(data, width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Dresses a surface: a picture for colour, slopes for light, or either alone. */
export function dress(
  mesh: THREE.Mesh,
  { map, normals }: { map?: THREE.Texture | null; normals?: THREE.Texture | null },
): void {
  const material = mesh.material as THREE.MeshLambertMaterial;
  if (map) {
    material.map = map;
    // The picture carries the colour from here on.
    material.color.set(SCENE.white);
  }
  if (normals) {
    material.normalMap = normals;
    material.normalMapType = THREE.ObjectSpaceNormalMap;
  }
  material.needsUpdate = true;
}
