/** Milliseconds one letter is under way, how much later the next one leaves, and the pause between the two lines */
const FLIGHT = 1000
const APART = 14
const LINE_APART = 80
/** The name is in its place and the controls may be used */
export const OPENING_MS = 1300

/** Up or down first, then sideways: the letters swing over in a curve, and the second line passes below the first */
const LIFT = 'cubic-bezier(0.34, 0, 0.1, 1)'
const SWEEP = 'cubic-bezier(0.66, 0, 0.12, 1)'
const SETTLE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'

const FADE: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }]
/** Written from left to right, like the code on the monitor */
const WRITE: Keyframe[] = [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)' }]

/** What follows the name, and when (ms): the copy, then the logo and the menu. After that the lamps come on, see powerOn.ts. */
const FOLLOW: readonly [select: string, at: number, ms: number, frames: Keyframe[]][] = [
  ['.room-shade.is-on', 150, 900, FADE],
  ['.hero-greeting', 980, 620, WRITE],
  ['.hero-role', 1120, 620, WRITE],
  ['.hero-stack', 1230, 620, WRITE],
  ['.hero-summary', 1340, 620, WRITE],
  ['.cap--hero .btn', 1560, 420, FADE],
  ['.cap--hero .scroll-cue', 1760, 500, FADE],
  ['.nav', 1220, 160, FADE],
  ['.nav .logo__mark circle', 1260, 620, [{ strokeDasharray: '0 200' }, { strokeDasharray: '200 0' }]],
  ['.nav .logo__mark path', 1480, 420, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }]],
  ['.nav .logo__word', 1620, 420, WRITE],
  ['.nav__right :is(button, a)', 1400, 420, FADE],
]

/** Boxes of the letters of a word. They grow with the font size only, so two of them can be laid over each other. */
function lettersOf(word: Element): DOMRect[] {
  const text = word.firstChild as Text
  const range = document.createRange()
  return [...text.data].map((_, i) => {
    range.setStart(text, i)
    range.setEnd(text, i + 1)
    return range.getBoundingClientRect()
  })
}

/**
 * The first seconds after loading: the letters of the name leave the loader one after another and settle as the title
 * in the room, then the copy, the logo and the menu follow. Runs in the same moment the loader lets go of the name.
 */
export function playOpening() {
  const from = [...document.querySelectorAll('.loader__word')].flatMap(lettersOf)
  const words = [...document.querySelectorAll<HTMLElement>('.hero-word')]
  // On a phone the title stands lower than the loader's name: the last letters go first, or the first line would run over the second
  const falls = words[0].getBoundingClientRect().top > from[0].top
  let n = 0
  for (const word of words) {
    const box = word.getBoundingClientRect()
    const flights = lettersOf(word).map((to, i) => {
      const letter = document.createElement('span')
      letter.textContent = word.firstChild!.textContent![i]
      letter.setAttribute('aria-hidden', 'true')
      letter.style.left = `${to.left - box.left}px`
      word.append(letter)
      const start = from[n]
      const last = word === words[words.length - 1]
      const timing = {
        duration: FLIGHT,
        delay: (falls ? from.length - 1 - n : n) * APART + (last === falls ? 0 : LINE_APART),
        fill: 'backwards',
      } as const
      n++
      const scale = start.height / to.height
      const x = start.left - to.left
      const y = start.top - box.top - scale * (to.top - box.top)
      letter.animate([{ translate: `0 ${y}px` }, { translate: '0 0' }], { ...timing, easing: LIFT })
      return letter.animate([{ transform: `translateX(${x}px) scale(${scale})`, color: '#5b9bff' }, { transform: 'none' }], { ...timing, easing: SWEEP })
        .finished
    })
    word.classList.add('is-flying')
    void Promise.allSettled(flights).then(() => {
      word.classList.remove('is-flying')
      word.querySelectorAll('span').forEach((letter) => letter.remove())
      word.animate([{ textShadow: '0 2px 18px rgba(4, 8, 18, 0)' }, {}], 500)
    })
  }
  for (const [select, at, ms, frames] of FOLLOW)
    document.querySelectorAll(select).forEach((el, i) => el.animate(frames, { duration: ms, delay: at + i * 80, easing: SETTLE, fill: 'backwards' }))
}
