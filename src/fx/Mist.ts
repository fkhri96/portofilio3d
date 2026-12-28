import * as THREE from 'three'
import { AIR_GLSL, hour } from '../world/Hour'

export interface MistPuffSpec {
  x: number
  y: number
  z: number
  w: number
  h: number
  alpha: number
}

/** Banks of cloud caught between the slopes: soft cards that always face the camera and drift slowly. */
export class ValleyMist {
  readonly mesh: THREE.Mesh
  readonly uniforms: {
    uTime: { value: number }
    tMist: { value: THREE.Texture }
    uStrength: { value: number }
    [name: string]: THREE.IUniform
  }

  constructor(mistTexture: THREE.Texture, puffs: MistPuffSpec[]) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3),
    )
    g.setIndex([0, 1, 2, 0, 2, 3])

    const sorted = [...puffs].sort((a, b) => a.z - b.z)
    g.setAttribute(
      'aPos',
      new THREE.InstancedBufferAttribute(new Float32Array(sorted.flatMap((p) => [p.x, p.y, p.z, p.alpha])), 4),
    )
    g.setAttribute(
      'aSize',
      new THREE.InstancedBufferAttribute(
        new Float32Array(sorted.flatMap((p, i) => [p.w, p.h, (i * 0.6180339) % 1])),
        3,
      ),
    )
    g.instanceCount = sorted.length

    this.uniforms = {
      uTime: { value: 0 },
      tMist: { value: mistTexture },
      uStrength: { value: 0.72 },
      uSunDir: hour.uSunDir,
      uSunLight: hour.uSunLight,
      uSkyLight: hour.uSkyLight,
      uAirColor: hour.uAirColor,
      uAirGlow: hour.uAirGlow,
      uAirK: hour.uAirK,
    }

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aPos;
        attribute vec3 aSize;
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlpha;
        varying vec3 vRay;

        void main() {
          vec3 center = aPos.xyz;
          center.x += sin(uTime * 0.08 + aSize.z * 6.2831) * aSize.x * 0.14;
          center.y += cos(uTime * 0.11 + aSize.z * 9.0) * aSize.y * 0.05;

          vec3 toCam = cameraPosition - center;
          toCam.y = 0.0;
          float dist = length(toCam);
          toCam /= max(dist, 0.01);
          vec3 right = vec3(toCam.z, 0.0, -toCam.x);

          vec3 world = center + right * position.x * aSize.x + vec3(0.0, 1.0, 0.0) * position.y * aSize.y;
          vUv = vec2(aSize.z > 0.5 ? position.x + 0.5 : 0.5 - position.x, position.y + 0.5);
          vAlpha = aPos.w * smoothstep(aSize.x * 0.15, aSize.x * 0.6, dist);
          vRay = world - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMist;
        uniform vec3 uSunLight, uSkyLight;
        uniform float uStrength;
        varying vec2 vUv;
        varying float vAlpha;
        varying vec3 vRay;
        ${AIR_GLSL}
        void main() {
          float a = texture2D(tMist, vUv).a * vAlpha * uStrength;
          if (a < 0.004) discard;
          // Bright on top where the sun reaches it, grey underneath
          vec3 c = uSkyLight * 0.75 + uSunLight * mix(0.12, 0.62, smoothstep(0.15, 0.85, vUv.y));
          gl_FragColor = vec4(throughAir(c, vRay), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })

    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 8
  }

  update(time: number, _horizon?: THREE.Color, strength = 0.75) {
    this.uniforms.uTime.value = time
    this.uniforms.uStrength.value = strength
  }
}
