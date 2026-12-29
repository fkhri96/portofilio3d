import * as THREE from 'three'
import { createCanvasTexture } from '../../islands/kit'
import { keepLens } from '../../world/Lens'

/** The button cell that keeps the clock of the computer going: middle and height of its steel top, radius of the flat part */
export const BATTERY = { x: -46, z: 176, top: 8.4, radius: 24 }

/** What is stamped into its steel, as every such cell carries it: pole, type and voltage */
export function createStamp(): THREE.Mesh {
  const S = 1024
  const sans = '"Plus Jakarta Sans", Arial, sans-serif'
  const write = (x: CanvasRenderingContext2D) => {
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillRect(S / 2 - 66, 196, 132, 26)
    x.fillRect(S / 2 - 13, 143, 26, 132)
    x.font = `700 158px ${sans}`
    x.fillText('CR2032', S / 2, 430)
    x.font = `600 104px ${sans}`
    x.fillText('3V', S / 2, 580)
    x.font = `800 124px ${sans}`
    x.fillText('AEL', S / 2, 734)
    // Along the lower rim, readable from the middle
    const words = 'MADE IN BOYOLALI'
    x.font = `600 40px ${sans}`
    const step = 0.082
    ;[...words].forEach((ch, i) => {
      const a = (i - (words.length - 1) / 2) * step
      x.save()
      x.translate(S / 2, S / 2)
      x.rotate(-a)
      x.fillText(ch, 0, 438)
      x.restore()
    })
  }
  const map = createCanvasTexture(S, S, (ctx, w, h) => {
    const layer = (color: string, dx: number, dy: number, hollow: boolean) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const x = c.getContext('2d')!
      x.fillStyle = color
      x.save()
      x.translate(dx, dy)
      write(x)
      x.restore()
      if (hollow) {
        x.globalCompositeOperation = 'destination-out'
        write(x)
      }
      ctx.drawImage(c, 0, 0)
    }
    ctx.clearRect(0, 0, w, h)
    layer('rgba(6, 12, 24, 0.30)', 0, 0, false)
    // The light comes from the upper left: the near walls of the letters lie in shadow, the far ones catch it
    layer('rgba(196, 216, 242, 0.62)', 3.4, 3.4, true)
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const x = c.getContext('2d')!
    x.fillStyle = 'rgba(3, 7, 15, 0.72)'
    write(x)
    x.globalCompositeOperation = 'destination-out'
    x.translate(4, 4)
    write(x)
    ctx.drawImage(c, 0, 0)
  })
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(BATTERY.radius, 48),
    keepLens(new THREE.MeshBasicMaterial({ map, fog: false })),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(BATTERY.x, BATTERY.top + 0.04, BATTERY.z)
  mesh.renderOrder = 2
  return mesh
}
