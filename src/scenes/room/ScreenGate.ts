import * as THREE from 'three'
import { CodeStream } from './CodeStream'
import { createScreenMaterial, createTitleBar, type GateLook } from './screenMaterial'

/**
 * A display in the room that opens into another world: the monitor on wide viewports, the phone on upright ones.
 * Position, size and tilt are read from the modelled glass.
 */
export class ScreenGate {
  readonly material: THREE.ShaderMaterial
  readonly center = new THREE.Vector3()
  readonly normal = new THREE.Vector3(0, 0, 1)
  readonly stream: CodeStream
  width = 1
  height = 1
  private readonly light = new THREE.PointLight('#ffffff', 0, 4.5, 1.7)
  private readonly bar = createTitleBar()

  constructor(
    display: THREE.Texture,
    look: GateLook,
    letters: number,
  ) {
    this.material = createScreenMaterial(display, look, this.bar.texture)
    this.stream = new CodeStream(letters)
  }

  /** `mesh` is the glass: one quad whose UVs start at the top left */
  attach(mesh: THREE.Mesh, scene: THREE.Scene) {
    mesh.material = this.material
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

    this.material.uniforms.uAspect.value = this.width / this.height
    this.stream.mesh.matrixAutoUpdate = false
    this.stream.mesh.matrix.makeBasis(right, up, this.normal).setPosition(this.center)
    this.stream.fit(this.width, this.height)
    this.light.position.copy(this.center).addScaledVector(this.normal, this.height * 0.7)
    scene.add(this.stream.mesh, this.light)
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
