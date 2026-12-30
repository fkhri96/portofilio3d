import * as THREE from 'three'
import type { SurfaceSpec } from '../../world/PhotoAssets'
import { weathered } from '../../world/Weather'

/** What the surfaces of this place wear instead of the shared ones */
export const WEAR: Record<string, SurfaceSpec> = {
  BYL_grass: { tex: '/textures/boyolali/rumput', repeat: 3.125, color: [1, 1, 1], normal: 0.7, roughness: 1 },
  BYL_paving: { tex: '/textures/boyolali/paving', repeat: 2.381, color: [1, 0.99, 0.97], normal: 0.9, roughness: 0.92 },
  BYL_scale: { tex: '/textures/boyolali/sisik_putih', color: [1.12, 1.12, 1.1], normal: 1.1, roughness: 0.8 },
  BYL_plaster: { tex: 'painted_plaster_wall', color: [1.72, 1.84, 1.72], normal: 1, roughness: 0.85 },
  // Strong paint has to be darker than it looks, or the sun bleaches it to pink on the way through the tone curve
  BYL_merah: { color: [0.27, 0.01, 0.012], roughness: 0.42 },
  BYL_biru_rambu: { color: [0.008, 0.04, 0.23], roughness: 0.4 },
  BYL_tembaga: { color: [0.29, 0.092, 0.042], roughness: 0.5 },
  BYL_kuningan: { color: [0.36, 0.25, 0.09], roughness: 0.45 },
  Sapi_Jambul: { color: [0.4, 0.345, 0.27], roughness: 0.85 },
  Sapi_Tanduk: { color: [0.032, 0.027, 0.024], roughness: 0.4 },
  Sapi_Lonceng: { color: [0.17, 0.085, 0.042], roughness: 0.42 },
  Sapi_Tali: { color: [0.075, 0.038, 0.024], roughness: 0.85 },
  Sapi_Mata: { color: [0.62, 0.59, 0.55], roughness: 0.16 },
  Sapi_Pupil: { color: [0.03, 0.013, 0.007], roughness: 0.07 },
}

/** Rain, dust and wheels, in the terms of `weathered` */
const WALL = /* glsl */ `
  float t = dot(p.xz, vec2(-n.z, n.x));
  vec4 a = texture2D(tNoise, vec2(t, p.y) / 7.3 + n.x * 0.3), s = texture2D(tNoise, vec2(t / 2.3, p.y / 26.0) + n.z * 0.4);
  float upright = 1.0 - smoothstep(0.35, 0.8, abs(n.y));
  float run = smoothstep(0.50, 0.70, s.b * 0.62 + s.g * 0.38) * upright;
  float splash = (1.0 - smoothstep(0.10, 1.15, p.y + (a.b - 0.5) * 1.1)) * upright;
  diffuseColor.rgb *= 0.88 + 0.24 * a.r;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.54, 0.54, 0.50), run * 0.52);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.60, 0.54), smoothstep(0.55, 0.95, n.y) * (0.35 + 0.5 * a.g));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.215, 0.15) * (0.7 + 0.6 * a.a), splash * 0.55);`
const GROUND: Record<string, string> = {
  BYL_asphalt: /* glsl */ `
  vec4 a = texture2D(tNoise, p.xz / 31.0), b = texture2D(tNoise, p.xz / 4.7);
  diffuseColor.rgb *= vec3(1.06, 1.0, 0.93) * (0.80 + 0.42 * a.r);
  if (p.x > 16.9 && p.x < 25.1 && p.z > -71.0) {
    // Two lanes: tyres polish their tracks, oil drips between them, dust gathers along the kerbs
    float lane = abs(abs(p.x - 21.0) - 2.0);
    float track = 1.0 - smoothstep(0.10, 0.48, abs(lane - 0.82) + (b.b - 0.5) * 0.22);
    float oil = (1.0 - smoothstep(0.05, 0.42, lane + (b.g - 0.5) * 0.3)) * smoothstep(0.35, 0.65, a.g);
    float edge = min(p.x - 16.9, 25.1 - p.x);
    float dust = 1.0 - smoothstep(0.0, 1.05, edge + (b.r - 0.5) * 0.9);
    diffuseColor.rgb *= 1.0 - 0.20 * track - 0.22 * oil;
    rough *= 1.0 - 0.22 * track;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.22, 0.155) * (0.75 + 0.5 * b.a), dust * 0.62);
  } else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.21, 0.155), smoothstep(0.55, 0.78, b.r) * 0.30);
  // Fine cracks and a few mended places
  float crack = 1.0 - smoothstep(0.0, 0.012, abs(texture2D(tNoise, p.xz / 9.0).b - 0.5));
  diffuseColor.rgb *= 1.0 - 0.42 * crack * smoothstep(0.52, 0.66, a.g);`,
  BYL_paving: /* glsl */ `
  vec4 a = texture2D(tNoise, p.xz / 27.0), b = texture2D(tNoise, p.xz / 6.1);
  diffuseColor.rgb *= vec3(1.03, 1.0, 0.95) * (0.78 + 0.46 * a.r);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.17, 0.12), smoothstep(0.52, 0.80, b.r * 0.6 + a.g * 0.4) * 0.45);
  diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.66, 0.80, b.b) * smoothstep(0.45, 0.6, a.b);`,
  BYL_grass: /* glsl */ `
  vec4 a = texture2D(tNoise, p.xz / 29.0), b = texture2D(tNoise, p.xz / 6.7);
  // A second look at the photo, turned and larger, and its average further off: repeats never line up into a grid
  vec3 turned = texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * vMapUv * 0.43 + 0.3).rgb;
  float off = smoothstep(18.0, 60.0, length(vViewPosition));
  diffuseColor.rgb = mix(diffuseColor.rgb, turned * diffuse, 0.3 + 0.5 * smoothstep(0.42, 0.58, b.g));
  diffuseColor.rgb = mix(diffuseColor.rgb, textureLod(map, vMapUv, 10.0).rgb * diffuse * (0.85 + 0.3 * b.r), off * 0.8);
  diffuseColor.rgb *= 0.74 + 0.52 * a.r;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.72, 1.24, 1.0), smoothstep(0.46, 0.74, a.g * 0.6 + b.r * 0.4) * 0.62);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.086, 0.052) * (0.7 + 0.6 * b.a), smoothstep(0.60, 0.72, b.g * 0.6 + b.b * 0.4) * 0.55);
  // Seen flat, a lawn shows its tips instead of the earth between them, and upright blades catch far more of a low sun
  float flatly = pow(1.0 - abs(dot(normalize(vViewPosition), viewMatrix[1].xyz)), 3.0);
  float sunny = smoothstep(0.14, 0.34, planLight(lightMap, p.xz).r);
  diffuseColor.rgb *= mix(vec3(1.0 + 0.35 * flatly), vec3(1.62, 1.38, 0.84) * (1.0 + 0.55 * flatly), sunny);`,
}
const PAINT_LINE = /* glsl */ `
  vec4 b = texture2D(tNoise, p.xz / 3.1), a = texture2D(tNoise, p.xz / 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.80 + 0.3 * b.r), vec3(0.13, 0.13, 0.128), smoothstep(0.50, 0.66, b.b * 0.45 + a.b * 0.55) * 0.75);`
/** Cement slabs in the lawn, once painted white */
const SLAB = /* glsl */ `
  vec4 a = texture2D(tNoise, p.xz / 3.7), b = texture2D(tNoise, p.xz / 0.7);
  diffuseColor.rgb = vec3(0.40, 0.385, 0.35) * (0.70 + 0.5 * a.r) * (0.86 + 0.28 * b.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.125, 0.085), smoothstep(0.50, 0.74, a.g * 0.6 + b.b * 0.4) * 0.6);`
const KERB = /* glsl */ `
  vec4 a = texture2D(tNoise, vec2(p.x + p.z, p.y * 1.6 + p.x - p.z) / 2.3), b = texture2D(tNoise, vec2(p.x - p.z, p.y * 2.0) / 0.8);
  float chip = smoothstep(0.55, 0.66, a.b * 0.55 + b.b * 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.74 + 0.4 * a.r), vec3(0.25, 0.24, 0.22) * (0.7 + 0.6 * b.a), chip * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.18, 0.125) * (0.7 + 0.6 * b.r), (1.0 - smoothstep(0.03, 0.16, p.y + (a.g - 0.5) * 0.12)) * 0.6);`
const IRON = /* glsl */ `
  vec4 a = texture2D(tNoise, vec2(p.x, p.y) / 1.7), b = texture2D(tNoise, vec2(p.x + p.z, p.y) / 0.6);
  float rust = smoothstep(0.44, 0.60, a.b * 0.6 + b.b * 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.040, 0.022) * (0.6 + 0.8 * b.a), rust * 0.75); rough *= 1.0 + 0.7 * rust;`
/**
 * Gloss paint on cement, a few rainy seasons old. The picture holds soft masks (red: black coat, green: grey muzzle, blue:
 * pink skin) that become sharp at half their height, so the edge of the paint stays clean however close the visitor stands.
 */
const COW = /* glsl */ `
  vec3 mask = diffuseColor.rgb;
  float side = smoothstep(0.35, 0.65, abs(n.z) / (abs(n.x) + abs(n.z) + 1e-3));
  float along = mix(p.z, p.x, side);
  vec4 a = texture2D(tNoise, vec2(along, p.y) / 6.3), s = texture2D(tNoise, vec2(along / 2.1, p.y / 24.0)), f = texture2D(tNoise, vec2(along, p.y) / 1.1);
  // The brush did not follow the line to the millimetre
  vec3 edge = max(fwidth(mask) * 0.75, vec3(0.012));
  mask = smoothstep(0.5 - edge, 0.5 + edge, mask + (f.b - 0.5) * 0.10);
  float black = mask.r, skin = max(mask.g, mask.b) * (1.0 - black), white = 1.0 - max(black, skin);
  vec3 coat = vec3(0.80, 0.795, 0.765) * (0.90 + 0.16 * a.g);
  coat = mix(coat, vec3(0.150, 0.152, 0.162) * (0.82 + 0.4 * a.a), mask.g);
  coat = mix(coat, vec3(0.36, 0.205, 0.175) * (0.85 + 0.3 * a.a), mask.b);
  coat = mix(coat, vec3(0.010, 0.012, 0.018) * (0.75 + 0.7 * a.r), black);
  // Rain leaves grey runs under every bulge, dust settles on what faces up
  float run = smoothstep(0.50, 0.68, s.b * 0.6 + s.g * 0.4) * (1.0 - smoothstep(0.55, 0.9, abs(n.y)));
  coat *= mix(vec3(1.0), vec3(0.72, 0.71, 0.66), run * 0.55 * white);
  float dust = smoothstep(0.45, 0.95, n.y) * (0.25 + 0.6 * a.b);
  coat = mix(coat, vec3(0.33, 0.30, 0.25), dust * mix(0.30, 0.10, black));
  coat = mix(coat, vec3(0.24, 0.19, 0.13) * (0.7 + 0.6 * f.a), (1.0 - smoothstep(0.2, 1.3, p.y + (a.b - 0.5) * 0.9)) * 0.42);
  diffuseColor.rgb = coat;
  rough *= mix(1.15, 0.62, black) * (0.85 + 0.35 * f.r) + 0.5 * dust;`

/** The letters are copper; the plaques further down show a cream relief that has yellowed */
const COPPER = /* glsl */ `
  vec4 a = texture2D(tNoise, vec2(p.x, p.y) / 2.1), b = texture2D(tNoise, vec2(p.x, p.y) / 0.45);
  if (p.y < 6.0) diffuseColor.rgb = vec3(0.47, 0.37, 0.21) * (0.62 + 0.7 * b.r) * (0.8 + 0.4 * a.g);
  else diffuseColor.rgb *= 0.72 + 0.5 * a.r;`
const ROOF = /* glsl */ `
  vec4 a = texture2D(tNoise, p.xz / 19.0), s = texture2D(tNoise, vec2(p.x / 3.0, p.z / 30.0));
  diffuseColor.rgb *= 0.80 + 0.36 * a.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.15, 0.13), smoothstep(0.50, 0.76, s.b * 0.6 + a.g * 0.4) * 0.34); rough *= 0.9 + 0.5 * a.g;`

/** Gives a surface its years outdoors; `owner` is the part of the place it belongs to */
export function aged(owner: string, name: string, m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  if (name === 'Sapi_Badan') return weathered(m, 'sapi', COW)
  if (owner === 'B_tanah') {
    const worn = GROUND[name] ?? (/marka/.test(name) ? PAINT_LINE : name === 'BYL_putih' ? SLAB : null)
    return worn ? weathered(m, name, worn) : m
  }
  if (owner === 'B_kerb') return weathered(m, 'kerb', KERB)
  if (owner === 'B_gapura_besi') return /besi/.test(name) ? weathered(m, 'besi', IRON) : /tembaga/.test(name) ? weathered(m, 'tembaga', COPPER) : m
  if (owner !== 'B_gapura' && owner !== 'B_gedung') return m
  if (/metalroof|rooftile/.test(name)) return weathered(m, 'atap', ROOF)
  return /kaca|lampu|tangki/.test(name) ? m : weathered(m, 'dinding', WALL)
}
