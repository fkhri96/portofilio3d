import * as THREE from 'three'

/** How far the visitor may turn away from where the journey looks, in degrees; 180 to a side goes all the way round */
export interface LookPlace {
  left: number
  right: number
  up: number
  down: number
}

const { clamp, degToRad, euclideanModulo } = THREE.MathUtils
const UP = THREE.Object3D.DEFAULT_UP
/** Steepest view up or down, short of where left and right would change places */
const STEEP = 1.45
/** The view turns a little faster than what lies under the pointer, so that half a turn does not take four drags */
const EAGER = 1.5

/** Angles by which the visitor has dragged the view, in radians: `now` follows `goal` */
const goal = { side: 0, tilt: 0 }
const now = { side: 0, tilt: 0 }
/** Radians per second by which it runs on after a drag */
const run = { side: 0, tilt: 0 }
let held = false
let free = 0
/** Radians per pixel in the place shown last */
let pace = 0.001

const turn = new THREE.Quaternion()
const tilt = new THREE.Quaternion()
const axis = new THREE.Vector3()

const reset = () => {
  goal.side = goal.tilt = now.side = now.tilt = run.side = run.tilt = 0
}

/** Lets the visitor look about by dragging, in every place of the journey. Scrolling leads the view back to its path. */
export const lookAround = {
  get held() {
    return held
  },
  /** 0 where the journey needs the camera for itself, 1 where it may be turned */
  get free() {
    return free
  },
  /** How far the view is off the path, radians */
  get away() {
    return Math.hypot(now.side, now.tilt) * free
  },

  grab() {
    held = true
    run.side = run.tilt = 0
  },

  /** @param dx pixels the pointer has moved since the last call, `dt` seconds ago */
  drag(dx: number, dy: number, dt: number) {
    goal.side += dx * pace
    goal.tilt += dy * pace
    const share = 1 - Math.exp(-dt * 18)
    run.side += ((dx * pace) / Math.max(dt, 1e-3) - run.side) * share
    run.tilt += ((dy * pace) / Math.max(dt, 1e-3) - run.tilt) * share
  },

  /** @param throwing false when the pointer had come to rest before it let go */
  release(throwing: boolean) {
    held = false
    if (!throwing) run.side = run.tilt = 0
  },

  /** One step for the arrow keys, degrees */
  nudge(side: number, lift: number) {
    goal.side += degToRad(side)
    goal.tilt += degToRad(lift)
  },

  /** Back to where the journey looks */
  recentre() {
    goal.side = euclideanModulo(goal.side + Math.PI, Math.PI * 2) - Math.PI
    now.side = euclideanModulo(now.side + Math.PI, Math.PI * 2) - Math.PI
    goal.side = goal.tilt = run.side = run.tilt = 0
  },

  /**
   * Once per picture, before the place is drawn.
   * @param scrolled hundredths of a screen height since the last picture
   * @param may see `free`
   */
  update(dt: number, scrolled: number, may: number) {
    free = may
    if (free <= 0) reset()
    if (!held) {
      goal.side += run.side * dt
      goal.tilt += run.tilt * dt
      const rest = Math.exp(-dt * 3.4)
      run.side *= rest
      run.tilt *= rest
      if (scrolled > 0) {
        // After more than half a turn the short way home leads on round
        const whole = euclideanModulo(goal.side + Math.PI, Math.PI * 2) - Math.PI
        now.side += whole - goal.side
        goal.side = whole
        const back = Math.exp(-scrolled / 11)
        goal.side *= back
        goal.tilt *= back
      }
    }
    const follow = 1 - Math.exp(-dt * (held ? 26 : 11))
    now.side += (goal.side - now.side) * follow
    now.tilt += (goal.tilt - now.tilt) * follow
  },

  /** For places that turn something else than their camera: the angles as they are now, one pixel being worth `perPixel` */
  angles(perPixel: number, place: LookPlace) {
    pace = perPixel
    if (place.left < 180) goal.side = Math.min(goal.side, degToRad(place.left))
    if (place.right < 180) goal.side = Math.max(goal.side, -degToRad(place.right))
    goal.tilt = clamp(goal.tilt, -degToRad(place.down), degToRad(place.up))
    return { side: now.side * free, tilt: now.tilt * free }
  },

  /** Turns the head of a camera that already looks where the journey wants it to */
  apply(camera: THREE.PerspectiveCamera, place: LookPlace) {
    const angle = this.angles((degToRad(camera.fov) / window.innerHeight) * EAGER, place)
    camera.getWorldDirection(axis)
    const height = Math.asin(clamp(axis.y, -1, 1))
    goal.tilt = clamp(goal.tilt, -STEEP - height, STEEP - height)
    if (!angle.side && !angle.tilt) return
    turn.setFromAxisAngle(UP, angle.side)
    tilt.setFromAxisAngle(axis.setFromMatrixColumn(camera.matrixWorld, 0).normalize(), angle.tilt)
    camera.quaternion.premultiply(tilt).premultiply(turn)
    camera.updateMatrixWorld()
  },
}
