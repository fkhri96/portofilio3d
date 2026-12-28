import * as THREE from 'three'

export interface GateLook {
  /** The window as it first opens: centre and size as shares of the glass, origin at the lower left */
  from: { x: number; y: number; w: number; h: number }
  /** Corner radius as a share of the glass height */
  corner: number
  /** Height of the title bar as a share of the glass height; 0 for a phone, whose apps have none */
  bar: number
}

/** Title bar of the window: its name in the upper half, the three buttons in the lower half */
export function createTitleBar(): { texture: THREE.CanvasTexture; write: (title: string) => void } {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 96
  const ctx = canvas.getContext('2d', { alpha: false })!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  let shown = ''
  const draw = () => {
    ctx.fillStyle = '#16233f'
    ctx.fillRect(0, 0, 1024, 96)
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#e7effd'
    ctx.fillText(shown, 22, 25)
    ctx.strokeStyle = '#c3d2f0'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    // Minimise, maximise, close, 48 pixels each and flush right
    ctx.moveTo(1024 - 130, 73)
    ctx.lineTo(1024 - 112, 73)
    ctx.rect(1024 - 81, 64, 17, 17)
    ctx.moveTo(1024 - 32, 64)
    ctx.lineTo(1024 - 15, 81)
    ctx.moveTo(1024 - 15, 64)
    ctx.lineTo(1024 - 32, 81)
    ctx.stroke()
    texture.needsUpdate = true
  }
  void document.fonts?.ready.then(draw)
  return {
    texture,
    write: (title) => {
      if (title === shown) return
      shown = title
      draw()
    },
  }
}

/**
 * Display glass. Shows its own picture, then a window opens on it with a live view of the next world and fills it.
 * `uLock` slides the world from "printed on the glass" to "seen through the glass": at 1 every pixel is exactly
 * the pixel the next scene will draw, so the cut between both scenes is invisible. On the way through, `uMatrix`
 * runs from 0 to 1: the red, green and blue cells of the panel come into sight, grow, and fly past the lens.
 */
export function createScreenMaterial(display: THREE.Texture, look: GateLook, bar: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDisplay: { value: display },
      tWorld: { value: null as THREE.Texture | null },
      tBar: { value: bar },
      uAspect: { value: 1 },
      uFrom: { value: new THREE.Vector4(look.from.x, look.from.y, look.from.w, look.from.h) },
      uCorner: { value: look.corner },
      uBar: { value: look.bar },
      uOpen: { value: 0 },
      uLock: { value: 0 },
      uGlass: { value: 0 },
      uMatrix: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uFit: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vView;
      void main() {
        // glTF counts v from the top
        vUv = vec2(uv.x, 1.0 - uv.y);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDisplay;
      uniform sampler2D tWorld;
      uniform sampler2D tBar;
      uniform float uAspect, uCorner, uBar, uOpen, uLock, uGlass, uMatrix;
      uniform vec2 uResolution, uFit;
      uniform vec4 uFrom;
      varying vec2 vUv;
      varying vec3 vView;

      float roundBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      // The world arrives finished for the display; back to linear for the blend with the glass
      vec3 world(vec2 uv) { return sRGBTransferEOTF(vec4(texture2D(tWorld, uv).rgb, 1.0)).rgb; }

      void main() {
        vec2 half_ = vec2(uAspect, 1.0) * 0.5;
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        // A display shows its own colours, so its picture skips the scene's tone mapping
        vec3 display = texture2D(tDisplay, vUv).rgb;
        vec3 col = display;

        if (uOpen > 0.0) {
          // Opens like any program: pops up over the editor, stands there for a moment, then fills the screen
          float pop = smoothstep(0.0, 0.26, uOpen);
          float grow = smoothstep(0.38, 1.0, uOpen);
          vec2 centre = mix((uFrom.xy - 0.5) * vec2(uAspect, 1.0), vec2(0.0), grow);
          vec2 size = mix(uFrom.zw * vec2(uAspect, 1.0) * 0.5 * mix(0.84, 1.0, pop), half_ + 0.03, grow);
          float d = roundBox(p - centre, size, mix(uBar > 0.0 ? 0.014 : 0.05, 0.012, grow));
          float inside = (1.0 - smoothstep(-0.0015, 0.0015, d)) * pop;

          // Parallax: look at the world behind the glass, not at a picture on it
          vec2 slant = vView.xy / max(0.02, -vView.z);
          vec2 glassUv = (vUv - 0.5) * uFit + 0.5 + slant * 0.05 * (1.0 - uLock);
          vec2 uv = mix(glassUv, gl_FragCoord.xy / uResolution, uLock);
          uv = (uv - 0.5) * (1.0 - 0.06 * (1.0 - uLock)) + 0.5;
          // Thick glass splits colours towards the rim while the viewer passes through it
          vec2 bend = (vUv - 0.5) * dot(vUv - 0.5, vUv - 0.5) * uGlass;
          vec3 seen = vec3(world(uv - bend * 0.050).r, world(uv - bend * 0.032).g, world(uv - bend * 0.014).b);

          float strip = uBar * (1.0 - smoothstep(0.55, 0.85, uOpen));
          float down = centre.y + size.y - p.y;
          if (strip > 0.0 && down < strip) {
            float across = (p.x - centre.x + size.x) / (uBar * 21.333), back = (centre.x + size.x - p.x) / (uBar * 21.333);
            float v = down / strip * 0.5;
            seen = back < 0.141 ? texture2D(tBar, vec2(1.0 - back, 0.5 - v)).rgb : texture2D(tBar, vec2(min(across, 0.855), 1.0 - v)).rgb;
          }
          vec3 behind = display * (1.0 - 0.42 * pop) * (1.0 - 0.55 * pop * exp(-max(d, 0.0) * 16.0));
          col = mix(behind, seen, inside);
          col += vec3(0.055, 0.075, 0.12) * (1.0 - smoothstep(0.0, 0.0022, abs(d))) * pop * (1.0 - grow);

          // Through the panel: every cell takes the colour of the world behind it
          if (uMatrix > 0.0 && uMatrix < 1.0) {
            float cell = uResolution.y / 720.0 * 2.6 * exp(uMatrix * 4.1);
            vec2 g = (gl_FragCoord.xy - 0.5 * uResolution) / cell + 0.5;
            vec2 id = floor(g), f = fract(g);
            vec3 lamp = world((( id) * cell + 0.5 * uResolution) / uResolution);
            float third = floor(f.x * 3.0);
            vec2 q = vec2(fract(f.x * 3.0) - 0.5, (f.y - 0.5) * 3.0);
            float aa = 4.5 / cell;
            float on = 1.0 - smoothstep(-aa, aa, roundBox(q, vec2(0.40, 1.38), 0.18));
            vec3 only = vec3(third == 0.0, third == 1.0, third == 2.0);
            float open = smoothstep(0.34, 0.86, uMatrix);
            float a = smoothstep(0.02, 0.24, uMatrix) * (1.0 - smoothstep(0.62, 1.0, uMatrix));
            // The dark lattice between the cells lets the world through once it is wider than a line
            vec3 lattice = mix(vec3(0.0), col, open);
            // Mostly the picture, tinted: pure red, green and blue would drown it
            vec3 panel = mix(lattice, lamp * (0.62 + 1.45 * only), on);
            col = mix(col, panel, a);
          }
        }

        // Rounded glass; squared off again while the camera passes through it
        float r = uCorner * (1.0 - uLock);
        col *= 1.0 - smoothstep(-0.0025, 0.0, roundBox(p, half_, r)) * step(0.001, r);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
