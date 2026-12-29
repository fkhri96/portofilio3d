import * as THREE from 'three'
import { certificateImage, PROFILE } from '../../data/profile'
import { createCanvasTexture } from '../../islands/kit'
import { photoTexture } from '../../world/PhotoAssets'
import { ROOM_BOUNDS } from './layout'
import { bakeRange } from './roomMaterials'
import { LOGO } from '../../ui/logoPaths'

/** Left/right position of the photo wall; clear of the opening and ending copy */
export const GALLERY_X = -1.35

const SANS = '"Plus Jakarta Sans", system-ui, sans-serif'

const PHOTOS = [
  { file: '/assets/gallery/jam-gadang.jpg', label: 'Jam Gadang', x: -1.16, y: 1.76, rot: 0.035 },
  { file: '/assets/gallery/kelok-9.png', label: 'Kelok 9', x: -0.88, y: 1.78, rot: -0.025 },
  { file: '/assets/gallery/air-terjun-baburai.jpg', label: 'Air Terjun Baburai', x: -0.6, y: 1.75, rot: 0.03 },
  { file: '/assets/gallery/simpang-siaga.jpg', label: 'Simpang Siaga', x: -1.03, y: 1.4, rot: -0.03 },
  { file: '/assets/gallery/gapura-boyolali.jpg', label: 'Gapura Boyolali', x: -0.73, y: 1.38, rot: 0.025 },
]

/** Soft contact shadow so frames and prints sit on the wall instead of floating over the baked light */
function shadowPlane(w: number, h: number, tex: THREE.Texture, strength: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.5, h * 1.5),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: strength, depthWrite: false, color: '#000' }),
  )
  m.position.set(-w * 0.05, -h * 0.05, -0.002)
  return m
}

/** Four bevelled mouldings with mitred corners */
function frameGeometry(w: number, h: number, bar: number, depth: number) {
  const outer = new THREE.Shape()
  outer.moveTo(-w / 2, -h / 2)
  outer.lineTo(w / 2, -h / 2)
  outer.lineTo(w / 2, h / 2)
  outer.lineTo(-w / 2, h / 2)
  outer.closePath()
  const hole = new THREE.Path()
  hole.moveTo(-w / 2 + bar, -h / 2 + bar)
  hole.lineTo(-w / 2 + bar, h / 2 - bar)
  hole.lineTo(w / 2 - bar, h / 2 - bar)
  hole.lineTo(w / 2 - bar, -h / 2 + bar)
  hole.closePath()
  outer.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 })
  const uv = g.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.6, uv.getY(i) / 0.6)
  return g
}

/** Puts a picture on a print, cropped to the print's shape (width / height) instead of squeezed */
function hang(mat: THREE.MeshStandardMaterial, file: string, shape: number) {
  new THREE.TextureLoader().load(
    file,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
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

export class WallGallery {
  readonly group = new THREE.Group()
  private readonly surfaces: THREE.MeshStandardMaterial[] = []
  /** Baked light of the wall behind the frames, so sun and shadow run across the prints too */
  private readonly tWall = { value: null as THREE.Texture | null }

  constructor() {
    this.group.position.x = GALLERY_X
    const wallZ = 0.02
    const shadowTex = createCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h)
      ctx.filter = 'blur(9px)'
      ctx.fillStyle = '#fff'
      ctx.fillRect(24, 24, w - 48, h - 48)
      ctx.filter = 'none'
    })
    const oak = new THREE.MeshStandardMaterial({
      map: photoTexture('/textures/kamar/walnut_diff.webp', true),
      normalMap: photoTexture('/textures/kamar/walnut_nor.webp', false),
      color: '#e6d3c2',
      roughness: 0.4,
    })
    this.track(oak)

    const cert = new THREE.Group()
    cert.position.set(-1.74, 1.58, wallZ)
    cert.add(shadowPlane(0.7, 0.52, shadowTex, 0.55), new THREE.Mesh(frameGeometry(0.7, 0.52, 0.028, 0.022), oak))
    const blank = createCanvasTexture(8, 8, (ctx, w, h) => {
      ctx.fillStyle = '#faf8f4'
      ctx.fillRect(0, 0, w, h)
    })
    const framed = this.print(0.65, 0.47, blank, 0.012, 0.35)
    hang(framed.material as THREE.MeshStandardMaterial, certificateImage(PROFILE.certificates[0].sheets[0]), 0.65 / 0.47)
    cert.add(framed)
    this.group.add(cert)

    const paper = this.track(new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.75 }))
    const pin = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.25 })
    for (const p of PHOTOS) {
      const g = new THREE.Group()
      g.position.set(p.x, p.y, wallZ)
      g.rotation.z = p.rot
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.295, 0.003), paper)
      card.position.z = 0.006
      g.add(shadowPlane(0.24, 0.295, shadowTex, 0.42), card)
      const label = createCanvasTexture(512, 112, (ctx, w, h) => {
        ctx.fillStyle = '#f4f1ea'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#24314d'
        ctx.font = `600 42px ${SANS}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.label, w / 2, h / 2)
      })
      const cap = this.print(0.215, 0.047, label, 0.0082, 0.75)
      cap.position.y = -0.112
      const photo = this.print(0.212, 0.205, null, 0.0082, 0.3)
      photo.position.y = 0.024
      const mat = photo.material as THREE.MeshStandardMaterial
      mat.map = this.placeholderPhoto(p.label)
      hang(mat, p.file, 0.212 / 0.205)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 14, 10), pin)
      head.position.set(0, 0.132, 0.014)
      g.add(cap, photo, head)
      this.group.add(g)
    }

    const portrait = new THREE.Group()
    portrait.position.set(-0.28, 1.53, wallZ)
    portrait.add(shadowPlane(0.38, 0.48, shadowTex, 0.55), new THREE.Mesh(frameGeometry(0.38, 0.48, 0.026, 0.022), oak))
    const face = this.print(0.335, 0.435, this.monogramTexture(), 0.012, 0.3)
    portrait.add(face)
    this.group.add(portrait)
    new THREE.TextureLoader().load(
      '/assets/foto-portrait.jpg',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        ;(face.material as THREE.MeshStandardMaterial).map = tex
      },
      undefined,
      () => undefined,
    )
  }

  private track<T extends THREE.MeshStandardMaterial>(mat: T): T {
    this.surfaces.push(mat)
    const { left, right, height } = ROOM_BOUNDS
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.tWall = this.tWall
      shader.uniforms.uBakeRange = bakeRange
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWall;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 wallPos = modelMatrix * vec4(position, 1.0);
           vWall = vec2((wallPos.x - (${left.toFixed(3)})) / ${(right - left).toFixed(3)}, 1.0 - wallPos.y / ${height.toFixed(3)});`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWall;\nuniform sampler2D tWall;\nuniform float uBakeRange;')
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
           reflectedLight.directDiffuse = vec3(0.0);
           reflectedLight.indirectDiffuse = texture2D(tWall, vWall).rgb * uBakeRange * material.diffuseColor;`,
        )
    }
    mat.customProgramCacheKey = () => 'dinding-foto'
    return mat
  }

  private print(w: number, h: number, map: THREE.Texture | null, z: number, rough: number) {
    const mat = this.track(new THREE.MeshStandardMaterial({ map, roughness: rough }))
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    m.position.z = z
    return m
  }

  /** Shown for photos that are missing from public/assets/gallery */
  private placeholderPhoto(label: string) {
    return createCanvasTexture(256, 248, (ctx, w, h) => {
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

  private monogramTexture() {
    return createCanvasTexture(640, 832, (ctx, w, h) => {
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

  setMood(wallLight: THREE.Texture, env: THREE.Texture | null) {
    this.tWall.value = wallLight
    for (const m of this.surfaces) {
      m.envMap = env
      m.envMapIntensity = 0.5
    }
  }
}
