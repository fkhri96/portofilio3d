import * as THREE from 'three'
import { photoTexture } from '../../world/PhotoAssets'
import { bindBakedRoomMaterial, pictureLights } from './roomMaterials'

/** The tubes of the three picture lights: middle and length in metres, as in LAMPU of blender/skrip/galeri.py */
const TUBES = [
  [-3.09, 2.07, 0.235, 0.52],
  [-2.23, 2.17, 0.27, 0.76],
  [-1.565, 2.09, 0.245, 0.34],
] as const

const f = (n: number) => n.toFixed(4)

/**
 * Highlight of one tube on the carving. The nearest point of the tube to the mirrored view stands in for all of it
 * (Karis 2013), so the glint is as long as the lamp and wanders over the leaves with the visitor.
 */
const GLINT = /* glsl */ `
  uniform vec3 uTubes;
  vec3 glint(vec3 p, vec3 n, vec3 v, vec3 middle, float reach, float rough, vec3 f0) {
    vec3 r = reflect(-v, n), a = middle - vec3(reach, 0.0, 0.0) - p, along = vec3(reach * 2.0, 0.0, 0.0);
    float ra = dot(r, along);
    float t = clamp((dot(r, a) * ra - dot(a, along)) / max(dot(along, along) - ra * ra, 1e-5), 0.0, 1.0);
    vec3 l = a + along * t, toRay = dot(l, r) * r - l;
    l += toRay * clamp(0.006 / max(length(toRay), 1e-4), 0.0, 1.0);
    float d = length(l); l /= d;
    float alpha = rough * rough, wide = clamp(alpha + 0.5 * reach / d * 0.4, 0.0, 1.0);
    vec3 h = normalize(l + v);
    float nl = clamp(dot(n, l), 0.0, 1.0), nv = clamp(dot(n, v), 0.05, 1.0);
    return F_Schlick(f0, 1.0, clamp(dot(v, h), 0.0, 1.0)) * D_GGX(alpha, clamp(dot(n, h), 0.0, 1.0)) * V_GGX_SmithCorrelated(alpha, nl, nv)
      * (alpha / wide) * nl / (d * d);
  }`

/** Water-gilded carving with a band of black lacquer; the maps come from blender/skrip/bingkai_emas.py */
export function gilded(): THREE.MeshStandardMaterial {
  const map = (kind: string, srgb: boolean) => photoTexture(`/textures/kamar/emas_${kind}.webp`, srgb, false, 8)
  const orm = map('orm', false)
  const m = new THREE.MeshStandardMaterial({
    name: 'emas',
    map: map('diff', true),
    normalMap: map('nor', false),
    aoMap: orm,
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: 1,
    // Leaf is so finely crumpled that a part of the light it throws back has no direction
    metalness: 0.8,
  })
  bindBakedRoomMaterial(m, { kind: 'vertex' }, undefined, 0.85)
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uTubes = pictureLights
    const tubes = TUBES.map(
      ([x, y, z, long], i) => `sum += glint(p, n, v, vec3(${f(x)}, ${f(y)}, ${f(z)}), ${f(long / 2 - 0.018)}, material.roughness, material.specularColor) * (uTubes[${i}] * ${f(long)});`,
    ).join('\n')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${GLINT}\nvoid main() {`).replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      {
        vec3 p = cameraPosition + (-vViewPosition) * mat3(viewMatrix), v = normalize(cameraPosition - p), n = normal * mat3(viewMatrix), sum = vec3(0.0);
        ${tubes}
        reflectedLight.directSpecular += sum * vec3(1.0, 0.8, 0.57) * 1.5 * ambientOcclusion * ambientOcclusion;
      }`,
    )
  }
  m.customProgramCacheKey = () => `${key}:emas`
  return m
}
