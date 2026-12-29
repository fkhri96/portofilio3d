import * as THREE from 'three'
import type { Window3D } from '../CircuitScene'
import { createClearGlass } from './clearGlass'
import type { TypingScreen } from './TypingScreen'

/**
 * A display in the room that leads into the computer and out of it again: the monitor on wide viewports, the phone on
 * upright ones. Its glass clears in front of the circuit board. Position, size and tilt are read from the modelled glass.
 */
export class ScreenGate {
  readonly center = new THREE.Vector3()
  readonly normal = new THREE.Vector3(0, 0, 1)
  /** Middle of the glass with x to the right, y up and z towards the viewer */
  readonly frame = new THREE.Matrix4()
  width = 1
  height = 1
  private readonly glass: THREE.ShaderMaterial
  private readonly light = new THREE.PointLight('#ffffff', 0, 4.5, 1.7)

  constructor(readonly screen: TypingScreen) {
    this.glass = createClearGlass(screen.texture, screen.status)
  }

  /** `mesh` is the glass: one quad whose UVs start at the top left */
  attach(mesh: THREE.Mesh, scene: THREE.Scene) {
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

    this.glass.uniforms.uAspect.value = this.width / this.height
    this.glass.uniforms.uCorner.value = this.screen.corner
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
}
