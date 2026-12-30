import * as THREE from 'three'
import { SCREEN_VERTEX, ScreenPass } from './Lens'

const { clamp } = THREE.MathUtils
/** Pixels of the small picture the blur reaches over; fewer would show its grid */
const REACH = 3.4
/** The smallest picture, as a share of the canvas */
const LEAST = 0.3

/**
 * A place seen past something close to the lens: everything in it lies equally far out of focus. The blurrier it is, the
 * smaller it is drawn before it is spread, which is a good deal cheaper than drawing it sharp.
 */
export class SoftFocus {
  private readonly size = new THREE.Vector2()
  /** On the way there the picture changes its size all the time and lies in a corner of the large one; then it stays small */
  private readonly large = new THREE.FramebufferTexture(4, 4)
  private readonly small = new THREE.FramebufferTexture(4, 4)
  private readonly uniforms = {
    tTaken: { value: this.large as THREE.Texture },
    /** Share of the canvas the small picture takes up, and the last point inside it */
    uPart: { value: new THREE.Vector4(1, 1, 1, 1) },
    /** Radius of the blur, in the picture's own coordinates */
    uReach: { value: new THREE.Vector2() },
  }
  private readonly pass = new ScreenPass(
    new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tTaken; uniform vec4 uPart; uniform vec2 uReach; varying vec2 vUv;
        void main() {
          vec2 at = vUv * uPart.xy;
          vec3 sum = vec3(0.0); float n = 0.0;
          for (int i = 0; i < 34; i++) {
            float r = sqrt((float(i) + 0.5) / 34.0), a = float(i) * 2.399963;
            vec3 c = texture2D(tTaken, clamp(at + vec2(cos(a), sin(a)) * r * uReach, vec2(0.0), uPart.zw)).rgb;
            // Light adds up as light, not as its picture: bright spots stay bright and grow into discs
            c *= c;
            float w = 1.0 + 1.6 * dot(c, vec3(0.3, 0.5, 0.2));
            sum += c * w; n += w;
          }
          gl_FragColor = vec4(sqrt(sum / n), 1.0);
        }`,
    }),
  )

  constructor() {
    for (const t of [this.large, this.small]) t.minFilter = t.magFilter = THREE.LinearFilter
  }

  prepare(renderer: THREE.WebGLRenderer) {
    this.pass.prepare(renderer)
  }

  /**
   * @param paint draws the place onto the canvas
   * @param radius of the blur in pixels of the canvas; 0 leaves the place sharp
   * @param least the smallest picture, as a share of the canvas; thin lines need a small one, or they show as ripples
   */
  draw(renderer: THREE.WebGLRenderer, paint: () => void, radius: number, least = LEAST) {
    if (radius < 0.6) return paint()
    const { size, uniforms } = this
    renderer.getDrawingBufferSize(size)
    const k = clamp(REACH / radius, least, 1)
    const w = Math.ceil(size.x * k)
    const h = Math.ceil(size.y * k)
    const taken = k === least ? this.small : this.large
    const [across, up] = k === least ? [w, h] : [size.x, size.y]
    if (taken.image.width !== across || taken.image.height !== up) {
      taken.dispose()
      taken.image.width = across
      taken.image.height = up
      taken.needsUpdate = true
    }
    const ratio = renderer.getPixelRatio()
    renderer.setViewport(0, 0, w / ratio, h / ratio)
    renderer.setScissor(0, 0, w / ratio, h / ratio)
    renderer.setScissorTest(true)
    paint()
    renderer.copyFramebufferToTexture(taken)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, size.x / ratio, size.y / ratio)
    uniforms.tTaken.value = taken
    uniforms.uPart.value.set(w / across, h / up, (w - 1) / across, (h - 1) / up)
    uniforms.uReach.value.set((radius * k) / across, (radius * k) / up)
    this.pass.draw(renderer)
  }
}
