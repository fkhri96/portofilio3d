import * as THREE from 'three'

/**
 * The lamps of the park at Simpang Siaga, switched on from the monument outwards.
 * x and z of the centre, how far the light has come, and how wide its edge is.
 */
export const park = { value: new THREE.Vector4(0, 0, 0, 7) }

/** 0 where the park is still dark, 1 where it is lit; a lamp flares up a little as it strikes */
export const PARK_GLSL = /* glsl */ `
  uniform vec4 uPark;
  float parkOn(vec2 p) {
    float left = uPark.z - distance(p, uPark.xy);
    return smoothstep(0.0, uPark.w, left) * (1.0 + 0.55 * exp(-pow((left - uPark.w) / 3.0, 2.0)));
  }`
