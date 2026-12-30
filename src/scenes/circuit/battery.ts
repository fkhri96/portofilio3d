import * as THREE from 'three'
import { createCanvasTexture } from '../../islands/kit'
import { inside } from './surfaces'

/** The button cell that keeps the clock of the computer going: middle and height of its steel top, radius of the flat part */
export const BATTERY = { x: -46, z: 176, top: 8.4, radius: 24 }

/** Depth of what is pressed into the steel: pole, type and voltage, as every such cell carries them */
function createStamp(): THREE.CanvasTexture {
  const S = 1024
  return createCanvasTexture(S, S, (ctx) => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, S, S)
    ctx.filter = 'blur(2.2px)'
    ctx.fillStyle = '#000'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillRect(S / 2 - 74, 252, 148, 26)
    ctx.fillRect(S / 2 - 13, 191, 26, 148)
    const sans = '"Plus Jakarta Sans", Arial, sans-serif'
    ctx.font = `600 172px ${sans}`
    ctx.fillText('CR2032', S / 2, 512)
    ctx.font = `600 124px ${sans}`
    ctx.fillText('3V', S / 2, 716)
  })
}

/** Turned steel with a stamp: every groove round the middle draws the light out into a fan */
export function createBatteryTop(): THREE.Mesh {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 1 })
  m.color.setRGB(0.64, 0.63, 0.61)
  const stamp = { value: createStamp() }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, inside, { tStamp: stamp })
    shader.vertexShader = `varying vec2 vAt;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = position.xy;')
    shader.fragmentShader = /* glsl */ `
      uniform sampler2D tStamp, tGrain; varying vec2 vAt;
      /** From the axes of the disc, which lies flat on the board, to those of the camera */
      vec3 seen(vec3 v) { return normalize((viewMatrix * vec4(v.x, v.z, -v.y, 0.0)).xyz); }
      ${shader.fragmentShader}`
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec2 q = vAt / ${BATTERY.radius.toFixed(1)};
        float away = max(length(q), 1e-4);
        vec2 outward = q / away;
        vec2 uv = q * 0.5 + 0.5; const float E = 1.0 / 1024.0;
        vec2 press = vec2(texture2D(tStamp, uv + vec2(E, 0.0)).g - texture2D(tStamp, uv - vec2(E, 0.0)).g, texture2D(tStamp, uv + vec2(0.0, E)).g - texture2D(tStamp, uv - vec2(0.0, E)).g);
        float deep = 1.0 - texture2D(tStamp, uv).g;
        vec4 ring = texture2D(tGrain, vec2(away * 2.6, atan(q.y, q.x) * 0.09));
        vec4 worn = texture2D(tGrain, q * 0.9);
        vec4 wide = texture2D(tGrain, q * 0.13 + 0.4);
        // The plate dips a little towards its rim
        vec3 plate = vec3(-press * 1.5 + outward * ((ring.r - 0.5) * 0.20 + 0.05 * smoothstep(0.72, 1.0, away)) + (worn.rg - 0.5) * 0.07, 1.0);
        normal = seen(plate);
        roughnessFactor = clamp(0.24 + 0.22 * wide.b + 0.12 * deep, 0.05, 1.0);
        diffuseColor.rgb *= (0.90 + 0.16 * wide.b) * (1.0 - 0.22 * deep);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.28, 0.25), smoothstep(0.62, 1.0, worn.a) * 0.35);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          vec3 side = seen(vec3(outward, 0.0));
          vec3 fan = vec3(0.0); float n = 0.0;
          for (int i = -4; i <= 4; i++) {
            float k = float(i) * 0.155, w = exp(-k * k * 4.5);
            fan += getIBLRadiance(geometryViewDir, normalize(normal + side * k), 0.34) * w; n += w;
          }
          reflectedLight.directDiffuse = vec3(0.0);
          reflectedLight.indirectDiffuse = vec3(0.0);
          reflectedLight.indirectSpecular = material.specularColor * (fan / n) * (0.92 + 0.16 * ring.g);
        }`,
      )
  }
  m.customProgramCacheKey = () => 'casing:baterai'
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(BATTERY.radius, 96), m)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(BATTERY.x, BATTERY.top + 0.03, BATTERY.z)
  return mesh
}
