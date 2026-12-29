import * as THREE from 'three'

type RGB = readonly [number, number, number]

/**
 * Light and air of one place at its hour. The whole journey is a single day, so every place has exactly one.
 * Light is given as the brightness of a white surface, the same unit the Blender bakes use.
 */
export interface Hour {
  /** Local time, shown beside the name of the place */
  clock: string
  /** Photographed sky, turned so that its sun stands where the baked light comes from */
  dome: string
  /** Brightness stored as 1 in the sky picture */
  domeRange: number
  /** Extra turn, as a share of a full circle, for pictures not yet lined up with the sun */
  domeTurn?: number
  /** The real mountains on the horizon; angles in degrees, bearings clockwise from -Z */
  ridge?: { url: string; from: number; to: number; low: number; high: number; range?: number }
  /** Towards the sun */
  sunDir: THREE.Vector3
  sun: RGB
  sky: RGB
  ground: RGB
  air: {
    color: RGB
    /** Added when looking into the light */
    glow: RGB
    /** Metres until the even haze has swallowed two thirds of a surface */
    clear: number
    /** Ground mist: metres until it swallows two thirds at its base, thickness, base height */
    mist?: { clear: number; depth: number; base: number }
  }
  /** 0 with all lamps off, 1 with street lamps and windows lit */
  lamps: number
  exposure: number
}

/** Direction from compass-like angles: bearing clockwise from -Z and height above the horizon, in degrees */
export function towards(bearing: number, height: number): THREE.Vector3 {
  const b = (bearing * Math.PI) / 180
  const h = (height * Math.PI) / 180
  return new THREE.Vector3(Math.sin(b) * Math.cos(h), Math.sin(h), -Math.cos(b) * Math.cos(h))
}

/** Shared by every material of the outdoor places; the place about to be drawn fills them in */
export const hour = {
  uSunDir: { value: new THREE.Vector3(0.52, 0.59, 0.62).normalize() },
  uSunLight: { value: new THREE.Color(1, 1, 1) },
  uSkyLight: { value: new THREE.Color(1, 1, 1) },
  uGroundLight: { value: new THREE.Color(0.3, 0.3, 0.3) },
  uAirColor: { value: new THREE.Color(0.6, 0.7, 0.8) },
  uAirGlow: { value: new THREE.Color(0, 0, 0) },
  /** Even haze per metre, ground mist per metre, mist thickness, mist base */
  uAirK: { value: new THREE.Vector4(1e-4, 0, 50, 0) },
}

export function setHour(h: Pick<Hour, 'sunDir' | 'sun' | 'sky' | 'ground' | 'air'>): void {
  hour.uSunDir.value.copy(h.sunDir)
  hour.uSunLight.value.setRGB(...h.sun)
  hour.uSkyLight.value.setRGB(...h.sky)
  hour.uGroundLight.value.setRGB(...h.ground)
  hour.uAirColor.value.setRGB(...h.air.color)
  hour.uAirGlow.value.setRGB(...h.air.glow)
  const m = h.air.mist
  hour.uAirK.value.set(1 / h.air.clear, m ? 1 / m.clear : 0, m?.depth ?? 50, m?.base ?? 0)
}

/** Haze between the eye and a surface: even air plus mist that thins out with height, brighter towards the sun */
export const AIR_GLSL = /* glsl */ `
  uniform vec3 uAirColor, uAirGlow, uSunDir; uniform vec4 uAirK;
  vec3 airLight(vec3 dir) {
    float g = clamp(dot(dir, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    return uAirColor + uAirGlow * (0.75 * pow(g, 14.0) + 0.25 * g * g);
  }
  vec3 throughAir(vec3 c, vec3 ray) {
    float d = length(ray); vec3 dir = ray / max(d, 1e-3);
    float k = clamp(dir.y * d / uAirK.z, -18.0, 18.0);
    float low = uAirK.y * d * exp(-clamp((cameraPosition.y - uAirK.w) / uAirK.z, -1.0, 18.0)) * (abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k);
    return mix(airLight(dir), c, exp(-(uAirK.x * d + low)));
  }`

/** Light on leaves: crowns scatter it, so the shadow side stays soft and leaves glow against the sun */
export const LEAF_GLSL = /* glsl */ `
  uniform vec3 uSunLight, uSkyLight, uGroundLight;
  /** open: how much of the sky this leaf sees inside its own crown; share: sun and sky that reach the whole plant */
  vec3 leafLight(vec3 n, vec3 toEye, float open, vec2 share) {
    float nl = dot(n, uSunDir);
    float direct = clamp(nl * 0.78 + 0.22, 0.0, 1.0);
    float through = 0.55 * pow(clamp(dot(-toEye, uSunDir), 0.0, 1.0), 3.0) + 0.16 * clamp(-nl, 0.0, 1.0);
    vec3 sun = uSunLight * share.x * (direct * mix(0.10, 1.0, open * open) + vec3(1.05, 1.12, 0.42) * through * open);
    vec3 sky = mix(uGroundLight, uSkyLight, clamp(n.y * 0.5 + 0.5, 0.0, 1.0)) * share.y * mix(0.16, 1.0, open);
    return sun + sky;
  }`

const TO_WORLD = '(-vViewPosition) * mat3(viewMatrix)'

/** Seen through the air of its place instead of three.js' own fog */
export function withAir<T extends THREE.Material>(m: T): T {
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    Object.assign(shader.uniforms, { uAirColor: hour.uAirColor, uAirGlow: hour.uAirGlow, uSunDir: hour.uSunDir, uAirK: hour.uAirK })
    shader.fragmentShader = `${AIR_GLSL}\n${shader.fragmentShader}`
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n  gl_FragColor.rgb = throughAir(gl_FragColor.rgb, ${TO_WORLD});`)
      .replace('#include <fog_fragment>', '')
  }
  m.customProgramCacheKey = () => `${key}|udara`
  return m
}

/** How a camera answers light: long soft shoulder, colours that pale before they clip, slightly firm shadows */
const PHOTO_CURVE = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  const mat3 inset = mat3(
    vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
    vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
    vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
  const mat3 outset = mat3(
    vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
    vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
    vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 ) );
  color = inset * ( LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure ) );
  color = clamp( ( log2( max( color, 1e-10 ) ) + 12.47393 ) / 16.499999, 0.0, 1.0 );
  color = agxDefaultContrastApprox( color );
  color = pow( max( color, 0.0 ), vec3( 1.20 ) );
  float grey = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = grey + ( color - grey ) * 1.24;
  color = pow( max( outset * color, 0.0 ), vec3( 2.2 ) );
  return clamp( LINEAR_REC2020_TO_LINEAR_SRGB * color, 0.0, 1.0 );
}`

const PLAIN = 'vec3 CustomToneMapping( vec3 color ) { return color; }'
if (THREE.ShaderChunk.tonemapping_pars_fragment.includes(PLAIN)) {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(PLAIN, PHOTO_CURVE)
}
/** Tone curve of all outdoor places */
export const PHOTO_TONE = THREE.CustomToneMapping
