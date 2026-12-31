import * as THREE from 'three'
import { certificateImage, PROFILE } from '../../data/profile'
import { createCanvasTexture } from '../../islands/kit'
import { LOGO } from '../../ui/logoPaths'
import { gilded } from './gilding'
import { bindBakedRoomMaterial, pictureLights, roomSurface } from './roomMaterials'

const SANS = '"Plus Jakarta Sans", system-ui, sans-serif'

/** Same order as the polaroids in blender/skrip/galeri.py */
const PHOTOS = [
  { file: '/assets/gallery/jam-gadang.jpg', label: 'Jam Gadang' },
  { file: '/assets/gallery/kelok-9.png', label: 'Kelok 9' },
  { file: '/assets/gallery/air-terjun-baburai.jpg', label: 'Air Terjun Baburai' },
  { file: '/assets/gallery/simpang-siaga.jpg', label: 'Simpang Siaga' },
  { file: '/assets/gallery/gapura-boyolali.jpg', label: 'Gapura Boyolali' },
]

/** Width / height of each kind of print on the model */
const SHAPE = { certificate: 1800 / 1272, portrait: 0.335 / 0.435, photo: 0.212 / 0.205 }

/** A drawn picture for the UVs of the model, which count from the top */
function drawn(w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const tex = createCanvasTexture(w, h, paint)
  tex.flipY = false
  return tex
}

/** Puts a picture on a print, cropped to the print's shape instead of squeezed */
function hang(mat: THREE.MeshStandardMaterial, file: string, shape: number) {
  new THREE.TextureLoader().load(
    file,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      tex.flipY = false
      tex.anisotropy = 8
      const img = tex.image as { width: number; height: number }
      const a = img.width / img.height / shape
      if (a > 1) {
        tex.repeat.x = 1 / a
        tex.offset.x = (1 - 1 / a) / 2
      } else {
        tex.repeat.y = a
        tex.offset.y = (1 - a) / 2
      }
      mat.map = tex
    },
    undefined,
    () => undefined,
  )
}

/**
 * The wall with the certificate and the portrait in gilded frames, the polaroids, and three brass picture lights. Shapes and
 * light come from Blender (blender/skrip/galeri.py); this puts the pictures in and switches the lights.
 */
export class WallGallery {
  private readonly surfaces: { mat: THREE.MeshStandardMaterial; out: number; on: number }[] = []
  private readonly bulbs: THREE.MeshBasicMaterial[] = []
  private readonly halos: THREE.Sprite[] = []
  private readonly glow = drawn(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    g.addColorStop(0, 'rgba(255,255,255,0.8)')
    g.addColorStop(0.3, 'rgba(255,255,255,0.26)')
    g.addColorStop(0.65, 'rgba(255,255,255,0.05)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })

  /** Dresses one mesh of the room model; false when it is not part of this wall */
  take(part: string, matName: string, mesh: THREE.Mesh, scene: THREE.Scene): boolean {
    const bulb = /^nyala_galeri_(\d)$/.exec(part)
    if (bulb) {
      const i = Number(bulb[1]) - 1
      const mat = new THREE.MeshBasicMaterial({ color: '#000' })
      mesh.material = mat
      this.bulbs[i] = mat
      this.halos[i] = this.halo(mesh)
      scene.add(this.halos[i])
      return true
    }
    if (part.startsWith('cetak_')) {
      mesh.material = this.lit(this.picture(part.slice('cetak_'.length)))
      return true
    }
    if (matName === 'emas') {
      const mat = gilded()
      this.reflect(mat, 0.4, 1.5)
      mesh.material = mat
      return true
    }
    if (part.startsWith('galeri_')) {
      const mat = roomSurface(matName)
      if (matName === 'kuningan') {
        // Brass is all reflection, so it may not go dark where no light falls on it
        const lamp = part === 'galeri_lampu'
        mat.metalness = lamp ? 0.82 : 1
        this.reflect(mat, 0.3, lamp ? 3 : 1.3)
        mesh.material = bindBakedRoomMaterial(mat, { kind: 'vertex' }, undefined, 0.9)
      } else mesh.material = this.lit(mat)
      return true
    }
    return false
  }

  /** Lets a surface mirror this wall: `out` is how strongly with the lights off, `on` with the lights on */
  reflect(mat: THREE.MeshStandardMaterial, out: number, on: number) {
    this.surfaces.push({ mat, out, on })
  }

  /** What is seen from in front of this wall, taken with the lights on */
  setReflections(env: THREE.Texture) {
    for (const { mat } of this.surfaces) mat.envMap = env
  }

  /** Shows the bulbs and shines as bright as the lights are now */
  update() {
    const v = pictureLights.value
    for (let i = 0; i < 3; i++) {
      const on = v.getComponent(i)
      this.bulbs[i]?.color.setRGB(0.012 + 3.4 * on, 0.011 + 2.55 * on, 0.01 + 1.6 * on)
      if (this.halos[i]) {
        this.halos[i].material.opacity = 0.5 * on
        this.halos[i].visible = on > 0.01
      }
    }
    const lit = Math.max(v.x, v.y, v.z)
    for (const { mat, out, on } of this.surfaces) mat.envMapIntensity = out + (on - out) * lit
  }

  private lit(mat: THREE.MeshStandardMaterial) {
    this.reflect(mat, 0.12, 0.9)
    return bindBakedRoomMaterial(mat, { kind: 'vertex' })
  }

  private halo(bulb: THREE.Mesh) {
    const box = new THREE.Box3().setFromObject(bulb)
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.glow, color: '#ffc98a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    box.getCenter(sprite.position)
    sprite.position.y -= 0.02
    sprite.scale.set(box.max.x - box.min.x + 0.3, 0.26, 1)
    return sprite
  }

  private picture(name: string): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ name: `cetak_${name}`, roughness: 0.42 })
    const photo = /^foto_(\d)$/.exec(name)
    if (photo) {
      const p = PHOTOS[Number(photo[1]) - 1]
      mat.map = this.placeholderPhoto(p.label)
      hang(mat, p.file, SHAPE.photo)
    } else if (name === 'label') {
      mat.map = this.labels()
      mat.roughness = 0.75
    } else if (name === 'potret') {
      mat.map = this.monogram()
      hang(mat, PROFILE.identity.portrait, SHAPE.portrait)
    } else {
      mat.map = drawn(8, 8, (ctx, w, h) => {
        ctx.fillStyle = '#faf8f4'
        ctx.fillRect(0, 0, w, h)
      })
      hang(mat, certificateImage(PROFILE.certificates[0].sheets[0]), SHAPE.certificate)
    }
    return mat
  }

  /** The names under the photos, one below the other */
  private labels() {
    return drawn(512, 112 * PHOTOS.length, (ctx, w, h) => {
      const row = h / PHOTOS.length
      ctx.fillStyle = '#f4f1ea'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#24314d'
      ctx.font = `600 42px ${SANS}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      PHOTOS.forEach((p, i) => ctx.fillText(p.label, w / 2, row * (i + 0.5)))
    })
  }

  /** Shown for photos that are missing from public/assets/gallery */
  private placeholderPhoto(label: string) {
    return drawn(256, 248, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#7fa7dc')
      g.addColorStop(0.55, '#e7d5bd')
      g.addColorStop(1, '#6d8263')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const ridge = (y: number, amp: number, col: string, k: number) => {
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 4)
          ctx.lineTo(x, y + Math.sin(x * 0.021 * k + label.length) * amp + Math.sin(x * 0.07 * k) * amp * 0.35)
        ctx.lineTo(w, h)
        ctx.fill()
      }
      ridge(120, 26, '#7d92ad', 1)
      ridge(152, 20, '#54705f', 1.7)
      ridge(196, 13, '#2f4a35', 2.6)
    })
  }

  /** Shown until the portrait has loaded */
  private monogram() {
    return drawn(640, 832, (ctx, w, h) => {
      ctx.fillStyle = '#f2efe8'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#0c1a38'
      ctx.fillRect(46, 46, w - 92, h - 92)
      ctx.save()
      const k = 5
      ctx.translate((w - LOGO.size * k) / 2, 178)
      ctx.scale(k, k)
      ctx.beginPath()
      ctx.arc(32, 32, LOGO.ringRadius, 0, Math.PI * 2)
      ctx.fillStyle = LOGO.disc
      ctx.fill()
      ctx.lineWidth = LOGO.ringWidth
      ctx.strokeStyle = LOGO.ring
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.fill(new Path2D(LOGO.glyph))
      ctx.restore()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.font = `700 35px ${SANS}`
      ctx.fillText('Alhady Fakhri Algayansyah', w / 2, 606)
      ctx.fillStyle = '#8db8ff'
      ctx.font = `600 27px ${SANS}`
      ctx.fillText('Bekasi, Padang, Boyolali', w / 2, 656)
    })
  }
}
