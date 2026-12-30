import * as THREE from 'three'

const { clamp, euclideanModulo, lerp } = THREE.MathUtils

export const shortWay = (angle: number) => euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI

/** A place round a point: radians from the south (+Z) towards the east, radians up, metres away */
export interface Orbit {
  at: THREE.Vector3
  side: number
  lift: number
  away: number
}

const before = new THREE.Quaternion()
const turn = new THREE.Quaternion()
const look = new THREE.Matrix4()

/**
 * Takes a camera `e` of the way from where it stands to a place round a point, looking at that point in the end. Both ends
 * are angles round the point, so that the way leads round it and not through it. It rises before it goes round, over what
 * stands between, and comes down last on the way back.
 * @param arm receives the way from the point to the camera
 * @param gaze how much of its look is at the point already, when that is not as far as the way
 */
export function swing(camera: THREE.PerspectiveCamera, to: Orbit, e: number, arm: THREE.Vector3, gaze = e) {
  arm.subVectors(camera.position, to.at)
  const away = arm.length()
  const lift = Math.asin(clamp(arm.y / away, -1, 1))
  const side = to.side + shortWay(Math.atan2(arm.x, arm.z) - to.side)
  const up = 1 - (1 - e) ** 3
  const over = Math.min(0.3, Math.abs(to.side - side) * 0.16) * Math.sin(Math.PI * Math.sqrt(e))
  const s = lerp(side, to.side, e * e)
  const l = lerp(lift, to.lift, up) + over
  arm.set(Math.cos(l) * Math.sin(s), Math.sin(l), Math.cos(l) * Math.cos(s)).multiplyScalar(Math.exp(lerp(Math.log(away), Math.log(to.away), lerp(up, e, 0.5))))
  before.copy(camera.quaternion)
  camera.position.copy(arm).add(to.at)
  camera.quaternion.copy(before.slerp(turn.setFromRotationMatrix(look.lookAt(camera.position, to.at, THREE.Object3D.DEFAULT_UP)), gaze))
}
