import * as THREE from 'three'

/** Cloud at one hour of the day: the side the light falls on, the side it does not, and what the towns send up from below */
export interface CloudLook {
  light: string
  shade: string
  below?: string
}

const SIZE = 256

/** Tiling noise: billows in red, small curls in green, broad drifts in blue */
function puffs(): THREE.DataTexture {
  let seed = 11
  const roll = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const s = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
  /** Gradient noise, about -0.7..0.7 */
  const wave = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, () => roll() * Math.PI * 2)
    const gx = g.map(Math.cos)
    const gy = g.map(Math.sin)
    const out = new Float32Array(SIZE * SIZE)
    for (let y = 0; y < SIZE; y++) {
      const v = (y / SIZE) * cells
      const j = Math.floor(v)
      const fy = v - j
      const ty = s(fy)
      for (let x = 0; x < SIZE; x++) {
        const u = (x / SIZE) * cells
        const i = Math.floor(u)
        const fx = u - i
        const dot = (a: number, b: number) => {
          const k = ((j + b) % cells) * cells + ((i + a) % cells)
          return gx[k] * (fx - a) + gy[k] * (fy - b)
        }
        const tx = s(fx)
        out[y * SIZE + x] = (dot(0, 0) * (1 - tx) + dot(1, 0) * tx) * (1 - ty) + (dot(0, 1) * (1 - tx) + dot(1, 1) * tx) * ty
      }
    }
    return out
  }
  /** Round heads: 1 in the middle of each, 0 between them */
  const heads = (cells: number) => {
    const px = Float32Array.from({ length: cells * cells }, roll)
    const py = Float32Array.from({ length: cells * cells }, roll)
    const out = new Float32Array(SIZE * SIZE)
    for (let y = 0; y < SIZE; y++) {
      const v = (y / SIZE) * cells
      const j = Math.floor(v)
      for (let x = 0; x < SIZE; x++) {
        const u = (x / SIZE) * cells
        const i = Math.floor(u)
        let best = 9
        for (let b = -1; b <= 1; b++) {
          for (let a = -1; a <= 1; a++) {
            const k = ((j + b + cells) % cells) * cells + ((i + a + cells) % cells)
            const dx = i + a + px[k] - u
            const dy = j + b + py[k] - v
            best = Math.min(best, dx * dx + dy * dy)
          }
        }
        out[y * SIZE + x] = Math.max(0, 1 - Math.sqrt(best))
      }
    }
    return out
  }
  const [a, b, c, d] = [3, 6, 12, 24].map(wave)
  const [e, f, g, h] = [5, 10, 20, 40].map(heads)
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let i = 0; i < SIZE * SIZE; i++) {
    const drift = 0.5 + a[i] * 0.62 + b[i] * 0.3
    const mist = 0.5 + a[i] * 0.5 + b[i] * 0.3 + c[i] * 0.18 + d[i] * 0.1
    const round = e[i] * 0.55 + f[i] * 0.3 + g[i] * 0.15
    const billow = mist * 0.5 + round * 0.66 - 0.04
    const curl = f[i] * 0.45 + g[i] * 0.33 + h[i] * 0.22
    const byte = (v: number) => Math.min(255, Math.max(0, v * 255))
    data.set([byte(billow), byte(curl), byte(drift), 255], i * 4)
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

/**
 * The way from one place to the next leads through cloud: banks of it come towards the lens, close around the camera,
 * and open again on somewhere else. Drawn over the finished picture. The same pass makes the curtain of a waterfall.
 */
export class CloudPass {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly uniforms = {
    tPuff: { value: null as THREE.Texture | null },
    uAmount: { value: 0 },
    uTravel: { value: 0 },
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uFall: { value: 0 },
    uLight: { value: new THREE.Color() },
    uShade: { value: new THREE.Color() },
    uBelow: { value: new THREE.Color() },
  }
  private readonly mixed = new THREE.Color()

  constructor() {
    this.uniforms.tPuff.value = puffs()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const m = new THREE.ShaderMaterial({
      name: 'awan_lewat',
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vAt; uniform float uAspect; void main() { vAt = position.xy * vec2(uAspect, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tPuff; uniform float uAmount, uTravel, uTime, uFall; uniform vec3 uLight, uShade, uBelow;
        varying vec2 vAt;
        const float LAYERS = 5.0;
        // Billows with their edges eaten away by smaller ones, so nothing stays soft up close
        float cloud(vec2 q, float fine) {
          vec3 a = texture2D(tPuff, q).rgb;
          float curl = texture2D(tPuff, q * 3.7 + a.rb * 0.035).g;
          float wisp = texture2D(tPuff, q * 11.3 + curl * 0.02).g;
          return a.r * 0.82 + a.b * 0.18 - (1.0 - curl) * 0.22 - (1.0 - wisp) * 0.07 * fine;
        }
        void main() {
          float run = uTravel * LAYERS, base = fract(run), turn = floor(run);
          float cover = 0.0, sum = 0.0;
          vec3 colour = vec3(0.0);
          // Nearest bank first; each one grows as it comes closer and thins out at the lens
          for (float j = 0.0; j < LAYERS; j++) {
            float near = (LAYERS - 1.0 - j + base) / LAYERS;
            float id = turn - (LAYERS - 1.0 - j);
            float size = mix(0.62, 0.085, pow(near, 0.7));
            float turnBy = id * 2.4;
            vec2 q = mat2(cos(turnBy), sin(turnBy), -sin(turnBy), cos(turnBy)) * vAt * size;
            if (uFall > 0.5) q = vAt * size * vec2(1.0, 0.14);
            q += fract(vec2(id * 0.377, id * 0.619)) + vec2(uTime * 0.003, uTime * mix(0.0015, 0.5, uFall) * (0.6 + near));
            float shape = cloud(q, near);
            float need = 0.59 - uAmount * 0.80;
            float a = smoothstep(need, need + mix(0.17, 0.34, near), shape) * smoothstep(0.0, 0.24, near) * (1.0 - smoothstep(0.80, 1.0, near));
            // Lit from above: the side that has less cloud over it
            float over = texture2D(tPuff, q + vec2(0.012, 0.045) * mix(1.0, 0.45, near)).r;
            float lit = clamp(0.44 + (texture2D(tPuff, q).r - over) * 2.1 + (shape - need) * 0.34 + vAt.y * 0.14 - near * 0.08, 0.0, 1.0);
            vec3 c = mix(uShade, uLight, lit * lit * (3.0 - 2.0 * lit)) + uBelow * (1.0 - lit) * smoothstep(0.9, -1.0, vAt.y);
            colour += (1.0 - cover) * a * c;
            sum += (1.0 - cover) * a;
            cover += (1.0 - cover) * a;
          }
          // Deep inside there is only light without a direction
          float inside = smoothstep(0.55, 0.98, uAmount);
          float drift = texture2D(tPuff, vAt * 0.11 + vec2(uTravel * 0.31, uTravel * 0.17)).b - 0.5;
          vec3 plain = mix(uShade, uLight, 0.52 + 0.14 * vAt.y + 0.34 * drift) + uBelow * 0.4 * smoothstep(0.9, -1.0, vAt.y);
          colour = mix(plain, colour / max(sum, 1e-3), min(1.0, sum * 1.2) * (1.0 - 0.5 * inside));
          cover = mix(cover, 1.0, smoothstep(0.70, 0.97, uAmount));
          gl_FragColor = vec4(colour, cover);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 160.0;
        }`,
    })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }

  /**
   * `amount` 0 clear sky to 1 nothing but cloud, `passed` 0..1 through the whole crossing,
   * `fall` 1 for falling water instead of cloud.
   */
  draw(renderer: THREE.WebGLRenderer, amount: number, passed: number, before: CloudLook, after: CloudLook, elapsed: number, fall = 0) {
    if (amount <= 0.004) return
    const u = this.uniforms
    u.uAmount.value = amount
    u.uTravel.value = passed * 1.5 + elapsed * 0.012
    u.uTime.value = elapsed % 1000
    u.uFall.value = fall
    u.uAspect.value = window.innerWidth / Math.max(1, window.innerHeight)
    const k = THREE.MathUtils.smoothstep(passed, 0.3, 0.7)
    u.uLight.value.set(before.light).lerp(this.mixed.set(after.light), k)
    u.uShade.value.set(before.shade).lerp(this.mixed.set(after.shade), k)
    u.uBelow.value.set(before.below ?? '#000000').lerp(this.mixed.set(after.below ?? '#000000'), k)
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.render(this.scene, this.camera)
    renderer.autoClear = clear
  }
}
