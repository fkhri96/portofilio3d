import * as THREE from 'three'
import { SCREEN_VERTEX, ScreenPass } from './Lens'

/**
 * Changes one picture for another behind the minute hand of a clock that stands in the middle of the screen. The new
 * picture begins right at the back edge of the hand, which casts its shadow on it.
 */
export class SweepPass {
  private readonly uniforms = {
    tNext: { value: null as THREE.Texture | null },
    /** Pixels of the drawing for one metre on the dial, and half its size */
    uScale: { value: 1 },
    uHalf: { value: new THREE.Vector2(1, 1) },
    /** Where the hand set out, clockwise from the top, and how far it has come */
    uFrom: { value: 0 },
    uTurn: { value: 0 },
    /** 1 while the hand is there to hide the edge, 0 when it has gone too */
    uHand: { value: 1 },
  }
  private readonly pass: ScreenPass

  /** @param hand length and base width of the hand in metres, see createClockHandGeo */
  constructor(hand: { length: number; width: number }) {
    this.pass = new ScreenPass(
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        vertexShader: SCREEN_VERTEX,
        fragmentShader: /* glsl */ `
          uniform sampler2D tNext; uniform float uScale, uFrom, uTurn, uHand; uniform vec2 uHalf;
          varying vec2 vUv;
          const float LENGTH = ${hand.length.toFixed(3)}, WIDTH = ${hand.width.toFixed(3)};
          /** Half the width of the hand at a distance from the pivot, metres */
          float beside(float r) {
            float x = r / LENGTH;
            float w = x < 0.12 ? mix(0.5, 0.62, x / 0.12) : x < 0.62 ? mix(0.62, 1.25, (x - 0.12) / 0.5) : x < 0.78 ? mix(1.25, 0.35, (x - 0.62) / 0.16) : mix(0.35, 0.0, min(1.0, (x - 0.78) / 0.22));
            return w * WIDTH;
          }
          void main() {
            vec2 p = (vUv * 2.0 - 1.0) * uHalf / uScale;
            float r = length(p);
            float gone = mod(atan(p.x, p.y) - uFrom, 6.2831853);
            float behind = uTurn - gone;
            // Metres to the line the hand lies on; far behind it the angle alone decides
            float line = behind < 1.5707963 ? r * sin(behind) : r;
            float px = 1.0 / uScale;
            float edge = line - beside(r) * uHand * step(gone, uTurn);
            float shown = smoothstep(-px, px, edge) * step(0.0, behind);
            float shadow = 1.0 - 0.55 * exp(-max(edge, 0.0) / 0.055) * uHand;
            gl_FragColor = vec4(texture2D(tNext, vUv).rgb * shadow, shown);
          }`,
      }),
    )
  }

  /**
   * @param scale pixels per metre at the dial
   * @param from angle of the hand before it set out, clockwise from the top
   * @param turn 0..1 share of the full circle it has covered
   */
  draw(renderer: THREE.WebGLRenderer, next: THREE.Texture, size: THREE.Vector2, scale: number, from: number, turn: number) {
    const u = this.uniforms
    u.tNext.value = next
    u.uHalf.value.copy(size).multiplyScalar(0.5)
    u.uScale.value = scale
    u.uFrom.value = from
    u.uTurn.value = turn * Math.PI * 2 * 1.02
    u.uHand.value = 1 - THREE.MathUtils.smoothstep(turn, 0.95, 1)
    this.pass.draw(renderer, true)
  }

  dispose() {
    this.pass.dispose()
  }
}
