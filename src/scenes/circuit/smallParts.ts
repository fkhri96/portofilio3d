import * as THREE from 'three'
import type { BoardData } from './data'

const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
/** Metres of the board that are drawn or left out together */
const STRIP = 84

/** Resistors, capacitors and the legs of the chips: a handful of shapes, each drawn hundreds of times with its own light */
export function placeSmallParts(shapes: Map<string, THREE.BufferGeometry>, data: BoardData, surface: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const place = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (const [kind, rows] of Object.entries(data.benda)) {
    const shape = shapes.get(kind)
    if (!shape) continue
    const light = bytes(data.terang[kind])
    const strips = new Map<number, number[]>()
    rows.forEach((row, i) => {
      const strip = Math.floor(row[1] / STRIP)
      strips.set(strip, [...(strips.get(strip) ?? []), i])
    })
    for (const members of strips.values()) {
      const n = members.length
      const g = shape.clone()
      const top = new Uint8Array(n * 4)
      const side = new Uint8Array(n * 4)
      const rest = new Uint8Array(n * 4)
      const mesh = new THREE.InstancedMesh(g, surface, n)
      members.forEach((m, i) => {
        const [x, y, z, angle, sx, sy, sz, shade] = rows[m]
        place.compose(new THREE.Vector3(x, z, -y), turn.setFromAxisAngle(up, angle), new THREE.Vector3(sx, sz, sy))
        mesh.setMatrixAt(i, place)
        const at = m * 10
        // top, east | west, north | south, shade
        top.set(light.subarray(at, at + 4), i * 4)
        side.set(light.subarray(at + 4, at + 8), i * 4)
        rest.set(light.subarray(at + 8, at + 10), i * 4)
        rest[i * 4 + 2] = Math.round(shade * 255)
      })
      g.setAttribute('aTop', new THREE.InstancedBufferAttribute(top, 4, true))
      g.setAttribute('aSide', new THREE.InstancedBufferAttribute(side, 4, true))
      g.setAttribute('aRest', new THREE.InstancedBufferAttribute(rest, 4, true))
      mesh.computeBoundingSphere()
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
  }
  return group
}
