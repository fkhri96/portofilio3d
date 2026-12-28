import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { layerProgress } from '../film/journey'
import { createRealisticTree, createStreetLamp, createTropicalFern } from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { applyLayerReveal, createCanvasTexture } from './kit'

/** Natural Voronoi river-stone mosaic texture matching the 3 stone piers of Gapura Boyolali Tersenyum */
function createStoneMosaicTexture(): THREE.CanvasTexture {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#383a3e'
    ctx.fillRect(0, 0, w, h)
    const pts: [number, number, number][] = []
    let s = 4219
    const rand = () => {
      s = (s * 16807) % 2147483647
      return (s - 1) / 2147483646
    }
    const cols = 10
    const rows = 10
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        pts.push([
          ((c + 0.15 + rand() * 0.7) / cols) * w,
          ((r + 0.15 + rand() * 0.7) / rows) * h,
          112 + Math.floor(rand() * 86),
        ])
      }
    }
    const img = ctx.getImageData(0, 0, w, h)
    const d = img.data
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        let d1 = 1e9
        let d2 = 1e9
        let tone = 140
        for (let k = 0; k < pts.length; k++) {
          const dx = x - pts[k][0]
          const dy = y - pts[k][1]
          const dist = dx * dx + dy * dy
          if (dist < d1) {
            d2 = d1
            d1 = dist
            tone = pts[k][2]
          } else if (dist < d2) {
            d2 = dist
          }
        }
        const edge = Math.sqrt(d2) - Math.sqrt(d1)
        const isMortar = edge < 4.5
        const rCol = isMortar ? 48 : Math.min(245, tone + 8)
        const gCol = isMortar ? 49 : Math.min(245, tone + 4)
        const bCol = isMortar ? 52 : Math.min(240, tone - 4)
        for (let oy = 0; oy < 2; oy++) {
          for (let ox = 0; ox < 2; ox++) {
            const idx = ((y + oy) * w + (x + ox)) * 4
            d[idx] = rCol
            d[idx + 1] = gCol
            d[idx + 2] = bCol
            d[idx + 3] = 255
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0)
  })
}

/** Realistic Holstein black-and-white dairy cow coat texture matching Patung Sapi Ndhekem Boyolali (Photo 5!) */
function createHolsteinCoatTexture(): THREE.CanvasTexture {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f2f0ec'
    ctx.fillRect(0, 0, w, h)
    // Authentic organic Holstein Friesian charcoal-black patches
    ctx.fillStyle = '#262930'
    const patches: [number, number, number, number, number][] = [
      [110, 120, 95, 72, 0.3],
      [350, 95, 115, 84, -0.25],
      [250, 260, 120, 78, 0.15],
      [85, 365, 105, 85, -0.4],
      [420, 340, 110, 90, 0.35],
      [260, 465, 90, 58, 0.1],
    ]
    for (const [cx, cy, rx, ry, rot] of patches) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot)
      ctx.beginPath()
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // Subtle plaster weathering grain
    for (let i = 0; i < 3000; i++) {
      const x = (Math.sin(i * 63.1) * 0.5 + 0.5) * w
      const y = (Math.cos(i * 41.7) * 0.5 + 0.5) * h
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.03)'
      ctx.fillRect(x, y, 2, 2)
    }
  })
}

/**
 * Iconic Giant Sitting Dairy Cow Monument of Kabupaten Boyolali ("Patung Sapi Ndhekem" — Photo 5!):
 * Sculpted reclining Holstein Friesian cow seated on a stepped stone-and-lawn terrace,
 * wearing a thick braided golden rope collar & giant cast-bronze cowbell, with realistic head,
 * curved horns, ears, muzzle, folded legs, and black-and-white Boyolali curb garden!
 */
function buildPatungSapiBoyolali(mats: ReturnType<typeof getMaterials>): THREE.Group {
  const g = new THREE.Group()
  g.name = 'PatungSapiNdhekemBoyolali'

  const coatTex = createHolsteinCoatTexture()
  const coatMat = new THREE.MeshStandardMaterial({
    map: coatTex,
    normalMap: mats.plaster.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.72,
    metalness: 0.04,
  })
  const darkMat = new THREE.MeshStandardMaterial({ color: '#272a32', roughness: 0.72 })
  const muzzleMat = new THREE.MeshStandardMaterial({ color: '#4c4648', roughness: 0.62 })
  const creamMat = new THREE.MeshStandardMaterial({ color: '#ece9e2', roughness: 0.74 })
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#b57b3c', roughness: 0.78 })
  const bellMat = new THREE.MeshStandardMaterial({ color: '#b87c38', roughness: 0.34, metalness: 0.72 })
  const hornMat = new THREE.MeshStandardMaterial({ color: '#6b645c', roughness: 0.55 })

  // 1. Stepped Stone-and-Grass Civic Garden Pedestal (matching Photo 5!)
  const stoneWall = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.15, 7.2), mats.andesite)
  stoneWall.position.y = 0.58
  stoneWall.castShadow = true
  stoneWall.receiveShadow = true
  const lawnTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 6.6), mats.grass)
  lawnTop.position.y = 1.18
  lawnTop.receiveShadow = true
  const innerPlinth = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.36, 4.4), mats.plaster)
  innerPlinth.position.y = 1.38
  innerPlinth.receiveShadow = true
  g.add(stoneWall, lawnTop, innerPlinth)

  // 2. Monumental Reclining Dairy Cow Body (sitting peacefully facing +X, sculpted organic proportions!)
  const cow = new THREE.Group()
  cow.position.set(0, 1.55, 0)
  g.add(cow)

  // Broad rounded torso & barrel ribcage resting on folded legs
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1.85, 24, 18), coatMat)
  torso.scale.set(1.55, 1.05, 0.92)
  torso.position.set(-0.35, 1.65, 0)
  torso.castShadow = true
  torso.receiveShadow = true
  cow.add(torso)

  // Muscular shoulder hump & wide chest brisket
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.55, 20, 16), coatMat)
  chest.scale.set(1.1, 1.15, 0.95)
  chest.position.set(1.55, 2.05, 0)
  chest.castShadow = true
  cow.add(chest)

  // Rounded hindquarters / rump seated on the pedestal
  const rump = new THREE.Mesh(new THREE.SphereGeometry(1.62, 20, 16), coatMat)
  rump.scale.set(1.12, 1.02, 0.94)
  rump.position.set(-2.2, 1.48, 0)
  rump.castShadow = true
  cow.add(rump)

  // Folded front & hind legs tucked cleanly under the sitting cow (exact Photo 5 pose!)
  for (const sz of [-1.15, 1.15]) {
    const frontFold = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.25, 8, 12), creamMat)
    frontFold.rotation.z = Math.PI / 2 - 0.12
    frontFold.position.set(1.65, 0.45, sz)
    frontFold.castShadow = true
    const hindFold = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.45, 8, 12), creamMat)
    hindFold.rotation.z = Math.PI / 2 + 0.08
    hindFold.position.set(-1.75, 0.48, sz * 1.05)
    hindFold.castShadow = true
    cow.add(frontFold, hindFold)
  }

  // Curved thick tail draped along the rear flank
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.5, 6, 10), darkMat)
  tail.position.set(-3.45, 1.15, 0.55)
  tail.rotation.z = -0.35
  cow.add(tail)

  // Rising proud neck curving up into the Holstein cow's head!
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.32, 2.35, 18), coatMat)
  neck.position.set(2.35, 3.45, 0)
  neck.rotation.z = -0.42
  neck.castShadow = true
  cow.add(neck)

  // Iconic thick braided golden rope collar + GIANT CAST-BRONZE COWBELL (signature detail in Photo 5!)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.14, 10, 28), ropeMat)
  collar.position.set(2.25, 3.2, 0)
  collar.rotation.set(0.1, Math.PI / 2, 0.55)
  collar.castShadow = true
  cow.add(collar)

  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 0.85, 16), bellMat)
  bell.position.set(3.25, 2.32, 0)
  bell.castShadow = true
  const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 8, 18), bellMat)
  bellRim.rotation.x = Math.PI / 2
  bellRim.position.set(3.25, 1.9, 0)
  cow.add(bell, bellRim)

  // Sculpted Dairy Cow Head, Broad Muzzle, Expressive Eyes, Ears & Curved Horns!
  const headGrp = new THREE.Group()
  headGrp.position.set(3.15, 4.65, 0)
  headGrp.rotation.z = -0.12
  cow.add(headGrp)

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 14), darkMat)
  skull.scale.set(1.25, 0.96, 0.86)
  skull.castShadow = true
  headGrp.add(skull)

  // Broad sloping bridge & wide soft muzzle
  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 0.95, 10, 14), darkMat)
  snout.rotation.z = Math.PI / 2 + 0.25
  snout.position.set(0.95, -0.32, 0)
  snout.castShadow = true
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), muzzleMat)
  muzzle.scale.set(0.95, 0.88, 1.15)
  muzzle.position.set(1.52, -0.48, 0)
  headGrp.add(snout, muzzle)

  // Expressive eyes with warm rim & glossy dark pupils
  const eyeWhite = new THREE.MeshStandardMaterial({ color: '#e5d4be', roughness: 0.4 })
  const eyeDark = new THREE.MeshStandardMaterial({ color: '#111418', roughness: 0.15, metalness: 0.2 })
  for (const sz of [-0.62, 0.62]) {
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), eyeWhite)
    lid.position.set(0.45, 0.18, sz)
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeDark)
    pupil.position.set(0.52, 0.18, sz * 1.12)
    headGrp.add(lid, pupil)

    // Wide cupped cow ears
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), darkMat)
    ear.scale.set(0.45, 0.72, 1.25)
    ear.position.set(-0.32, 0.45, sz * 1.32)
    ear.rotation.x = sz > 0 ? 0.35 : -0.35
    headGrp.add(ear)

    // Curved upward horns
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.68, sz * 0.62),
      new THREE.Vector3(-0.08, 1.08, sz * 0.96),
      new THREE.Vector3(0.22, 1.32, sz * 0.78),
    ])
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.09, 8, false), hornMat)
    headGrp.add(horn)
  }

  return g
}

/** Curved wrought-iron arch span carrying "BOYOLALI TERSENYUM" + ornate crest medallion */
function createBoyolaliArchTexture(): THREE.CanvasTexture {
  return createCanvasTexture(1024, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    const cx = w / 2
    const cy = h * 1.48
    const rOuter = h * 1.05
    const rMid = h * 0.91
    const rInner = h * 0.78

    ctx.strokeStyle = '#241e1b'
    ctx.lineCap = 'round'
    for (const [rad, lw] of [
      [rOuter, 14],
      [rMid, 6],
      [rInner, 12],
    ]) {
      ctx.lineWidth = lw
      ctx.beginPath()
      ctx.arc(cx, cy, rad, Math.PI * 1.24, Math.PI * 1.76)
      ctx.stroke()
    }

    ctx.lineWidth = 4
    for (let i = 0; i <= 24; i++) {
      const ang = Math.PI * (1.25 + (i / 24) * 0.5)
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner)
      ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter)
      ctx.stroke()
    }

    const topWord = 'B O Y O L A L I'
    ctx.font = '800 54px "Plus Jakarta Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let i = 0; i < topWord.length; i++) {
      const t = i / (topWord.length - 1)
      const ang = Math.PI * (1.3 + t * 0.4)
      ctx.save()
      ctx.translate(cx + Math.cos(ang) * (rOuter - 36), cy + Math.sin(ang) * (rOuter - 36))
      ctx.rotate(ang + Math.PI / 2)
      ctx.strokeStyle = '#181412'
      ctx.lineWidth = 7
      ctx.strokeText(topWord[i], 0, 0)
      ctx.fillStyle = '#f8f4ea'
      ctx.fillText(topWord[i], 0, 0)
      ctx.restore()
    }

    const botWord = 'T E R S E N Y U M'
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif'
    for (let i = 0; i < botWord.length; i++) {
      const t = i / (botWord.length - 1)
      const ang = Math.PI * (1.34 + t * 0.32)
      ctx.save()
      ctx.translate(cx + Math.cos(ang) * (rInner + 34), cy + Math.sin(ang) * (rInner + 34))
      ctx.rotate(ang + Math.PI / 2)
      ctx.strokeStyle = '#181412'
      ctx.lineWidth = 5
      ctx.strokeText(botWord[i], 0, 0)
      ctx.fillStyle = '#fbbf24'
      ctx.fillText(botWord[i], 0, 0)
      ctx.restore()
    }

    const apexY = cy - rOuter - 52
    ctx.strokeStyle = '#29221e'
    ctx.lineWidth = 5
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(cx + s * 28, apexY + 46)
      ctx.bezierCurveTo(cx + s * 95, apexY + 18, cx + s * 110, apexY - 45, cx + s * 42, apexY - 62)
      ctx.bezierCurveTo(cx + s * 25, apexY - 68, cx + s * 14, apexY - 95, cx, apexY - 122)
      ctx.stroke()
    }
    ctx.fillStyle = '#d9982e'
    ctx.strokeStyle = '#fde68a'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(cx, apexY, 44, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#7c2d12'
    ctx.beginPath()
    ctx.arc(cx, apexY, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fef3c7'
    ctx.font = '800 22px serif'
    ctx.fillText('BYL', cx, apexY + 2)
  })
}

function buildBoyolaliPier(
  width: number,
  height: number,
  depth: number,
  withWalkthrough: boolean,
  stoneMat: THREE.MeshStandardMaterial,
  creamMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group()

  const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.55, depth + 0.5), creamMat)
  plinth1.position.y = 0.275
  plinth1.castShadow = true
  plinth1.receiveShadow = true
  const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.35, depth + 0.25), creamMat)
  plinth2.position.y = 0.72
  plinth2.castShadow = true
  g.add(plinth1, plinth2)

  const shaftH = height - 1.6
  if (withWalkthrough) {
    const legW = width * 0.28
    for (const sx of [-width * 0.36, width * 0.36]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(legW, shaftH * 0.62, depth), stoneMat)
      leg.position.set(sx, 0.9 + shaftH * 0.31, 0)
      leg.castShadow = true
      leg.receiveShadow = true
      g.add(leg)
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(width, shaftH * 0.42, depth), stoneMat)
    header.position.set(0, 0.9 + shaftH * 0.79, 0)
    header.castShadow = true
    header.receiveShadow = true
    g.add(header)

    const portalArch = new THREE.Mesh(
      new THREE.TorusGeometry(width * 0.23, 0.12, 8, 18, Math.PI),
      creamMat,
    )
    portalArch.position.set(0, 0.9 + shaftH * 0.48, depth / 2 + 0.03)
    const portalArchBack = portalArch.clone()
    portalArchBack.position.z = -depth / 2 - 0.03
    g.add(portalArch, portalArchBack)
  } else {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(width, shaftH, depth), stoneMat)
    shaft.position.y = 0.9 + shaftH / 2
    shaft.castShadow = true
    shaft.receiveShadow = true
    g.add(shaft)
  }

  for (const sx of [-width / 2 + 0.14, width / 2 - 0.14]) {
    for (const sz of [-depth / 2 + 0.12, depth / 2 - 0.12]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.32, shaftH + 0.1, 0.3), creamMat)
      pilaster.position.set(sx, 0.9 + shaftH / 2, sz)
      pilaster.castShadow = true
      g.add(pilaster)
    }
  }

  const plaqueY = withWalkthrough ? 0.9 + shaftH * 0.74 : 0.9 + shaftH * 0.56
  for (const sz of [depth / 2 + 0.07, -depth / 2 - 0.07]) {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(width * 0.54, 0.62, 0.1), goldMat)
    plaque.position.set(0, plaqueY, sz)
    g.add(plaque)
  }

  const cap1 = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, 0.28, depth + 0.36), creamMat)
  cap1.position.y = height - 0.56
  const cap2 = new THREE.Mesh(new THREE.BoxGeometry(width + 0.72, 0.38, depth + 0.72), creamMat)
  cap2.position.y = height - 0.24
  cap2.castShadow = true
  g.add(cap1, cap2)

  const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.38, 0.22, 16), bronzeMat)
  finialStem.position.y = height + 0.04
  const saucer = new THREE.Mesh(new THREE.SphereGeometry(width * 0.44, 22, 12), bronzeMat)
  saucer.scale.set(1, 0.28, 1)
  saucer.position.y = height + 0.28
  saucer.castShadow = true
  g.add(finialStem, saucer)

  return g
}

/** Realistic Javanese terracotta-roofed Boyolali civic building / ruko filling the surrounding avenue */
function buildBoyolaliBuilding(
  w: number,
  h: number,
  d: number,
  wallColor: string,
  mats: ReturnType<typeof getMaterials>,
): THREE.Group {
  const g = new THREE.Group()
  const wallMat = mats.plaster.clone()
  wallMat.color = new THREE.Color(wallColor)
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat)
  body.position.y = h / 2
  body.castShadow = true
  body.receiveShadow = true

  // Javanese Limasan pitched terracotta roof with overhanging eaves
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.25, Math.max(w, d) * 0.78, h * 0.42, 4), mats.terracotta)
  roof.rotation.y = Math.PI / 4
  roof.position.y = h + h * 0.2
  roof.castShadow = true

  // Recessed glass windows on front wall
  const winMat = new THREE.MeshStandardMaterial({ color: '#1b2b3e', roughness: 0.15, metalness: 0.65 })
  const cols = Math.max(2, Math.floor(w / 2.2))
  for (let i = 0; i < cols; i++) {
    const wx = -w / 2 + (i + 0.5) * (w / cols)
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), winMat)
    win.position.set(wx, h * 0.56, d / 2 + 0.03)
    g.add(win)
  }

  g.add(body, roof)
  return g
}

/**
 * Stop 02 — Kompleks Kabupaten Boyolali: Gapura "BOYOLALI TERSENYUM" + Patung Sapi Ndhekem Raksasa!
 * Lingkungan penuh & menyatu (tidak kosong & tidak terpotong):
 * - Jalan raya panjang 2 jalur menyambung terus ke arah Simpang Lima dengan median hitam-putih
 * - Gapura 3 pilar batu alam mozaik + 2 lengkungan besi tempa "BOYOLALI TERSENYUM"
 * - Patung Sapi Ndhekem Raksasa (sapi perah Holstein bertali & lonceng emas — Foto 5!) di taman sisi kanan
 * - Deretan gedung Pemkab/ruko beratap genteng Limasan, menara masjid, lampu jalan & pepohonan botanis rindang
 */
export class BoyolaliGateIsland {
  readonly group = new THREE.Group()
  private readonly layers: THREE.Group[] = []

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.gapuraBoyolali)
    const mats = getMaterials()

    const stoneMosaicTex = createStoneMosaicTexture()
    stoneMosaicTex.wrapS = THREE.RepeatWrapping
    stoneMosaicTex.wrapT = THREE.RepeatWrapping
    stoneMosaicTex.repeat.set(1.5, 2.5)
    const stonePierMat = new THREE.MeshStandardMaterial({
      map: stoneMosaicTex,
      normalMap: mats.andesite.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.82,
      metalness: 0.05,
    })

    const creamMat = mats.plaster.clone()
    creamMat.color = new THREE.Color('#f4efe4')
    creamMat.roughness = 0.72

    const goldMat = new THREE.MeshStandardMaterial({ color: '#d8a648', roughness: 0.36, metalness: 0.65 })
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#5a4635', roughness: 0.42, metalness: 0.55 })

    // === PERMANENT FULL SURROUNDINGS (Continuous long boulevard + Pemkab town buildings + green park — NEVER empty or cut off!) ===
    const envGrp = new THREE.Group()
    // Long continuous asphalt highway extending 86m so you NEVER see a chopped-off road slab!
    const longRoad = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.34, 86.0), mats.asphalt)
    longRoad.position.set(0, -0.1, -12)
    longRoad.receiveShadow = true
    envGrp.add(longRoad)

    const lineMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' })
    for (const lx of [-5.2, 5.2]) {
      for (let z = -50; z <= 26; z += 3.6) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.75), lineMat)
        dash.rotation.x = -Math.PI / 2
        dash.position.set(lx, 0.085, z)
        envGrp.add(dash)
      }
    }

    // Extended pedestrian sidewalks with black-and-white Boyolali curbs
    const curbWhite = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.75 })
    const curbBlack = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.82 })
    for (const sx of [-11.6, 11.6]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.32, 86.0), mats.andesite)
      walk.position.set(sx, 0.16, -12)
      walk.receiveShadow = true
      envGrp.add(walk)
    }

    // Center median strip running smoothly down the avenue
    const medianSoil = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 76.0), mats.grass)
    medianSoil.position.set(0, 0.2, -12)
    medianSoil.receiveShadow = true
    envGrp.add(medianSoil)

    for (let i = -24; i <= 18; i++) {
      const m = i % 2 === 0 ? curbWhite : curbBlack
      for (const sx of [-1.12, 1.12]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 1.48), m)
        block.position.set(sx, 0.22, i * 1.5)
        envGrp.add(block)
      }
    }

    // Lush flanking Boyolali civic buildings (Pemkab offices, red terracotta Javanese roofs, ruko) filling both sides!
    const buildings: [number, number, number, number, number, string, number][] = [
      // [x, z, w, h, d, color, rotY]
      [-18.5, -18, 9.5, 5.2, 7.2, '#f1ece2', Math.PI / 2],
      [-19.0, -34, 10.5, 5.8, 7.5, '#e6dfd1', Math.PI / 2],
      [-18.5, 10, 8.8, 4.8, 6.8, '#efe9dd', Math.PI / 2],
      [21.5, -24, 11.2, 5.6, 8.0, '#f3efe6', -Math.PI / 2],
      [20.5, -40, 9.8, 5.2, 7.4, '#e7e0d2', -Math.PI / 2],
      [19.5, 14, 9.2, 4.9, 7.0, '#eee8db', -Math.PI / 2],
    ]
    for (const [bx, bz, bw, bh, bd, col, ry] of buildings) {
      const b = buildBoyolaliBuilding(bw, bh, bd, col, mats)
      b.position.set(bx, 0.2, bz)
      b.rotation.y = ry
      envGrp.add(b)
    }

    // Dense botanical boulevard trees & streetlamps stretching into the distance
    const treeRows: [number, number, number][] = [
      [-13.8, -6, 1.45],
      [-14.2, -16, 1.35],
      [-13.8, -28, 1.5],
      [-14.5, 8, 1.3],
      [14.0, -20, 1.4],
      [14.2, -32, 1.5],
      [13.8, 12, 1.35],
      [-5.2, -14, 1.45],
      [5.5, -22, 1.5],
    ]
    treeRows.forEach(([tx, tz, s], idx) => {
      const tr = createRealisticTree(s, 'broad', ((idx % 3) - 1) * 0.2)
      tr.position.set(tx, 0.25, tz)
      envGrp.add(tr)
    })

    for (const lz of [-24, -10, 6, 18]) {
      for (const lx of [-10.8, 10.8]) {
        const lp = createStreetLamp(4.8, lz === 6)
        lp.position.set(lx, 0.3, lz)
        envGrp.add(lp)
      }
    }
    this.group.add(envGrp)

    // === LAYER 0: Median Hedge Bushes & Courtyard Details ===
    const l0 = new THREE.Group()
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#396b2d', roughness: 0.88 })
    for (let z = -22; z <= 16; z += 1.6) {
      if (Math.abs(z) < 2.2) continue
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), hedgeMat)
      bush.scale.set(1.4, 0.82, 1.1)
      bush.position.set(0, 0.56, z)
      bush.castShadow = true
      l0.add(bush)
    }
    this.group.add(l0)
    this.layers.push(l0)

    // === LAYER 1: Three Monumental Stone-Mosaic Boyolali Gateway Piers ===
    const l1 = new THREE.Group()
    const leftPier = buildBoyolaliPier(2.55, 6.2, 2.0, true, stonePierMat, creamMat, goldMat, bronzeMat)
    leftPier.position.set(-9.5, 0.34, 0)
    const centerPier = buildBoyolaliPier(2.05, 6.95, 2.0, false, stonePierMat, creamMat, goldMat, bronzeMat)
    centerPier.position.set(0, 0.34, 0)
    const rightPier = buildBoyolaliPier(2.55, 6.2, 2.0, true, stonePierMat, creamMat, goldMat, bronzeMat)
    rightPier.position.set(9.5, 0.34, 0)
    l1.add(leftPier, centerPier, rightPier)
    this.group.add(l1)
    this.layers.push(l1)

    // === LAYER 2: Twin Curved Wrought-Iron Lattice Arches ("BOYOLALI TERSENYUM") ===
    const l2 = new THREE.Group()
    const archTex = createBoyolaliArchTexture()
    const archMat = new THREE.MeshStandardMaterial({
      map: archTex,
      transparent: true,
      alphaTest: 0.22,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.55,
    })
    for (const ax of [-4.75, 4.75]) {
      const frontSpan = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.9), archMat)
      frontSpan.position.set(ax, 5.78, 0.16)
      const backSpan = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.9), archMat)
      backSpan.position.set(ax, 5.78, -0.16)
      l2.add(frontSpan, backSpan)
    }
    this.group.add(l2)
    this.layers.push(l2)

    // === LAYER 3: ICONIC PATUNG SAPI NDHEKEM RAKSASA BOYOLALI (Photo 5!) on the Civic Park Terrace ===
    const l3 = new THREE.Group()
    const sapiMonument = buildPatungSapiBoyolali(mats)
    // Prominently placed in the landscaped right civic park right next to the gateway boulevard!
    sapiMonument.position.set(17.2, 0.25, -8.5)
    sapiMonument.rotation.y = -2.25 // angled proudly facing visitors coming down the Boyolali boulevard!
    sapiMonument.scale.setScalar(1.08)
    l3.add(sapiMonument)

    // Traffic signs (Blue Keep-Left + Red Do-Not-Enter) matching Photos 4 & 5
    const poleMat = new THREE.MeshStandardMaterial({ color: '#8a929e', metalness: 0.72, roughness: 0.35 })
    const keepLeftTex = createCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#1d4ed8'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.moveTo(42, 86)
      ctx.lineTo(42, 52)
      ctx.lineTo(54, 62)
      ctx.lineTo(80, 36)
      ctx.lineTo(90, 46)
      ctx.lineTo(64, 72)
      ctx.lineTo(74, 84)
      ctx.closePath()
      ctx.fill()
    })
    const stopTex = createCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#dc2626'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(28, 52, 72, 24)
    })
    for (const [sx, tex] of [
      [-8.1, keepLeftTex],
      [-7.15, stopTex],
    ] as [number, THREE.CanvasTexture][]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.9, 8), poleMat)
      pole.position.set(sx, 1.65, 1.35)
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.38, 20),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }),
      )
      disc.position.set(sx, 2.85, 1.4)
      l3.add(pole, disc)
    }
    this.group.add(l3)
    this.layers.push(l3)

    // === LAYER 4: Boyolali Civic Mosque Minaret (Photo 5) + Foreground Garden Ferns ===
    const l4 = new THREE.Group()
    const minaret = new THREE.Group()
    minaret.position.set(-2.4, 0.2, -13.5)
    const mShaft = new THREE.Mesh(new THREE.BoxGeometry(1.45, 10.6, 1.45), creamMat)
    mShaft.position.y = 5.3
    mShaft.castShadow = true
    const mTeal = new THREE.MeshStandardMaterial({ color: '#1b6d7c', roughness: 0.45 })
    const mTop = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.8, 1.65), mTeal)
    mTop.position.y = 11.0
    const mDome = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12), mTeal)
    mDome.scale.set(1, 1.35, 1)
    mDome.position.y = 12.45
    minaret.add(mShaft, mTop, mDome)
    l4.add(minaret)

    for (const fx of [-10.8, 10.8]) {
      const fern = createTropicalFern(1.1)
      fern.position.set(fx, 0.34, -2.5)
      l4.add(fern)
    }
    this.group.add(l4)
    this.layers.push(l4)
  }

  update(progress: number, _time: number) {
    this.layers.forEach((layer, idx) => {
      const lp = layerProgress('worldWeb', progress, idx)
      applyLayerReveal(layer, lp, 0, 1.4)
    })
  }
}
