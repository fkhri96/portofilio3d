import * as THREE from 'three'

export interface RealisticWaterOptions {
  width: number
  depth: number
  rippleNormal: THREE.Texture
  deepColor?: THREE.Color
  shallowColor?: THREE.Color
}

/**
 * Realistic Fresnel-reflective water surface (inspired by alwahibiwafi.my.id Water.ts).
 * Multi-layer scrolling ripple normals + Schlick Fresnel sky reflection + sparkling solar glints.
 */
export class RealisticWater {
  readonly mesh: THREE.Mesh
  readonly uniforms: {
    uTime: { value: number }
    tRipple: { value: THREE.Texture }
    uSunDir: { value: THREE.Vector3 }
    uSunCol: { value: THREE.Color }
    uSkyZenith: { value: THREE.Color }
    uSkyHorizon: { value: THREE.Color }
    uDeepCol: { value: THREE.Color }
    uShallowCol: { value: THREE.Color }
    uFogCol: { value: THREE.Color }
    uFogDensity: { value: number }
  }

  constructor(opts: RealisticWaterOptions) {
    this.uniforms = {
      uTime: { value: 0 },
      tRipple: { value: opts.rippleNormal },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
      uSunCol: { value: new THREE.Color('#fff1d6') },
      uSkyZenith: { value: new THREE.Color('#2568b0') },
      uSkyHorizon: { value: new THREE.Color('#bce0f5') },
      uDeepCol: { value: opts.deepColor ?? new THREE.Color('#0c2d3a') },
      uShallowCol: { value: opts.shallowColor ?? new THREE.Color('#1f5b66') },
      uFogCol: { value: new THREE.Color('#b6daf0') },
      uFogDensity: { value: 0.0055 },
    }

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D tRipple;
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        uniform vec3 uSkyZenith;
        uniform vec3 uSkyHorizon;
        uniform vec3 uDeepCol;
        uniform vec3 uShallowCol;
        uniform vec3 uFogCol;
        uniform float uFogDensity;

        varying vec3 vWorldPos;
        varying vec2 vUv;

        vec2 rippleSlope(vec2 p) {
          vec2 a = texture2D(tRipple, p * 0.085 + uTime * vec2(0.011, 0.016)).rg - 0.5;
          vec2 b = texture2D(tRipple, p.yx * 0.19 - uTime * vec2(0.018, 0.012)).rg - 0.5;
          vec2 c = texture2D(tRipple, p * 0.032 + uTime * vec2(-0.004, 0.007)).rg - 0.5;
          return (a * 0.85 + b * 0.5 + c * 1.15) * 0.42;
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float dist = distance(cameraPosition, vWorldPos);
          vec2 slope = rippleSlope(p) * mix(1.0, 0.35, smoothstep(25.0, 180.0, dist));
          vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 R = reflect(-V, N);

          // Sky reflection gradient + sun disc bounce
          float ry = clamp(R.y, 0.0, 1.0);
          vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(ry, 0.62));
          float sunRefl = max(dot(R, normalize(uSunDir)), 0.0);
          vec3 glint = uSunCol * (pow(sunRefl, 640.0) * 5.2 + pow(sunRefl, 72.0) * 0.34);

          // Schlick Fresnel
          float ndotv = max(dot(N, V), 0.0);
          float fresnel = clamp(0.04 + 0.96 * pow(1.0 - ndotv, 4.6), 0.0, 1.0);

          // Soft edge fade toward reservoir shoreline
          float edge = length((vUv - 0.5) * 2.0);
          vec3 waterBase = mix(uDeepCol, uShallowCol, smoothstep(0.45, 0.95, edge));
          vec3 col = mix(waterBase, skyRefl, clamp(fresnel * 0.88 + 0.08, 0.0, 0.95));
          col += glint * exp(-dist * 0.0045);

          // Exponential distance fog matching scene FogExp2
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogCol, clamp(fogFactor, 0.0, 1.0));

          float alpha = smoothstep(1.0, 0.86, edge) * 0.95;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })

    const geo = new THREE.PlaneGeometry(opts.width, opts.depth, 1, 1)
    geo.rotateX(-Math.PI / 2)
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.receiveShadow = true
  }

  syncSky(
    time: number,
    sunDir: THREE.Vector3,
    sunCol: THREE.Color,
    zenith: THREE.Color,
    horizon: THREE.Color,
    fogCol: THREE.Color,
    fogDensity: number,
  ) {
    this.uniforms.uTime.value = time
    this.uniforms.uSunDir.value.copy(sunDir)
    this.uniforms.uSunCol.value.copy(sunCol)
    this.uniforms.uSkyZenith.value.copy(zenith)
    this.uniforms.uSkyHorizon.value.copy(horizon)
    this.uniforms.uFogCol.value.copy(fogCol)
    this.uniforms.uFogDensity.value = fogDensity
  }
}
