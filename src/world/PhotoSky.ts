import * as THREE from 'three'
import { AIR_GLSL, hour, type Hour } from './Hour'
import { photoTexture } from './PhotoAssets'

const DEG = Math.PI / 180

/** Photographed sky of one hour with the real mountains of the place standing on its horizon. */
export class PhotoSky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private readonly pictures: THREE.Texture[] = []

  constructor(h: Hour, radius = 3400) {
    const dome = photoTexture(h.dome, true, true, 1)
    dome.generateMipmaps = false
    dome.minFilter = THREE.LinearFilter
    this.pictures.push(dome)
    const ridge = h.ridge ? photoTexture(h.ridge.url, true, false, 4) : null
    if (ridge) this.pictures.push(ridge)
    const r = h.ridge
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      defines: r ? (r.to - r.from >= 360 ? { RIDGE: '', ALL_ROUND: '' } : { RIDGE: '' }) : {},
      uniforms: {
        tDome: { value: dome },
        tRidge: { value: ridge },
        uDome: { value: new THREE.Vector2(h.domeRange, h.domeTurn ?? 0) },
        uRidgeRange: { value: r?.range ?? 2 },
        uRidge: { value: r ? new THREE.Vector4(r.from * DEG, r.to * DEG, r.low * DEG, r.high * DEG) : new THREE.Vector4() },
        uAirColor: hour.uAirColor,
        uAirGlow: hour.uAirGlow,
        uSunDir: hour.uSunDir,
        uAirK: hour.uAirK,
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDome, tRidge; uniform vec2 uDome; uniform vec4 uRidge; uniform float uRidgeRange;
        varying vec3 vDir;
        ${AIR_GLSL}
        void main() {
          vec3 d = normalize(vDir);
          float u = atan(d.z, d.x) / 6.2831853 + 0.5 + uDome.y;
          float v = acos(clamp(d.y, -1.0, 1.0)) / 3.14159265;
          vec3 c = texture2D(tDome, vec2(fract(u), min(v / 0.5176, 0.985))).rgb * uDome.x;
          vec3 air = airLight(d);
          c = mix(c, air, smoothstep(0.12, -0.01, d.y) * 0.72);
          #ifdef RIDGE
            vec2 q = (vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) - uRidge.xz) / (uRidge.yw - uRidge.xz);
            if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
              #ifdef ALL_ROUND
                // Behind the viewer both ends of the picture meet; mip levels would draw a line there
                vec4 m = textureLod(tRidge, vec2(q.x, 1.0 - q.y), 0.0);
                const float ends = 1.0;
              #else
                vec4 m = texture2D(tRidge, vec2(q.x, 1.0 - q.y));
                float ends = smoothstep(0.0, 0.04, q.x) * smoothstep(1.0, 0.96, q.x);
              #endif
              c = mix(c, m.rgb * uRidgeRange, m.a * ends);
            }
          #endif
          // Below the horizon there is nothing but air
          c = mix(c, air, smoothstep(0.004, -0.03, d.y));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Breaks up the steps an 8-bit screen shows in a smooth sky
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 200.0;
        }`,
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -10
  }

  /** Blurred reflection environment, built once the sky photos are decoded. `setHour` must have run for this place. */
  async environment(renderer: THREE.WebGLRenderer, prepare: () => void, around: readonly THREE.Object3D[] = []): Promise<THREE.Texture> {
    const loaded = () => this.pictures.every((t) => (t.image as HTMLImageElement | undefined)?.complete)
    for (let i = 0; i < 200 && !loaded(); i++) await new Promise((r) => setTimeout(r, 30))
    prepare()
    const s = new THREE.Scene()
    const dome = this.mesh.clone()
    dome.scale.setScalar(0.01)
    dome.position.set(0, 0, 0)
    s.add(dome, ...around)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const target = pmrem.fromScene(s, 0, 0.1, 100)
    pmrem.dispose()
    return target.texture
  }
}
