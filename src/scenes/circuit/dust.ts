import * as THREE from 'three'
import { lens } from '../../world/Lens'
import { WALL } from './data'

/** Specks in a box that travels with the camera, metres to every side */
const BOX = new THREE.Vector3(46, 24, 46)

/**
 * Dust in the air of the case, each speck a soft disc as large as the lens makes it at its distance. It shows where
 * light falls through the slots. Drawn over the finished picture, because it has been through the lens already.
 */
export class Dust {
  readonly scene = new THREE.Scene()
  private readonly uniforms = {
    uLens: lens.uLens,
    uTime: { value: 0 },
    uHeight: { value: 720 },
    uLight: { value: new THREE.Color() },
  }

  constructor(count: number) {
    const g = new THREE.BufferGeometry()
    let seed = 7
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 3 }, rand), 3))
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 2 }, rand), 2))
    const points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcColorFactor,
        vertexShader: /* glsl */ `
          uniform vec3 uLens; uniform float uTime, uHeight; uniform vec3 uLight;
          attribute vec2 aKind; varying vec3 vLight; varying float vRim;
          const vec3 BOX = vec3(${BOX.toArray().map((v) => v.toFixed(1)).join(', ')});
          void main() {
            float a = aKind.x * 6.2831853;
            vec3 drift = vec3(sin(uTime * 0.11 + a * 3.0), 0.6 * sin(uTime * 0.17 + a * 5.0), cos(uTime * 0.13 + a)) * 1.6 + vec3(0.12, 0.05, 0.2) * uTime;
            vec3 p = mod(position * BOX * 2.0 + drift - cameraPosition, BOX * 2.0) - BOX;
            vec3 at = p + cameraPosition;
            vec4 mv = viewMatrix * vec4(at, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = max(-mv.z, 0.5);
            float disc = min(uLens.x * abs(uLens.y - 1.0 / d), uLens.z * 1.5);
            float size = mix(0.018, 0.05, aKind.y * aKind.y) * projectionMatrix[1][1] * uHeight * 0.5 / d;
            float r = max(size, 0.6) + disc;
            gl_PointSize = 2.0 * r;
            vRim = smoothstep(2.0, 9.0, disc);
            // The same light on a larger disc is fainter; near the lens it goes before it would cover the picture
            float bright = min(1.0, size) * mix(1.0, 7.0, vRim) / (1.0 + r * r * 0.14);
            float shaft = exp(-max(at.z - ${WALL.inner.toFixed(1)}, 0.0) / 95.0);
            float forward = pow(clamp(dot(normalize(p), vec3(0.0, 0.12, -1.0)) * 0.5 + 0.5, 0.0, 1.0), 3.0);
            vLight = uLight * bright * shaft * forward * smoothstep(1.5, 6.0, d) * smoothstep(0.0, 1.5, at.y) * step(${WALL.inner.toFixed(1)}, at.z) * (1.0 - smoothstep(30.0, 44.0, length(p)));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vLight; varying float vRim;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            float disc = mix(exp(-r * r * 4.0), (1.0 - smoothstep(0.80, 1.0, r)) * (0.72 + 0.28 * smoothstep(0.35, 0.9, r)), vRim);
            gl_FragColor = vec4(vLight * disc, 1.0);
          }`,
      }),
    )
    points.frustumCulled = false
    this.scene.add(points)
  }

  /** @param light colour of the light in the slots, black for no dust at all */
  update(time: number, height: number, light: THREE.Color) {
    this.uniforms.uTime.value = time
    this.uniforms.uHeight.value = height
    this.uniforms.uLight.value.copy(light)
    this.scene.visible = light.r + light.g + light.b > 0.003
  }
}
