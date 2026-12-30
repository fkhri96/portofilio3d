import * as THREE from 'three'

/**
 * Display glass on the way into the computer. The focus leaves the code on it and goes into the depth: the letters
 * grow into soft spots of light and fade, while the dark behind them turns into the mainboard. That is drawn for exactly
 * this camera, so it is seen through the glass and not printed on it.
 */
export function createClearGlass(display: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDisplay: { value: display },
      tInside: { value: null as THREE.Texture | null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uAspect: { value: 1 },
      uCorner: { value: 0 },
      uClear: { value: 0 },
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
      uniform float uAspect, uCorner, uClear, uPower;
      varying vec2 vUv;

      float roundBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      /** The code as a lens sees it whose focus lies \`wide\` heights of the display behind it */
      vec3 blurred(float wide) {
        float level = max(0.0, log2(wide * float(textureSize(tDisplay, 0).y) * 0.42));
        vec3 sum = vec3(0.0); float n = 0.0;
        for (int i = 0; i < 30; i++) {
          float r = sqrt((float(i) + 0.5) / 30.0) * wide, a = float(i) * 2.399963;
          vec3 c = textureLod(tDisplay, vUv + vec2(cos(a) / uAspect, sin(a)) * r, level).rgb;
          float w = 1.0 + 9.0 * max(c.r, max(c.g, c.b));
          sum += c * w; n += w;
        }
        return sum / n;
      }

      void main() {
        // A display shows its own colours, so its picture skips the scene's tone mapping
        vec3 shown = uClear > 0.0 ? blurred(0.0006 + 0.040 * uClear * uClear) : texture2D(tDisplay, vUv).rgb;
        vec3 col = mix(vec3(0.0022, 0.0032, 0.0065), shown, uPower);
        if (uClear > 0.0) {
          vec3 inside = sRGBTransferEOTF(vec4(texture2D(tInside, gl_FragCoord.xy / uResolution).rgb, 1.0)).rgb;
          // First the dark of the editor lets the light behind it through, then the letters go as well
          float open = smoothstep(0.10, 0.78, uClear);
          vec3 letters = max(col - vec3(0.004, 0.006, 0.016), 0.0) * (1.0 - smoothstep(0.42, 0.96, uClear));
          col = mix(col, inside + letters, open);
        }
        col *= 1.0 - smoothstep(-0.0025, 0.0, roundBox((vUv - 0.5) * vec2(uAspect, 1.0), vec2(uAspect, 1.0) * 0.5, uCorner)) * step(0.001, uCorner);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
