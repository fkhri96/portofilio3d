import { useEffect, useRef, type RefObject } from 'react'
import type { Director } from '../engine/Director'
import { handset } from '../engine/handset'
import { lookAround } from '../engine/lookAround'
import { tour } from '../engine/tour'
import type { Spot } from '../film/spots'

/** Pixels a pointer may move and still count as a click */
const STILL = 6
/** What has its own use for the pointer. A name on a building has not: a drag may begin on it, only a click is its own. */
const CONTROLS = 'a, button:not(.callout), input, textarea, select, iframe, label, [role="dialog"], .nav, .gramo-hud, .cert-list'
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']

/**
 * Drag anywhere on the picture to look about, click on a thing to use it. A finger that starts sideways looks about
 * and may then go any way; one that starts up or down scrolls the page as ever. On a tour all of it turns the building,
 * and wheel or two fingers bring it closer. Before the row of phones at the
 * pool a drag to the side pushes the row, and the arrows go from one phone to the next.
 */
export function useLookAround(director: RefObject<Director | null>, enabled: boolean, touring: boolean, onUse: (spot: Spot) => void) {
  const use = useRef(onUse)
  use.current = onUse

  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    const atPhone = () => !touring && handset.near > 0.6
    let view: typeof tour | typeof lookAround | typeof handset = touring ? tour : lookAround
    const free = () => touring || atPhone() || lookAround.free > 0
    const fingers = new Map<number, { x: number; y: number }>()
    let press: { id: number; x: number; y: number; at: number; touch: boolean; moved: boolean; named: boolean } | null = null
    let last = { x: 0, y: 0, at: 0 }
    let hovered = 0
    let holding = false

    const heat = (spot: Spot | null) => root.classList.toggle('is-on-spot', spot !== null)
    const letGo = (throwing: boolean) => {
      if (holding) view.release(throwing)
      holding = false
      root.classList.remove('is-looking')
    }
    const stop = () => {
      letGo(false)
      press = null
      fingers.clear()
    }
    const swallow = (e: MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
    }
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest?.(CONTROLS)) return
      if (touring && e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (!e.isPrimary) return
      const named = (e.target as Element).closest?.('.callout') !== null
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, touch: e.pointerType === 'touch', moved: false, named }
      last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
      if (free()) {
        view = touring ? tour : atPhone() ? handset : lookAround
        view.grab()
        holding = true
      }
    }
    const move = (e: PointerEvent) => {
      if (fingers.size === 2 && fingers.has(e.pointerId)) {
        const before = spread()
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        tour.zoom(before / Math.max(1, spread()))
        last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
        return
      }
      if (!press) {
        if (touring || e.pointerType !== 'mouse' || e.timeStamp - hovered < 40) return
        hovered = e.timeStamp
        heat((e.target as Element).closest?.(CONTROLS) ? null : (director.current?.spotAt(e.clientX, e.clientY) ?? null))
        return
      }
      if (e.pointerId !== press.id) return
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (!root.classList.contains('is-looking')) {
        const dx = Math.abs(e.clientX - press.x)
        const dy = Math.abs(e.clientY - press.y)
        // The first bit of a finger that is about to scroll arrives here too
        press.moved ||= Math.hypot(dx, dy) >= STILL
        if (!press.moved || (!touring && press.touch && dx < dy * 1.2) || !free()) return
        root.classList.add('is-looking')
        getSelection()?.removeAllRanges()
        heat(null)
        last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
        return
      }
      view.drag(e.clientX - last.x, e.clientY - last.y, Math.max(1, e.timeStamp - last.at) / 1000)
      last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
    }
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      if (!press || e.pointerId !== press.id) return
      const looked = root.classList.contains('is-looking')
      letGo(looked && e.timeStamp - last.at < 60)
      const { moved, named } = press
      const clicked = !moved && !named && e.timeStamp - press.at < 600
      press = null
      // The name has come along under the pointer, and would take the end of the drag for a click
      if (moved && named) {
        window.addEventListener('click', swallow, true)
        window.setTimeout(() => window.removeEventListener('click', swallow, true))
      }
      if (touring || looked || !clicked) return
      const spot = director.current?.spotAt(e.clientX, e.clientY)
      if (!spot) return
      // The click that follows a tap would land on whatever opens under the finger
      if (e.pointerType === 'touch') {
        window.addEventListener('click', swallow, { capture: true, once: true })
        window.setTimeout(() => window.removeEventListener('click', swallow, true), 400)
      }
      use.current(spot)
    }
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (touring && e.key === 'Escape') return tour.close()
      const inPanel = (e.target as Element).closest?.('.tour')
      if (!inPanel && (e.target as Element).closest?.('input, textarea, select, [role="dialog"], .cert-list')) return
      const lift = touring || (e.shiftKey && !atPhone()) ? 9 : 0
      view = touring ? tour : atPhone() ? handset : lookAround
      if (e.key === 'ArrowLeft') view.nudge(touring ? -12 : 12, 0)
      else if (e.key === 'ArrowRight') view.nudge(touring ? 12 : -12, 0)
      else if (lift && e.key === 'ArrowUp') view.nudge(0, lift)
      else if (lift && e.key === 'ArrowDown') view.nudge(0, -lift)
      else if (touring && (e.key === '+' || e.key === '=')) tour.zoom(0.88)
      else if (touring && e.key === '-') tour.zoom(1.14)
      else if (!touring && e.key === 'Escape') return lookAround.recentre()
      // The page may not scroll away below a building that is being explained; a button keeps its space bar
      else if (!touring || !SCROLL_KEYS.includes(e.key) || (e.key === ' ' && inPanel)) return
      e.preventDefault()
    }
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest?.('[role="dialog"]')) return
      e.preventDefault()
      tour.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0013))
    }

    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', key)
    if (touring) window.addEventListener('wheel', wheel, { passive: false })
    return () => {
      stop()
      heat(null)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', key)
      window.removeEventListener('wheel', wheel)
    }
  }, [director, enabled, touring])
}
