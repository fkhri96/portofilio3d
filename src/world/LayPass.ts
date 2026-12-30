import * as THREE from 'three'
import { SCREEN_VERTEX, ScreenPass } from './Lens'

/** Lays a finished picture over the one on the canvas, the more the larger its share */
export class LayPass {
  private readonly uniforms = { tOver: { value: null as THREE.Texture | null }, uShare: { value: 1 } }
  private readonly pass = new ScreenPass(
    new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      vertexShader: SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tOver; uniform float uShare; varying vec2 vUv;
        void main() {
          // Averages what one pixel covers when the picture is laid down smaller than it is
          vec2 wide = fwidth(vUv);
          vec3 sum = vec3(0.0);
          for (int i = 0; i < 16; i++) {
            vec3 c = texture2D(tOver, vUv + (vec2(i & 3, i >> 2) - 1.5) * 0.25 * wide).rgb;
            sum += c * c;
          }
          gl_FragColor = vec4(sqrt(sum / 16.0), uShare);
        }`,
    }),
  )

  draw(renderer: THREE.WebGLRenderer, picture: THREE.Texture, share: number) {
    this.uniforms.tOver.value = picture
    this.uniforms.uShare.value = share
    this.pass.draw(renderer, true)
  }

  dispose() {
    this.pass.dispose()
  }
}
