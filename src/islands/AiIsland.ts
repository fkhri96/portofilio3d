import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { layerProgress } from '../film/journey'
import {
  createMossyBoulder,
  createRealisticTree,
  createStreetLamp,
  createTropicalFern,
} from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { applyLayerReveal, createCanvasTexture } from './kit'

/** Authentic Javanese Joglo dual-tier pitched terracotta roof with wooden eaves, fascia beams & brass mustaka */
export function buildJogloRoof(
  span: number,
  mats: ReturnType<typeof getMaterials>,
): THREE.Group {
  const g = new THREE.Group()

  // Timber perimeter ring beams (blandar)
  const beamW = span * 0.72
  const beamMat = mats.darkWood
  for (const sz of [-beamW / 2, beamW / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(beamW + 0.35, 0.24, 0.22), beamMat)
    b.position.set(0, 0, sz)
    b.castShadow = true
    g.add(b)
  }
  for (const sx of [-beamW / 2, beamW / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, beamW + 0.35), beamMat)
    b.position.set(sx, 0, 0)
    b.castShadow = true
    g.add(b)
  }

  // Shallow wide outer Joglo veranda eaves (emperan — frustum with crisp 4-sided ridges!)
  const outerGeo = new THREE.CylinderGeometry(span * 0.34, span * 0.74, span * 0.16, 4)
  outerGeo.rotateY(Math.PI / 4)
  const outerRoof = new THREE.Mesh(outerGeo, mats.terracotta)
  outerRoof.position.y = span * 0.08 + 0.08
  outerRoof.castShadow = true
  outerRoof.receiveShadow = true
  g.add(outerRoof)

  // Wooden underside soffit & fascia trim
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(span * 0.98, 0.09, span * 0.98), mats.teakWood)
  soffit.position.y = 0.06
  g.add(soffit)

  // Steep central Joglo crown (brunjung) with curved ridge silhouette
  const midGeo = new THREE.CylinderGeometry(span * 0.05, span * 0.35, span * 0.3, 4)
  midGeo.rotateY(Math.PI / 4)
  const midRoof = new THREE.Mesh(midGeo, mats.terracotta)
  midRoof.position.y = span * 0.16 + span * 0.15 + 0.05
  midRoof.castShadow = true
  g.add(midRoof)

  // Brass Javanese Mustaka rooftop ornament
  const mustakaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.16, 8), mats.brushedBrass)
  mustakaBase.position.y = span * 0.46 + 0.06
  const mustakaTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 8), mats.brushedBrass)
  mustakaTip.position.y = span * 0.46 + 0.36
  g.add(mustakaBase, mustakaTip)

  return g
}

/**
 * Stop 03 — Terasering Cepogo & Pendopo Ilmu AI (Pagi Terang)
 * Lereng batu andesit bertingkat realistis khas Cepogo, Boyolali dengan tangga batu,
 * pakis tropis, pepohonan botanis, dan Pendopo Joglo kayu jati–kaca untuk Asisten Belajar AI.
 */
export class AiIsland {
  readonly group = new THREE.Group()
  private readonly layers: THREE.Group[] = []
  private readonly holoCore = new THREE.Group()
  private readonly docCards: THREE.Mesh[] = []

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.cepogo)
    const mats = getMaterials()

    // 1. Sculpted Organic Dry-Stone Cepogo Highland Terraces with Stone Entrance Stairs
    const terraceSpecs = [
      { r: 11.8, y: -1.0, h: 1.25 },
      { r: 9.4, y: -0.15, h: 0.92 },
      { r: 7.4, y: 0.42, h: 0.52 },
    ]
    for (const ts of terraceSpecs) {
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(ts.r, ts.r + 0.55, ts.h, 36), mats.andesite)
      wall.position.y = ts.y
      wall.receiveShadow = true
      wall.castShadow = true
      const rim = new THREE.Mesh(new THREE.TorusGeometry(ts.r + 0.04, 0.14, 8, 36), mats.andesite)
      rim.rotation.x = Math.PI / 2
      rim.position.y = ts.y + ts.h / 2
      const grassTop = new THREE.Mesh(new THREE.CylinderGeometry(ts.r - 0.15, ts.r, 0.14, 36), mats.grass)
      grassTop.position.y = ts.y + ts.h / 2 + 0.04
      grassTop.receiveShadow = true
      this.group.add(wall, rim, grassTop)
    }

    // Carved stone garden steps climbing up the front of the Cepogo terraces
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.55), mats.andesite)
      step.position.set(0, -0.82 + i * 0.28, 10.6 - i * 0.52)
      step.castShadow = true
      step.receiveShadow = true
      this.group.add(step)
    }

    // Botanical highland trees, mossy rocks, ferns & warm iron garden lamps
    const t1 = createRealisticTree(1.3, 'broad', 0.15)
    t1.position.set(8.6, 0.25, -4.4)
    const t2 = createRealisticTree(1.25, 'pine', -0.2)
    t2.position.set(-8.8, 0.25, -3.6)
    const lamp1 = createStreetLamp(3.8, true)
    lamp1.position.set(5.4, 0.68, 4.4)
    const lamp2 = createStreetLamp(3.8, true)
    lamp2.position.set(-5.4, 0.68, 4.4)
    this.group.add(t1, t2, lamp1, lamp2)

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4
      const boulder = createMossyBoulder(0.65 + (i % 3) * 0.2, i * 2.1 + 3)
      boulder.position.set(Math.cos(ang) * 9.8, -0.1, Math.sin(ang) * 9.8)
      const fern = createTropicalFern(0.85 + (i % 2) * 0.25)
      fern.position.set(Math.cos(ang + 0.25) * 8.4, 0.3, Math.sin(ang + 0.25) * 8.4)
      this.group.add(boulder, fern)
    }

    // === 5-Layer Authentic Javanese Pendopo Joglo Ilmu AI ===
    const buildRoot = new THREE.Group()
    buildRoot.position.y = 0.72
    this.group.add(buildRoot)

    // LAYER 0: Two-Step Dressed Andesite Joglo Foundation (Batur) & Center Floor
    const l0 = new THREE.Group()
    const batur1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.36, 9.6), mats.andesite)
    batur1.position.y = 0.18
    batur1.receiveShadow = true
    batur1.castShadow = true
    const batur2 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.28, 8.2), mats.plaster)
    batur2.position.y = 0.48
    batur2.receiveShadow = true
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.72, 0.85, 24), mats.darkWood)
    tableBase.position.y = 1.02
    tableBase.castShadow = true
    l0.add(batur1, batur2, tableBase)
    buildRoot.add(l0)
    this.layers.push(l0)

    // LAYER 1: Authentic Javanese Soko Guru (4 Tall Center Pillars) + 8 Perimeter Teak Columns on Stone Umpak
    const l1 = new THREE.Group()
    const pillarPos: [number, number, boolean][] = [
      // 4 central Soko Guru pillars
      [-1.85, -1.85, true],
      [1.85, -1.85, true],
      [-1.85, 1.85, true],
      [1.85, 1.85, true],
      // 8 outer emperan veranda pillars
      [-3.55, -3.55, false],
      [0, -3.55, false],
      [3.55, -3.55, false],
      [-3.55, 0, false],
      [3.55, 0, false],
      [-3.55, 3.55, false],
      [0, 3.55, false],
      [3.55, 3.55, false],
    ]
    for (const [px, pz, isGuru] of pillarPos) {
      const umpak = new THREE.Mesh(
        new THREE.CylinderGeometry(isGuru ? 0.24 : 0.18, isGuru ? 0.32 : 0.24, 0.38, 8),
        mats.andesite,
      )
      umpak.position.set(px, 0.78, pz)
      const h = isGuru ? 3.55 : 2.95
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(isGuru ? 0.24 : 0.18, h, isGuru ? 0.24 : 0.18),
        mats.teakWood,
      )
      col.position.set(px, 0.94 + h / 2, pz)
      col.castShadow = true
      l1.add(umpak, col)
    }
    buildRoot.add(l1)
    this.layers.push(l1)

    // LAYER 2: Authentic Two-Tier Javanese Joglo Roof + Warm Hanging Brass Ceiling Lamp
    const l2 = new THREE.Group()
    const jogloRoof = buildJogloRoof(9.6, mats)
    jogloRoof.position.y = 3.85
    l2.add(jogloRoof)

    // Warm Javanese brass pendant lantern under the Joglo center
    const pendant = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      new THREE.MeshStandardMaterial({
        color: '#fff6d8',
        emissive: '#ffbd59',
        emissiveIntensity: 2.2,
      }),
    )
    pendant.position.y = 3.6
    const interiorGlow = new THREE.PointLight('#ffca78', 7.5, 14, 1.5)
    interiorGlow.position.y = 3.2
    l2.add(pendant, interiorGlow)
    buildRoot.add(l2)
    this.layers.push(l2)

    // LAYER 3: Illuminated Architectural AI Study Console (Asisten Belajar AI — Gemini + Citations)
    const l3 = new THREE.Group()
    const screenTex = createCanvasTexture(512, 320, (ctx, w, h) => {
      ctx.fillStyle = '#0b1224'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 4
      ctx.strokeRect(8, 8, w - 16, h - 16)
      ctx.fillStyle = '#38bdf8'
      ctx.font = '700 22px monospace'
      ctx.fillText('ASISTEN BELAJAR AI · GEMINI', 28, 52)
      ctx.fillStyle = '#f8fafc'
      ctx.font = '700 32px sans-serif'
      ctx.fillText('Ringkasan PDF + Sitasi', 28, 108)
      ctx.fillStyle = '#94a3b8'
      ctx.font = '500 20px sans-serif'
      ctx.fillText('• Poin Penting   • TL;DR', 28, 162)
      ctx.fillText('• Action Items   • Tanya Bebas', 28, 198)
      ctx.fillStyle = '#34d399'
      ctx.font = '700 20px monospace'
      ctx.fillText('LIVE · asistenael.vercel.app', 28, 272)
    })
    const mainDisplay = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 1.48),
      new THREE.MeshBasicMaterial({ map: screenTex, side: THREE.DoubleSide }),
    )
    mainDisplay.position.set(0, 2.25, 0)
    this.holoCore.add(mainDisplay)
    l3.add(this.holoCore)

    // Sleek floating citation cards orbiting smoothly around the study table
    const cardTex = createCanvasTexture(256, 320, (ctx, w, h) => {
      ctx.fillStyle = '#faf6ee'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#3b82f6'
      ctx.fillRect(24, 28, 110, 14)
      ctx.fillStyle = '#cbd5e1'
      for (let r = 0; r < 7; r++) {
        ctx.fillRect(24, 68 + r * 30, w - 48 - (r % 3) * 28, 10)
      }
    })
    const cardMat = new THREE.MeshStandardMaterial({
      map: cardTex,
      roughness: 0.5,
      side: THREE.DoubleSide,
    })
    for (let i = 0; i < 6; i++) {
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.62), cardMat)
      this.docCards.push(card)
      l3.add(card)
    }
    buildRoot.add(l3)
    this.layers.push(l3)

    // LAYER 4: Low Teak Veranda Benches & Warm Corner Spotlights
    const l4 = new THREE.Group()
    for (const [bx, bz, ry] of [
      [-2.8, 0, Math.PI / 2],
      [2.8, 0, -Math.PI / 2],
    ]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.56), mats.teakWood)
      bench.position.set(bx, 1.05, bz)
      bench.rotation.y = ry
      bench.castShadow = true
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.48), mats.darkWood)
      leg1.position.set(bx, 0.82, bz - 0.65)
      const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.48), mats.darkWood)
      leg2.position.set(bx, 0.82, bz + 0.65)
      l4.add(bench, leg1, leg2)
    }
    buildRoot.add(l4)
    this.layers.push(l4)
  }

  update(progress: number, time: number) {
    this.layers.forEach((layer, idx) => {
      const lp = layerProgress('worldAi', progress, idx)
      applyLayerReveal(layer, lp, 0, 1.3)
    })

    this.holoCore.rotation.y = Math.sin(time * 0.45) * 0.35
    this.holoCore.position.y = Math.sin(time * 1.4) * 0.08

    this.docCards.forEach((pg, i) => {
      const ang = -time * 0.32 + (i / this.docCards.length) * Math.PI * 2
      const r = 2.65 + (i % 2) * 0.35
      pg.position.set(Math.cos(ang) * r, 2.0 + Math.sin(time * 1.1 + i) * 0.25, Math.sin(ang) * r)
      pg.rotation.set(0.12, -ang + Math.PI / 2, 0)
    })
  }
}
