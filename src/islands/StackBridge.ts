import * as THREE from 'three'
import { PROFILE } from '../data/profile'
import { getMaterials } from '../engine/materials'
import { createStreetLamp } from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'

interface StreamOrb {
  mesh: THREE.Mesh
  offset: number
  speed: number
  side: number
}

/**
 * Stop 05 — Koridor Jalan Raya Boyolali (Sore Emas · Tech Stack & Alur Request)
 * Jalan beraspal & trotoar andesit menanjak di lereng Boyolali yang dipagari lampu jalan
 * dan 5 gerbang kaca-baja kategori Tech Stack dengan arus paket cahaya Request/Response.
 */
export class StackBridge {
  readonly group = new THREE.Group()
  private readonly path: THREE.CatmullRomCurve3
  private readonly orbs: StreamOrb[] = []
  private readonly gateGlows: THREE.Mesh[] = []

  constructor() {
    const mats = getMaterials()
    const start = BOYOLALI_SITES.corridorStart
    const end = BOYOLALI_SITES.corridorEnd
    const m1 = new THREE.Vector3().lerpVectors(start, end, 0.35).add(new THREE.Vector3(2.0, 0.35, 0))
    const m2 = new THREE.Vector3().lerpVectors(start, end, 0.72).add(new THREE.Vector3(-1.5, 0.25, 0))
    this.path = new THREE.CatmullRomCurve3([start, m1, m2, end])

    const steelMat = new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.38, metalness: 0.78 })
    const up = new THREE.Vector3(0, 1, 0)

    // Grounded realistic asphalt road + stone curbs along the Boyolali slope
    const segments = 28
    for (let i = 0; i <= segments; i++) {
      const u = i / segments
      const pt = this.path.getPoint(u)
      const tan = this.path.getTangent(u).normalize()
      const seg = new THREE.Group()
      seg.position.copy(pt)
      seg.lookAt(pt.clone().add(tan))

      const road = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 2.0), mats.asphalt)
      road.position.y = -0.05
      road.receiveShadow = true
      const curbL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.56, 2.0), mats.andesite)
      curbL.position.set(-2.7, 0.02, 0)
      curbL.receiveShadow = true
      const curbR = curbL.clone()
      curbR.position.x = 2.7
      seg.add(road, curbL, curbR)
      this.group.add(seg)
    }

    // 5 Modern Javanese-Industrial Steel & Glass Tech Gates
    PROFILE.skillGates.forEach((gate, i) => {
      const u = (i + 0.5) / PROFILE.skillGates.length
      const pt = this.path.getPoint(u)
      const tan = this.path.getTangent(u).normalize()
      const g = new THREE.Group()
      g.position.copy(pt)
      g.lookAt(pt.clone().add(tan))

      const glowMat = new THREE.MeshStandardMaterial({
        color: gate.accent,
        emissive: gate.accent,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })

      for (const sx of [-2.85, 2.85]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.65), mats.andesite)
        plinth.position.set(sx, 0.42, 0)
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.4, 0.36), steelMat)
        col.position.set(sx, 2.6, 0)
        col.castShadow = true
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.6, 0.42), glowMat)
        strip.position.set(sx, 2.6, 0)
        g.add(plinth, col, strip)
      }

      const beam = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.34, 0.42), steelMat)
      beam.position.set(0, 4.85, 0)
      beam.castShadow = true
      const glassFin = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.55, 0.08), mats.glass)
      glassFin.position.set(0, 4.42, 0)
      const glowBar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.08, 0.46), glowMat)
      glowBar.position.set(0, 4.85, 0)
      this.gateGlows.push(glowBar)

      g.add(beam, glassFin, glowBar)

      // Streetlamp alongside alternating gates
      const lamp = createStreetLamp(4.0, i % 2 === 0)
      lamp.position.set(i % 2 === 0 ? 3.55 : -3.55, 0.15, -1.8)
      g.add(lamp)

      this.group.add(g)
    })

    // Side fiber-optic data rails carrying glowing Request/Response packets
    const railL: THREE.Vector3[] = []
    const railR: THREE.Vector3[] = []
    for (let i = 0; i <= 36; i++) {
      const u = i / 36
      const pt = this.path.getPoint(u)
      const tan = this.path.getTangent(u).normalize()
      const right = new THREE.Vector3().crossVectors(tan, up).normalize()
      railL.push(pt.clone().addScaledVector(right, -2.5).add(new THREE.Vector3(0, 1.05, 0)))
      railR.push(pt.clone().addScaledVector(right, 2.5).add(new THREE.Vector3(0, 1.05, 0)))
    }
    const railMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.55,
    })
    this.group.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railL), 40, 0.04, 6, false), railMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railR), 40, 0.04, 6, false), railMat),
    )

    const orbGeo = new THREE.SphereGeometry(0.15, 12, 12)
    for (let i = 0; i < 12; i++) {
      const req = i % 2 === 0
      const mesh = new THREE.Mesh(
        orbGeo,
        new THREE.MeshStandardMaterial({
          color: req ? '#4ade80' : '#fbbf24',
          emissive: req ? '#22c55e' : '#f59e0b',
          emissiveIntensity: 1.9,
        }),
      )
      this.orbs.push({ mesh, offset: i / 12, speed: req ? 0.14 : -0.12, side: req ? -1 : 1 })
      this.group.add(mesh)
    }
  }

  update(time: number) {
    const up = new THREE.Vector3(0, 1, 0)
    const right = new THREE.Vector3()
    for (const o of this.orbs) {
      let u = (o.offset + time * o.speed) % 1
      if (u < 0) u += 1
      const pt = this.path.getPoint(u)
      const tan = this.path.getTangent(u).normalize()
      right.crossVectors(tan, up).normalize()
      o.mesh.position.copy(pt).addScaledVector(right, o.side * 2.5)
      o.mesh.position.y += 1.05 + Math.sin(time * 4 + o.offset * 12) * 0.08
    }
    this.gateGlows.forEach((g, i) => {
      ;(g.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + Math.sin(time * 2.1 + i) * 0.35
    })
  }
}
