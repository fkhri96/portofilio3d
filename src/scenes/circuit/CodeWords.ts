import * as THREE from 'three'

/** A printed word on a display, in shares of its picture: left, top, width, height */
export type PrintedWord = readonly [number, number, number, number]

const MOST = 420

/**
 * The words of the editor as pieces of their own. They start exactly where the display shows them, part in depth along
 * the line of sight, and leave a way open in the middle for the camera to fly through.
 */
export class CodeWords {
  readonly scene = new THREE.Scene()
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private readonly area = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
  private readonly uniforms = {
    tDisplay: { value: null as THREE.Texture | null },
    uGlass: { value: new THREE.Matrix4() },
    uSize: { value: new THREE.Vector2(1, 1) },
    uEye: { value: new THREE.Vector3() },
    uSpread: { value: 0 },
    uFly: { value: 0 },
    uOpacity: { value: 0 },
    uTime: { value: 0 },
  }

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1)
    this.geometry.index = quad.index
    this.geometry.setAttribute('position', quad.getAttribute('position'))
    this.geometry.setAttribute('aArea', this.area)
    const seed = new Float32Array(MOST * 4)
    let r = 23
    for (let i = 0; i < seed.length; i++) seed[i] = (r = (r * 16807) % 2147483647) / 2147483647
    this.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    this.geometry.instanceCount = 0

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aArea, aSeed;
        uniform mat4 uGlass; uniform vec2 uSize; uniform vec3 uEye; uniform float uSpread, uFly, uTime;
        varying vec2 vUv; varying float vA;
        void main() {
          vec2 half_ = aArea.zw * 0.5, mid = aArea.xy + half_;
          vUv = mid + position.xy * vec2(1.0, -1.0) * aArea.zw;
          vec3 right = uGlass[0].xyz, up = uGlass[1].xyz, out_ = uGlass[2].xyz, centre = uGlass[3].xyz;
          vec3 word = centre + right * (mid.x - 0.5) * uSize.x + up * (0.5 - mid.y) * uSize.y;
          // Further away and larger by the same measure: from where the camera meets the glass nothing seems to move
          float away = 1.0 + (0.04 + 1.25 * aSeed.x * aSeed.x) * uSpread;
          vec3 rel = (word - uEye) * away;
          vec2 q = position.xy * aArea.zw * uSize * away;
          // In flight every word drifts and turns its own way, and those in the middle make room
          float loose = uFly * uFly * (3.0 - 2.0 * uFly) * (0.35 + 0.65 * aSeed.y);
          vec2 side = vec2(dot(rel, right), dot(rel, up));
          float off = length(side);
          vec2 dir = off > 1e-3 ? side / off : vec2(1.0, 0.0);
          rel += (right * dir.x + up * dir.y) * loose * (4.0 + 13.0 * exp(-off * 0.16));
          rel += up * sin(uTime * 0.5 + aSeed.z * 6.28) * 0.5 * loose;
          float turn = (aSeed.z - 0.5) * 1.5 * loose, lean = (aSeed.w - 0.5) * 2.2 * loose;
          vec3 across = right * cos(lean) + out_ * sin(lean);
          vec3 p = uEye + rel + across * (q.x * cos(turn) - q.y * sin(turn)) + up * (q.x * sin(turn) + q.y * cos(turn));
          vec4 seen = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          vA = smoothstep(1.5, 9.0, -(viewMatrix * vec4(uEye + rel, 1.0)).z);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDisplay; uniform float uOpacity, uFly;
        varying vec2 vUv; varying float vA;
        void main() {
          // Pictures drawn on a canvas count from the bottom
          vec3 c = texture2D(tDisplay, vec2(vUv.x, 1.0 - vUv.y)).rgb;
          float ink = smoothstep(0.10, 0.27, max(c.r, max(c.g, c.b)));
          float a = ink * uOpacity * vA;
          if (a < 0.004) discard;
          gl_FragColor = vec4(c * (0.92 + 0.5 * uFly), a);
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new THREE.Mesh(this.geometry, material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }

  /** Takes over the words of a display and where they hang in the world of the board */
  take(display: THREE.Texture, words: readonly PrintedWord[], glass: THREE.Matrix4, width: number, height: number, eye: THREE.Vector3) {
    const n = Math.min(MOST, words.length)
    for (let i = 0; i < n; i++) this.area.setXYZW(i, ...words[i])
    this.area.needsUpdate = true
    this.geometry.instanceCount = n
    const u = this.uniforms
    u.tDisplay.value = display
    u.uGlass.value.copy(glass)
    u.uSize.value.set(width, height)
    u.uEye.value.copy(eye)
  }

  get shown() {
    return this.uniforms.uOpacity.value > 0.002 && this.geometry.instanceCount > 0
  }

  /**
   * @param spread 0..1 from the plane of the glass into depth
   * @param fly 0..1 from standing still to drifting past the camera
   */
  update(opacity: number, spread: number, fly: number, time: number) {
    const u = this.uniforms
    u.uOpacity.value = opacity
    u.uSpread.value = spread
    u.uFly.value = fly
    u.uTime.value = time
  }
}
