import * as THREE from 'three'

/** World position of the pixel being shaded */
const HERE = '(cameraPosition + (-vViewPosition) * mat3(viewMatrix))'

const SIDE = 256
let clouds: THREE.DataTexture | null = null

/** Four tileable fields of noise in one small picture: two broad ones, a medium and a fine one */
export function noiseTexture(): THREE.DataTexture {
  if (clouds) return clouds
  let seed = 1301
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const field = (cells: number, octaves: number) => {
    const out = new Float32Array(SIDE * SIDE)
    let size = 0.5
    let sum = 0
    for (let o = 0, n = cells; o < octaves && n <= SIDE / 2; o++, n *= 2, size *= 0.55) {
      const knots = Float32Array.from({ length: n * n }, rand)
      sum += size
      for (let y = 0; y < SIDE; y++) {
        const v = (y / SIDE) * n
        const j = Math.floor(v)
        const fv = (v - j) * (v - j) * (3 - 2 * (v - j))
        for (let x = 0; x < SIDE; x++) {
          const u = (x / SIDE) * n
          const i = Math.floor(u)
          const fu = (u - i) * (u - i) * (3 - 2 * (u - i))
          const a = knots[j * n + i]
          const b = knots[j * n + ((i + 1) % n)]
          const c = knots[((j + 1) % n) * n + i]
          const d = knots[((j + 1) % n) * n + ((i + 1) % n)]
          out[y * SIDE + x] += size * ((a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv)
        }
      }
    }
    return out.map((v) => v / sum)
  }
  const parts = [field(4, 5), field(5, 5), field(16, 4), field(64, 2)]
  const data = new Uint8Array(SIDE * SIDE * 4)
  for (let i = 0; i < SIDE * SIDE; i++) parts.forEach((p, k) => (data[i * 4 + k] = Math.round(p[i] * 255)))
  clouds = new THREE.DataTexture(data, SIDE, SIDE)
  clouds.wrapS = clouds.wrapT = THREE.RepeatWrapping
  clouds.magFilter = THREE.LinearFilter
  clouds.minFilter = THREE.LinearMipmapLinearFilter
  clouds.generateMipmaps = true
  clouds.anisotropy = 4
  clouds.needsUpdate = true
  return clouds
}

/**
 * What years outdoors do to a surface. The code runs right after the surface photo has been read and may use `p` (world
 * position), `n` (world normal), `tNoise`, and change `diffuseColor.rgb` and `rough` (a factor on the roughness).
 */
export function weathered(m: THREE.MeshStandardMaterial, key: string, glsl: string): THREE.MeshStandardMaterial {
  const base = m.onBeforeCompile
  const baseKey = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.tNoise = { value: noiseTexture() }
    shader.fragmentShader = `uniform sampler2D tNoise; float rough = 1.0;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 p = ${HERE}; vec3 n = normalize(vNormal) * mat3(viewMatrix); ${glsl} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * rough, 0.05, 1.0);')
  }
  m.customProgramCacheKey = () => `${baseKey}|cuaca:${key}`
  return m
}
