import { useEffect, useRef, type RefObject } from 'react'
import type { Director } from '../engine/Director'
import { lookAround } from '../engine/lookAround'
import { spotView, type Spot } from '../film/spots'

/** Pixels a pointer may move and still count as a click */
const STILL = 6
/** What has its own use for the pointer */
const CONTROLS = 'a, button, input, textarea, select, iframe, label, [role="dialog"], .nav, .gramo-hud, .cave-hud__pill, .cert-list'

/**
 * Drag anywhere on the picture to look about, click on a thing to use it. A finger that starts sideways looks about
 * and may then go any way; one that starts up or down scrolls the page as ever.
 */
export function useLookAround(director: RefObject<Director | null>, enabled: boolean, onUse: (spot: Spot) => void) {
  const use = useRef(onUse)
  use.current = onUse

  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    let press: { id: number; x: number; y: number; at: number; touch: boolean; moved: boolean } | null = null
    let last = { x: 0, y: 0, at: 0 }
    let hovered = 0

    const heat = (spot: Spot | null) => {
      spotView.hot = spot?.id ?? null
      root.classList.toggle('is-on-spot', spot !== null)
    }
    const stop = () => {
      if (lookAround.held) lookAround.release(false)
      press = null
      root.classList.remove('is-looking')
    }

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest?.(CONTROLS)) return
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, touch: e.pointerType === 'touch', moved: false }
      last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
      if (lookAround.free > 0) lookAround.grab()
    }
    const move = (e: PointerEvent) => {
      if (!press) {
        if (e.pointerType !== 'mouse' || e.timeStamp - hovered < 40) return
        hovered = e.timeStamp
        heat((e.target as Element).closest?.(CONTROLS) ? null : (director.current?.spotAt(e.clientX, e.clientY) ?? null))
        return
      }
      if (e.pointerId !== press.id) return
      if (!root.classList.contains('is-looking')) {
        const dx = Math.abs(e.clientX - press.x)
        const dy = Math.abs(e.clientY - press.y)
        // The first bit of a finger that is about to scroll arrives here too
        press.moved ||= Math.hypot(dx, dy) >= STILL
        if (!press.moved || (press.touch && dx < dy * 1.2) || lookAround.free <= 0) return
        root.classList.add('is-looking')
        getSelection()?.removeAllRanges()
        heat(null)
        last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
        return
      }
      lookAround.drag(e.clientX - last.x, e.clientY - last.y, Math.max(1, e.timeStamp - last.at) / 1000)
      last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
    }
    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return
      const looked = root.classList.contains('is-looking')
      if (lookAround.held) lookAround.release(looked && e.timeStamp - last.at < 60)
      root.classList.remove('is-looking')
      const clicked = !press.moved && e.timeStamp - press.at < 600
      press = null
      if (looked || !clicked) return
      const spot = director.current?.spotAt(e.clientX, e.clientY)
      if (spot) use.current(spot)
    }
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('input, textarea, select, [role="dialog"], .cert-list')) return
      if (e.key === 'ArrowLeft') lookAround.nudge(12, 0)
      else if (e.key === 'ArrowRight') lookAround.nudge(-12, 0)
      else if (e.shiftKey && e.key === 'ArrowUp') lookAround.nudge(0, 9)
      else if (e.shiftKey && e.key === 'ArrowDown') lookAround.nudge(0, -9)
      else if (e.key === 'Escape') return lookAround.recentre()
      else return
      e.preventDefault()
    }

    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', key)
    return () => {
      stop()
      heat(null)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', key)
    }
  }, [director, enabled])
}
