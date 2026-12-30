import * as THREE from 'three'
import { BOARD, type BoardData } from './data'

/** Metres to either side of an edge that the picture of the board remembers */
export const ETCH_RANGE = 1.2

type Shape = [ax: number, ay: number, bx: number, by: number, width: number, turn: number, kind: 0 | 1]

/**
 * Draws everything flat on the board into one picture of distances: copper in red, bare metal in green, white print in
 * blue, drilled holes in alpha. Its edges stay sharp however close the camera comes, and nothing has to be downloaded.
 */
export function etch(renderer: THREE.WebGLRenderer, data: BoardData, size: number): THREE.Texture {
  const layers: Shape[][] = [[], [], [], []]
  const line = (layer: Shape[], half: number, flat: number[], from: number) => {
    for (let i = from; i + 3 < flat.length; i += 2) layer.push([flat[i], flat[i + 1], flat[i + 2], flat[i + 3], half, 0, 0])
  }
  const [copper, metal, print, holes] = layers
  for (const row of data.jalur) line(copper, row[0] / 2, row, 1)
  for (const row of data.sablon) line(print, row[0], row, 1)
  for (const [x, y, w, d, turn, corner] of data.pad) {
    copper.push([x, y, w, d, corner, turn, 1])
    metal.push([x, y, w, d, corner, turn, 1])
  }
  for (const [x, y, r, bare] of data.via) {
    copper.push([x, y, x, y, r, 0, 0])
    holes.push([x, y, x, y, r * 0.48, 0, 0])
    if (bare) metal.push([x, y, x, y, r * 0.94, 0, 0])
  }

  const target = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    anisotropy: 8,
  })
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    uniforms: { uLayer: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */ `
      attribute vec4 aEnds; attribute vec3 aForm;
      varying vec2 vAt; varying vec2 vHalf; varying float vRound;
      void main() {
        bool box = aForm.z > 0.5;
        vec2 run = aEnds.zw - aEnds.xy;
        float l = box ? 0.0 : length(run);
        vec2 dir = box ? vec2(cos(aForm.y), sin(aForm.y)) : l > 1e-4 ? run / l : vec2(1.0, 0.0);
        vec2 mid = box ? aEnds.xy : (aEnds.xy + aEnds.zw) * 0.5;
        vHalf = box ? aEnds.zw : vec2(l * 0.5 + aForm.x, aForm.x);
        vRound = aForm.x;
        vAt = position.xy * 2.0 * (vHalf + ${ETCH_RANGE.toFixed(1)});
        vec2 p = mid + dir * vAt.x + vec2(-dir.y, dir.x) * vAt.y;
        gl_Position = vec4((p - vec2(${BOARD.west.toFixed(1)}, ${BOARD.south.toFixed(1)})) / vec2(${BOARD.width.toFixed(1)}, ${BOARD.depth.toFixed(1)}) * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uLayer; varying vec2 vAt; varying vec2 vHalf; varying float vRound;
      void main() {
        vec2 q = abs(vAt) - vHalf + vRound;
        float inside = vRound - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
        gl_FragColor = uLayer * clamp(0.5 + inside / ${(ETCH_RANGE * 2).toFixed(1)}, 0.0, 1.0);
      }`,
  })
  const quad = new THREE.PlaneGeometry(1, 1)
  const scene = new THREE.Scene()
  const camera = new THREE.Camera()
  const { autoClear } = renderer
  const clear = renderer.getClearColor(new THREE.Color())
  const alpha = renderer.getClearAlpha()
  renderer.setClearColor(0, 0)
  renderer.setRenderTarget(target)
  renderer.clear()
  renderer.autoClear = false
  layers.forEach((shapes, i) => {
    const g = new THREE.InstancedBufferGeometry()
    g.index = quad.index
    g.setAttribute('position', quad.getAttribute('position'))
    g.setAttribute('aEnds', new THREE.InstancedBufferAttribute(new Float32Array(shapes.flatMap((s) => s.slice(0, 4))), 4))
    g.setAttribute('aForm', new THREE.InstancedBufferAttribute(new Float32Array(shapes.flatMap((s) => s.slice(4))), 3))
    g.instanceCount = shapes.length
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    scene.add(mesh)
    ;(material.uniforms.uLayer.value as THREE.Vector4).set(+(i === 0), +(i === 1), +(i === 2), +(i === 3))
    material.uniformsNeedUpdate = true
    // Only the last one makes the smaller versions of the picture
    target.texture.generateMipmaps = i === layers.length - 1
    renderer.render(scene, camera)
    scene.remove(mesh)
    g.dispose()
  })
  renderer.setRenderTarget(null)
  renderer.autoClear = autoClear
  renderer.setClearColor(clear, alpha)
  material.dispose()
  quad.dispose()
  return target.texture
}

/**
 * Tileable picture of what no machined surface is without. Red and green: slope of a fine grain. Blue: slow blotches,
 * where hands have been. Alpha: specks of dust and a few fibres.
 */
export function createGrain(renderer: THREE.WebGLRenderer, size = 1024): THREE.Texture {
  const target = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 4,
  })
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy + 0.5; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      vec2 rnd(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float value(vec2 p, float n) {
        vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        #define AT(o) rnd(mod(i + o, n) + n).x
        return mix(mix(AT(vec2(0, 0)), AT(vec2(1, 0)), f.x), mix(AT(vec2(0, 1)), AT(vec2(1, 1)), f.x), f.y);
      }
      float grain(vec2 u) { return value(u * 48.0, 48.0) * 0.4 + value(u * 96.0, 96.0) * 0.34 + value(u * 192.0, 192.0) * 0.26; }
      void main() {
        float e = 1.0 / 512.0;
        float h = grain(vUv);
        vec2 slope = vec2(grain(vUv + vec2(e, 0.0)) - h, grain(vUv + vec2(0.0, e)) - h) * 3.2;
        float blotch = value(vUv * 4.0, 4.0) * 0.42 + value(vUv * 9.0, 9.0) * 0.28 + value(vUv * 21.0, 21.0) * 0.18 + value(vUv * 47.0, 47.0) * 0.12;
        float speck = 0.0;
        for (int k = 0; k < 2; k++) {
          float n = k == 0 ? 34.0 : 73.0;
          vec2 c = floor(vUv * n), f = fract(vUv * n);
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(x, y), id = mod(c + o, n) + float(k) * 91.0, r = rnd(id);
            float big = rnd(id + 7.7).x;
            float d = length(o + r - f);
            speck = max(speck, (0.35 + 0.65 * big) * (1.0 - smoothstep(0.05, 0.10 + 0.16 * big * big, d)) * step(0.45, rnd(id + 3.1).y));
          }
        }
        gl_FragColor = vec4(0.5 + slope, blotch, speck);
      }`,
  })
  const scene = new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material))
  scene.children[0].frustumCulled = false
  renderer.setRenderTarget(target)
  renderer.render(scene, new THREE.Camera())
  renderer.setRenderTarget(null)
  material.dispose()
  return target.texture
}
