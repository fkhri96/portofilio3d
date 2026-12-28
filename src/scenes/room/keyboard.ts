/**
 * Keys of the modelled keyboard in vertex order: [label, width in key units].
 * The index is baked into the third UV set of `papan_tik`, so it must match KEYS in blender/kamar.py.
 */
export const KEYBOARD: readonly (readonly [label: string, width: number])[] = [
  ['esc', 1], ['F1', 1], ['F2', 1], ['F3', 1], ['F4', 1], ['F5', 1], ['F6', 1], ['F7', 1], ['F8', 1], ['F9', 1], ['F10', 1], ['F11', 1], ['F12', 1], ['del', 1], ['', 1.25],
  ['`', 1], ['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['0', 1], ['-', 1], ['=', 1], ['back', 2],
  ['tab', 1.5], ['q', 1], ['w', 1], ['e', 1], ['r', 1], ['t', 1], ['y', 1], ['u', 1], ['i', 1], ['o', 1], ['p', 1], ['[', 1], [']', 1], ['\\', 1.5],
  ['caps', 1.75], ['a', 1], ['s', 1], ['d', 1], ['f', 1], ['g', 1], ['h', 1], ['j', 1], ['k', 1], ['l', 1], [';', 1], ["'", 1], ['enter', 2.25],
  ['shift', 2.25], ['z', 1], ['x', 1], ['c', 1], ['v', 1], ['b', 1], ['n', 1], ['m', 1], [',', 1], ['.', 1], ['/', 1], ['shift2', 1.75], ['up', 1],
  ['ctrl', 1.25], ['win', 1.25], ['alt', 1.25], ['space', 6.25], ['fn', 1.25], ['ctrl2', 1.25], ['left', 1], ['down', 1],
]
