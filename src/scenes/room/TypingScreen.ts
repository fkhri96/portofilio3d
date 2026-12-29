import * as THREE from 'three'
import { HOURS } from '../../world/hours'
import type { PrintedWord } from '../circuit/CodeWords'
import type { GateLook } from './screenMaterial'

const MONO = '"JetBrains Mono", Consolas, monospace'
const SANS = '"Plus Jakarta Sans", system-ui, sans-serif'

const COLOR = {
  comment: '#6d82ab',
  string: '#9fe3c4',
  keyword: '#8db8ff',
  number: '#f3c78b',
  call: '#5b9bff',
  type: '#b9d2ff',
  plain: '#d7e3f8',
}

/** Real snippets from the kind of work in this portfolio; `wide` for monitor and laptop, `narrow` for the phone */
const WIDE: readonly { name: string; code: string }[] = [
  {
    name: 'ael.ts',
    code: `// siapa di balik layar ini
import { buatProfil } from './profil'

export const developer = buatProfil({
  nama: 'Alhady Fakhri Algayansyah',
  peran: 'Full-Stack & Roblox Developer',
  lahir: 'Bekasi',
  asal: 'Padang',
  domisili: 'Boyolali, Jawa Tengah',
  stack: ['Laravel', 'React', 'Next.js', 'MySQL', 'Luau'],
})

export function sapa(tamu: string) {
  return \`Halo \${tamu}, saya \${developer.nama}\`
}
`,
  },
  {
    name: 'routes/web.php',
    code: `// pesanan masuk, dibayar, lalu dicatat
Route::middleware('auth')->group(function () {
    Route::get('/dasbor', DasborController::class);
    Route::post('/pesanan', [OrderController::class, 'store']);
    Route::post('/bayar/{order}', [PaymentController::class, 'snap']);
    Route::get('/laporan', LaporanHarian::class)->name('laporan');
});

Route::post('/midtrans/notifikasi', function (Request $request) {
    $order = Order::where('kode', $request->order_id)->firstOrFail();
    $order->tandaiLunas($request->transaction_status);

    return response()->noContent();
});
`,
  },
  {
    name: 'GaliHarta.server.luau',
    code: `-- setiap petak punya lima lapisan sebelum habis digali
local Players = game:GetService("Players")
local KEDALAMAN = 5

local function jatuhkanHarta(pemain, posisi)
    local koin = pemain.leaderstats.Koin
    koin.Value += math.random(5, 25)
    Efek.Kilau:FireClient(pemain, posisi)
end

local function gali(pemain, petak)
    if petak.Lapisan >= KEDALAMAN then return end
    petak.Lapisan += 1
    petak.Position -= Vector3.new(0, 4, 0)
    jatuhkanHarta(pemain, petak.Position)
end
`,
  },
]

const NARROW: typeof WIDE = [
  {
    name: 'ael.ts',
    code: `// siapa di balik layar
const developer = {
  nama: 'Alhady Fakhri ' +
    'Algayansyah',
  peran: 'Full-Stack',
  game: 'Roblox Developer',
  kota: 'Boyolali',
  stack: [
    'Laravel',
    'React',
    'Next.js',
    'Luau',
  ],
}

function sapa(tamu: string) {
  return \`Halo \${tamu}\`
}
`,
  },
  {
    name: 'GaliHarta.luau',
    code: `-- gali sampai lapisan 5
local KEDALAMAN = 5

local function gali(petak)
    local n = petak.Lapisan
    if n >= KEDALAMAN then
        return
    end
    petak.Lapisan += 1
    jatuhkanHarta(petak)
end
`,
  },
  {
    name: 'web.php',
    code: `// halaman proyek
Route::get('/proyek', fn () =>
    Proyek::terbaru()->get()
);

Route::post('/bayar',
    [Bayar::class, 'snap']
);
`,
  },
]

interface Layout {
  w: number
  h: number
  files: typeof WIDE
  font: number
  line: number
  gutter: number
  sidebar: number
  top: number
  status: number
  /** Height of the terminal once it has slid in */
  terminal: number
  command: string
  /** The window that opens on this display, as shares of the glass, origin at the lower left */
  window: GateLook['from']
  /** Title bar of that window as a share of the glass height */
  bar: number
  /** Seconds per keystroke, relative to the monitor */
  pace: number
  firstFile: number
}

const LAYOUTS = {
  monitor: {
    w: 1280, h: 720, files: WIDE, font: 21, line: 35, gutter: 58, sidebar: 236, top: 48, status: 34, terminal: 282,
    window: { x: 0.575, y: 0.56, w: 0.68, h: 0.68 }, bar: 0.056,
    command: 'npm run jelajah -- --mulai boyolali', pace: 1, firstFile: 0,
  },
  laptop: {
    w: 1024, h: 640, files: WIDE, font: 19, line: 32, gutter: 52, sidebar: 0, top: 44, status: 30, terminal: 258,
    window: { x: 0.5, y: 0.56, w: 0.76, h: 0.72 }, bar: 0.062,
    command: 'npm run jelajah -- --mulai boyolali', pace: 1.4, firstFile: 1,
  },
  phone: {
    w: 540, h: 1192, files: NARROW, font: 25, line: 42, gutter: 50, sidebar: 0, top: 136, status: 56, terminal: 372,
    window: { x: 0.5, y: 0.56, w: 0.84, h: 0.46 }, bar: 0,
    command: 'npm run jelajah', pace: 1.25, firstFile: 0,
  },
} satisfies Record<string, Layout>

/** What the command answers: the stops of the journey and the hour each one is seen at */
const STOPS: readonly { place: string; short?: string; clock: string }[] = [
  { place: 'Kompleks Kabupaten Boyolali', short: 'Kabupaten Boyolali', clock: HOURS.boyolali.clock },
  { place: 'Simpang Siaga', clock: HOURS.simpang.clock },
  { place: 'Kelok 9', clock: HOURS.kelok9.clock },
  { place: 'Air Terjun Baburai', clock: HOURS.baburai.clock },
  { place: 'Jam Gadang', clock: HOURS.jamGadang.clock },
]
/** Share of the scroll that types the command; the rest prints the answer */
const TYPED = 0.56

type Token = [color: string, text: string]
interface CodeLine {
  file: number
  number: number
  text: string
  tokens: Token[]
}

const WORDS =
  /(\/\/.*|--.*)|('[^']*'|"[^"]*"|`[^`]*`)|\b(import|from|export|const|function|fn|return|local|end|if|then|else|class|string)\b|(\b\d+\b)|([A-Za-z_][\w]*)(?=\()|(\b[A-Z]\w*)|([\w$]+|\s+|.)/g

function tokenize(text: string): Token[] {
  const { comment, string, keyword, number, call, type, plain } = COLOR
  const order = [comment, string, keyword, number, call, type, plain]
  return [...text.matchAll(WORDS)].map((m) => [order[m.slice(1).findIndex((g) => g !== undefined)], m[0]])
}

/** Physical key that produces a character on the modelled keyboard */
function keyLabel(ch: string): string {
  const shifted: Record<string, string> = {
    '{': '[', '}': ']', ':': ';', '"': "'", '(': '9', ')': '0', '>': '.', '<': ',', '&': '7', '+': '=', '$': '4', '?': '/',
  }
  if (ch === ' ') return 'space'
  const low = ch.toLowerCase()
  return shifted[low] ?? low
}

/**
 * A display filled with code that types itself without end: older lines scroll away at the top.
 * Scrolling the page types a terminal command, and the next world opens from that terminal.
 */
export class TypingScreen {
  readonly texture: THREE.CanvasTexture
  readonly look: GateLook
  /** Height of the status bar as a share of the display */
  readonly status: number
  /** Called with a keyboard label for every typed character */
  onKey: ((label: string) => void) | null = null

  private readonly o: Layout
  private readonly ctx: CanvasRenderingContext2D
  private readonly script: CodeLine[] = []
  private readonly rows: number
  /** Index of the line being typed; keeps growing, the script repeats */
  private line: number
  private col = 0
  private wait = 0.7
  private blink = 0
  private blinkOn = true
  private typedCommand = -1
  private answered = 0
  /** 0..1 how far the terminal has slid up */
  private slid = 0
  private seed: number
  /** The first file after a restart is written at a run, so there is something to read before long */
  private hurry = false
  /** While set, every word that is drawn is noted down with its place on the display */
  private noted: PrintedWord[] | null = null

  constructor(kind: keyof typeof LAYOUTS) {
    const o: Layout = (this.o = LAYOUTS[kind])
    this.status = o.status / o.h
    this.seed = 11 + o.w
    const canvas = document.createElement('canvas')
    canvas.width = o.w
    canvas.height = o.h
    this.ctx = canvas.getContext('2d', { alpha: false })!
    this.texture = new THREE.CanvasTexture(canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 8
    this.look = {
      from: o.window,
      corner: kind === 'phone' ? 0.045 : 0,
      bar: o.bar,
    }

    o.files.forEach((_, i) => {
      const file = (i + o.firstFile) % o.files.length
      o.files[file].code.split('\n').forEach((text, n) => this.script.push({ file, number: n + 1, text, tokens: tokenize(text) }))
    })
    this.rows = Math.floor((o.h - o.top - o.status) / o.line)
    // Start on a full screen
    this.line = this.rows - 2
    this.col = Math.floor(this.at(this.line).text.length / 2)
    this.draw()
    // Canvas text needs the web fonts; repaint once they are in
    void document.fonts?.ready.then(() => this.draw())
  }

  private at(i: number) {
    return this.script[i % this.script.length]
  }

  private rand() {
    this.seed = (this.seed * 16807) % 2147483647
    return this.seed / 2147483647
  }

  /** Empties the editor and starts again with the first file, `delay` seconds from now */
  restart(delay: number) {
    this.line = 0
    this.col = 0
    this.wait = delay
    this.hurry = true
    this.draw()
  }

  /** @param command 0..1 through typing the command and printing its answer; 0 hides the terminal */
  update(dt: number, command: number) {
    let dirty = false
    const full = this.o.command.length
    const typed = command <= 0 ? -1 : Math.min(full, Math.floor((command / TYPED) * (full + 1)))
    const answered = Math.min(STOPS.length, Math.max(0, Math.floor((command - TYPED - 0.04) / 0.075) + 1))
    const slid = Math.min(1, command / 0.09)
    if (answered !== this.answered || slid !== this.slid) {
      this.answered = answered
      this.slid = slid
      dirty = true
    }
    if (typed !== this.typedCommand) {
      if (typed > 0 && typed > this.typedCommand) this.onKey?.(typed === full ? 'enter' : keyLabel(this.o.command[typed - 1]))
      this.typedCommand = typed
      dirty = true
    }

    this.blink += dt
    if (this.blink > 0.53) {
      this.blink = 0
      this.blinkOn = !this.blinkOn
      dirty = true
    }
    if (typed < 0) {
      this.wait -= dt
      if (this.wait <= 0) {
        for (let n = this.hurry ? 3 : 1; n > 0; n--) this.typeNext()
        dirty = true
      }
    }
    if (dirty) this.draw()
  }

  /** Where each word of the present picture stands, for the moment they come off the glass */
  words(): PrintedWord[] {
    const noted: PrintedWord[] = (this.noted = [])
    this.draw()
    this.noted = null
    return noted
  }

  /** Writes a text and returns its width. Long words are noted down in pieces, so they can come apart. */
  private print(text: string, x: number, y: number, height: number, bottom = Infinity): number {
    const { ctx, o, noted } = this
    ctx.fillText(text, x, y)
    const width = ctx.measureText(text).width
    if (noted) {
      const left = ctx.textAlign === 'right' ? x - width : x
      const top = y - height / 2
      const cut = Math.min(height, bottom - top)
      for (const m of cut > height * 0.4 ? text.matchAll(/\S+/g) : []) {
        const size = Math.ceil(m[0].length / Math.ceil(m[0].length / 14))
        for (let at = 0; at < m[0].length; at += size) {
          const from = left + ctx.measureText(text.slice(0, m.index + at)).width
          noted.push([from / o.w, top / o.h, ctx.measureText(m[0].slice(at, at + size)).width / o.w, cut / o.h])
        }
      }
    }
    return width
  }

  private typeNext() {
    const { text } = this.at(this.line)
    const { pace } = this.o
    if (this.col >= text.length) {
      const fileDone = this.at(this.line + 1).file !== this.at(this.line).file
      this.line++
      // The editor indents by itself
      const next = this.at(this.line).text
      this.col = next.length - next.trimStart().length
      this.onKey?.('enter')
      if (fileDone) this.hurry = false
      this.wait = this.hurry ? 0.1 : (fileDone ? 1.3 : 0.16 + this.rand() * 0.22) * pace
    } else {
      const ch = text[this.col++]
      this.onKey?.(keyLabel(ch))
      this.wait = this.hurry ? 0.04 : (0.035 + this.rand() * 0.07 + (/[ ,;:]/.test(ch) ? 0.05 : 0) + (this.rand() > 0.965 ? 0.32 : 0)) * pace
    }
    this.blinkOn = true
    this.blink = 0
  }

  private draw() {
    const { ctx, o } = this
    const current = this.at(this.line)
    ctx.fillStyle = '#0a1122'
    ctx.fillRect(0, 0, o.w, o.h)
    ctx.textBaseline = 'middle'

    const x0 = o.sidebar + o.gutter + 14
    // Lines behind the terminal are not there to be read
    const floor = this.typedCommand >= 0 ? this.terminalTop() : o.h - o.status
    const first = Math.max(0, this.line - this.rows + 2)
    for (let i = first; i <= this.line; i++) {
      const l = this.at(i)
      const y = o.top + (i - first + 0.5) * o.line
      const active = i === this.line
      if (active) {
        ctx.fillStyle = '#122148'
        ctx.fillRect(o.sidebar, y - o.line / 2, o.w - o.sidebar, o.line)
      }
      ctx.font = `500 ${o.font}px ${MONO}`
      ctx.fillStyle = active ? '#a9c0e8' : '#4a5f92'
      ctx.textAlign = 'right'
      this.print(String(l.number), o.sidebar + o.gutter - 8, y, o.line, floor)
      ctx.textAlign = 'left'
      let left = active ? this.col : Infinity
      let x = x0
      for (const [color, text] of l.tokens) {
        if (left <= 0) break
        const part = text.slice(0, left)
        left -= text.length
        ctx.fillStyle = color
        x += this.print(part, x, y, o.line, floor)
      }
      if (active && this.blinkOn && this.typedCommand < 0) {
        ctx.fillStyle = '#5b9bff'
        ctx.fillRect(x + 1, y - o.font * 0.64, 3, o.font * 1.28)
      }
    }

    if (o.sidebar) this.drawSidebar(current.file)
    this.drawTabs(current.file)
    if (this.typedCommand >= 0 && o.terminal) this.drawTerminal()

    ctx.fillStyle = '#2563eb'
    ctx.fillRect(0, o.h - o.status, o.w, o.status)
    const small = Math.min(22, o.status * 0.5)
    ctx.font = `600 ${small}px ${SANS}`
    ctx.fillStyle = '#ffffff'
    ctx.fillText(o.sidebar || o.w > 900 ? `Baris ${current.number}, kolom ${this.col + 1}` : `Baris ${current.number}`, 22, o.h - o.status / 2)
    ctx.textAlign = 'right'
    ctx.fillText('Alhady Fakhri Algayansyah', o.w - 22, o.h - o.status / 2)
    ctx.textAlign = 'left'
    this.texture.needsUpdate = true
  }

  private drawSidebar(file: number) {
    const { ctx, o } = this
    ctx.fillStyle = '#0d1730'
    ctx.fillRect(0, 0, o.sidebar, o.h)
    ctx.font = `700 18px ${SANS}`
    ctx.fillStyle = '#9db0d6'
    this.print('portofolio-ael', 24, 30, 30)
    ctx.font = `500 16px ${MONO}`
    o.files.forEach((f, i) => {
      const y = 78 + i * 36
      if (i === file) {
        ctx.fillStyle = '#1a2d5c'
        ctx.fillRect(0, y - 18, o.sidebar, 36)
      }
      ctx.fillStyle = i === file ? '#e7effd' : '#8398c2'
      this.print(f.name.split('/').pop()!, 24, y, 30)
    })
  }

  private drawTabs(file: number) {
    const { ctx, o } = this
    ctx.fillStyle = '#0d1730'
    ctx.fillRect(o.sidebar, 0, o.w - o.sidebar, o.top)
    let y = o.top / 2
    if (o.top > 100) {
      // Phone: clock above the file name
      const now = new Date()
      ctx.font = `700 25px ${SANS}`
      ctx.fillStyle = '#ffffff'
      ctx.fillText(`${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`, 40, 42)
      y = o.top - 32
    }
    const size = o.top > 100 ? 23 : 17
    ctx.font = `600 ${size}px ${MONO}`
    const name = o.files[file].name.split('/').pop()!
    const width = ctx.measureText(name).width + 48
    ctx.fillStyle = '#0a1122'
    const top = y - size * 1.1
    ctx.fillRect(o.sidebar, top, width, o.top - top)
    ctx.fillStyle = '#e7effd'
    this.print(name, o.sidebar + 24, y, size * 1.6)
  }

  private terminalTop() {
    const { o } = this
    return o.h - o.status - o.terminal * (1 - (1 - this.slid) ** 3)
  }

  private drawTerminal() {
    const { ctx, o } = this
    const x = o.sidebar
    const width = o.w - x
    const bottom = o.h - o.status
    const top = this.terminalTop()
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, top, width, bottom - top)
    ctx.clip()
    ctx.fillStyle = '#050a16'
    ctx.fillRect(x, top, width, o.terminal)
    ctx.fillStyle = '#22355f'
    ctx.fillRect(x, top, width, 2)
    const size = o.font * 1.12
    const row = (o.terminal - size * 0.9) / (STOPS.length + 2)
    const y = (n: number) => top + size * 0.45 + (n + 0.5) * row
    ctx.font = `600 ${size * 0.72}px ${SANS}`
    ctx.fillStyle = '#9db0d6'
    this.print('Terminal', x + 24, y(0), row)
    ctx.font = `600 ${size}px ${MONO}`
    ctx.fillStyle = '#5b9bff'
    this.print('$', x + 24, y(1), row)
    ctx.fillStyle = '#eef4ff'
    const typed = o.command.slice(0, this.typedCommand)
    this.print(typed, x + 24 + size * 1.3, y(1), row)
    if (this.typedCommand < o.command.length) {
      ctx.fillStyle = '#5b9bff'
      ctx.fillRect(x + 28 + size * 1.3 + ctx.measureText(typed).width, y(1) - size * 0.6, size * 0.55, size * 1.2)
    }
    const right = x + Math.min(width - 24, size * 34)
    for (let i = 0; i < this.answered; i++) {
      const { place, short, clock } = STOPS[i]
      ctx.font = `500 ${size * 0.88}px ${MONO}`
      ctx.fillStyle = COLOR.plain
      this.print(width < 700 ? (short ?? place) : place, x + 24, y(i + 2), row)
      ctx.textAlign = 'right'
      ctx.fillStyle = COLOR.number
      this.print(clock, right - size * 3.4, y(i + 2), row)
      ctx.fillStyle = COLOR.string
      this.print('siap', right, y(i + 2), row)
      ctx.textAlign = 'left'
    }
    ctx.restore()
  }
}
