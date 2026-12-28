import * as THREE from 'three'

const GLYPHS = '{}[]()<>=;:+*/&$01abcdefikloprstu'

/**
 * Characters that lift off a display and stream past the camera while the visitor enters it. The mesh matrix places
 * them in front of the glass: x right, y up, z towards the viewer.
 * Everything is computed in the vertex shader from the scroll position, so scrolling back rewinds it.
 */
export class CodeStream {
  readonly mesh: THREE.InstancedMesh
  private readonly uniforms = {
    tGlyph: { value: null as THREE.Texture | null },
    uT: { value: 0 },
    uTime: { value: 0 },
    uEnd: { value: 0.7 },
    uGlass: { value: new THREE.Vector2(1, 1) },
  }

  constructor(count: number) {
    const cols = 8
    const rows = Math.ceil(GLYPHS.length / cols)
    const cell = 64
    const canvas = document.createElement('canvas')
    canvas.width = cols * cell
    canvas.height = rows * cell
    const ctx = canvas.getContext('2d')!
    ctx.font = '700 46px "JetBrains Mono", Consolas, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff'
    ;[...GLYPHS].forEach((g, i) => ctx.fillText(g, ((i % cols) + 0.5) * cell, (Math.floor(i / cols) + 0.54) * cell))
    const tex = new THREE.CanvasTexture(canvas)
    tex.anisotropy = 4
    this.uniforms.tGlyph.value = tex

    const geo = new THREE.PlaneGeometry(1, 1)
    const seed = new Float32Array(count * 4)
    const cellUv = new Float32Array(count * 2)
    let r = 7
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < count; i++) {
      seed.set([rnd(), rnd(), rnd(), rnd()], i * 4)
      const g = Math.floor(rnd() * GLYPHS.length)
      cellUv.set([(g % cols) / cols, 1 - (Math.floor(g / cols) + 1) / rows], i * 2)
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cellUv, 2))

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        attribute vec2 aCell;
        uniform float uT;
        uniform float uTime;
        uniform float uEnd;
        uniform vec2 uGlass;
        varying vec2 vUv;
        varying float vA;
        varying vec3 vCol;
        void main() {
          // each letter starts at its own moment of the dive
          float born = aSeed.w * 0.62;
          float k = clamp((uT - born) / 0.42, 0.0, 1.0);
          float ease = k * k * (3.0 - 2.0 * k);
          vec3 p;
          vec2 q = aSeed.xy - 0.5;
          float swirl = ease * (1.6 + aSeed.z * 2.2) + uTime * 0.12 * ease;
          float c = cos(swirl), s = sin(swirl);
          // open a tunnel around the line of sight, so letters pass beside the viewer
          vec2 dir = normalize(q + vec2(1e-4));
          vec2 spread = q * uGlass;
          float unit = uGlass.y / 0.4;
          float ring = (0.11 + 0.22 * aSeed.z) * unit;
          spread = mix(spread, mat2(c, -s, s, c) * dir * ring, ease);
          p.xy = spread;
          p.z = 0.004 * unit + ease * (uEnd + 0.25 * unit);
          p.y += sin(uTime * 1.3 + aSeed.x * 6.28) * 0.006 * ease * unit;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = mix(0.010, 0.016 + 0.010 * aSeed.z, ease) * unit;
          mv.xy += position.xy * size;
          gl_Position = projectionMatrix * mv;
          vUv = aCell + uv * vec2(1.0 / ${cols.toFixed(1)}, 1.0 / ${rows.toFixed(1)});
          float depth = -mv.z;
          vA = smoothstep(0.0, 0.10, k) * (1.0 - smoothstep(0.88, 1.0, k)) * smoothstep(0.08, 0.26, depth / unit);
          vCol = mix(vec3(0.10, 0.34, 1.0), vec3(0.45, 0.70, 1.0), step(0.75, aSeed.y));
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tGlyph;
        varying vec2 vUv;
        varying float vA;
        varying vec3 vCol;
        void main() {
          float a = texture2D(tGlyph, vUv).a * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vCol, a);
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, count)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 5
  }

  fit(width: number, height: number) {
    this.uniforms.uGlass.value.set(width, height)
  }

  /** @param t 0..1 position in the dive @param end distance between screen and the final camera */
  update(t: number, time: number, end: number) {
    this.mesh.visible = t > 0.001 && t < 0.999
    this.uniforms.uT.value = t
    this.uniforms.uTime.value = time
    this.uniforms.uEnd.value = end
  }
}
