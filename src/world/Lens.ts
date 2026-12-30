import * as THREE from 'three'

/**
 * Depth of field for the world inside the computer, seen through a macro lens. Its materials write how far out of focus
 * they are into the alpha channel (0.5 sharp, above it behind the focus, below it in front); LensPass then spreads every
 * point over its disc.
 */
export const lens = {
  /** Blur in pixels per 1/m of defocus, 1 / focus distance, largest blur in pixels */
  uLens: { value: new THREE.Vector3(0, 1 / 60, 20) },
}

export const DEFOCUS_GLSL = /* glsl */ `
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
    shader.fragmentShader = `${DEFOCUS_GLSL}\n${shader.fragmentShader.slice(0, at)}  gl_FragColor.a = outOfFocus(${shaped ? 'vViewPosition.z' : 'vAway'});\n}`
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

/** Limits everything drawn into a target to a part of it, null lifts that; `scale` turns the numbers of the part into its pixels */
export function cropTarget(target: THREE.WebGLRenderTarget, part: THREE.Vector4 | null, scale = 1) {
  target.scissorTest = part !== null
  if (!part) return
  const [x, y] = [Math.floor(part.x * scale), Math.floor(part.y * scale)]
  target.scissor.set(x, y, Math.ceil((part.x + part.z) * scale) - x, Math.ceil((part.y + part.w) * scale) - y)
}

export const SCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`

/**
 * Turns the raw picture into what a lens makes of it. The discs are gathered at half size, where wide ones are cheap,
 * and laid under the sharp picture; what is close to the lens also spreads over what lies sharp behind it.
 */
export class LensPass {
  /** Bend of thick glass at the rim while the camera goes through it */
  readonly warp = { value: 0 }
  /** Darker corners, grain and the veil that bright openings throw over the glass; 0 where another picture has to follow without a seam */
  readonly film = { value: 0 }
  private readonly half = LensPass.target(true)
  private readonly soft = LensPass.target(false)
  private readonly px = { value: new THREE.Vector2() }
  private readonly time = { value: 0 }
  private readonly shrink: ScreenPass
  private readonly gather: ScreenPass
  private readonly finish: ScreenPass

  constructor(raw: THREE.Texture) {
    const tRaw = { value: raw }
    const pass = (uniforms: THREE.ShaderMaterialParameters['uniforms'], fragmentShader: string) =>
      new ScreenPass(new THREE.ShaderMaterial({ uniforms: { uPx: this.px, uLens: lens.uLens, ...uniforms }, vertexShader: SCREEN_VERTEX, fragmentShader }))

    this.shrink = pass(
      { tRaw },
      /* glsl */ `
      uniform sampler2D tRaw; uniform vec2 uPx; varying vec2 vUv;
      void main() {
        vec4 sum = vec4(0.0); float near = 1.0, far = 0.0;
        for (int i = 0; i < 4; i++) {
          vec4 c = texture2D(tRaw, vUv + (vec2(i & 1, i >> 1) - 0.5) * uPx);
          // What is sharp gives little of its colour to the discs around it
          float d = c.a * 2.0 - 1.0, w = abs(d) + 0.02;
          sum += vec4(c.rgb * c.rgb, 1.0) * w;
          near = min(near, d); far = max(far, d);
        }
        gl_FragColor = vec4(sqrt(sum.rgb / sum.a), 0.5 + 0.5 * (-near > far ? near : far));
      }`,
    )
    this.gather = pass(
      { tHalf: { value: this.half.texture } },
      /* glsl */ `
      uniform sampler2D tHalf; uniform vec2 uPx; uniform vec3 uLens; varying vec2 vUv;
      const float N = 44.0;
      void main() {
        // Largest disc in pixels of the small picture
        float R = uLens.z * 0.5;
        vec4 c = texture2D(tHalf, vUv);
        float here = c.a * 2.0 - 1.0, own = abs(here) * R;
        vec3 mid = c.rgb * c.rgb;
        float w0 = 1.0 + 5.0 * pow(max(mid.r, max(mid.g, mid.b)), 3.0);
        vec4 behind = vec4(mid, 1.0) * w0, front = vec4(0.0);
        float over = 0.0, level = log2(max(1.0, R * 0.22));
        for (float i = 0.0; i < N; i++) {
          float r = sqrt((i + 0.5) / N) * R, a = i * 2.399963;
          vec4 s = textureLod(tHalf, vUv + vec2(cos(a), sin(a)) * r * uPx * 2.0, level);
          float there = s.a * 2.0 - 1.0, wide = abs(there) * R;
          vec3 col = s.rgb * s.rgb;
          // Bright points keep their strength when they grow into discs
          float w = 1.0 + 5.0 * pow(max(col.r, max(col.g, col.b)), 3.0);
          float reach = there > here ? min(wide, own * 1.4) : wide;
          behind += vec4(col, 1.0) * w * smoothstep(r - 1.2, r + 1.2, reach) * step(-0.02, there - min(here, 0.0));
          float hit = smoothstep(r - 1.2, r + 1.2, wide) * smoothstep(-0.03, -0.09, there);
          front += vec4(col, 1.0) * w * hit;
          over += hit * min(R * R / max(wide * wide, 1.0), N * 0.5) / N;
        }
        over = clamp(over * 1.15, 0.0, 1.0);
        vec3 back = behind.rgb / behind.a;
        gl_FragColor = vec4(sqrt(mix(back, front.a > 0.0 ? front.rgb / front.a : back, over)), over);
      }`,
    )
    this.finish = pass(
      { tRaw, tSoft: { value: this.soft.texture }, tHalf: { value: this.half.texture }, uWarp: this.warp, uFilm: this.film, uTime: this.time },
      /* glsl */ `
      uniform sampler2D tRaw, tSoft, tHalf; uniform vec2 uPx; uniform vec3 uLens; uniform float uWarp, uFilm, uTime; varying vec2 vUv;
      float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec2 p = vUv - 0.5;
        vec2 uv = 0.5 + p * (1.0 - uWarp * 0.22 * dot(p, p));
        vec4 c = texture2D(tRaw, uv);
        vec3 col = c.rgb;
        if (uLens.x > 0.0) {
          vec4 s = (texture2D(tSoft, uv + uPx * vec2(1.0, 0.6)) + texture2D(tSoft, uv + uPx * vec2(-0.6, 1.0))
            + texture2D(tSoft, uv + uPx * vec2(-1.0, -0.6)) + texture2D(tSoft, uv + uPx * vec2(0.6, -1.0))) * 0.25;
          float blur = abs(c.a * 2.0 - 1.0) * uLens.z;
          float share = max(smoothstep(0.5, 2.0, blur), s.a);
          col = sqrt(mix(col * col, s.rgb * s.rgb, share));
        }
        // Glass splits colours a little where it bends them most
        if (uWarp > 0.0) {
          float split = uWarp * dot(p, p) * 0.010;
          col.r = mix(col.r, texture2D(tSoft, uv + p * split).r, 0.5 * uWarp);
          col.b = mix(col.b, texture2D(tSoft, uv - p * split).b, 0.5 * uWarp);
        }
        // Light from the brightest places is scattered in the lens and lies like haze around them
        if (uFilm > 0.0) {
          vec3 haze = vec3(0.0);
          for (float i = 3.0; i < 7.0; i++) { vec3 h = textureLod(tHalf, uv, i).rgb; h *= h; haze += h * h; }
          col = sqrt(col * col + haze * 0.045 * uFilm * (1.0 - col * col));
        }
        float grey = dot(col, vec3(0.3, 0.5, 0.2));
        col *= 1.0 - uFilm * 0.55 * smoothstep(0.12, 0.62, dot(p, p) * 1.25);
        col += (noise(gl_FragCoord.xy + 5.588238 * floor(uTime * 24.0)) - 0.5) * uFilm * 0.030 * (1.0 - 0.6 * grey);
        // Breaks up the steps an 8-bit screen shows in the dark
        col += (noise(gl_FragCoord.xy) - 0.5) / 170.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
    )
  }

  private static target(mips: boolean) {
    const t = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter })
    // The picture is finished already; three.js must not convert it again
    t.texture.colorSpace = THREE.NoColorSpace
    return t
  }

  resize(width: number, height: number) {
    this.px.value.set(1 / width, 1 / height)
    for (const t of [this.half, this.soft]) t.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
  }

  /** Works on a part of the picture only, given in its pixels from the bottom left; null for all of it */
  crop(part: THREE.Vector4 | null) {
    for (const t of [this.half, this.soft]) cropTarget(t, part, 0.5)
  }

  prepare(renderer: THREE.WebGLRenderer) {
    for (const p of [this.shrink, this.gather, this.finish]) p.prepare(renderer)
  }

  draw(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget | null, time: number) {
    this.time.value = time
    if (lens.uLens.value.x > 0 || this.warp.value > 0) {
      renderer.setRenderTarget(this.half)
      this.shrink.draw(renderer)
      renderer.setRenderTarget(this.soft)
      this.gather.draw(renderer)
    }
    renderer.setRenderTarget(out)
    this.finish.draw(renderer)
  }

  dispose() {
    for (const p of [this.shrink, this.gather, this.finish]) p.dispose()
    this.half.dispose()
    this.soft.dispose()
  }
}
