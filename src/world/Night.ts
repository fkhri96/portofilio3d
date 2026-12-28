import * as THREE from 'three'
import { AIR_GLSL, hour } from './Hour'
import { PARK_GLSL, park } from './Park'
import { glowOf, nightfall } from './PhotoAssets'
import { PANE_ATTRIBUTES, PANE_VARYINGS, ROOM_FAR_GLSL } from './Windows'

/** Colours as they leave a lamp, dimmed by the air the way everything else is */
const airUniforms = () => ({ uAirColor: hour.uAirColor, uAirGlow: hour.uAirGlow, uSunDir: hour.uSunDir, uAirK: hour.uAirK })

export interface GlowSpot {
  at: readonly [number, number, number]
  colour: readonly [number, number, number]
  /** Width of the bloom in metres */
  size: number
  /** Belongs to the park and waits until it is switched on */
  park: boolean
  /** 0 burns steadily, 1 twinkles through a lot of air */
  twinkle?: number
}

/** Blooms around lamps, the way a lens draws them: a hot core, a soft veil and thin rays */
export function createGlows(spots: readonly GlowSpot[], strength = 1): THREE.Points {
  const n = spots.length
  const position = new Float32Array(n * 3)
  const colour = new Float32Array(n * 3)
  const kind = new Float32Array(n * 3)
  spots.forEach((s, i) => {
    position.set(s.at, i * 3)
    colour.set(s.colour, i * 3)
    kind.set([s.size, s.park ? 1 : 0, s.twinkle ?? 0], i * 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('aColour', new THREE.BufferAttribute(colour, 3))
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 3))
  const m = new THREE.ShaderMaterial({
    name: 'pendar',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { ...airUniforms(), uPark: park, uNight: nightfall, uTime: { value: 0 }, uHigh: { value: 800 }, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
      attribute vec3 aColour, aKind; uniform float uTime, uHigh, uNight, uStrength;
      varying vec3 vC; varying float vRays;
      ${PARK_GLSL}
      ${AIR_GLSL}
      void main() {
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 ray = w - cameraPosition; float d = length(ray);
        float on = mix(1.0, parkOn(w.xz), aKind.y) * uNight;
        float seed = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453);
        on *= 1.0 - aKind.z * (0.32 + 0.32 * sin(uTime * (2.0 + 5.0 * seed) + seed * 40.0));
        // In front of its own lamp, never behind it
        vec4 p = projectionMatrix * viewMatrix * vec4(w - ray / d * min(aKind.x * 0.4, d * 0.3), 1.0);
        float px = aKind.x * projectionMatrix[1][1] * 0.5 * uHigh / d;
        float least = 2.4;
        gl_PointSize = min(max(px, least), uHigh * 0.5);
        // Too far to have a size: the same light on fewer pixels
        float share = min(1.0, px / least);
        vC = aColour * on * uStrength * mix(share, 1.0, 0.35) * exp(-uAirK.x * d) * mix(1.0, 0.55, smoothstep(40.0, 3.0, d));
        vRays = smoothstep(5.0, 26.0, px);
        gl_Position = on < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vRays;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
        if (r > 1.0) discard;
        float fade = (1.0 - r) * (1.0 - r);
        float core = exp(-r * r * 60.0), veil = 0.16 * fade * fade + 0.10 * exp(-r * r * 11.0) * (1.0 - r);
        vec2 a = abs(mat2(0.966, 0.259, -0.259, 0.966) * q), b = abs(mat2(0.707, 0.707, -0.707, 0.707) * q);
        float rays = (exp(-a.x * 46.0) + exp(-a.y * 46.0)) * 0.20 + (exp(-b.x * 60.0) + exp(-b.y * 60.0)) * 0.08;
        gl_FragColor = vec4(mix(vC, vec3(dot(vC, vec3(0.34))), core * 0.5) * (core * mix(1.0, 0.55, vRays) + veil + rays * fade * vRays), 1.0);
      }`,
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = false
  points.renderOrder = 6
  points.name = 'pendar'
  return points
}

/** Lamps of the towns between here and the mountains, in clusters along the roads */
export function townLights(count: number, y: number, seed = 7): GlowSpot[] {
  let s = seed
  const rnd = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  const clusters = Array.from({ length: 46 }, () => {
    const r = 420 + 2900 * Math.pow(rnd(), 0.8)
    const a = rnd() * Math.PI * 2
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, w: 60 + rnd() * 240, turn: rnd() * Math.PI }
  })
  const tones = [[1, 0.62, 0.28], [1, 0.72, 0.42], [0.9, 0.95, 1], [1, 0.55, 0.2]] as const
  const out: GlowSpot[] = []
  while (out.length < count) {
    const c = clusters[Math.floor(rnd() * clusters.length)]
    const along = (rnd() + rnd() + rnd() - 1.5) * c.w * 1.5
    const off = (rnd() + rnd() - 1) * c.w * 0.4
    const x = c.x + Math.cos(c.turn) * along - Math.sin(c.turn) * off
    const z = c.z + Math.sin(c.turn) * along + Math.cos(c.turn) * off
    if (Math.hypot(x, z) < 345) continue
    const tone = tones[Math.floor(rnd() * tones.length)]
    const k = 0.25 + 0.75 * rnd() * rnd()
    out.push({ at: [x, y + 3 + rnd() * 6, z], colour: [tone[0] * k, tone[1] * k, tone[2] * k], size: 3.2 + rnd() * 2.5, park: false, twinkle: 0.55 })
  }
  return out
}

/** What a wet street mirrors: everything that gives light, drawn upside down into a small picture */
export class StreetMirror {
  readonly uniforms = {
    tMirror: { value: null as THREE.Texture | null },
    uScreen: { value: new THREE.Vector2(1, 1) },
    uMirror: { value: 0 },
  }
  private readonly scene = new THREE.Scene()
  private readonly target: THREE.WebGLRenderTarget
  private readonly size = new THREE.Vector2()
  private readonly materials = new Map<string, THREE.ShaderMaterial>()

  constructor(private readonly height: number, private readonly share = 0.42) {
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    this.uniforms.tMirror.value = this.target.texture
    this.scene.matrixWorldAutoUpdate = false
  }

  private material(name: string): THREE.ShaderMaterial | null {
    const glow = glowOf(name)
    if (!glow) return null
    const key = glow === 'jendela' ? glow : name
    let m = this.materials.get(key)
    if (!m) {
      m = new THREE.ShaderMaterial({
        name: `cermin_${key}`,
        side: THREE.DoubleSide,
        uniforms: { uPark: park, uNight: nightfall, uPlane: { value: this.height } },
        vertexShader: /* glsl */ `
          uniform float uPlane; varying vec3 vP;
          ${glow === 'jendela' ? `${PANE_ATTRIBUTES} ${PANE_VARYINGS}` : ''}
          void main() {
            ${glow === 'jendela' ? 'vPane = aPane; vSeed = aSeed;' : ''}
            vec4 w = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              w = instanceMatrix * w;
            #endif
            w = modelMatrix * w; vP = w.xyz;
            w.y = 2.0 * uPlane - w.y;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uNight, uPlane; varying vec3 vP;
          ${glow === 'jendela' ? `${PANE_VARYINGS}\n${ROOM_FAR_GLSL.head}` : ''}
          ${PARK_GLSL}
          void main() {
            if (vP.y < uPlane) discard;
            vec3 p = vP;
            ${glow === 'jendela' ? `${ROOM_FAR_GLSL.main} vec3 c = room;` : `vec3 c = vec3(${glow.light.map((v) => v.toFixed(2)).join(', ')})${glow.park ? ' * parkOn(p.xz)' : ''};`}
            gl_FragColor = vec4(c * uNight, 1.0);
          }`,
      })
      this.materials.set(key, m)
    }
    return m
  }

  /** Adds a mesh if it gives light; the mesh itself stays where it is */
  add(mesh: THREE.Mesh): THREE.Mesh | null {
    const m = this.material((mesh.material as THREE.Material).name)
    if (!m) return null
    let copy: THREE.Mesh
    if (mesh instanceof THREE.InstancedMesh) {
      const many = new THREE.InstancedMesh(mesh.geometry, m, mesh.count)
      many.instanceMatrix = mesh.instanceMatrix
      copy = many
    } else {
      copy = new THREE.Mesh(mesh.geometry, m)
    }
    copy.matrixAutoUpdate = false
    copy.matrixWorldAutoUpdate = false
    copy.matrixWorld.copy(mesh.matrixWorld)
    copy.frustumCulled = false
    this.scene.add(copy)
    return copy
  }

  /** Call right before the street itself is drawn */
  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    const into = renderer.getRenderTarget()
    if (into) this.size.set(into.width, into.height)
    else renderer.getDrawingBufferSize(this.size)
    this.uniforms.uScreen.value.copy(this.size)
    // From high above a wet street shows its own colour, not the lamps
    const steep = THREE.MathUtils.smoothstep(camera.position.y, 26, 40)
    this.uniforms.uMirror.value = 1 - steep
    if (steep >= 1) return
    const w = Math.max(2, Math.round(this.size.x * this.share))
    const h = Math.max(2, Math.round(this.size.y * this.share))
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h)
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene, camera)
    renderer.setRenderTarget(into)
  }

  dispose() {
    this.target.dispose()
  }
}

/**
 * A street after rain: darker, smoother, with the lamps standing in it as long broken streaks and clear puddles
 * where the ground dips.
 */
export function wetStreet(m: THREE.MeshStandardMaterial, mirror: StreetMirror, wet = 1): THREE.MeshStandardMaterial {
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    Object.assign(shader.uniforms, mirror.uniforms)
    shader.fragmentShader = /* glsl */ `
      uniform sampler2D tMirror; uniform vec2 uScreen; uniform float uMirror;
      float hashW(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noiseW(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hashW(i), hashW(i + vec2(1, 0)), f.x), mix(hashW(i + vec2(0, 1)), hashW(i + vec2(1, 1)), f.x), f.y);
      }
      ${shader.fragmentShader}`
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
        vec3 wetP = cameraPosition + (-vViewPosition) * mat3(viewMatrix);
        float puddle = smoothstep(0.50, 0.66, noiseW(wetP.xz * 0.16) * 0.62 + noiseW(wetP.xz * 0.47 + 7.0) * 0.38) * ${wet.toFixed(2)};
        diffuseColor.rgb *= mix(1.0, 0.72, ${wet.toFixed(2)}) * (1.0 - 0.38 * puddle);
        roughnessFactor = mix(roughnessFactor, 0.16, puddle * 0.8);`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `if (uMirror > 0.0) {
          vec3 toEye = cameraPosition - wetP; float far = length(toEye); float up = max(toEye.y / far, 0.0);
          float shine = (0.02 + 0.98 * pow(1.0 - up, 5.0)) * mix(0.46, 0.92, puddle) * ${wet.toFixed(2)} * uMirror;
          vec3 tilt = (normal - nonPerturbedNormal) * mix(1.0, 0.12, puddle);
          float perMetre = projectionMatrix[1][1] * 0.5 / far;
          vec2 at = gl_FragCoord.xy / uScreen + vec2(tilt.x * uScreen.y / uScreen.x, tilt.z * 1.6) * perMetre * 1.5;
          float reach = mix(1.35, 0.16, puddle) * perMetre;
          float soft = mix(2.1, 0.4, puddle);
          vec3 seen = textureLod(tMirror, at, soft).rgb * 0.26;
          seen += textureLod(tMirror, at + vec2(0.0, reach * 0.35), soft).rgb * 0.20 + textureLod(tMirror, at - vec2(0.0, reach * 0.35), soft).rgb * 0.20;
          seen += textureLod(tMirror, at + vec2(0.0, reach * 0.80), soft + 0.6).rgb * 0.11 + textureLod(tMirror, at - vec2(0.0, reach * 0.80), soft + 0.6).rgb * 0.11;
          seen += textureLod(tMirror, at + vec2(0.0, reach * 1.60), soft + 1.3).rgb * 0.06 + textureLod(tMirror, at - vec2(0.0, reach * 1.60), soft + 1.3).rgb * 0.06;
          outgoingLight += seen * shine;
        }
        #include <opaque_fragment>`,
      )
  }
  // three.js hands the projection matrix to vertex shaders only
  const withProjection = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    withProjection.call(m, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('uniform float uMirror;', 'uniform float uMirror; uniform mat4 projectionMatrix;')
  }
  m.customProgramCacheKey = () => `${key}|basah:${wet}`
  return m
}

/**
 * Water in the basins around the monument. It mirrors two pictures of the monument taken straight from the north and
 * from the south, looked up where the reflected ray meets the wall behind the water.
 */
export function basinWater(toMonument: THREE.Matrix4, pictures: { north: THREE.Texture; south: THREE.Texture }, range: readonly [number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'kolam',
    uniforms: {
      ...airUniforms(),
      uPark: park,
      uTime: { value: 0 },
      uTo: { value: toMonument },
      tNorth: { value: pictures.north },
      tSouth: { value: pictures.south },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color, color_1; varying vec3 vW, vEarly, vLate;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vEarly = color; vLate = color_1;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform mat4 uTo; uniform sampler2D tNorth, tSouth; uniform float uTime;
      varying vec3 vW, vEarly, vLate;
      #include <common>
      ${AIR_GLSL}
      ${PARK_GLSL}
      vec2 ripple(vec2 p) {
        vec2 g = vec2(0.0);
        g += cos(dot(p, vec2(5.1, 2.3)) + uTime * 1.7) * vec2(5.1, 2.3) * 0.0030;
        g += cos(dot(p, vec2(-3.7, 6.2)) + uTime * 2.1) * vec2(-3.7, 6.2) * 0.0024;
        g += cos(dot(p, vec2(11.3, -8.9)) - uTime * 3.1) * vec2(11.3, -8.9) * 0.0009;
        g += cos(dot(p, vec2(17.0, 13.0)) + uTime * 4.3) * vec2(17.0, 13.0) * 0.0005;
        return g;
      }
      void main() {
        vec3 ray = vW - cameraPosition; vec3 d = normalize(ray);
        vec2 g = ripple(vW.xz); vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 r = reflect(d, n); r.y = abs(r.y);
        float on = parkOn(vW.xz);
        // Monument axes: x along the rock, y to the north, z up
        vec3 p = (uTo * vec4(vW, 1.0)).xyz, q = mat3(uTo) * r;
        float north = step(0.0, p.y), wall = (abs(p.y) > 3.75 ? 3.62 : 2.05) * (north * 2.0 - 1.0);
        float s = (wall - p.y) / (abs(q.y) < 1e-3 ? 1e-3 : q.y);
        vec3 sky = airLight(normalize(vec3(r.x, max(r.y, 0.05), r.z))) * 0.9;
        vec3 seen = sky;
        if (s > 0.0) {
          vec3 h = p + q * s;
          float across = (north > 0.5 ? 11.5 - h.x : h.x - 11.5) / 31.0 + 0.5;
          vec2 uv = vec2(across, 0.5 - (h.z - 6.0) / 11.948);
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0) {
            float lod = clamp(log2(1.0 + s * 0.5), 0.0, 3.0);
            vec4 c = north > 0.5 ? textureLod(tNorth, uv, lod) : textureLod(tSouth, uv, lod);
            seen = mix(sky, c.rgb * 2.0 * mix(0.10, 1.0, min(on, 1.0)), c.a);
          }
        }
        float fres = 0.05 + 0.95 * pow(1.0 - max(dot(-d, n), 0.0), 5.0);
        vec3 light = vEarly * ${range[0].toFixed(2)} + vLate * ${range[1].toFixed(2)} * on;
        vec3 deep = light * vec3(0.030, 0.050, 0.062);
        gl_FragColor = vec4(throughAir(mix(deep, seen, min(fres * 1.5, 1.0)), ray), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
