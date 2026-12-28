import * as THREE from 'three'
import { withAir } from './Hour'
import { applyBakedLight, photoTexture, type BakeSource } from './PhotoAssets'

const surface = (name: string, kind: 'diff' | 'nor') => photoTexture(`/textures/pbr/${name}_${kind}.webp`, kind === 'diff')

/**
 * Floor of a gorge: grass, slopes sealed with sprayed concrete and gravel along the river in one material.
 * `aGround` carries the share of concrete and of gravel; the photographs themselves roughen the borders, so grass
 * grows over the concrete in tongues instead of ending at a polygon.
 */
export function gorgeGround(light: BakeSource): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'lembah', vertexColors: true, roughness: 0.92, envMapIntensity: 0.2 })
  const uniforms = {
    tGrass: { value: surface('forrest_ground_01', 'diff') },
    tGrassN: { value: surface('forrest_ground_01', 'nor') },
    tSeal: { value: surface('beton_semprot', 'diff') },
    tSealN: { value: surface('beton_semprot', 'nor') },
    tStone: { value: surface('kerikil_sungai', 'diff') },
    tStoneN: { value: surface('kerikil_sungai', 'nor') },
  }
  applyBakedLight(m, light)
  const bake = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = `attribute vec2 aGround; varying vec2 vGround; varying vec3 vAt; varying vec3 vFacing;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vGround = aGround; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vFacing = mat3(modelMatrix) * objectNormal;`,
    )
    shader.fragmentShader = `
      uniform sampler2D tGrass, tGrassN, tSeal, tSealN, tStone, tStoneN;
      varying vec2 vGround; varying vec3 vAt; varying vec3 vFacing;
      float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float gNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
      }
      ${shader.fragmentShader}`
      .replace(
        '#include <map_fragment>',
        `vec3 up = normalize(vFacing);
        vec2 side = up.xz * up.xz / max(dot(up.xz, up.xz), 1e-4);
        vec2 gUv = vAt.xz * 0.155, sUv = vAt.xz * 0.31;
        vec2 cX = vAt.zy * 0.115, cZ = vAt.xy * 0.115;
        float patchy = gNoise(vAt.xz * 0.55 + vAt.y * 0.4) * 0.6 + gNoise(vAt.xz * 1.9 - vAt.y) * 0.4;
        vec3 grass = mix(texture2D(tGrass, gUv).rgb, texture2D(tGrass, mat2(0.8, -0.6, 0.6, 0.8) * gUv * 0.23).rgb, 0.4) / (textureLod(tGrass, vec2(0.5), 10.0).rgb + 0.004);
        vec3 seal = (texture2D(tSeal, cX).rgb * side.x + texture2D(tSeal, cZ).rgb * side.y) / (textureLod(tSeal, vec2(0.5), 10.0).rgb + 0.004);
        vec3 stone = texture2D(tStone, sUv).rgb;
        float wSeal = smoothstep(0.40, 0.60, vGround.x + (patchy - 0.5) * 0.75 + (grass.g - 1.0) * 0.22);
        float wStone = smoothstep(0.36, 0.62, vGround.y + (stone.g - 0.22) * 0.9 + (patchy - 0.5) * 0.45);
        // Rain draws dark streaks down the concrete, moss settles along its foot
        float along = dot(vAt.xz, vec2(-up.z, up.x)) / max(length(up.xz), 1e-3);
        float streak = gNoise(vec2(along * 1.3, vAt.y * 0.10)) * 0.6 + gNoise(vec2(along * 4.1, vAt.y * 0.22 + 3.0)) * 0.4;
        vec3 sealed = mix(vec3(0.27, 0.262, 0.232), vec3(0.115, 0.122, 0.082), smoothstep(0.40, 0.78, streak)) * seal;
        vec3 tint = vColor.rgb;
        vec3 floor_ = diffuseColor.rgb * clamp(grass, 0.2, 2.4) * tint;
        floor_ = mix(floor_, sealed * (0.55 + 0.75 * tint.g), wSeal);
        // Wet stones next to the water are darker
        vec3 gravel = stone * mix(vec3(0.62, 0.62, 0.58), vec3(0.98, 0.96, 0.88), smoothstep(0.95, 0.55, vGround.y));
        diffuseColor.rgb = mix(floor_, gravel, wStone);`,
      )
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <normal_fragment_maps>',
        `{
          vec3 nG = texture2D(tGrassN, gUv).xyz * 2.0 - 1.0, nS = texture2D(tStoneN, sUv).xyz * 2.0 - 1.0;
          vec3 nX = texture2D(tSealN, cX).xyz * 2.0 - 1.0, nZ = texture2D(tSealN, cZ).xyz * 2.0 - 1.0;
          vec3 bend = mix(vec3(nG.x, 0.0, nG.y), side.x * vec3(0.0, nX.y, nX.x) + side.y * vec3(nZ.x, nZ.y, 0.0), wSeal);
          bend = mix(bend, vec3(nS.x, 0.0, nS.y) * 1.3, wStone);
          normal = normalize((viewMatrix * vec4(normalize(up + bend), 0.0)).xyz) * faceDirection;
        }`,
      )
    bake.call(m, shader, renderer)
  }
  const key = m.customProgramCacheKey()
  m.customProgramCacheKey = () => `lembah|${key}`
  return withAir(m)
}
