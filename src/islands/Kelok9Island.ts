import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { createMossyBoulder, createTropicalFern } from '../world/Foliage'
import { applyPhotoGround } from '../world/PhotoAssets'
import { plantTrees, type TreeKind, type TreePlacement } from '../world/PhotoTrees'
import { BOYOLALI_SITES } from '../world/Terrain'

/** Extrudes a realistic elevated highway viaduct ribbon (asphalt deck, concrete box girder, red-cream Kelok 9 parapets) */
function buildCurvedViaductRibbon(
  curve: THREE.CatmullRomCurve3,
  halfWidth: number,
  segments: number,
  mats: ReturnType<typeof getMaterials>,
  redTrim: boolean,
): THREE.Group {
  const group = new THREE.Group()

  // 1. Asphalt Road Surface + Concrete Box Girder Underside
  const roadP: number[] = []
  const roadN: number[] = []
  const roadU: number[] = []
  const roadI: number[] = []

  const boxP: number[] = []
  const boxI: number[] = []

  const railLeftPts: THREE.Vector3[] = []
  const railRightPts: THREE.Vector3[] = []
  const centerLinePts: THREE.Vector3[] = []

  const up = new THREE.Vector3(0, 1, 0)
  const pt = new THREE.Vector3()
  const tan = new THREE.Vector3()
  const side = new THREE.Vector3()

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    curve.getPoint(t, pt)
    curve.getTangent(t, tan).normalize()
    side.crossVectors(up, tan).normalize()

    const lx = pt.x - side.x * halfWidth
    const lz = pt.z - side.z * halfWidth
    const rx = pt.x + side.x * halfWidth
    const rz = pt.z + side.z * halfWidth

    roadP.push(lx, pt.y, lz, rx, pt.y, rz)
    roadN.push(0, 1, 0, 0, 1, 0)
    roadU.push(0, t * 24, 1, t * 24)

    // Underside concrete box girder (tapered belly 0.65m thick)
    const blx = pt.x - side.x * (halfWidth * 0.78)
    const blz = pt.z - side.z * (halfWidth * 0.78)
    const brx = pt.x + side.x * (halfWidth * 0.78)
    const brz = pt.z + side.z * (halfWidth * 0.78)
    boxP.push(
      lx,
      pt.y - 0.04,
      lz,
      rx,
      pt.y - 0.04,
      rz,
      brx,
      pt.y - 0.75,
      brz,
      blx,
      pt.y - 0.75,
      blz,
    )

    railLeftPts.push(new THREE.Vector3(lx, pt.y + 0.42, lz))
    railRightPts.push(new THREE.Vector3(rx, pt.y + 0.42, rz))
    centerLinePts.push(new THREE.Vector3(pt.x, pt.y + 0.045, pt.z))

    if (i < segments) {
      const r0 = i * 2
      roadI.push(r0, r0 + 1, r0 + 2, r0 + 1, r0 + 3, r0 + 2)

      const b0 = i * 4
      const b1 = (i + 1) * 4
      // Right side, bottom, left side of concrete box girder
      boxI.push(
        b0 + 1,
        b0 + 2,
        b1 + 1,
        b0 + 2,
        b1 + 2,
        b1 + 1,
        b0 + 2,
        b0 + 3,
        b1 + 2,
        b0 + 3,
        b1 + 3,
        b1 + 2,
        b0 + 3,
        b0 + 0,
        b1 + 3,
        b0 + 0,
        b1 + 0,
        b1 + 3,
      )
    }
  }

  const roadGeo = new THREE.BufferGeometry()
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadP, 3))
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadN, 3))
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadU, 2))
  roadGeo.setIndex(roadI)
  const roadMesh = new THREE.Mesh(roadGeo, mats.asphalt)
  roadMesh.receiveShadow = true
  group.add(roadMesh)

  const boxGeo = new THREE.BufferGeometry()
  boxGeo.setAttribute('position', new THREE.Float32BufferAttribute(boxP, 3))
  boxGeo.setIndex(boxI)
  boxGeo.computeVertexNormals()
  const concreteMat = mats.plaster.clone()
  concreteMat.color = new THREE.Color('#dbd7ce')
  concreteMat.roughness = 0.78
  const girderMesh = new THREE.Mesh(boxGeo, concreteMat)
  girderMesh.castShadow = true
  girderMesh.receiveShadow = true
  group.add(girderMesh)

  // Signature Kelok 9 Parapet Guardrails (warm terracotta-red upper rails & cream concrete walls — Photo 2!)
  const railMat = new THREE.MeshStandardMaterial({
    color: redTrim ? '#a13a2e' : '#cfcabd',
    normalMap: mats.plaster.normalMap,
    roughness: 0.78,
    metalness: 0,
  })
  const railL = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railLeftPts), segments, 0.24, 6, false),
    railMat,
  )
  const railR = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railRightPts), segments, 0.24, 6, false),
    railMat,
  )
  railL.castShadow = true
  railR.castShadow = true
  group.add(railL, railR)

  // Crisp double-yellow highway center line
  const yellowMat = new THREE.MeshBasicMaterial({ color: '#facc15' })
  const centerLine = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(centerLinePts), segments, 0.06, 4, false),
    yellowMat,
  )
  group.add(centerLine)

  return group
}

/** V-shaped gorge rising on both flanks of the valley road */
function gorgeHeight(x: number, z: number): number {
  const wall = Math.max(0, (Math.abs(x) - 9.5) / 19.5)
  return Math.pow(wall, 1.55) * 20.5 + Math.sin(x * 0.24 + z * 0.18) * 1.35 * wall + Math.max(0, (-z - 8) * 0.16)
}

/**
 * High-Detail 3D Jembatan Layang Kelok 9 (Kabupaten Lima Puluh Kota, Sumatera Barat — Photos 1, 2, 3!)
 * Menampilkan seluruh keajaiban arsitektur Kelok 9:
 * - Ngarai hutan tropis Bukit Barisan yang curam di kiri & kanan lembah + tebing beton penahan lereng
 * - Jalan layang bertingkat berliku S & U dengan parapet merah-krem & tiang-tiang beton tinggi
 * - Ikon utama: Jembatan Pelengkung Baja Merah Parabolik (Crimson Arch Span) + kolom spandrel putih
 * - Jalan kelok lama berliku di dasar lembah tepat di bawah lengkungan jembatan layang
 */
export class Kelok9Island {
  readonly group = new THREE.Group()
  private readonly lampGlows: THREE.Mesh[] = []

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.kelok9)
    const mats = getMaterials()

    // 1. Steep Sumatran Bukit Barisan Forested Canyon Slopes framing both sides of Kelok 9
    const canyonGeo = new THREE.PlaneGeometry(58, 52, 48, 44)
    canyonGeo.rotateX(-Math.PI / 2)
    const cPos = canyonGeo.attributes.position
    const cCols = new Float32Array(cPos.count * 3)
    const cDeepJungle = new THREE.Color('#1d4724')
    const cBrightCanopy = new THREE.Color('#4c8532')
    const cConcreteSlope = new THREE.Color('#8f939a')
    const tmp = new THREE.Color()

    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i)
      const z = cPos.getZ(i)
      const h = gorgeHeight(x, z)
      cPos.setY(i, h - 1.2)

      // Stepped concrete rock-retaining slope on the left cliff bend (exact match to Photo 1 & 2!)
      const isRetainingSlope = x < -10 && x > -22 && z > -2 && z < 16 && h > 1.5 && h < 12
      const n = Math.sin(x * 0.5) * Math.cos(z * 0.5) * 0.5 + 0.5
      tmp.copy(cDeepJungle).lerp(cBrightCanopy, n * 0.72 + Math.min(1, h / 18) * 0.28)
      if (isRetainingSlope) {
        tmp.lerp(cConcreteSlope, 0.85)
      }
      cCols[i * 3] = tmp.r
      cCols[i * 3 + 1] = tmp.g
      cCols[i * 3 + 2] = tmp.b
    }
    canyonGeo.setAttribute('color', new THREE.BufferAttribute(cCols, 3))
    canyonGeo.computeVertexNormals()
    const canyonMat = applyPhotoGround(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
      { flat: 'forrest_ground_01', steep: 'rock_face_03', flatSize: 3.2, steepSize: 7, natural: 0.3, haze: 0.0016 },
    )
    const canyonMesh = new THREE.Mesh(canyonGeo, canyonMat)
    canyonMesh.receiveShadow = true
    this.group.add(canyonMesh)

    // 2. Main Elevated Multi-Tier Sweeping Viaduct Curve of Kelok 9 (S-curves + U-loop + Arch Bridge + Upper Exit!)
    const viaductCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-12.5, 2.4, 21.5), // Lower approach from foreground left
        new THREE.Vector3(-15.5, 3.6, 13.5), // Sweeping wide hairpin loop #1 (Photo 1 foreground!)
        new THREE.Vector3(-6.2, 5.1, 10.5),
        new THREE.Vector3(2.8, 6.8, 12.2), // Sweeping right curve climbing upward
        new THREE.Vector3(9.5, 8.2, 6.2),
        new THREE.Vector3(6.8, 9.6, -1.5), // Crossing straight across the ICONIC RED ARCH SPAN!
        new THREE.Vector3(-6.8, 10.2, -1.5),
        new THREE.Vector3(-11.2, 11.2, -7.2), // Upper hairpin loop #2 behind the arch (Photo 1 & 2!)
        new THREE.Vector3(-2.5, 12.2, -11.5),
        new THREE.Vector3(9.8, 13.0, -10.5),
        new THREE.Vector3(14.8, 13.8, -16.5), // Climbing out along the upper Sumatran mountain ridge!
        new THREE.Vector3(6.5, 14.8, -23.5),
      ],
      false,
      'catmullrom',
      0.5,
    )

    const viaduct = buildCurvedViaductRibbon(viaductCurve, 1.55, 150, mats, true)
    this.group.add(viaduct)

    // 3. Tall Reinforced Concrete Viaduct Piers + Hammerhead Pier Caps supporting the entire elevated loop!
    const pierMat = mats.plaster.clone()
    pierMat.color = new THREE.Color('#d2cec4')
    pierMat.roughness = 0.8
    const pierTs = [0.06, 0.14, 0.22, 0.3, 0.38, 0.46, 0.62, 0.7, 0.78, 0.86, 0.94]
    const pt = new THREE.Vector3()
    const tan = new THREE.Vector3()
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: '#ffdf9e' })
    const poleMat = new THREE.MeshStandardMaterial({ color: '#3b414c', metalness: 0.75, roughness: 0.35 })

    for (const t of pierTs) {
      viaductCurve.getPoint(t, pt)
      viaductCurve.getTangent(t, tan).normalize()
      const pierH = Math.max(2.2, pt.y + 1.4)
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, pierH, 10), pierMat)
      pier.position.set(pt.x, pt.y - pierH / 2 - 0.55, pt.z)
      pier.castShadow = true
      pier.receiveShadow = true
      this.group.add(pier)

      // Hammerhead concrete cross-beam cap directly beneath box girder
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.55, 0.82), pierMat)
      cap.position.set(pt.x, pt.y - 0.82, pt.z)
      cap.rotation.y = Math.atan2(tan.x, tan.z)
      cap.castShadow = true
      this.group.add(cap)

      // Curved viaduct streetlamp mounted along the outer guardrail
      const sideX = -tan.z * 1.45
      const sideZ = tan.x * 1.45
      const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 2.2, 6), poleMat)
      lampPole.position.set(pt.x + sideX, pt.y + 1.35, pt.z + sideZ)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lampBulbMat)
      bulb.position.set(pt.x + sideX * 0.85, pt.y + 2.42, pt.z + sideZ * 0.85)
      this.lampGlows.push(bulb)
      this.group.add(lampPole, bulb)
    }

    // 4. ICONIC KELOK 9 CRIMSON RED PARABOLIC STEEL ARCH BRIDGE (Centerpiece of Photos 1 & 2!)
    const archGroup = new THREE.Group()
    archGroup.position.set(0, 0, -1.5)
    const archRedMat = new THREE.MeshStandardMaterial({
      color: '#a92a22',
      roughness: 0.48,
      metalness: 0.25,
    })
    const spandrelWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f1efe8',
      roughness: 0.5,
      metalness: 0.25,
    })

    // Twin parallel crimson parabolic steel arch ribs springing from heavy concrete hillside abutments
    const spanHalf = 7.4
    const archCrownY = 9.0
    const archSpringY = 2.6
    const archPts: THREE.Vector3[] = []
    for (let i = 0; i <= 28; i++) {
      const u = (i / 28) * 2 - 1 // -1..1
      const ax = u * spanHalf
      const ay = archCrownY - (archCrownY - archSpringY) * (u * u)
      archPts.push(new THREE.Vector3(ax, ay, 0))
    }
    const archCurve = new THREE.CatmullRomCurve3(archPts)
    const ribGeo = new THREE.TubeGeometry(archCurve, 36, 0.34, 8, false)
    for (const sz of [-1.25, 1.25]) {
      const rib = new THREE.Mesh(ribGeo, archRedMat)
      rib.position.z = sz
      rib.castShadow = true
      archGroup.add(rib)
    }

    // Heavy concrete arch thrust abutments anchored into canyon floor
    for (const ax of [-spanHalf, spanHalf]) {
      const abut = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.4, 3.8), pierMat)
      abut.position.set(ax, 1.4, 0)
      abut.castShadow = true
      archGroup.add(abut)
    }

    // Vertical white-and-red spandrel columns connecting parabolic arch ribs up to the highway deck (Photo 2!)
    for (let i = -5; i <= 5; i++) {
      if (Math.abs(i) < 1) continue
      const u = i / 5.8
      const ax = u * spanHalf
      const ay = archCrownY - (archCrownY - archSpringY) * (u * u)
      const deckY = 9.9
      const colH = Math.max(0.5, deckY - ay)
      for (const sz of [-1.22, 1.22]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, colH, 0.24), spandrelWhiteMat)
        col.position.set(ax, ay + colH / 2, sz)
        col.castShadow = true
        archGroup.add(col)
      }
      // Cross-brace tie beam between twin ribs
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.5), archRedMat)
      tie.position.set(ax, ay, 0)
      archGroup.add(tie)
    }
    this.group.add(archGroup)

    // 5. Lower Winding Heritage Mountain Switchback Road snaking beneath the Kelok 9 arch (Photos 1 & 3!)
    const lowerRoadCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(6.5, 0.4, 21.5),
        new THREE.Vector3(8.5, 0.8, 13.5),
        new THREE.Vector3(1.2, 1.3, 6.5),
        new THREE.Vector3(-4.2, 1.9, 4.5),
        new THREE.Vector3(-1.5, 2.5, -1.2), // Passes directly underneath the crimson arch!
        new THREE.Vector3(4.5, 3.3, -6.5),
        new THREE.Vector3(-1.5, 4.4, -14.5),
      ],
      false,
      'catmullrom',
      0.5,
    )
    const lowerRoad = buildCurvedViaductRibbon(lowerRoadCurve, 1.15, 72, mats, false)
    this.group.add(lowerRoad)

    // 6. Dense Tropical Sumatran Bukit Barisan Rainforest Trees, Ferns & Mossy Canyon Boulders
    const layout: Partial<Record<TreeKind, TreePlacement[]>> = {}
    const rnd = (n: number) => {
      const v = Math.sin(n * 127.1) * 43758.5453
      return v - Math.floor(v)
    }
    const roadPts = Array.from({ length: 90 }, (_, i) => viaductCurve.getPoint(i / 89))
    const lowPts = Array.from({ length: 50 }, (_, i) => lowerRoadCurve.getPoint(i / 49))
    for (let i = 0; i < 620; i++) {
      const x = (rnd(i + 0.3) - 0.5) * 57
      const z = (rnd(i + 7.7) - 0.5) * 51
      const onSlope = Math.abs(x) > 10.5
      const kind: TreeKind = !onSlope || rnd(i + 3.1) > 0.45 ? 'Semak' : rnd(i + 5.9) > 0.86 ? 'Palem' : 'PohonSedang'
      const scale = kind === 'Semak' ? 0.6 + rnd(i + 2.2) * 0.8 : 0.5 + rnd(i + 2.2) * 0.42
      // Keep crowns off both roads
      const reach = kind === 'Semak' ? 2.4 : 3.2 + scale * 2.4
      if (roadPts.some((p) => Math.hypot(p.x - x, p.z - z) < reach)) continue
      if (lowPts.some((p) => Math.hypot(p.x - x, p.z - z) < 1.9)) continue
      ;(layout[kind] ??= []).push([x, gorgeHeight(x, z) - 1.35, z, rnd(i + 9.4) * 6.283, scale])
    }
    void plantTrees(layout, { cell: 30, seed: 41, shadows: true }).then((g) => this.group.add(g))

    for (let i = 0; i < 6; i++) {
      const b = createMossyBoulder(0.85 + (i % 3) * 0.3, i * 2.3 + 1)
      b.position.set(-5.5 + i * 2.6, 0.4, 2.5 + (i % 2) * 3.5)
      const f = createTropicalFern(1.1)
      f.position.set(-6.0 + i * 2.5, 0.5, 4.0 + (i % 2) * 2.2)
      this.group.add(b, f)
    }
  }

  update(time: number) {
    const pulse = 0.88 + 0.12 * Math.sin(time * 2.2)
    for (const bulb of this.lampGlows) {
      bulb.scale.setScalar(pulse)
    }
  }
}
