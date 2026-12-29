import * as THREE from 'three'

/**
 * Display glass on the way into the computer. The dark of the editor clears from the terminal outwards; behind it lies
 * the circuit board, drawn for exactly this camera, so every pixel is seen through the glass and not printed on it.
 * The words stay where they are until the ones that hang in front of the board have taken their place.
 */
export function createClearGlass(display: THREE.Texture, status: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDisplay: { value: display },
      tInside: { value: null as THREE.Texture | null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uAspect: { value: 1 },
      uCorner: { value: 0 },
      /** Share of the height taken by the status bar at the bottom */
      uStatus: { value: status },
      uClear: { value: 0 },
      /** How much of the printed words is left on the glass */
      uPrint: { value: 1 },
      /** 0 with the display switched off */
      uPower: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        // glTF counts v from the top
        vUv = vec2(uv.x, 1.0 - uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDisplay, tInside;
      uniform vec2 uResolution;
      uniform float uAspect, uCorner, uStatus, uClear, uPrint, uPower;
      varying vec2 vUv;

      float roundBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float cloud(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }

      void main() {
        // A display shows its own colours, so its picture skips the scene's tone mapping
        vec3 display = mix(vec3(0.0022, 0.0032, 0.0065), texture2D(tDisplay, vUv).rgb, uPower);
        vec3 col = display;
        if (uClear > 0.0) {
          vec2 scale = vec2(uAspect, 1.0) / max(uAspect, 1.0);
          float far = distance(vUv * scale, vec2(0.42, 0.24) * scale) + 0.16 * cloud(vUv * scale * 7.0) + 0.05 * cloud(vUv * scale * 31.0);
          float open = smoothstep(0.0, 0.26, uClear * 1.36 - far);
          vec3 inside = sRGBTransferEOTF(vec4(texture2D(tInside, gl_FragCoord.xy / uResolution).rgb, 1.0)).rgb;
          float ink = smoothstep(0.10, 0.27, max(display.r, max(display.g, display.b))) * step(uStatus, vUv.y);
          col = mix(display, inside + display * ink * uPrint, open);
        }
        col *= 1.0 - smoothstep(-0.0025, 0.0, roundBox((vUv - 0.5) * vec2(uAspect, 1.0), vec2(uAspect, 1.0) * 0.5, uCorner)) * step(0.001, uCorner);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
