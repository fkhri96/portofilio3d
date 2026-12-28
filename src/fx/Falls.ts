import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { getMaterials } from '../engine/materials'
import { AIR_GLSL, hour } from '../world/Hour'
import { photoTexture } from '../world/PhotoAssets'

const NOISE = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.13 + 3.7) * 0.29 + vnoise(p * 4.41 + 8.1) * 0.16; }`

/** Light and air of the place, shared by reference with every other material */
const place = () => ({
  uSunDir: hour.uSunDir,
  uSunLight: hour.uSunLight,
  uSkyLight: hour.uSkyLight,
  uAirColor: hour.uAirColor,
  uAirGlow: hour.uAirGlow,
  uAirK: hour.uAirK,
})
const PLACE = /* glsl */ `
  uniform vec3 uSunLight, uSkyLight;
  ${AIR_GLSL}`

const FINISH = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`

/**
 * Falling water. The sheets carry `uv.y` in metres fallen, so the pattern is laid out in fall time
 * (t = sqrt(2h/g)): it leaves the lip slowly, accelerates and stretches the way real water does.
 */
export function createFallsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'air_jatuh',
    uniforms: { ...place(), uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aCat;
      varying vec2 vFall; varying vec3 vCat; varying float vNear; varying vec3 vRay;
      void main() {
        vFall = vec2(uv.x, 1.0 - uv.y); vCat = aCat.rgb;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vRay = w.xyz - cameraPosition;
        vec4 mvPosition = viewMatrix * w;
        vNear = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vFall; varying vec3 vCat; varying float vNear; varying vec3 vRay;
      #include <common>
      ${PLACE}
      ${NOISE}
      void main() {
        float width = vCat.g * 6.0 * (1.0 + vCat.b * 1.1);
        float x = vFall.x * width + vCat.r * 37.0;
        float tau = sqrt(2.0 * (vFall.y + 0.12) / 9.81);
        float s = tau - uTime;
        float ropes = fbm(vec2(x * 2.3, s * 2.1));
        float threads = fbm(vec2(x * 8.5 + ropes * 0.7, s * 4.2));
        float drops = vnoise(vec2(x * 21.0, s * 17.0));
        float body = ropes * 0.52 + threads * 0.40 + drops * 0.16;
        float loose = vCat.b;
        float edge = min(vFall.x, 1.0 - vFall.x) * width;
        float ragged = smoothstep(0.0, 0.16 + 0.42 * loose, edge - (0.55 - ropes) * 0.55 * (0.25 + loose));
        float thick = smoothstep(0.30 + 0.05 * loose, 0.62 + 0.05 * loose, body);
        float lip = smoothstep(0.0, 0.5, vFall.y);
        float alpha = ragged * mix(0.20, 0.96, thick) * mix(0.55, 1.0, lip);
        alpha *= smoothstep(0.25, 3.4, vNear);
        vec3 shade = mix(vec3(0.42, 0.52, 0.55), vec3(0.93, 0.97, 0.98), smoothstep(0.32, 0.74, body));
        shade *= mix(0.80, 1.02, smoothstep(0.02, 0.45, vCat.b));
        // Thin sheets let the light through, so white water glows from both sides
        shade *= uSkyLight * 0.42 + uSunLight * 0.46;
        gl_FragColor = vec4(throughAir(shade, vRay), alpha);
        ${FINISH}
      }`,
  })
}

const POOL = {
  name: 'KolamBaburai',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    tRipple: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uMirror: { value: 1 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    attribute vec4 aCat;
    varying vec4 vMirror; varying vec3 vWorld; varying vec3 vCat;
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vCat = aCat.rgb;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tRipple;
    uniform float uTime, uMirror;
    varying vec4 vMirror; varying vec3 vWorld; varying vec3 vCat;
    #include <common>
    ${PLACE}
    ${NOISE}
    void main() {
      vec2 q = vWorld.xz;
      float depth = vCat.r, shore = vCat.g, turb = vCat.b;
      vec2 away = q - vec2(0.0, 2.8);
      float r = length(away) + 1e-3; away /= r;
      vec2 n1 = texture2D(tRipple, q * 0.10 + vec2(0.006, 0.030) * uTime).xy * 2.0 - 1.0;
      vec2 n2 = texture2D(tRipple, q * 0.27 + vec2(-0.014, 0.052) * uTime).xy * 2.0 - 1.0;
      float ring = sin(r * 4.6 - uTime * 5.0 + n1.x * 2.0) * exp(-r * 0.24);
      vec2 slope = (n1 * 0.6 + n2 * 0.5) * (0.045 + 0.26 * turb) + away * ring * 0.075;
      vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
      vec2 muv = vMirror.xy / vMirror.w + slope * vec2(0.55, 0.85);
      vec3 light = uSkyLight * 0.55 + uSunLight * 0.40;
      vec3 mirror = mix(vec3(0.055, 0.095, 0.05) * light, texture2D(tDiffuse, clamp(muv, 0.002, 0.998)).rgb, uMirror);
      vec3 body = mix(vec3(0.16, 0.22, 0.11), vec3(0.055, 0.185, 0.118), smoothstep(0.0, 0.34, depth));
      body = mix(body, vec3(0.012, 0.082, 0.062), smoothstep(0.28, 1.0, depth) * 0.85);
      body = mix(body, vec3(0.34, 0.50, 0.44), turb * turb * 0.6);
      vec3 col = mix(body * light, mirror, clamp(fres * 1.15 + 0.035, 0.0, 0.92));
      float glint = pow(max(dot(reflect(-V, N), uSunDir), 0.0), 220.0);
      col += uSunLight * glint * 1.6;
      // Two overlapping phases carry the foam outward without ever stretching it
      float f0 = fract(uTime * 0.42), f1 = fract(uTime * 0.42 + 0.5);
      vec2 q0 = q - away * f0 * 1.7, q1 = q - away * f1 * 1.7 + 5.3;
      float churn = mix(fbm(q0 * 1.25) + 0.30 * vnoise(q0 * 5.6), fbm(q1 * 1.25) + 0.30 * vnoise(q1 * 5.6), abs(f0 * 2.0 - 1.0));
      float foam = smoothstep(1.00 - turb * 0.80, 1.26 - turb * 0.62, churn);
      foam = max(foam, smoothstep(0.72, 1.02, shore + 0.30 * vnoise(q * 3.4 + uTime * 0.12) - 0.05) * 0.38);
      col = mix(col, vec3(0.84, 0.92, 0.92) * light * 1.1, min(foam, 0.94));
      gl_FragColor = vec4(throughAir(col, vWorld - cameraPosition), max(foam * 0.9, mix(0.30, 0.985, smoothstep(0.0, 0.42, depth + fres * 0.3))));
      ${FINISH}
    }`,
}

/** World-space copy of a water mesh laid in the plane a Reflector expects (its normal along local +Z). */
function mirrorGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
  g.setAttribute('aCat', g.attributes.color)
  g.deleteAttribute('color')
  g.rotateX(Math.PI / 2)
  return g
}

/** Jungle pool with a real planar reflection; the mirror pass is skipped while the camera is high above it. */
export class ForestPool {
  readonly group = new THREE.Group()
  readonly mirror: Reflector
  private readonly material: THREE.ShaderMaterial
  private readonly fadeFrom = 13
  private readonly fadeTo = 19

  constructor(pool: THREE.Mesh, river: THREE.Mesh | null, hideInMirror: () => THREE.Object3D[], mobile: boolean) {
    const k = mobile ? 0.36 : 0.5
    this.mirror = new Reflector(mirrorGeometry(pool), {
      shader: POOL,
      clipBias: 0.002,
      textureWidth: Math.round(Math.min(1920, window.innerWidth) * k),
      textureHeight: Math.round(Math.min(1080, window.innerHeight) * k),
      multisample: 0,
    })
    this.material = this.mirror.material as THREE.ShaderMaterial
    this.material.transparent = true
    Object.assign(this.material.uniforms, place())
    this.material.uniforms.tRipple.value = getMaterials().waterRipple
    this.mirror.rotation.x = -Math.PI / 2
    this.mirror.renderOrder = 1
    this.group.add(this.mirror)
    if (river) {
      const downstream = new THREE.Mesh(mirrorGeometry(river), this.material)
      downstream.rotation.x = -Math.PI / 2
      this.group.add(downstream)
    }

    const draw = this.mirror.onBeforeRender
    let odd = false
    this.mirror.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      const y = camera.position.y
      this.material.uniforms.uMirror.value = 1 - THREE.MathUtils.smoothstep(y, this.fadeFrom, this.fadeTo)
      if (y > this.fadeTo) return
      // Every other frame is enough for rippled water, and halves its cost
      odd = !odd
      if (!odd) return
      const hidden = hideInMirror().filter((o) => o.visible)
      for (const o of hidden) o.visible = false
      this.group.visible = false
      draw.call(this.mirror, renderer, scene, camera, geometry, material, group)
      this.group.visible = true
      for (const o of hidden) o.visible = true
    }
  }

  update(time: number) {
    this.material.uniforms.uTime.value = time
  }
}

/** Fast mountain river, right from a drone high above and from a hand's breadth over the water. It runs towards +Z. */
export function createRiverMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'sungai',
    uniforms: {
      ...place(),
      uTime: { value: 0 },
      tRipple: { value: getMaterials().waterRipple },
      tBed: { value: photoTexture('/textures/pbr/kerikil_sungai_diff.webp', true) },
    },
    transparent: true,
    vertexShader: /* glsl */ `
      attribute vec4 aCat; varying vec3 vCat; varying vec3 vWorld;
      void main() {
        vCat = aCat.rgb; vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D tRipple, tBed; varying vec3 vCat; varying vec3 vWorld;
      #include <common>
      ${PLACE}
      ${NOISE}
      vec2 ripple(vec2 p) { return texture2D(tRipple, p).xy * 2.0 - 1.0; }
      void main() {
        vec2 q = vWorld.xz;
        float dist = distance(vWorld, cameraPosition), near = 1.0 - smoothstep(18.0, 90.0, dist);
        float rush = smoothstep(0.15, 0.9, vCat.b);
        // Long swells drift, short ripples race: water that runs over stones
        vec2 n = ripple(q * vec2(0.095, 0.045) - vec2(0.0, uTime * 0.055)) * 0.10
          + ripple(q * vec2(0.31, 0.17) - vec2(0.02, 0.21) * uTime) * 0.11 * mix(0.6, 1.5, rush)
          + ripple(q * vec2(0.92, 0.55) - vec2(-0.03, 0.62) * uTime) * 0.09 * near;
        vec3 N = normalize(vec3(n.x, 1.0, n.y));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 light = uSkyLight * 0.62 + uSunLight * 0.5;
        // The bed shows where the water is shallow, bent by the ripples above it
        vec3 bed = texture2D(tBed, (q + n * 1.6) * 0.31).rgb * vec3(0.50, 0.55, 0.42);
        float deep = smoothstep(0.04, 0.75, vCat.r + n.y * 0.25);
        vec3 body = mix(bed, vec3(0.030, 0.088, 0.066), deep * 0.94);
        // Forest on both banks stands in the mirror below the open strip of sky
        vec3 R = reflect(-V, N);
        float open = smoothstep(0.16, 0.62, R.y + 0.18 * (vnoise(vec2(q.x * 0.4, q.y * 0.12)) - 0.5));
        vec3 mirror = mix(vec3(0.030, 0.052, 0.020) * light * 1.4, airLight(R) * 0.95, open);
        vec3 col = mix(body * light, mirror, clamp(fres, 0.0, 0.92));
        col += uSunLight * pow(max(dot(R, uSunDir), 0.0), 260.0) * 2.2;
        // White water in ropes along the current, thickest where it breaks over the stones
        vec2 f = vec2(q.x * 0.62 + n.x * 1.6, q.y * 0.15 - uTime * 0.46);
        float rope = fbm(f + 0.35 * vec2(vnoise(f * 2.3), 0.0)) + 0.34 * vnoise(vec2(q.x * 2.1, q.y * 0.55 - uTime * 1.5));
        float lace = vnoise(vec2(q.x * 7.0, q.y * 2.6 - uTime * 5.0));
        float foam = smoothstep(0.98 - vCat.b * 0.52, 1.18 - vCat.b * 0.36, rope + (lace - 0.5) * 0.30 * near);
        col = mix(col, vec3(0.84, 0.90, 0.89) * light, foam * mix(0.72, 0.88, near));
        gl_FragColor = vec4(throughAir(col, vWorld - cameraPosition), smoothstep(0.0, 0.16, vCat.r + 0.05 * lace));
        ${FINISH}
      }`,
  })
}

/** Spray thrown up where the water lands: soft sprites that rise, widen and drift down the valley. */
export function createSpray(count: number, at: THREE.Vector3, spread: number, height: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) seeds.set([(i + 0.5) / count, (i * 0.618034) % 1, (i * 0.754878) % 1, (i * 0.569841) % 1], i * 4)
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4))
  g.instanceCount = count
  const m = new THREE.ShaderMaterial({
    name: 'percikan',
    uniforms: {
      ...place(),
      uTime: { value: 0 },
      uAt: { value: at },
      uSpread: { value: spread },
      uHeight: { value: height },
      tPuff: { value: getMaterials().mistPuff },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uSpread, uHeight; uniform vec3 uAt;
      varying vec2 vUv; varying float vA; varying vec3 vRay;
      void main() {
        float life = fract(uTime * (0.10 + 0.06 * aSeed.y) + aSeed.x);
        float a = aSeed.z * 6.2831;
        vec3 c = uAt + vec3(cos(a) * uSpread * (0.35 + aSeed.w), 0.0, sin(a) * uSpread * 0.45 * (0.35 + aSeed.w));
        c.y += (0.25 + pow(life, 0.8) * (0.5 + aSeed.y * 0.8)) * uHeight;
        c.z += life * (1.6 + 2.6 * aSeed.w);
        float size = (1.5 + 2.4 * aSeed.y) * (0.55 + life * 1.25);
        float turn = (aSeed.w - 0.5) * 2.0 + life * (aSeed.y - 0.5);
        vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
        vec4 mvPosition = viewMatrix * vec4(c, 1.0);
        mvPosition.xy += p;
        vUv = position.xy + 0.5;
        vA = sin(life * 3.14159) * (0.24 + 0.20 * aSeed.w) * smoothstep(0.6, 4.5, -mvPosition.z);
        vRay = c - cameraPosition;
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPuff; varying vec2 vUv; varying float vA; varying vec3 vRay;
      #include <common>
      ${PLACE}
      void main() {
        float a = texture2D(tPuff, vUv).a * vA;
        if (a < 0.003) discard;
        gl_FragColor = vec4(throughAir(vec3(0.86, 0.92, 0.92) * (uSkyLight * 0.5 + uSunLight * 0.5), vRay), a);
        ${FINISH}
      }`,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return mesh
}
