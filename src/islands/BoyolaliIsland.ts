import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { getMaterials } from '../engine/materials'
import { createRealisticTree, createStreetLamp } from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { createCanvasTexture } from './kit'

const JAM_TURN = Math.PI / 6
const CLOCK_Y = 20.72
const CLOCK_Z = 2.5

/** Authentic Jam Gadang Bukittinggi clock face (Roman numerals with 'IIII' for 4!) */
function createJamGadangClockTexture(): THREE.CanvasTexture {
  const S = 1024
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const x = cv.getContext('2d')!

  const g = x.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, S / 2)
  g.addColorStop(0, '#f8f5ea')
  g.addColorStop(0.76, '#eceee4')
  g.addColorStop(1, '#cfd8d2')
  x.fillStyle = g
  x.fillRect(0, 0, S, S)

  x.translate(S / 2, S / 2)
  x.strokeStyle = '#15181c'
  x.fillStyle = '#101317'
  for (const [r, w] of [
    [494, 12],
    [462, 4],
    [300, 3],
    [120, 3],
  ]) {
    x.lineWidth = w
    x.beginPath()
    x.arc(0, 0, r, 0, Math.PI * 2)
    x.stroke()
  }

  for (let i = 0; i < 60; i++) {
    x.save()
    x.rotate((i * Math.PI) / 30)
    const major = i % 5 === 0
    x.fillRect(major ? -5 : -2, -490, major ? 10 : 4, major ? 32 : 26)
    x.restore()
  }

  x.font = '700 128px "Times New Roman", Georgia, serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  numerals.forEach((n, i) => {
    x.save()
    x.rotate((i * Math.PI) / 6)
    x.translate(0, -382)
    x.scale(n.length > 3 ? 0.62 : n.length > 2 ? 0.74 : 0.86, 1.02)
    x.fillText(n, 0, 6)
    x.restore()
  })

  x.globalAlpha = 0.45
  x.lineWidth = 3
  for (let i = 0; i < 12; i++) {
    x.save()
    x.rotate((i * Math.PI) / 6)
    x.beginPath()
    x.ellipse(0, -205, 26, 78, 0, 0, Math.PI * 2)
    x.stroke()
    x.restore()
  }

  const tex = new THREE.CanvasTexture(cv)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** Traditional ornate wrought-iron Jam Gadang clock hand geometry */
function createClockHandGeo(len: number, w: number, tail: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(-w * 0.5, -tail)
  s.lineTo(w * 0.5, -tail)
  s.lineTo(w * 0.62, len * 0.12)
  s.lineTo(w * 1.25, len * 0.62)
  s.lineTo(w * 0.35, len * 0.78)
  s.lineTo(0, len)
  s.lineTo(-w * 0.35, len * 0.78)
  s.lineTo(-w * 1.25, len * 0.62)
  s.lineTo(-w * 0.62, len * 0.12)
  s.closePath()
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.03,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 1,
  })
}

/**
 * Stop 06 — Pelataran Jam Gadang (Asal Padang / Sumatera Barat) & Gardu Pandang Lencoh–Selo (Boyolali)
 * Menceritakan latar belakang Ael:
 * - Lahir di Bekasi, Jawa Barat
 * - Orang tua & darah asli Sumatera Barat (Padang) -> Menara 3D Jam Gadang (`public/models/jam-gadang.glb`)
 * - Tumbuh, sekolah (SDN 3 Mudah → SMPN 3 Mojosongo → SMK Muhammadiyah Boyolali) & kuliah di Universitas Boyolali
 *   dengan teras batu basal gelap menghadap langsung ke Gunung Merapi!
 */
export class BoyolaliIsland {
  readonly group = new THREE.Group()
  private readonly clockHands: { h: THREE.Mesh; m: THREE.Mesh }[] = []

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.kampus)
    const mats = getMaterials()

    // 1. Stepped Weathered Concrete & Andesite Viewing Deck (Gardu Pandang Lencoh + Pelataran Jam Gadang)
    const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.52, 20.5), mats.andesite)
    lowerDeck.position.set(0, 0.08, 0.4)
    lowerDeck.receiveShadow = true
    lowerDeck.castShadow = true
    this.group.add(lowerDeck)

    const root = new THREE.Group()
    root.position.y = 0.34
    this.group.add(root)

    // Raised Heritage Stone Dais for Jam Gadang
    const jamDais = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.9, 0.36, 36), mats.plaster)
    jamDais.position.set(1.8, 0.18, -1.2)
    jamDais.receiveShadow = true
    jamDais.castShadow = true
    root.add(jamDais)

    // Dark Stacked-Basalt Viewing Parapet Wall directly facing Gunung Merapi (Gunung Nganten Lencoh — Photo 3!)
    const parapetMat = mats.andesite.clone()
    parapetMat.color = new THREE.Color('#3c414a')
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(13.5, 1.32, 0.72), parapetMat)
    parapet.position.set(-1.5, 0.68, -8.2)
    parapet.castShadow = true
    parapet.receiveShadow = true
    root.add(parapet)

    // Raised Signboard atop the dark basalt parapet ("BEKASI · PADANG · BOYOLALI")
    const signTex = createCanvasTexture(1024, 180, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
      ctx.font = '800 58px "Plus Jakarta Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PADANG · BEKASI · BOYOLALI', w / 2 + 4, h / 2 + 5)
      ctx.fillStyle = '#ffffff'
      ctx.fillText('PADANG · BEKASI · BOYOLALI', w / 2, h / 2)
      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = 3
      ctx.strokeText('PADANG · BEKASI · BOYOLALI', w / 2, h / 2)
    })
    const parapetSign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 1.45),
      new THREE.MeshStandardMaterial({
        map: signTex,
        transparent: true,
        alphaTest: 0.2,
        emissive: new THREE.Color('#fde68a'),
        emissiveMap: signTex,
        emissiveIntensity: 0.35,
      }),
    )
    parapetSign.position.set(-1.5, 1.92, -8.18)
    root.add(parapetSign)

    // 2. Mount Genuine 3D Jam Gadang GLB (`public/models/jam-gadang.glb`) from reference repo!
    void this.loadJamGadang(root, mats)

    // 3. Framed Portrait & Certificate Gallery Easels framing the heritage courtyard
    root.add(this.buildPortraitEasel(mats))
    root.add(this.buildCertEasel(mats))

    // 4. Full Bukittinggi Heritage Square Surroundings (Minang Gonjong Buildings, Hedges, Lamps & Dense Trees — NO empty slab!)
    const l1 = createStreetLamp(4.2, true)
    l1.position.set(-7.6, 0, 3.2)
    const l2 = createStreetLamp(4.2, true)
    l2.position.set(8.2, 0, 3.2)
    const l3 = createStreetLamp(4.2, false)
    l3.position.set(-8.8, 0, -5.8)
    const l4 = createStreetLamp(4.2, false)
    l4.position.set(9.4, 0, -5.8)
    root.add(l1, l2, l3, l4)

    // Wide Bukittinggi tiled pedestrian plaza apron & flanking Minangkabau heritage shophouses
    const outerPlaza = new THREE.Mesh(new THREE.CylinderGeometry(20.5, 22.0, 0.35, 36), mats.andesite)
    outerPlaza.position.set(0, -0.25, -1.0)
    outerPlaza.receiveShadow = true
    root.add(outerPlaza)

    const minangRoofMat = mats.rock.clone()
    minangRoofMat.color = new THREE.Color('#3a3330')
    const creamWall = mats.plaster.clone()
    creamWall.color = new THREE.Color('#f2ece0')
    const winMat = new THREE.MeshStandardMaterial({ color: '#1b2838', roughness: 0.18, metalness: 0.65 })
    const bldgSpots: [number, number, number][] = [
      [-15.5, -2.5, 0.4],
      [-14.2, 7.2, 0.85],
      [16.2, -1.8, -0.45],
      [15.0, 7.8, -0.85],
    ]
    for (const [bx, bz, ry] of bldgSpots) {
      const b = new THREE.Group()
      b.position.set(bx, -0.1, bz)
      b.rotation.y = ry
      const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 5.2), creamWall)
      body.position.y = 2.2
      body.castShadow = true
      body.receiveShadow = true
      // Curved twin-peak Minang Gonjong roof silhouette
      const roofMid = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.2, 4), minangRoofMat)
      roofMid.rotation.y = Math.PI / 4
      roofMid.scale.set(1.25, 1, 0.85)
      roofMid.position.y = 5.4
      roofMid.castShadow = true
      for (const wx of [-2.0, 0, 2.0]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), winMat)
        w.position.set(wx, 2.4, 2.63)
        b.add(w)
      }
      b.add(body, roofMid)
      root.add(b)
    }

    const groveSpots: [number, number, number][] = [
      [-11.8, -6.2, 1.45],
      [12.0, -5.8, 1.4],
      [-12.6, 2.6, 1.35],
      [12.8, 3.0, 1.3],
      [-8.5, -11.5, 1.6],
      [9.5, -11.2, 1.55],
    ]
    groveSpots.forEach(([tx, tz, s], idx) => {
      const tr = createRealisticTree(s, 'broad', ((idx % 3) - 1) * 0.2)
      tr.position.set(tx, -0.2, tz)
      root.add(tr)
    })
  }

  private async loadJamGadang(root: THREE.Group, mats: ReturnType<typeof getMaterials>) {
    try {
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      const gltf = await loader.loadAsync('/models/jam-gadang.glb')
      const jamGroup = new THREE.Group()
      jamGroup.name = 'JamGadangMinang'

      const clockTex = createJamGadangClockTexture()
      const plasterMat = mats.plaster.clone()
      plasterMat.color = new THREE.Color('#fbf7ee')
      plasterMat.roughness = 0.78

      const batuMat = mats.andesite.clone()
      batuMat.color = new THREE.Color('#ddd7cc')

      const bataMat = mats.terracotta.clone()
      bataMat.color = new THREE.Color('#d29a76')

      const kayuMat = mats.darkWood.clone()
      kayuMat.color = new THREE.Color('#6a3f24')

      const ukirMat = mats.teakWood.clone()
      ukirMat.color = new THREE.Color('#9c6830')
      ukirMat.roughness = 0.56
      ukirMat.metalness = 0.18

      const ijukMat = mats.rock.clone()
      ijukMat.color = new THREE.Color('#38302c')
      ijukMat.roughness = 0.94

      const logamMat = new THREE.MeshStandardMaterial({
        color: '#d4d8df',
        metalness: 0.88,
        roughness: 0.28,
      })

      const kacaMat = new THREE.MeshStandardMaterial({
        color: '#17202e',
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 0.25,
        roughness: 0.14,
        metalness: 0.6,
      })

      const jamMat = new THREE.MeshStandardMaterial({
        map: clockTex,
        emissive: new THREE.Color('#fff1cc'),
        emissiveMap: clockTex,
        emissiveIntensity: 0.28,
        roughness: 0.35,
      })

      const lampuMat = new THREE.MeshStandardMaterial({
        color: '#fff4d6',
        emissive: new THREE.Color('#ffbe55'),
        emissiveIntensity: 1.8,
        roughness: 0.4,
      })

      const matMap: Record<string, THREE.Material> = {
        plester: plasterMat,
        batu: batuMat,
        bata: bataMat,
        kayu: kayuMat,
        ukir: ukirMat,
        ijuk: ijukMat,
        logam: logamMat,
        kaca: kacaMat,
        jam: jamMat,
        lampu: lampuMat,
      }

      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.name === 'Garis') {
            obj.visible = false
            return
          }
          const assigned = matMap[obj.name]
          if (assigned) obj.material = assigned
          obj.castShadow = obj.name !== 'kaca' && obj.name !== 'jam' && obj.name !== 'lampu'
          obj.receiveShadow = true
        }
      })

      jamGroup.add(gltf.scene)

      // 4 Live Extruded 3D Clock Hands (one pair on each face of Jam Gadang!)
      const handMat = new THREE.MeshStandardMaterial({
        color: '#111418',
        roughness: 0.35,
        metalness: 0.65,
      })
      const hourGeo = createClockHandGeo(0.72, 0.078, 0.2)
      const minGeo = createClockHandGeo(1.14, 0.055, 0.3)

      for (let i = 0; i < 4; i++) {
        const faceGrp = new THREE.Group()
        faceGrp.rotation.y = (i * Math.PI) / 2
        const hMesh = new THREE.Mesh(hourGeo, handMat)
        const mMesh = new THREE.Mesh(minGeo, handMat)
        hMesh.position.set(0, CLOCK_Y, CLOCK_Z + 0.12)
        mMesh.position.set(0, CLOCK_Y, CLOCK_Z + 0.18)
        faceGrp.add(hMesh, mMesh)
        jamGroup.add(faceGrp)
        this.clockHands.push({ h: hMesh, m: mMesh })
      }

      // Scale ~26m monument down cleanly to ~11.2m on the heritage dais so both Jam Gadang & Gunung Merapi frame together!
      const s = 0.42
      jamGroup.scale.setScalar(s)
      jamGroup.rotation.y = JAM_TURN
      jamGroup.position.set(1.8, 0.36, -1.2)
      root.add(jamGroup)
    } catch (err) {
      console.warn('Gagal memuat jam-gadang.glb:', err)
    }
  }

  private buildPortraitEasel(mats: ReturnType<typeof getMaterials>): THREE.Group {
    const g = new THREE.Group()
    g.position.set(-6.4, 0, 1.4)
    g.rotation.y = 0.46

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.4, 0.5), mats.andesite)
    plinth.position.y = 0.2
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.4, 0.14), mats.darkWood)
    frame.position.y = 1.6
    frame.castShadow = true
    g.add(plinth, frame)

    const fallbackTex = createCanvasTexture(360, 480, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h)
      grad.addColorStop(0, '#1e293b')
      grad.addColorStop(1, '#312e81')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.arc(w / 2, 185, 86, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fef3c7'
      ctx.font = 'italic 700 72px serif'
      ctx.textAlign = 'center'
      ctx.fillText('Ael', w / 2, 208)
      ctx.fillStyle = '#f8fafc'
      ctx.font = '700 22px sans-serif'
      ctx.fillText('Alhady Fakhri A.', w / 2, 336)
      ctx.fillStyle = '#fbbf24'
      ctx.font = '600 15px monospace'
      ctx.fillText('BEKASI · PADANG · BOYOLALI', w / 2, 376)
    })

    const photoMat = new THREE.MeshBasicMaterial({ map: fallbackTex })
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 2.16), photoMat)
    photo.position.set(0, 1.6, 0.08)
    g.add(photo)

    new THREE.TextureLoader().load('/assets/foto-portrait.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      photoMat.map = tex
      photoMat.needsUpdate = true
    })

    return g
  }

  private buildCertEasel(mats: ReturnType<typeof getMaterials>): THREE.Group {
    const g = new THREE.Group()
    g.position.set(7.4, 0, 1.2)
    g.rotation.y = -0.48

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 0.5), mats.andesite)
    plinth.position.y = 0.2
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.5, 0.14), mats.darkWood)
    board.position.y = 1.45
    board.castShadow = true
    g.add(plinth, board)

    const certTex = createCanvasTexture(440, 300, (ctx, w, h) => {
      ctx.fillStyle = '#faf6ee'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#c88c28'
      ctx.lineWidth = 10
      ctx.strokeRect(16, 16, w - 32, h - 32)
      ctx.fillStyle = '#78716c'
      ctx.font = '700 15px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('UNIVERSITAS BOYOLALI · MILESTONES', w / 2, 72)
      ctx.fillStyle = '#1c1917'
      ctx.font = 'italic 700 40px serif'
      ctx.fillText('6 Sertifikat', w / 2, 140)
      ctx.fillStyle = '#57534e'
      ctx.font = '500 16px sans-serif'
      ctx.fillText('Laravel · MySQL · REST API · Git · AI', w / 2, 192)
      ctx.fillStyle = '#d97706'
      ctx.beginPath()
      ctx.arc(w / 2, 242, 18, 0, Math.PI * 2)
      ctx.fill()
    })
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.3), new THREE.MeshBasicMaterial({ map: certTex }))
    face.position.set(0, 1.45, 0.08)
    g.add(face)
    return g
  }

  update(_time: number) {
    if (this.clockHands.length === 0) return
    const now = new Date()
    const hours = (now.getHours() % 12) + now.getMinutes() / 60
    const mins = now.getMinutes() + now.getSeconds() / 60
    const hAngle = (-hours / 12) * Math.PI * 2
    const mAngle = (-mins / 60) * Math.PI * 2
    for (const { h, m } of this.clockHands) {
      h.rotation.z = hAngle
      m.rotation.z = mAngle
    }
  }
}
