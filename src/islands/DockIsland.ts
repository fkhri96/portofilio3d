import * as THREE from 'three'
import { mountHybridGlb } from '../engine/glb'
import { getMaterials } from '../engine/materials'
import { musicBus } from '../film/journey'
import { createRealisticTree, createStreetLamp } from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { createCanvasTexture } from './kit'

/**
 * Stop 01 — Gardu Pandang New Selo, Boyolali (Hero · Subuh / Fajar)
 * Teras kayu jati & pendopo genteng menghadap lembah berkabut dan Gunung Merapi–Merbabu,
 * dilengkapi meja kerja Ael, Gramofon koper realistis, dan prasasti batu andesit.
 */
export class DockIsland {
  readonly group = new THREE.Group()
  private readonly vinylGroup = new THREE.Group()
  private readonly tonearmPivot = new THREE.Group()
  private readonly musicNotes: THREE.Mesh[] = []

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.selo)
    const mats = getMaterials()

    // Retaining stone terrace foundation grounded into Selo hillside
    const foundation = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.8, 3.2, 24), mats.andesite)
    foundation.position.y = -1.45
    foundation.receiveShadow = true
    foundation.castShadow = true
    this.group.add(foundation)

    // Raised teak timber viewing deck (Gardu Pandang)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.32, 7.6), mats.teakWood)
    deck.position.set(0, 0.16, -0.4)
    deck.receiveShadow = true
    deck.castShadow = true
    this.group.add(deck)

    // Wooden safety railing along the valley cliff edge
    const railGroup = new THREE.Group()
    for (let i = -4; i <= 4; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.05, 0.11), mats.darkWood)
      post.position.set(i * 1.02, 0.72, -4.05)
      post.castShadow = true
      railGroup.add(post)
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.09, 0.14), mats.teakWood)
    topRail.position.set(0, 1.24, -4.05)
    topRail.castShadow = true
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.06, 0.08), mats.darkWood)
    midRail.position.set(0, 0.78, -4.05)
    railGroup.add(topRail, midRail)
    this.group.add(railGroup)

    // Javanese Pendopo Timber Canopy (open front so camera has unobstructed framing)
    const pendopo = new THREE.Group()
    pendopo.position.set(0.2, 0.32, 0.2)
    for (const px of [-3.4, 3.4]) {
      for (const pz of [-2.4, 2.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.6, 12), mats.darkWood)
        col.position.set(px, 1.8, pz)
        col.castShadow = true
        col.receiveShadow = true
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.46), mats.andesite)
        plinth.position.set(px, 0.17, pz)
        pendopo.add(col, plinth)
      }
    }
    // Two-tier Javanese Joglo terracotta roof
    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.35, 4), mats.terracotta)
    lowerRoof.rotation.y = Math.PI / 4
    lowerRoof.position.y = 4.15
    lowerRoof.castShadow = true
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.45, 4), mats.terracotta)
    upperRoof.rotation.y = Math.PI / 4
    upperRoof.position.y = 5.25
    upperRoof.castShadow = true
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 0.55, 10), mats.brushedBrass)
    crown.position.y = 6.15
    pendopo.add(lowerRoof, upperRoof, crown)

    // Warm Javanese hanging brass pendant lamp inside the pendopo
    const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), mats.brushedBrass)
    lampCord.position.set(0, 3.35, 0)
    const lampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 12),
      new THREE.MeshStandardMaterial({
        color: '#fff4d4',
        emissive: '#ffae42',
        emissiveIntensity: 2.6,
        roughness: 0.2,
      }),
    )
    lampBulb.position.set(0, 2.88, 0)
    const pendopoLight = new THREE.PointLight('#ffbb66', 6.5, 14, 1.6)
    pendopoLight.position.set(0, 2.75, 0)
    pendopo.add(lampCord, lampBulb, pendopoLight)
    this.group.add(pendopo)

    // Realistic Coding Desk + Monitor
    this.group.add(this.buildDesk(mats))

    // Realistic Brass & Leather Suitcase Gramofon (with Hybrid GLB slot)
    const gramo = this.buildGramofon(mats)
    gramo.position.set(2.35, 0.32, 0.85)
    gramo.rotation.y = -0.52
    this.group.add(gramo)
    void mountHybridGlb({
      url: '/models/gramofon.glb',
      targetSize: 1.45,
      fallback: gramo,
      parent: this.group,
      position: new THREE.Vector3(2.35, 0.32, 0.85),
      rotationY: -0.52,
    })

    // Etched Andesite Stone Landmark Plaque ("NEW SELO · BOYOLALI")
    this.group.add(this.buildBoyolaliPlaque(mats))

    // Ornamental Streetlamp & Highland Cemara Pines framing Selo
    const lamp = createStreetLamp(3.8, true)
    lamp.position.set(-4.6, 0.0, -2.5)
    this.group.add(lamp)

    const p1 = createRealisticTree(1.25, 'pine', -0.4)
    p1.position.set(-6.4, -0.4, -4.5)
    const p2 = createRealisticTree(1.15, 'pine', 0.3)
    p2.position.set(6.8, -0.35, -3.6)
    const p3 = createRealisticTree(0.95, 'broad', 0.1)
    p3.position.set(-5.8, -0.2, 3.2)
    this.group.add(p1, p2, p3)
  }

  private buildDesk(mats: ReturnType<typeof getMaterials>): THREE.Group {
    const desk = new THREE.Group()
    desk.position.set(-0.35, 0.32, 0.35)
    desk.rotation.y = 0.14

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.1, 1.15), mats.teakWood)
    top.position.y = 0.88
    top.castShadow = true
    top.receiveShadow = true
    desk.add(top)

    const steelMat = new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.4, metalness: 0.72 })
    for (const lx of [-1.05, 1.05]) {
      const legFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.92), steelMat)
      legFrame.position.set(lx, 0.44, 0)
      legFrame.castShadow = true
      desk.add(legFrame)
    }

    const screenTex = createCanvasTexture(512, 320, (ctx, w, h) => {
      ctx.fillStyle = '#0c1220'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#162033'
      ctx.fillRect(0, 0, w, 34)
      ;['#ef4444', '#f59e0b', '#22c55e'].forEach((c, i) => {
        ctx.fillStyle = c
        ctx.beginPath()
        ctx.arc(20 + i * 18, 17, 5, 0, Math.PI * 2)
        ctx.fill()
      })
      ctx.fillStyle = '#94a3b8'
      ctx.font = '600 13px monospace'
      ctx.fillText('boyolali-portfolio · AelController.php', 82, 22)

      const lines = [
        ['#c084fc', 'Route::post(', '#38bdf8', '"/api/topup"', '#e2e8f0', ', [AelSTR::class]);'],
        ['#94a3b8', '// Boyolali, Jawa Tengah · Universitas Boyolali'],
        ['#4ade80', 'const ', '#f8fafc', 'daerah', '#f59e0b', ' = "Kabupaten Boyolali";'],
        ['#fbbf24', 'local ', '#f8fafc', 'waduk', '#94a3b8', ' = RobloxStudio:Load("Cengklik")'],
        ['#38bdf8', 'return ', '#e2e8f0', 'response()->json(["ready" => true]);'],
      ]
      ctx.font = '500 14px monospace'
      lines.forEach((parts, idx) => {
        let x = 22
        const y = 78 + idx * 36
        for (let k = 0; k < parts.length; k += 2) {
          ctx.fillStyle = parts[k]
          ctx.fillText(parts[k + 1], x, y)
          x += ctx.measureText(parts[k + 1]).width
        }
      })
    })

    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.1), steelMat)
    stand.position.set(0, 1.09, -0.26)
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.94, 0.06), steelMat)
    bezel.position.set(0, 1.56, -0.24)
    bezel.castShadow = true
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.44, 0.84),
      new THREE.MeshBasicMaterial({ map: screenTex }),
    )
    panel.position.set(0, 1.56, -0.205)

    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.035, 0.24), steelMat)
    kb.position.set(-0.08, 0.95, 0.16)
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.07, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: '#e7e2d9', roughness: 0.35 }),
    )
    mug.position.set(0.76, 1.01, 0.18)

    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.64), mats.darkWood)
    chairSeat.position.set(0, 0.52, 0.88)
    chairSeat.castShadow = true
    const chairLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 0.5, 12), steelMat)
    chairLeg.position.set(0, 0.25, 0.88)

    desk.add(stand, bezel, panel, kb, mug, chairSeat, chairLeg)
    return desk
  }

  private buildGramofon(mats: ReturnType<typeof getMaterials>): THREE.Group {
    const g = new THREE.Group()
    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#4a2520',
      roughness: 0.58,
      metalness: 0.08,
    })

    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.86), mats.darkWood)
    stand.position.y = 0.31
    stand.castShadow = true
    stand.receiveShadow = true
    g.add(stand)

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.78), leatherMat)
    body.position.y = 0.74
    body.castShadow = true
    g.add(body)

    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.66, 0.07), leatherMat)
    lid.position.set(0, 1.13, -0.39)
    lid.rotation.x = -0.16
    lid.castShadow = true
    g.add(lid)

    for (const sx of [-0.26, 0.26]) {
      const spkRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 10, 24), mats.brushedBrass)
      spkRing.position.set(sx, 1.12, -0.34)
      spkRing.rotation.x = -0.16
      g.add(spkRing)
    }

    this.vinylGroup.position.set(-0.08, 0.88, 0.02)
    const platter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.028, 32),
      new THREE.MeshStandardMaterial({ color: '#111218', roughness: 0.24, metalness: 0.35 }),
    )
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.032, 24),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45 }),
    )
    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.035, 0.22),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3 }),
    )
    mark.position.z = 0.12
    this.vinylGroup.add(platter, label, mark)
    g.add(this.vinylGroup)

    this.tonearmPivot.position.set(0.35, 0.91, -0.2)
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.11, 12), mats.brushedBrass)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 8), mats.brushedBrass)
    arm.rotation.x = Math.PI / 2
    arm.position.set(0, 0.045, 0.2)
    this.tonearmPivot.add(pivot, arm)
    this.tonearmPivot.rotation.y = -0.45
    g.add(this.tonearmPivot)

    const noteMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.8,
    })
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), noteMat)
      m.visible = false
      this.musicNotes.push(m)
      g.add(m)
    }

    return g
  }

  private buildBoyolaliPlaque(mats: ReturnType<typeof getMaterials>): THREE.Group {
    const g = new THREE.Group()
    g.position.set(-2.95, 0.32, -1.75)
    g.rotation.y = 0.56

    const stone = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.12, 0.28), mats.andesite)
    stone.position.y = 0.56
    stone.castShadow = true
    stone.receiveShadow = true
    g.add(stone)

    const tex = createCanvasTexture(420, 260, (ctx, w, h) => {
      ctx.fillStyle = '#1a1f29'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#d9a452'
      ctx.lineWidth = 6
      ctx.strokeRect(10, 10, w - 20, h - 20)
      ctx.fillStyle = '#d9a452'
      ctx.font = '700 18px monospace'
      ctx.fillText('NEW SELO · KAB. BOYOLALI', 26, 52)
      ctx.fillStyle = '#f8fafc'
      ctx.font = '700 34px sans-serif'
      ctx.fillText('Ael · @fkhri96', 26, 114)
      ctx.fillStyle = '#cbd5e1'
      ctx.font = '500 18px sans-serif'
      ctx.fillText('Lereng Merapi – Merbabu, Jateng', 26, 162)
      ctx.fillStyle = '#94a3b8'
      ctx.font = '500 16px monospace'
      ctx.fillText('1.600 MDPL · Full-Stack & Roblox', 26, 206)
    })

    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), new THREE.MeshBasicMaterial({ map: tex }))
    face.position.set(0, 0.58, 0.145)
    g.add(face)
    return g
  }

  update(time: number, dt: number) {
    const playing = musicBus.get().playing
    const targetArm = playing ? 0.34 : -0.45
    this.tonearmPivot.rotation.y += (targetArm - this.tonearmPivot.rotation.y) * Math.min(1, dt * 4.5)
    if (playing) this.vinylGroup.rotation.y -= dt * 2.4

    this.musicNotes.forEach((n, i) => {
      n.visible = playing
      if (playing) {
        const cyc = (time * 0.65 + i * 0.25) % 1
        n.position.set(-0.1 + Math.sin(time * 2.5 + i * 1.9) * 0.35, 1.2 + cyc * 1.35, -0.1)
        n.scale.setScalar(Math.max(0.01, Math.sin(cyc * Math.PI)))
      }
    })
  }
}
