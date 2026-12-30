/** Range, centre and scale of one axis of a light map that lies over the ground like a plan */
export type PlanAxis = readonly [from: number, to: number, centre: number, scale: number]

/** Ground whose light was baked with a building on it that the visitor first sees without */
interface Plot {
  /** x from and to, z from and to */
  box: readonly [number, number, number, number]
  /** An open spot, x and z, with the light the plot has while it is empty */
  like: readonly [number, number]
  /** 0 while the plot is empty, 1 once the building throws its shadow */
  stands: { value: number }
}

/** Axes as in the Blender file: x to the right, y away from the visitor */
export interface GroundPlan {
  x: PlanAxis
  y: PlanAxis
  plot?: Plot
}

const axis = ([from, to, centre, scale]: PlanAxis, at: string) => {
  const start = Math.asinh((from - centre) / scale)
  const span = Math.asinh((to - centre) / scale) - start
  return `(asinh((${at} - (${centre.toFixed(3)})) / ${scale.toFixed(3)}) - (${start.toFixed(6)})) / ${span.toFixed(6)}`
}

const f = (n: number) => n.toFixed(3)

const empty = ({ box: [x0, x1, z0, z1], like }: Plot) => /* glsl */ `
    vec2 edge = abs(at - vec2(${f((x0 + x1) / 2)}, ${f((z0 + z1) / 2)})) - vec2(${f((x1 - x0) / 2)}, ${f((z1 - z0) / 2)});
    float bare = (1.0 - smoothstep(-1.4, -0.5, max(edge.x, edge.y))) * (1.0 - uStands);
    light = mix(light, max(light, texture2D(map, planUv(vec2(${f(like[0])}, ${f(like[1])}))).rgb), bare);`

/**
 * `planUv(xz)`: where a point on the ground finds its light; the picture is finest around the visitor's path.
 * `planLight(map, xz)`: that light, without the shadow of a building that does not stand yet.
 */
export const planGlsl = (plan: GroundPlan) => /* glsl */ `
  ${plan.plot ? 'uniform float uStands;' : ''}
  vec2 planUv(vec2 at) { return vec2(${axis(plan.x, 'at.x')}, 1.0 - ${axis(plan.y, '-at.y')}); }
  vec3 planLight(sampler2D map, vec2 at) {
    vec3 light = texture2D(map, planUv(at)).rgb;${plan.plot ? empty(plan.plot) : ''}
    return light;
  }`
