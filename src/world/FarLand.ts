import * as THREE from 'three'
import { AIR_GLSL, hour } from './Hour'
import { photoTexture } from './PhotoAssets'

/**
 * Farmland out to the mountains: plots of rice in every stage of the season, dark bunds between them, some flooded
 * and mirroring the sky. Close to the modelled ground it is plain grass, so the two meet without an edge.
 */
export function createFarLand(y: number, opts: { size?: number; grassTo?: number; tone?: readonly [number, number, number]; wet?: number; lawn?: string } = {}): THREE.Mesh {
  const { size = 7000, grassTo = 150, tone = [1, 1, 1], wet = 0.2, lawn } = opts
  const g = new THREE.PlaneGeometry(size, size)
  g.rotateX(-Math.PI / 2)
  const m = new THREE.ShaderMaterial({
    name: 'sawah',
    uniforms: {
      uSunDir: hour.uSunDir,
      uSunLight: hour.uSunLight,
      uSkyLight: hour.uSkyLight,
      uAirColor: hour.uAirColor,
      uAirGlow: hour.uAirGlow,
      uAirK: hour.uAirK,
      tGrass: { value: photoTexture(lawn ?? '/textures/pbr/leafy_grass_diff.webp', true) },
      uGrassTo: { value: grassTo },
      uTone: { value: new THREE.Vector3(...tone) },
      uWet: { value: wet },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tGrass; uniform vec3 uSunLight, uSkyLight, uTone; uniform float uGrassTo, uWet;
      varying vec3 vWorld;
      #include <common>
      ${AIR_GLSL}
      float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 ray = vWorld - cameraPosition; vec3 eye = normalize(ray);
        vec2 p = vWorld.xz;
        float near = 1.0 - smoothstep(uGrassTo, uGrassTo + 60.0, length(p));
        vec3 grass = texture2D(tGrass, p / 7.0).rgb * 0.55 + texture2D(tGrass, p / 31.0 + 0.3).rgb * 0.45;
        grass *= ${lawn ? 'vec3(1.0)' : 'vec3(0.80, 0.90, 0.58)'};

        // Blocks of plots follow the land: each block has its own direction
        vec2 q = p + 40.0 * (vec2(vnoise(p * 0.0031), vnoise(p * 0.0031 + 17.0)) - 0.5);
        vec2 block = floor(q / 310.0);
        float turn = (hash21(block) - 0.5) * 0.9;
        vec2 r = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
        vec2 s = r / vec2(54.0, 21.0);
        s.x += hash21(vec2(floor(s.y), 3.0)) * 0.9;
        vec2 id = floor(s), f = fract(s);
        float kind = hash21(id + block * 7.0), tint = hash21(id * 1.7 + 5.0);
        vec3 young = vec3(0.085, 0.150, 0.030), ripe = vec3(0.245, 0.200, 0.060), stubble = vec3(0.150, 0.118, 0.066), field = vec3(0.050, 0.082, 0.026);
        vec3 c = kind < 0.42 ? young : kind < 0.62 ? ripe : kind < 0.76 ? stubble : field;
        c *= 0.78 + 0.44 * tint;
        c *= 0.86 + 0.28 * vnoise(p * 0.21);
        // Rows of plants, until they get too fine to see
        float rows = sin(r.y * 6.2831 / 1.5);
        c *= 1.0 + 0.13 * rows * (1.0 - smoothstep(0.3, 1.4, fwidth(r.y)));
        vec2 w = fwidth(s) + 1e-4;
        vec2 e = min(f, 1.0 - f);
        vec2 bund = smoothstep(vec2(0.0), vec2(0.016, 0.045) + w, e);
        float line = 1.0 - bund.x * bund.y;
        c = mix(c, vec3(0.052, 0.078, 0.024), line * (1.0 - smoothstep(0.35, 0.9, max(w.x, w.y))));
        // Patches of trees too far to stand as trees
        float wood = smoothstep(0.56, 0.66, vnoise(p * 0.0058 + 31.0) * 0.65 + vnoise(p * 0.021 + 9.0) * 0.35);
        c = mix(c, vec3(0.030, 0.046, 0.016) * (0.7 + 0.6 * vnoise(p * 0.12)), wood * smoothstep(700.0, 1500.0, length(p)));

        c = mix(c, grass, near) * uTone;
        vec3 light = uSunLight * max(uSunDir.y, 0.0) + uSkyLight;
        vec3 col = c * light;
        // Plants standing up catch more of a low sun than flat ground does
        col += c * uSunLight * 0.30 * pow(max(dot(normalize(vec3(-eye.x, 0.25, -eye.z)), uSunDir), 0.0), 1.0);
        if (kind > 1.0 - uWet) {
          float fres = 0.04 + 0.96 * pow(1.0 - max(-eye.y, 0.0), 5.0);
          vec3 up = normalize(vec3(eye.x, abs(eye.y) + 0.015, eye.z));
          vec3 glass = mix(vec3(0.05, 0.045, 0.034) * light, airLight(up) * 0.92, fres);
          col = mix(col, glass, (1.0 - near) * (1.0 - line) * (1.0 - wood) * (0.55 + 0.45 * smoothstep(0.35, 0.6, vnoise(p * 0.35))));
        }
        gl_FragColor = vec4(throughAir(col, ray), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.position.y = y
  mesh.name = 'sawah'
  return mesh
}
