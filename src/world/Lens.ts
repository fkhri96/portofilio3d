import * as THREE from 'three'

/**
 * Depth of field for the world inside the computer. Its materials write how far out of focus they are into the alpha
 * channel (0.5 sharp, above it behind the focus, below it in front); one pass then spreads every point over its disc.
 */
export const lens = {
  /** Blur in pixels per 1/m of defocus, 1 / focus distance, largest blur in pixels */
  uLens: { value: new THREE.Vector3(0, 1 / 60, 9) },
}

const COC_GLSL = /* glsl */ `
  uniform vec3 uLens;
  float outOfFocus(float d) { return clamp(0.5 + 0.5 * uLens.x * (uLens.y - 1.0 / max(d, 0.1)) / uLens.z, 0.0, 1.0); }`

/** Opaque surfaces: the finished colour keeps its defocus beside it */
export function withLens<T extends THREE.Material>(m: T): T {
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  const shaped = m instanceof THREE.MeshStandardMaterial
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uLens = lens.uLens
    if (!shaped) {
      shader.vertexShader = `varying float vAway;\n${shader.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\n vAway = -mvPosition.z;')
      shader.fragmentShader = `varying float vAway;\n${shader.fragmentShader}`
    }
    const at = shader.fragmentShader.lastIndexOf('}')
    shader.fragmentShader = `${COC_GLSL}\n${shader.fragmentShader.slice(0, at)}  gl_FragColor.a = outOfFocus(${shaped ? 'vViewPosition.z' : 'vAway'});\n}`
  }
  m.customProgramCacheKey = () => `${key}|lensa`
  return m
}

/** Transparent layers leave the defocus of what lies below them alone */
export function keepLens<T extends THREE.Material>(m: T, additive = false): T {
  m.transparent = true
  m.depthWrite = false
  m.premultipliedAlpha = true
  m.blending = THREE.CustomBlending
  m.blendEquation = THREE.AddEquation
  m.blendSrc = THREE.OneFactor
  m.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor
  m.blendSrcAlpha = THREE.ZeroFactor
  m.blendDstAlpha = THREE.OneFactor
  return m
}

/** `through(t, uv, px)`: the picture in `t` as a lens draws it; `px` is one pixel of the blur radius in uv */
export const LENS_GLSL = /* glsl */ `
  uniform vec3 uLens;
  vec3 through(sampler2D t, vec2 uv, vec2 px) {
    vec4 c = texture2D(t, uv);
    vec3 own = c.rgb * c.rgb;
    float R = uLens.z, here = c.a * 2.0 - 1.0, size = abs(here) * R;
    if (uLens.x <= 0.0) return c.rgb;
    vec3 sum = own; float n = 1.0;
    for (int i = 0; i < 26; i++) {
      float r = sqrt((float(i) + 0.6) / 26.0) * R, a = float(i) * 2.399963;
      vec4 s = texture2D(t, uv + vec2(cos(a), sin(a)) * r * px);
      float there = s.a * 2.0 - 1.0, spread = abs(there) * R;
      // Something behind may not bleed over what is sharp in front of it
      if (there > here) spread = min(spread, size * 2.0);
      sum += mix(sum / n, s.rgb * s.rgb, smoothstep(r - 0.6, r + 0.6, spread));
      n += 1.0;
    }
    return sqrt(sum / n);
  }`

/** A triangle that covers the screen, for passes over the finished picture */
export class ScreenPass {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  constructor(readonly material: THREE.ShaderMaterial) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    material.depthTest = false
    material.depthWrite = false
    material.toneMapped = false
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }

  /** Makes the program ahead of time, so that the first drawing does not have to wait for it */
  prepare(renderer: THREE.WebGLRenderer) {
    renderer.compile(this.scene, this.camera)
  }

  /** @param over keep what is already on the canvas and draw on top of it */
  draw(renderer: THREE.WebGLRenderer, over = false) {
    const { autoClear } = renderer
    renderer.autoClear = !over
    renderer.render(this.scene, this.camera)
    renderer.autoClear = autoClear
  }

  dispose() {
    this.material.dispose()
  }
}

export const SCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`
