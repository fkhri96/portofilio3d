import * as THREE from 'three'
import { DEFOCUS_GLSL, lens } from '../../world/Lens'
import { WALL } from './data'

/** Field of view and shape of the wide picture taken of the place outside */
const WIDE = { fov: 84, aspect: 2, size: 1024 }
/** What stands outside is about this much further away than the wall, metres */
const BEYOND = 40
/** Height at the wall below which the picture taken inside the case has no ground */
const EDGE = 0.8

const wide = () => {
  const target = new THREE.WebGLRenderTarget(WIDE.size, WIDE.size / WIDE.aspect, {
    colorSpace: THREE.SRGBColorSpace,
    internalFormat: 'RGBA8',
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  })
  // Finished like a picture for the canvas (tone curve, sRGB), so that it can be laid behind the slots as it is
  ;(target as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true
  return target
}

/**
 * What is seen through the slots of the case. From far away those are wide pictures of Boyolali, taken once; close to
 * the wall it is the place itself, drawn for the very same camera. In the evening it is the last light of the sky over
 * the lamps of a town.
 */
export class Outside {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private readonly eye = new THREE.PerspectiveCamera(WIDE.fov, WIDE.aspect, 0.5, 9000)
  /** Taken in the case, where the place itself takes over: nothing outside moves then */
  private readonly inCase = wide()
  /** Taken at the wall, for whoever looks down through the slots from further up */
  private readonly atWall = wide()
  private taken = false
  private readonly uniforms = {
    tWide: { value: this.inCase.texture },
    tWall: { value: this.atWall.texture },
    uWide: { value: new THREE.Matrix4() },
    /** 0 while no picture has been taken yet */
    uTaken: { value: 0 },
    /** Slope of the lowest view that still has ground in the picture taken in the case */
    uLowest: { value: -1 },
    tLive: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    /** 0 the wide picture, 1 the place itself */
    uLive: { value: 0 },
    /** 0 afternoon, 1 blue hour */
    uDusk: { value: 0 },
    /** 1 leaves it sharp whatever the lens does, for the moment the place itself takes over */
    uSharp: { value: 0 },
    /** So many times too bright for the eye, 1 when it has got used to it */
    uGlare: { value: 1 },
    uLens: lens.uLens,
  }

  constructor() {
    const { x, foot, row, rows, outer } = WALL
    const [low, high] = [foot - 4, foot + row * rows - 6]
    const g = new THREE.PlaneGeometry(426, high - low)
    g.translate(x, (low + high) / 2, outer + 0.05)
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        toneMapped: false,
        vertexShader: /* glsl */ `
          varying vec3 vAt; varying float vAway;
          void main() {
            vAt = position;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vAway = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tWide, tWall, tLive; uniform mat4 uWide; uniform vec2 uResolution; uniform float uTaken, uLowest, uLive, uDusk, uSharp, uGlare;
          varying vec3 vAt; varying float vAway;
          ${DEFOCUS_GLSL}
          /** Blue hour: the last light of the sky, and far below it the lamps of a town, every one a small disc */
          vec3 dusk(vec3 dir) {
            float up = asin(clamp(dir.y, -1.0, 1.0));
            vec3 sky = mix(vec3(0.74, 0.70, 0.80), vec3(0.22, 0.37, 0.76), smoothstep(-0.02, 0.36, up));
            vec3 land = mix(vec3(0.07, 0.09, 0.16), vec3(0.20, 0.23, 0.36), smoothstep(-0.34, -0.01, up));
            vec2 at = vec2(atan(dir.x, -dir.z), up) * vec2(24.0, 27.0), id = floor(at);
            vec4 dice = fract(sin(vec4(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(113.5, 271.9)), dot(id, vec2(246.1, 124.6)))) * 43758.5453);
            float wide = mix(0.09, 0.24, dice.z);
            float lamp = 1.0 - smoothstep(wide * 0.8, wide, length(fract(at) - 0.5 - (dice.xy - 0.5) * (0.98 - 2.0 * wide)));
            lamp *= step(dice.w, 0.62 * smoothstep(-0.36, -0.05, up)) * step(up, -0.012);
            land += lamp * mix(vec3(1.0, 0.60, 0.24), vec3(0.9, 0.86, 0.78), step(0.72, dice.y)) * mix(0.35, 0.9, dice.x);
            return mix(land, sky, smoothstep(-0.014, 0.006, up));
          }
          void main() {
            vec3 dir = normalize(vAt - cameraPosition);
            vec3 col = vec3(1.0, 0.93, 0.80);
            if (uDusk < 1.0 && uTaken > 0.0) {
              vec4 q = uWide * vec4(dir, 0.0);
              vec2 at = clamp(q.xy / max(q.w, 0.05) * 0.5 + 0.5, 0.002, 0.998);
              // The road runs on from one picture into the other, both were taken at the same height above it
              float low = dir.y / max(abs(dir.z), 0.05) - uLowest;
              col = mix(texture2D(tWall, at).rgb, texture2D(tWide, at).rgb, smoothstep(0.0, 0.06, low));
            }
            if (uLive > 0.0) col = mix(col, texture2D(tLive, gl_FragCoord.xy / uResolution).rgb, uLive);
            if (uDusk > 0.0) col = mix(col, dusk(dir), uDusk);
            // More light, and the highlights run into white like on film
            vec3 bright = col * col * uGlare;
            col = sqrt(bright / (1.0 + bright - col * col));
            gl_FragColor = vec4(col, mix(outOfFocus(vAway + ${BEYOND.toFixed(1)}), 0.5, uSharp));
          }`,
      }),
    )
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 2
  }

  get empty(): boolean {
    return !this.taken
  }

  /**
   * Takes the two wide pictures, both with a view straight at the wall.
   * @param from place in the case where the first one is taken; the second one is taken right in front of it at the wall
   * @param paint draws the place for the given camera into the current render target, up to a wall if there is one
   */
  take(renderer: THREE.WebGLRenderer, from: THREE.Vector3, paint: (eye: THREE.PerspectiveCamera, wall?: number) => void) {
    const { eye, uniforms } = this
    for (const target of [this.inCase, this.atWall]) {
      const inCase = target === this.inCase
      eye.position.set(from.x, from.y, inCase ? from.z : WALL.outer)
      eye.lookAt(from.x, from.y + 2, eye.position.z - 125)
      eye.updateMatrixWorld()
      renderer.setRenderTarget(target)
      paint(eye, inCase ? WALL.outer : undefined)
    }
    renderer.setRenderTarget(null)
    uniforms.uWide.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    uniforms.uLowest.value = (EDGE - from.y) / (from.z - WALL.outer)
    uniforms.uTaken.value = 1
    this.taken = true
  }

  /** @param place picture of the place, drawn for the camera that looks at the wall now */
  show(place: THREE.Texture | null, live: number, size: THREE.Vector2, dusk: number) {
    const u = this.uniforms
    u.tLive.value = place
    u.uLive.value = place ? live : 0
    u.uResolution.value.copy(size)
    u.uDusk.value = dusk
  }

  glare(times: number) {
    this.uniforms.uGlare.value = times
  }

  sharpen(share: number) {
    this.uniforms.uSharp.value = share
  }

  dispose() {
    this.inCase.dispose()
    this.atWall.dispose()
  }
}
