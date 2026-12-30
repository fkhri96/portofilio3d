import * as THREE from 'three'

/** Seconds a page of an application stays, and seconds the next one takes to come in over it */
const STAY = 3.8
const TURN = 0.62

const loader = new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
const dark = new THREE.DataTexture(new Uint8Array([4, 6, 12, 255]), 1, 1)
dark.needsUpdate = true

/** Mean colour of a picture: the light a display throws on the stone in front of it */
function meanColour(image: CanvasImageSource): THREE.Color {
  const c = document.createElement('canvas')
  c.width = c.height = 1
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(image, 0, 0, 1, 1)
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
}

/**
 * What a phone shows: pictures of an application in their true colours, one page after the other as if someone was using
 * it, under glass that mirrors the gorge.
 */
export class Display {
  readonly light = new THREE.Color(0, 0, 0)
  readonly material: THREE.ShaderMaterial
  private readonly pages: (THREE.Texture | null)[]
  private readonly means: THREE.Color[] = []
  private readonly asked = new Set<number>()
  private page = 0
  private time = 0
  private turning = 0

  /**
   * @param around the gorge as a round picture, for the reflections
   * @param inLayer the picture goes through SmoothLayer, which leaves colours below zero out of the tone curve
   */
  constructor(private readonly urls: readonly string[], around: THREE.Texture, inLayer: boolean) {
    this.pages = urls.map(() => null)
    this.material = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        tNow: { value: dark },
        tNext: { value: dark },
        tAround: { value: around },
        uTurn: { value: 0 },
        uOn: { value: 0 },
        uSign: { value: inLayer ? -1 : 1 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vAt, vNormalW;
        void main() {
          vUv = uv;
          vAt = (modelMatrix * vec4(position, 1.0)).xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tNow, tNext, tAround; uniform float uTurn, uOn, uSign;
        varying vec2 vUv; varying vec3 vAt, vNormalW;
        void main() {
          // The next page comes in from the right and pushes the old one a little way out
          float edge = 1.0 - uTurn;
          vec3 now = texture2D(tNow, vec2(vUv.x + uTurn * 0.28, vUv.y)).rgb * (1.0 - 0.45 * uTurn);
          now *= 1.0 - 0.5 * step(0.001, uTurn) * exp(-(edge - vUv.x) / 0.03);
          vec3 next = texture2D(tNext, vec2(vUv.x - edge, vUv.y)).rgb;
          vec3 c = (vUv.x > edge ? next : now) * uOn;
          vec3 v = normalize(vAt - cameraPosition), n = normalize(vNormalW), r = reflect(v, n);
          vec3 sky = texture2D(tAround, vec2(atan(r.z, r.x) * 0.15915494 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5)).rgb;
          c += min(sky, vec3(2.5)) * 0.62 * (0.035 + 0.96 * pow(1.0 - max(dot(-v, n), 0.0), 5.0));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb *= uSign;
        }`,
    })
  }

  async load(i: number, renderer: THREE.WebGLRenderer): Promise<void> {
    if (this.asked.has(i) || !this.urls[i]) return
    this.asked.add(i)
    const image = await loader.loadAsync(this.urls[i])
    const t = new THREE.Texture(image)
    t.needsUpdate = true
    t.colorSpace = THREE.SRGBColorSpace
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.flipY = false
    t.anisotropy = 8
    renderer.initTexture(t)
    this.pages[i] = t
    this.means[i] = meanColour(image)
    if (i === this.page) this.material.uniforms.tNow.value = t
  }

  /**
   * @param on 0 dark, 1 lit
   * @param live whether it stands in front, so that its pages may turn
   */
  update(dt: number, on: number, live: boolean, renderer: THREE.WebGLRenderer) {
    const u = this.material.uniforms
    u.uOn.value = on
    const next = (this.page + 1) % this.pages.length
    if (live && this.pages.length > 1) {
      if (this.pages[next] === null) void this.load(next, renderer)
      else this.time += dt
    }
    if (this.time > STAY) {
      u.tNext.value = this.pages[next]
      this.turning = Math.min(1, this.turning + dt / TURN)
      // Fast at first, then gently into place
      u.uTurn.value = 1 - (1 - this.turning) ** 3
      if (this.turning === 1) {
        this.page = next
        u.tNow.value = this.pages[next]
        u.uTurn.value = this.turning = this.time = 0
      }
    }
    const mean = this.means[this.page]
    if (mean) this.light.copy(mean).multiplyScalar(on)
  }
}
