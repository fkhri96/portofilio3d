import * as THREE from 'three'
import { AIR_GLSL, LEAF_GLSL } from './Hour'
import { gltfLoader, photoTexture } from './PhotoAssets'
import { COMMON, lightUniforms, PLANT } from './ScanTrees'

export const PALMS = ['palemA', 'palemB', 'palemC'] as const
export type Palm = (typeof PALMS)[number]

const VERTEX = /* glsl */ `
  attribute vec4 aInfo; uniform float uWind;
  varying vec2 vTex; varying vec3 vN, vRay, vLeaf; varying vec4 vInfo;
  void main() {
    vec3 p = position;
    float phase = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
    vLeaf = color.rgb;
    #ifdef DAUN
      // Fronds nod one by one, most at the tip
      float own = phase + vLeaf.g * 19.0, far = vLeaf.b;
      p.y += (sin(uWind * 1.25 + own) * 0.085 + sin(uWind * 2.7 + own * 1.7) * 0.03) * far;
      p.x += (sin(uWind * 0.8 + phase) * 0.05 + sin(uWind * 2.1 + own) * 0.045) * (0.35 + far);
      p.z += cos(uWind * 0.7 + phase) * 0.05 * (0.35 + far);
    #else
      p.x += sin(uWind * 0.8 + phase) * 0.0175 * vLeaf.b * vLeaf.b;
      p.z += cos(uWind * 0.7 + phase) * 0.0175 * vLeaf.b * vLeaf.b;
    #endif
    vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vN = normalize(mat3(instanceMatrix) * normal);
    vRay = w.xyz - cameraPosition;
    vTex = uv; vInfo = aInfo;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`

const HEAD = /* glsl */ `
  varying vec2 vTex; varying vec3 vN, vRay, vLeaf; varying vec4 vInfo;
  #include <common>
  ${AIR_GLSL}
  ${LEAF_GLSL}
  ${COMMON}`

const TAIL = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`

function frondMaterial(): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: 'daun_palem',
    defines: { DAUN: '' },
    uniforms: { ...lightUniforms(), tLeaf: { value: photoTexture('/textures/pohon/palem_lembar.webp', true, false, 8) } },
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D tLeaf;
      ${HEAD}
      void main() {
        vec4 t = texture2D(tLeaf, vTex);
        float a = cover(t.a, vTex * vec2(textureSize(tLeaf, 0)), 0.42);
        if (a < 0.03) discard;
        vec3 eye = -normalize(vRay), n = normalize(vN);
        // Old fronds at the foot of the crown turn olive
        float old = (1.0 - smoothstep(0.35, 0.75, vLeaf.r)) * vLeaf.g;
        vec3 c = t.rgb * mix(vec3(1.0), vec3(1.35, 1.08, 0.78), old) * (0.84 + 0.34 * vLeaf.g) * (0.92 + 0.16 * vInfo.x);
        vec3 light = leafLight(n, eye, vLeaf.r, vInfo.zw);
        // Leaflets are glossy: the bright ones of the picture throw back some sun and sky
        float shine = pow(max(dot(normalize(eye + uSunDir), n), 0.0), 10.0) * smoothstep(0.05, 0.16, t.g);
        c = c * light + (uSunLight * vInfo.z * shine * 0.055 + uSkyLight * 0.012 * t.g / 0.1) * vLeaf.r;
        gl_FragColor = vec4(throughAir(c, vRay), a);
        ${TAIL}
      }`,
  })
  m.alphaToCoverage = true
  return m
}

function stemMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'batang_palem',
    uniforms: { ...lightUniforms(), tBark: { value: photoTexture('/textures/pohon/kulit_palem.webp', true) } },
    vertexColors: true,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D tBark;
      ${HEAD}
      void main() {
        vec3 n = normalize(vN), eye = -normalize(vRay);
        vec3 bark = texture2D(tBark, vTex).rgb;
        // The crownshaft is a smooth sheath: waxy grey green with a brown hem
        vec3 sheath = mix(vec3(0.150, 0.115, 0.055), vec3(0.165, 0.235, 0.095), smoothstep(0.10, 0.55, vLeaf.g)) * (0.86 + 0.5 * bark.g);
        vec3 c = mix(bark, sheath, vLeaf.r);
        float crown = smoothstep(0.45, 0.75, vLeaf.b);
        float nl = max(dot(n, uSunDir), 0.0);
        vec3 light = uSunLight * vInfo.z * nl * (1.0 - 0.45 * crown) + mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5) * vInfo.w * (1.0 - 0.4 * crown);
        c = c * light + uSunLight * vInfo.z * pow(max(dot(normalize(eye + uSunDir), n), 0.0), 28.0) * 0.05 * vLeaf.r;
        gl_FragColor = vec4(throughAir(c, vRay), 1.0);
        ${TAIL}
      }`,
  })
}

/** Foxtail palms: modelled fronds under a photographed leaf sheet, rows of `PLANT` numbers per kind */
export async function plantPalms(layout: Partial<Record<Palm, readonly number[]>>): Promise<THREE.Group> {
  const gltf = await gltfLoader.loadAsync('/models/palem.glb')
  const group = new THREE.Group()
  group.name = 'palem'
  const leaf = frondMaterial()
  const stem = stemMaterial()
  gltf.scene.updateMatrixWorld(true)
  const up = THREE.Object3D.DEFAULT_UP
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const size = new THREE.Vector3()
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const found = /^(palem[ABC])_(daun|kayu)/.exec(o.name) ?? /^(palem[ABC])_(daun|kayu)/.exec(o.parent?.name ?? '')
    const rows = found && layout[found[1] as Palm]
    if (!found || !rows?.length) return
    const n = rows.length / PLANT
    const geometry = (o.geometry as THREE.BufferGeometry).applyMatrix4(o.matrixWorld)
    const info = new Float32Array(n * 4)
    const mesh = new THREE.InstancedMesh(geometry, found[2] === 'daun' ? leaf : stem, n)
    for (let i = 0; i < n; i++) {
      const [x, y, z, turn, scale, sun, sky] = rows.slice(i * PLANT, i * PLANT + PLANT)
      q.setFromAxisAngle(up, turn)
      mesh.setMatrixAt(i, m.compose(at.set(x, y, z), q, size.setScalar(scale)))
      info.set([(i * 0.61803398 + x * 0.17) % 1, (i * 0.41421356) % 1, sun, sky], i * 4)
    }
    geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4))
    mesh.computeBoundingSphere()
    mesh.name = o.name
    group.add(mesh)
  })
  return group
}
