import * as THREE from 'three'
import type { Window3D } from '../CircuitScene'
import { createClearGlass } from './clearGlass'
import { createScreenMaterial, createTitleBar } from './screenMaterial'
import type { TypingScreen } from './TypingScreen'

/**
 * A display in the room that leads somewhere else: the monitor on wide viewports, the phone on upright ones.
 * On the way in its glass clears in front of the circuit board, on the way out a window shows the place just left.
 * Position, size and tilt are read from the modelled glass.
 */
export class ScreenGate {
  readonly material: THREE.ShaderMaterial
  readonly center = new THREE.Vector3()
  readonly normal = new THREE.Vector3(0, 0, 1)
  /** Middle of the glass with x to the right, y up and z towards the viewer */
  readonly frame = new THREE.Matrix4()
  width = 1
  height = 1
  private mesh: THREE.Mesh | null = null
  private readonly glass: THREE.ShaderMaterial
  private readonly light = new THREE.PointLight('#ffffff', 0, 4.5, 1.7)
  private readonly bar = createTitleBar()

  constructor(readonly screen: TypingScreen) {
    this.material = createScreenMaterial(screen.texture, screen.look, this.bar.texture)
    this.glass = createClearGlass(screen.texture, screen.status)
  }

  /** `mesh` is the glass: one quad whose UVs start at the top left */
  attach(mesh: THREE.Mesh, scene: THREE.Scene) {
    this.mesh = mesh
    mesh.material = this.glass
    mesh.updateWorldMatrix(true, false)
    const pos = mesh.geometry.getAttribute('position')
    const uv = mesh.geometry.getAttribute('uv')
    const corner = (u: number, v: number) => {
      let best = 0
      let bestD = Infinity
      for (let i = 0; i < uv.count; i++) {
        const d = (uv.getX(i) - u) ** 2 + (uv.getY(i) - v) ** 2
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      return new THREE.Vector3().fromBufferAttribute(pos, best).applyMatrix4(mesh.matrixWorld)
    }
    const tl = corner(0, 0)
    const right = corner(1, 0).sub(tl)
    const down = corner(0, 1).sub(tl)
    this.width = right.length()
    this.height = down.length()
    this.center.copy(tl).addScaledVector(right, 0.5).addScaledVector(down, 0.5)
    right.normalize()
    const up = down.clone().negate().normalize()
    this.normal.crossVectors(right, up).normalize()

    this.material.uniforms.uAspect.value = this.glass.uniforms.uAspect.value = this.width / this.height
    this.glass.uniforms.uCorner.value = this.screen.look.corner
    this.frame.makeBasis(right, up, this.normal).setPosition(this.center)
    this.light.position.copy(this.center).addScaledVector(this.normal, this.height * 0.7)
    scene.add(this.light)
  }

  /** What the board has to know to be seen through this glass */
  window(fov: number, aspect: number, speed: number): Window3D {
    return { frame: this.frame, width: this.width, height: this.height, cover: this.coverDistance(fov, aspect), speed }
  }

  /** 0 switches the display off, 1 shows it at full brightness */
  setPower(power: number) {
    this.glass.uniforms.uPower.value = power
  }

  /**
   * @param clear 0..1 how far the glass has cleared
   * @param print 0..1 how much of the printed words is still on it
   */
  setClear(clear: number, print: number, inside: THREE.Texture | null, drawing: THREE.Vector2) {
    if (this.mesh) this.mesh.material = this.glass
    const u = this.glass.uniforms
    u.uClear.value = inside ? clear : 0
    u.uPrint.value = print
    u.tInside.value = inside
    u.uResolution.value.copy(drawing)
    this.light.color.set('#6f9dff')
    this.light.intensity = clear * 4 * this.width * this.height
  }

  /** Point on the axis through the middle of the glass */
  axis(distance: number, out = new THREE.Vector3()) {
    return out.copy(this.center).addScaledVector(this.normal, distance)
  }

  /** Camera distance at which the glass just covers the whole viewport */
  coverDistance(fov: number, aspect: number) {
    const k = 2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)
    return Math.min(this.height / k, this.width / (k * aspect)) * 0.985
  }

  /** The world drawn behind the glass, finished for the display, and the colour it spills on the desk */
  setWorld(texture: THREE.Texture | null, tint: THREE.ColorRepresentation, title: string) {
    this.bar.write(title)
    this.material.uniforms.tWorld.value = texture
    this.light.color.set(tint)
  }

  /**
   * @param open 0..1 how far the window into the world has opened
   * @param lock 0..1 world printed on the glass -> world seen through it, pixel for pixel
   * @param matrix 0..1 way through the cells of the panel
   */
  setPortal(open: number, lock: number, glass: number, matrix: number, drawing: THREE.Vector2) {
    if (this.mesh) this.mesh.material = this.material
    const u = this.material.uniforms
    u.uOpen.value = open
    u.uLock.value = lock
    u.uGlass.value = glass
    u.uMatrix.value = matrix
    u.uResolution.value.copy(drawing)
    // Crop the world to the glass, like object-fit: cover
    const aspect = drawing.x / Math.max(1, drawing.y)
    const own = this.width / this.height
    if (aspect > own) u.uFit.value.set(own / aspect, 1)
    else u.uFit.value.set(1, aspect / own)
    this.light.intensity = open * 11 * this.width * this.height * (1 - lock * 0.4)
  }
}
