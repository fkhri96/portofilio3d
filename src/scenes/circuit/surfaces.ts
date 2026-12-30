import * as THREE from 'three'
import { photoTexture } from '../../world/PhotoAssets'
import { BOARD, WALL, type BoardData } from './data'
import { ETCH_RANGE } from './etching'

/** World position of the pixel being shaded, from what every standard material already knows */
const HERE = 'cameraPosition + (-vViewPosition) * mat3(viewMatrix)'

/** Colour of the big soft lamp, for light that was stored without its colour */
const LAMP = 'vec3(0.93, 0.98, 1.05)'

/** Everything inside the case shares these: how bright its two lamps are, and the pictures its surfaces are made of */
export const inside = {
  /** The soft light on the side of the glass, and the daylight that falls through the slots */
  uAbove: { value: new THREE.Color(1, 1, 1) },
  uSlots: { value: new THREE.Color(1, 1, 1) },
  /** What shines through the slots, as the board mirrors it */
  uOutside: { value: new THREE.Color(1, 1, 1) },
  tEtch: { value: null as THREE.Texture | null },
  tGrain: { value: null as THREE.Texture | null },
  tLight: { value: null as THREE.Texture | null },
}

const lightOf = (skala: BoardData['skala']) => /* glsl */ `
  uniform vec3 uAbove, uSlots;
  uniform sampler2D tLight;
  /** Light on the board at a point of the ground: from above and through the slots */
  vec2 boardLight(vec2 p) {
    vec2 uv = vec2((p.x - (${BOARD.west.toFixed(1)})) / ${BOARD.width.toFixed(1)}, (-p.y - (${BOARD.south.toFixed(1)})) / ${BOARD.depth.toFixed(1)});
    uv = clamp(uv, 0.0005, 0.9995);
    vec2 c = vec2(texture2D(tLight, vec2(uv.x * 0.5, uv.y)).g, texture2D(tLight, vec2(uv.x * 0.5 + 0.5, uv.y)).g);
    return c * c * vec2(${skala.atas.toFixed(4)}, ${skala.celah.toFixed(4)});
  }`

/** Puts the baked light in place of the diffuse light, and takes reflections away where hardly any light gets to */
const LIT = /* glsl */ `
  reflectedLight.directDiffuse = vec3(0.0);
  reflectedLight.indirectDiffuse = bakedLight * material.diffuseColor;
  float lit = smoothstep(0.0, 0.42, dot(bakedLight, vec3(0.3, 0.5, 0.2)));
  reflectedLight.directSpecular *= lit;
  // Black plastic scatters most of what a clean surface would mirror
  reflectedLight.indirectSpecular *= mix(0.10, 1.0, lit) * mix(0.46, 1.0, metalnessFactor);`

const GRAIN = /* glsl */ `
  uniform sampler2D tGrain;
  /** Turns a normal by the slope of the grain on the side of the thing it belongs to; w is blotches, then dust */
  vec4 grained(vec3 n, vec3 at, float scale, float amount, out vec2 extra) {
    vec3 a = abs(n);
    bool top = a.y > max(a.x, a.z), east = a.x > a.z;
    vec2 q = top ? at.xz : east ? at.zy : at.xy;
    vec4 g = texture2D(tGrain, q * scale);
    vec3 t = top || !east ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
    vec3 b = top ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    extra = vec2(texture2D(tGrain, q * scale * 0.043 + 0.31).b, g.a);
    return vec4(normalize(n + (t * (g.r - 0.5) + b * (g.g - 0.5)) * amount), 1.0);
  }`

/** What a surface is like close up: slope of its grain, tiles per metre, dust on what faces up, how blotchy its sheen is */
type Look = readonly [grain: number, scale: number, dust: number, blotchy: number]
const LOOKS: Record<string, Look> = {
  S_epoksi: [0.95, 0.16, 0.3, 0.3],
  S_ferit: [1.5, 0.11, 0.3, 0.3],
  S_plastik: [0.5, 0.13, 0.34, 0.35],
  S_putih: [0.2, 0.1, 0.35, 0.3],
  S_baja: [0.42, 0.19, 0.22, 0.35],
  S_alu: [0.07, 0.09, 0.12, 0.6],
  S_tutup: [0.012, 0.05, 0.1, 0.5],
  S_kawat: [0.03, 0.1, 0.04, 0.4],
  S_timah: [0.16, 0.09, 0.05, 0.5],
  S_emas: [0.1, 0.1, 0.05, 0.4],
  S_sirip: [0.35, 0.1, 0.6, 0.4],
  S_kabel: [0.25, 0.12, 0.25, 0.4],
  S_kuning: [0.2, 0.12, 0.2, 0.4],
  S_substrat: [0.3, 0.1, 0.35, 0.4],
}
const PLAIN: Look = [0.2, 0.1, 0.25, 0.3]

const DUSTY = /* glsl */ `
  {
    roughnessFactor = clamp(roughnessFactor * (1.0 + uLook.w * (extra.x - 0.5) * 1.6), 0.06, 1.0);
    float dust = smoothstep(0.30, 0.95, extra.y * 0.85 + extra.x * 0.30) * smoothstep(0.60, 0.97, up) * uLook.z;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.21, 0.19), dust * 0.55);
    roughnessFactor = mix(roughnessFactor, 0.9, dust);
    metalnessFactor *= 1.0 - dust * 0.8;
  }`

const base = (from: { name: string; color: THREE.Color; roughness: number; metalness: number }) => {
  const m = new THREE.MeshStandardMaterial({ name: from.name, roughness: from.roughness, metalness: from.metalness })
  m.color.copy(from.color)
  return m
}

/** Larger parts: their light is stored in every corner, colour from above and strength from the slots */
export function partSurface(from: THREE.MeshStandardMaterial, skala: BoardData['skala']): THREE.MeshStandardMaterial {
  const m = base(from)
  m.vertexColors = true
  const look = { value: new THREE.Vector4(...(LOOKS[from.name] ?? PLAIN)) }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, inside, { uLook: look })
    shader.fragmentShader = `uniform vec3 uAbove, uSlots; uniform vec4 uLook;\n${GRAIN}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec2 extra; vec3 at = ${HERE};
        vec3 turned = inverseTransformDirection(normal, viewMatrix);
        float up = turned.y;
        turned = grained(turned, at, uLook.y, uLook.x, extra).xyz;
        normal = normalize((viewMatrix * vec4(turned, 0.0)).xyz);
        ${DUSTY}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          vec4 stored = vColor * vColor * ${skala.titik.toFixed(2)};
          vec3 bakedLight = stored.rgb * uAbove + stored.a * uSlots;
          ${LIT}
        }`,
      )
  }
  m.customProgramCacheKey = () => 'casing:besar'
  return m
}

/** White lettering on the board, in the light of the board below it */
export function printSurface(from: THREE.MeshStandardMaterial, skala: BoardData['skala']): THREE.MeshStandardMaterial {
  const m = base(from)
  m.polygonOffset = true
  m.polygonOffsetFactor = -1
  m.polygonOffsetUnits = -4
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, inside)
    shader.fragmentShader = `${lightOf(skala)}\n${shader.fragmentShader}`.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `#include <lights_fragment_end>
      {
        vec2 two = boardLight((${HERE}).xz);
        vec3 bakedLight = two.x * ${LAMP} * uAbove + two.y * uSlots;
        ${LIT}
      }`,
    )
  }
  m.customProgramCacheKey = () => 'casing:cetak'
  return m
}

/** Small parts drawn by the thousand: colour, roughness and metal sit in their corners, light in every copy */
export function smallSurface(skala: BoardData['skala']): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 })
  m.vertexColors = true
  const look = { value: new THREE.Vector4(0.16, 0.12, 0.16, 0.5) }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, inside, { uLook: look })
    shader.vertexShader = `
      attribute vec4 aTop, aSide; attribute vec3 aRest;
      varying vec2 vLit; varying vec3 vKind;
      ${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      {
        // The five stored directions blend like the faces of a cube
        vec3 n = normal, w = n * n;
        vec2 east = n.x > 0.0 ? aTop.zw : aSide.xy;
        vec2 north = n.z < 0.0 ? aSide.zw : aRest.xy;
        vec2 above = n.y > 0.0 ? aTop.xy : aTop.xy * 0.08;
        vLit = above * above * w.y + (east * east * w.x + north * north * w.z) * mix(0.42, 1.0, smoothstep(0.0, 1.3, position.y));
        vLit *= ${skala.titik.toFixed(2)};
        vKind = vec3(uv, aRest.z);
      }`,
    )
    shader.fragmentShader = `uniform vec3 uAbove, uSlots; uniform vec4 uLook; varying vec2 vLit; varying vec3 vKind;\n${GRAIN}\n${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        // Ceramic differs from batch to batch
        'diffuseColor.rgb = vColor.rgb * mix(vec3(1.0), mix(vec3(0.62, 0.56, 0.52), vec3(1.18, 1.10, 1.0), vKind.z), step(0.5, vColor.a));',
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind.x;')
      // The exporter counts v from the top
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = step(0.5, vKind.y);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec2 extra; vec3 at = ${HERE};
        vec3 turned = inverseTransformDirection(normal, viewMatrix);
        float up = turned.y;
        turned = grained(turned, at, uLook.y, uLook.x, extra).xyz;
        normal = normalize((viewMatrix * vec4(turned, 0.0)).xyz);
        ${DUSTY}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          vec3 bakedLight = vLit.x * ${LAMP} * uAbove + vLit.y * uSlots;
          ${LIT}
        }`,
      )
  }
  m.customProgramCacheKey = () => 'casing:kecil'
  return m
}

/** The slots in the wall, seen in something that is not quite a mirror: 0 steel, 1 open, blurred by so many metres */
export const SLOTS_GLSL = /* glsl */ `
  float slotsOpen(vec2 p, vec2 blur) {
    float dx = abs(mod(p.x - ${(WALL.x - WALL.pitch / 2).toFixed(2)}, ${WALL.pitch.toFixed(1)}) - ${(WALL.pitch / 2).toFixed(1)});
    float across = mix(smoothstep(${WALL.half.toFixed(2)} + blur.x, ${WALL.half.toFixed(2)} - blur.x, dx), ${((WALL.half * 2) / WALL.pitch).toFixed(3)}, smoothstep(2.5, 7.0, blur.x));
    float dy = abs(mod(p.y - ${(WALL.foot - (WALL.row - WALL.tall) / 2).toFixed(1)}, ${WALL.row.toFixed(1)}) - ${(WALL.row / 2).toFixed(1)});
    float upright = mix(smoothstep(${(WALL.tall / 2).toFixed(1)} + blur.y, ${(WALL.tall / 2).toFixed(1)} - blur.y, dy), ${(WALL.tall / WALL.row).toFixed(3)}, smoothstep(6.0, 22.0, blur.y));
    float top = ${(WALL.foot + WALL.row * WALL.rows - (WALL.row - WALL.tall)).toFixed(1)};
    return across * upright * smoothstep(top + blur.y + 1.0, top - blur.y - 1.0, p.y);
  }`

/** Solder mask over copper and glass fibre, bare metal where parts are soldered, white print, drilled holes */
export function createBoard(data: BoardData): THREE.Mesh {
  const { west, south, width, depth } = BOARD
  const g = new THREE.PlaneGeometry(width, depth)
  g.rotateX(-Math.PI / 2)
  g.translate(west + width / 2, 0, -(south + depth / 2))
  const m = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0 })
  const lamps = data.lampu
    .map(([x, y, , c]) => {
      const [r, gr, b] = c === 'hijau' ? [0.05, 1, 0.16] : [1, 0.36, 0.03]
      return `{ vec2 away = at.xz - vec2(${x.toFixed(1)}, ${(-y).toFixed(1)}); bakedLight += vec3(${r}, ${gr}, ${b}) * 5.0 / pow(dot(away, away) + 5.0, 1.5) * 3.0; }`
    })
    .join('\n')
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, inside)
    shader.fragmentShader = /* glsl */ `
      uniform sampler2D tEtch; uniform vec3 uOutside;
      ${lightOf(data.skala)}
      ${GRAIN}
      ${SLOTS_GLSL}
      /** Share of the pixel that lies inside an edge, from the distance to it */
      float cover(float d) { return clamp(d / max(fwidth(d), 0.006) + 0.5, 0.0, 1.0); }
      /** Metres inside copper, bare metal, print and holes, negative outside of them */
      vec4 etched(vec2 p) {
        return (texture2D(tEtch, vec2((p.x - (${west.toFixed(1)})) / ${width.toFixed(1)}, (-p.y - (${south.toFixed(1)})) / ${depth.toFixed(1)})) - 0.5) * ${(ETCH_RANGE * 2).toFixed(1)};
      }
      /** How steeply smoothstep(-w, w, d) climbs at d */
      float steep(float w, float d) { float t = clamp(0.5 + 0.5 * d / w, 0.0, 1.0); return 3.0 * t * (1.0 - t) / w; }
      ${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 at = ${HERE};
        vec2 pixel = fwidth(at.xz);
        float close = 1.0 - smoothstep(0.10, 0.55, max(pixel.x, pixel.y));
        vec4 edge = etched(at.xz);
        // Copper fills the board and keeps a gap to every line
        float plane = -edge.r - 0.50;
        float copper = max(cover(edge.r), cover(plane));
        float metal = cover(edge.g), hole = cover(edge.a);
        float bare = cover(edge.g + 0.17);
        float ink = cover(edge.b) * (1.0 - bare);
        float gold = max(step(-0.62, edge.a), step(at.z, 151.5) * step(abs(at.x - 21.0), 21.0));
        vec2 extra;
        vec3 turned = grained(vec3(0.0, 1.0, 0.0), at, 0.085, mix(0.13, 0.05, metal) * close, extra).xyz;
        vec3 mask = mix(vec3(0.0052, 0.034, 0.0135), vec3(0.0095, 0.066, 0.0245), copper);
        // The weave of the glass fibre shows through where there is no copper
        vec2 weave = sin(at.xz * 4.1888);
        mask *= 1.0 + 0.10 * close * (1.0 - copper) * weave.x * weave.y;
        mask *= 0.86 + 0.28 * extra.x;
        diffuseColor.rgb = mix(mask, vec3(0.115, 0.088, 0.030), bare);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.71, 0.71, 0.69), vec3(1.0, 0.70, 0.30), gold), metal);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.71, 0.68), ink * 0.94);
        diffuseColor.rgb *= 1.0 - 0.97 * hole;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(mix(0.30, 0.25, copper) + 0.16 * (extra.x - 0.5), 0.62, max(ink, bare * (1.0 - metal)));
         roughnessFactor = mix(roughnessFactor, mix(0.30, 0.22, gold) + 0.14 * (extra.x - 0.5), metal);`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal * (1.0 - hole);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        float bent;
        {
          // Lines stand 35 micrometres proud of the board, and the mask flows over their edges. Their slope is taken
          // from places on the board, because neighbouring pixels disagree about lines that are only a few pixels wide.
          vec2 aside = max(vec2(0.11), pixel * 0.35);
          vec4 east = (etched(at.xz + vec2(aside.x, 0.0)) - edge) / aside.x, south = (etched(at.xz + vec2(0.0, aside.y)) - edge) / aside.y;
          vec2 ax = dFdx(at.xz), ay = dFdy(at.xz);
          vec4 each = abs(east * ax.x + south * ax.y) + abs(east * ay.x + south * ay.y);
          float wide = max(0.11, each.r * 1.3), rim = max(0.07, each.g * 1.3), lip = max(0.07, each.a * 1.3);
          float line = smoothstep(-wide, wide, edge.r) > smoothstep(-wide, wide, plane) ? steep(wide, edge.r) : -steep(wide, plane);
          vec4 rise = vec4(0.105 * line, -0.03 * steep(rim, edge.g + 0.17) * (1.0 - metal), 0.02 * steep(rim, edge.b) * (1.0 - bare), -0.3 * steep(lip, edge.a));
          // What is too fine for the picture lies flat
          rise *= 1.0 - smoothstep(0.10, 0.30, each);
          vec2 lean = vec2(dot(rise, east), dot(rise, south));
          normal = normalize((viewMatrix * vec4(turned - vec3(lean.x, 0.0, lean.y), 0.0)).xyz);
          // An edge turns through many directions within one pixel, and what it mirrors runs together
          bent = min(length(lean), 0.5);
          float dust = smoothstep(0.42, 1.0, extra.y * 0.85 + extra.x * 0.30) * 0.6;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.25), dust * 0.32);
          roughnessFactor = mix(roughnessFactor, 0.9, dust * 0.8);
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          vec2 two = boardLight(at.xz);
          vec3 bakedLight = two.x * ${LAMP} * uAbove + two.y * uSlots;
          ${LIT}
          ${lamps}
          reflectedLight.indirectDiffuse = bakedLight * material.diffuseColor;
          // The slots at the end of the board, mirrored in the sheen of the mask and drawn out towards the eye
          vec3 look = normalize(at - cameraPosition);
          vec3 ray = reflect(look, inverseTransformDirection(normal, viewMatrix));
          if (ray.z < -0.02 && ray.y > 0.0) {
            float far = (${WALL.inner.toFixed(1)} - at.z) / ray.z;
            float spread = (roughnessFactor * roughnessFactor * mix(2.0, 5.0, metal) + bent * 0.9) * far;
            float open = slotsOpen((at + ray * far).xy, vec2(0.05 + spread * max(ray.y, 0.08), 0.1 + spread));
            float facing = clamp(dot(-look, inverseTransformDirection(normal, viewMatrix)), 0.0, 1.0);
            vec3 sheen = material.specularColor + (max(vec3(1.0 - roughnessFactor), material.specularColor) - material.specularColor) * pow(1.0 - facing, 5.0);
            // Parts that stand in the way also stand in the light from there
            float free = smoothstep(0.0, 0.5, two.y / ${(data.skala.celah * 0.16).toFixed(4)});
            float hit = smoothstep(-0.02, -0.12, ray.z);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, sheen * (open * uOutside * free + vec3(0.012)), hit);
          }
        }`,
      )
  }
  m.customProgramCacheKey = () => 'casing:papan'
  const mesh = new THREE.Mesh(g, m)
  mesh.renderOrder = 1
  return mesh
}

/** Light map of the board: both lamps side by side in one grey picture, stored as square roots */
export function loadLight(): THREE.Texture {
  return photoTexture('/textures/sirkuit/cahaya_papan.webp', false, false, 4)
}

/** Soft light over the side of the glass, as sirkuit.py places it: where it hangs, what it points at, half its size, how bright its face is */
const SOFTBOX = {
  at: new THREE.Vector3(-70, 250, 470),
  to: new THREE.Vector3(10, 0, 330),
  half: new THREE.Vector2(115, 60),
  glow: new THREE.Color(0.9, 0.95, 1).multiplyScalar(10.4),
}
/** Middle of the picture of the surroundings */
const MIDDLE = new THREE.Vector3(26, 15, 236)

/** What metal mirrors at both hours */
export interface Surroundings {
  afternoon: THREE.Texture
  evening: THREE.Texture
}

/**
 * The case as metal mirrors it, painted by Cycles from the middle of the board, with the soft light hung into it.
 * One picture for each lamp, laid together in the colours of the hour.
 * @param evening how much of both lamps is left in the evening
 */
export async function createSurroundings(renderer: THREE.WebGLRenderer, range: number, evening: { above: THREE.Color; slots: THREE.Color }): Promise<Surroundings> {
  const picture = await new THREE.TextureLoader().loadAsync('/textures/sirkuit/sekitar.webp')
  picture.colorSpace = THREE.NoColorSpace
  picture.wrapS = THREE.RepeatWrapping
  const facing = SOFTBOX.to.clone().sub(SOFTBOX.at).normalize()
  const across = new THREE.Vector3().crossVectors(facing, THREE.Object3D.DEFAULT_UP).normalize()
  const above = { value: new THREE.Color(1, 1, 1) }
  const slots = { value: new THREE.Color(1, 1, 1) }
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(100, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        tAround: { value: picture },
        uAbove: above,
        uSlots: slots,
        uFrom: { value: SOFTBOX.at.clone().sub(MIDDLE) },
        uFacing: { value: facing },
        uAcross: { value: across },
        uUpright: { value: new THREE.Vector3().crossVectors(across, facing) },
        uHalf: { value: SOFTBOX.half },
        uGlow: { value: SOFTBOX.glow },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tAround; uniform vec3 uAbove, uSlots, uFrom, uFacing, uAcross, uUpright, uGlow; uniform vec2 uHalf; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          // The lower half of the picture belongs to the soft light, the upper one to the slots
          vec2 uv = vec2(0.5 + atan(d.x, -d.z) / 6.2831853, clamp(0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265, 0.002, 0.998) * 0.5);
          vec3 a = textureLod(tAround, uv, 0.0).rgb, b = textureLod(tAround, uv + vec2(0.0, 0.5), 0.0).rgb;
          vec3 c = a * a * ${range.toFixed(2)};
          float towards = dot(d, uFacing);
          if (towards < -0.01) {
            vec3 hit = d * dot(uFrom, uFacing) / towards - uFrom;
            vec2 off = uHalf - abs(vec2(dot(hit, uAcross), dot(hit, uUpright)));
            c += uGlow * smoothstep(-6.0, 14.0, min(off.x, off.y));
          }
          // The glass over the board lets in what light there is in the room
          c += vec3(0.24, 0.25, 0.27) * smoothstep(0.1, 0.85, d.y);
          gl_FragColor = vec4(c * uAbove + b * b * ${range.toFixed(2)} * uSlots, 1.0);
        }`,
    }),
  )
  const scene = new THREE.Scene().add(ball)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const seen = () => pmrem.fromScene(scene, 0, 1, 200, { size: 256 }).texture
  const afternoon = seen()
  above.value = evening.above
  slots.value = evening.slots
  const both = { afternoon, evening: seen() }
  pmrem.dispose()
  ball.geometry.dispose()
  ball.material.dispose()
  picture.dispose()
  return both
}
