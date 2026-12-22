/**
 * Softer shadow edges than three.js draws by itself. Its filter reads a small
 * square grid, so a wide blur falls apart into parallel stripes. This one
 * reads the same shadow map on a spiral that covers a disc evenly.
 */
import * as THREE from "three";

const TAPS = 28;

const SPIRAL = Array.from({ length: TAPS }, (_, i) => {
  const reach = Math.sqrt((i + 0.5) / TAPS);
  const angle = i * Math.PI * (3 - Math.sqrt(5));
  const at = [Math.cos(angle) * reach, Math.sin(angle) * reach].map((n) => n.toFixed(4));
  return `texture2DCompare( shadowMap, shadowCoord.xy + soft * vec2( ${at.join(", ")} ), shadowCoord.z )`;
}).join(" + ");

/** Must run before the first material is compiled; running it again is harmless. */
export function softenShadows() {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  chunks.shadowmap_pars_fragment = chunks.shadowmap_pars_fragment.replace(
    /(#if defined\( SHADOWMAP_TYPE_PCF \)\s)[\s\S]*?(\s#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))/,
    `$1 vec2 soft = shadowRadius / shadowMapSize; shadow = ( ${SPIRAL} ) / ${TAPS}.0;\n$2`,
  );
}
