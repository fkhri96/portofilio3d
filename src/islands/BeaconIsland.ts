import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import {
  createMossyBoulder,
  createRealisticTree,
  createStreetLamp,
  createTropicalFern,
} from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { buildJogloRoof } from './AiIsland'

/**
 * Stop 07 — Pendopo Bukit Senja Boyolali (Malam Bintang · Contact)
 * Pendopo Joglo kayu jati otentik di puncak bukit batu andesit dengan pagar parapet,
 * menara pandang kolonial berlentera hangat, dan gemerlap lampu kota Boyolali di lembah.
 */
export class BeaconIsland {
  readonly group = new THREE.Group()
  private readonly beamGroup = new THREE.Group()
  private readonly townLights: THREE.Points

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.pendopo)
    const mats = getMaterials()

    // 1. Dressed Stone Hilltop Veranda with Low Retaining Parapet & Entrance Steps
    const veranda = new THREE.Mesh(new THREE.CylinderGeometry(8.0, 9.4, 2.2, 36), mats.andesite)
    veranda.position.y = -0.95
    veranda.receiveShadow = true
    veranda.castShadow = true
    const deckSlab = new THREE.Mesh(new THREE.CylinderGeometry(7.7, 7.85, 0.22, 36), mats.plaster)
    deckSlab.position.y = 0.2
    deckSlab.receiveShadow = true
    this.group.add(veranda, deckSlab)

    // Low perimeter stone curb around hilltop deck
    const parapetRing = new THREE.Mesh(new THREE.TorusGeometry(7.65, 0.24, 8, 36), mats.andesite)
    parapetRing.rotation.x = Math.PI / 2
    parapetRing.position.y = 0.48
    this.group.add(parapetRing)

    // 2. Authentic Javanese Pendopo Joglo Sanctuary
    const pendopo = new THREE.Group()
    pendopo.position.set(-1.1, 0.3, -0.3)

    const batur = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 5.8), mats.andesite)
    batur.position.y = 0.15
    batur.receiveShadow = true
    pendopo.add(batur)

    // Carved teak pillars on andesite umpak bases
    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-2.0, 2.0]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.34, 8), mats.andesite)
        foot.position.set(sx, 0.45, sz)
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.1, 0.22), mats.teakWood)
        col.position.set(sx, 2.1, sz)
        col.castShadow = true
        pendopo.add(foot, col)
      }
    }

    const jogloRoof = buildJogloRoof(7.2, mats)
    jogloRoof.position.y = 3.65
    pendopo.add(jogloRoof)

    // Warm hanging Javanese brass lantern inside pendopo
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), mats.brushedBrass)
    chain.position.y = 3.35
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      new THREE.MeshStandardMaterial({
        color: '#fff3d1',
        emissive: '#ffad42',
        emissiveIntensity: 2.8,
        roughness: 0.2,
      }),
    )
    bulb.position.y = 2.75
    const warmLight = new THREE.PointLight('#ffbb66', 10.5, 20, 1.45)
    warmLight.position.y = 2.6
    pendopo.add(chain, bulb, warmLight)

    // Teak viewing bench with backrest
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.58), mats.teakWood)
    seat.position.set(0, 0.72, 0.45)
    seat.castShadow = true
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.09), mats.teakWood)
    back.position.set(0, 1.02, 0.7)
    back.rotation.x = 0.15
    pendopo.add(seat, back)
    this.group.add(pendopo)

    // 3. Realistic Stone-and-Plaster Highland Observation Watchtower & Warm Beacon
    const tower = new THREE.Group()
    tower.position.set(3.8, 0.3, -2.0)

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), mats.andesite)
    plinth.position.y = 0.8
    plinth.castShadow = true
    plinth.receiveShadow = true

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.75, 4.2, 1.75), mats.plaster)
    shaft.position.y = 3.7
    shaft.castShadow = true
    shaft.receiveShadow = true

    // Wooden observation balcony deck & handrail around lantern room
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.2, 2.45), mats.darkWood)
    balcony.position.y = 5.8
    balcony.castShadow = true

    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.95, 12),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fbbf24',
        emissiveIntensity: 2.5,
        roughness: 0.16,
      }),
    )
    lanternGlass.position.y = 6.38

    const towerCap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.72, 4), mats.terracotta)
    towerCap.rotation.y = Math.PI / 4
    towerCap.position.y = 7.18
    towerCap.castShadow = true

    tower.add(plinth, shaft, balcony, lanternGlass, towerCap)

    // Soft sweeping warm twilight beacon light
    this.beamGroup.position.set(0, 6.38, 0)
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    const cone = new THREE.ConeGeometry(2.6, 20, 16, 1, true)
    cone.translate(0, -10, 0)
    cone.rotateZ(Math.PI / 2)
    const b1 = new THREE.Mesh(cone, beamMat)
    const b2 = new THREE.Mesh(cone, beamMat)
    b2.rotation.y = Math.PI
    this.beamGroup.add(b1, b2)
    tower.add(this.beamGroup)
    this.group.add(tower)

    // 4. Heritage Streetlamps, Botanical Highland Pines, Mossy Rocks & Ferns
    const lamp = createStreetLamp(3.8, true)
    lamp.position.set(-4.8, 0.3, 2.5)
    const t1 = createRealisticTree(1.3, 'pine', -0.3)
    t1.position.set(-7.2, -0.3, -3.4)
    const t2 = createRealisticTree(1.2, 'pine', 0.2)
    t2.position.set(7.0, -0.3, 1.8)
    const rock = createMossyBoulder(1.1, 7.2)
    rock.position.set(5.4, 0.1, 4.4)
    const fern = createTropicalFern(1.1)
    fern.position.set(-5.8, 0.25, -4.6)
    this.group.add(lamp, t1, t2, rock, fern)

    // Warm distant valley lights twinkling below in the Boyolali evening
    const count = 90
    const pts = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.sin(i * 19.3) * 0.5 + (i % 7) * 0.08 - 0.25) * 95
      pts[i * 3 + 1] = -3.8 + (i % 5) * 0.35
      pts[i * 3 + 2] = -28 - (i / count) * 65
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
    this.townLights = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: '#ffd28a',
        size: 0.85,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    )
    this.group.add(this.townLights)
  }

  update(_time: number, dt: number) {
    this.beamGroup.rotation.y += dt * 0.32
  }
}
