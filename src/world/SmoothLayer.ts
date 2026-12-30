import * as THREE from 'three'
import { SCREEN_VERTEX } from './Lens'

/**
 * Draws a scene with smooth edges over what is on the canvas, for devices whose canvas itself does without them. Small
 * things close to the eye need that; whole landscapes would cost too much.
 */
export class SmoothLayer {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType })
  private readonly size = new THREE.Vector2()
  private readonly clear = new THREE.Color()
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const sheet = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { tLayer: { value: this.target.texture } },
        vertexShader: SCREEN_VERTEX,
        // Developed here like everything else, then laid on by how much of each pixel it covers. Colours below zero come
        // from a display: they are finished already and only change their sign
        fragmentShader: /* glsl */ `
          uniform sampler2D tLayer; varying vec2 vUv;
          void main() {
            vec4 c = texture2D(tLayer, vUv);
            bool shown = c.r + c.g + c.b < 0.0;
            gl_FragColor = vec4(abs(c.rgb) / max(c.a, 1e-4), 1.0);
            if (!shown) {
              #include <tonemapping_fragment>
            }
            #include <colorspace_fragment>
            gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a);
          }`,
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
      }),
    )
    sheet.frustumCulled = false
    this.scene.add(sheet)
  }

  /** Makes the program ahead of time, with the renderer's tone curve as it is to be when it draws */
  prepare(renderer: THREE.WebGLRenderer) {
    renderer.compile(this.scene, this.camera)
  }

  /** The renderer's tone curve and exposure are to be set as for a drawing straight onto the canvas */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.getDrawingBufferSize(this.size)
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y)
    const { autoClear } = renderer
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.clear)
    renderer.setClearColor(0x000000, 0)
    renderer.autoClear = true
    renderer.setRenderTarget(this.target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.setClearColor(this.clear, alpha)
    renderer.autoClear = false
    renderer.render(this.scene, this.camera)
    renderer.autoClear = autoClear
  }
}
