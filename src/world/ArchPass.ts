import * as THREE from 'three'
import { ARCH_GLSL } from '../scenes/circuit/board'
import { SCREEN_VERTEX, ScreenPass } from './Lens'

/**
 * Lets a place spread over the picture from the arch of its gate: first only the opening shows it, then the front runs
 * out through the air and along the ground towards the camera. Both sides are drawn by the same camera in the same
 * metres, so the road simply takes the place of the lines on the circuit board.
 */
export class ArchPass {
  private readonly uniforms = {
    tPlace: { value: null as THREE.Texture | null },
    uUnproject: { value: new THREE.Matrix4() },
    uEye: { value: new THREE.Vector3() },
    uReach: { value: 0 },
    uGlare: { value: 0 },
    uShow: { value: 0 },
    uEdge: { value: 0 },
  }
  private readonly pass = new ScreenPass(
    new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tPlace; uniform mat4 uUnproject; uniform vec3 uEye; uniform float uReach, uGlare, uShow, uEdge;
        varying vec2 vUv;
        ${ARCH_GLSL}
        void main() {
          vec4 far = uUnproject * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
          vec3 d = normalize(far.xyz / far.w - uEye);
          float gate = (GATE_Z - uEye.z) / min(d.z, -1e-4);
          float ground = d.y < 0.0 ? -uEye.y / d.y : 1e9;
          float away;
          if (ground < gate) {
            vec3 p = uEye + d * ground;
            float beside = abs(p.x - ARCH.x) - ARCH.y;
            float before = p.z - GATE_Z;
            away = beside > 0.0 ? length(vec2(beside, before)) : max(beside, before);
          } else away = archDistance((uEye + d * gate).xy);

          float soft = 0.08 + 0.13 * uReach;
          float open = (1.0 - smoothstep(uReach - soft, uReach + soft, away)) * uShow;
          vec3 place = texture2D(tPlace, vUv).rgb;
          // Whoever comes out of the dark is blinded for a moment
          place *= 1.0 + 0.5 * uGlare;
          place += max(vec3(1.0) - place, 0.0) * vec3(1.0, 0.94, 0.84) * uGlare;
          // Daylight spills over the edge into the dark
          float spill = exp(-max(away - uReach, 0.0) / (0.5 + 0.10 * uReach)) * uEdge * (1.0 - open);
          float haze = exp(-max(away, 0.0) * 0.55) * uGlare * uShow * 0.55 * (1.0 - open);
          gl_FragColor = vec4(place * open + vec3(1.0, 0.88, 0.70) * (spill * 0.5 + haze), open + (spill * 0.4 + haze * 0.5) * (1.0 - open));
        }`,
    }),
  )

  /**
   * @param show 0..1 the opening comes into sight
   * @param glare 0..1 how much it still blinds
   * @param reach metres the place has spread from the edge of the arch
   * @param edge 0..1 how much daylight spills over the running front
   */
  draw(renderer: THREE.WebGLRenderer, place: THREE.Texture, camera: THREE.PerspectiveCamera, show: number, glare: number, reach: number, edge: number) {
    const u = this.uniforms
    u.tPlace.value = place
    u.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    u.uEye.value.copy(camera.position)
    u.uShow.value = show
    u.uGlare.value = glare
    u.uReach.value = reach
    u.uEdge.value = edge
    this.pass.draw(renderer, true)
  }

  dispose() {
    this.pass.dispose()
  }
}
