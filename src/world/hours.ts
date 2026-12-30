import { towards, type Hour } from './Hour'

const ridge = (name: string, from: number, to: number) => ({ url: `/textures/langit/${name}_gunung.webp`, from, to, low: -2, high: 13 })

/**
 * One day and one night: late afternoon and evening in Boyolali, sunrise on the way to Sumatra, morning at Kelok 9,
 * afternoon at Baburai and the blue hour in Bukittinggi. `clock` is what the captions show. Sun and sky are the ones the light of each
 * place was baked with (blender/skrip/cahaya.py); skies are Poly Haven photographs, CC0.
 */
export const HOURS = {
  /** Ten to five: low sun over the visitor's left shoulder, long shadows; the street lamps come on before the visitor leaves */
  boyolali: {
    clock: '16.50',
    dome: '/textures/langit/boyolali_sore.webp',
    domeRange: 3.45,
    ridge: { ...ridge('boyolali_sore', -90, 90), range: 1.73 },
    sunDir: towards(236, 17),
    sun: [2.005, 1.497, 0.797],
    sky: [0.237, 0.3, 0.4],
    ground: [0.19, 0.17, 0.115],
    air: { color: [0.31, 0.345, 0.385], glow: [0.85, 0.42, 0.1], clear: 15000, mist: { clear: 2600, depth: 14, base: 0 } },
    lamps: 1,
    exposure: 1.3,
  },
  /** Half past seven in the evening: moon behind broken cloud, Merapi and Merbabu as dark shapes, the town's lamps */
  simpang: {
    clock: '19.30',
    dome: '/textures/langit/simpang.webp',
    domeRange: 0.14,
    ridge: { ...ridge('simpang', -180, 0), range: 0.14 },
    sunDir: towards(-60, 38.3),
    sun: [0.016, 0.02, 0.027],
    sky: [0.0194, 0.0277, 0.05],
    ground: [0.022, 0.018, 0.013],
    air: { color: [0.012, 0.0125, 0.0165], glow: [0.006, 0.008, 0.013], clear: 7000, mist: { clear: 1500, depth: 16, base: 0 } },
    lamps: 1,
    exposure: 1.7,
  },
  /** Half past ten in the morning: the hour at which the sun has cleared the ridge and reaches the loops and the river */
  kelok9: {
    clock: '10.30',
    dome: '/textures/langit/kelok9.webp',
    domeRange: 4,
    ridge: ridge('kelok9', -180, 180),
    sunDir: towards(133.2, 54.8),
    sun: [1.066, 1.012, 0.917],
    sky: [0.389, 0.431, 0.504],
    ground: [0.12, 0.14, 0.09],
    air: { color: [0.62, 0.7, 0.78], glow: [0.34, 0.32, 0.27], clear: 7600, mist: { clear: 1700, depth: 34, base: -8 } },
    lamps: 0,
    exposure: 1.42,
  },
  /** Half past four, the sun low over the river */
  baburai: {
    clock: '16.30',
    dome: '/textures/langit/baburai.webp',
    domeRange: 4,
    ridge: ridge('baburai', -90, 90),
    sunDir: towards(200.6, 27),
    sun: [1.655, 1.225, 0.652],
    sky: [0.7, 1.03, 1.26],
    ground: [0.16, 0.2, 0.1],
    air: { color: [0.72, 0.86, 0.84], glow: [0.8, 0.52, 0.22], clear: 3600, mist: { clear: 520, depth: 20, base: 2 } },
    lamps: 0,
    exposure: 0.92,
  },
  /** A quarter past six, the blue hour, flood lights on the tower */
  jamGadang: {
    clock: '18.15',
    dome: '/textures/langit/jamgadang.webp',
    domeRange: 4,
    ridge: ridge('jamgadang', -180, 0),
    sunDir: towards(270, 3.2),
    sun: [0.175, 0.07, 0.02],
    sky: [0.45, 0.44, 0.62],
    ground: [0.12, 0.1, 0.1],
    air: { color: [0.4, 0.36, 0.42], glow: [1.25, 0.6, 0.24], clear: 9000, mist: { clear: 2600, depth: 30, base: 0 } },
    lamps: 1,
    exposure: 1.45,
  },
} satisfies Record<string, Hour>
