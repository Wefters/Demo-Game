/**
 * The game's screens (title, playing, paused, game over and the test panel) and its use of the app: back
 * handling with `onBack()`, the safe area, system bars and gestures from `@wefterjs/core`, and the Haptics,
 * Screen, Storage and App plugins. The test panel changes every system bar and gesture setting at runtime
 * and shows what the app reports, as a checklist for trying the game on a device.
 */

import './style.css'
import {
  getGestures,
  getPlatformInfo,
  getSafeArea,
  getSystemBars,
  isNativeBridgeAvailable,
  onBack,
  onSafeAreaChange,
  setGestures,
  setSystemBars,
  type BackEvent,
  type Gestures,
  type SafeArea,
  type SystemBars,
} from '@wefterjs/core'
import { App } from '@wefterjs/app'
import { Haptics } from '@wefterjs/haptics'
import { Screen } from '@wefterjs/screen'
import { Storage } from '@wefterjs/storage'
import { Game } from './game'
import { Input } from './input'
import { Sound } from './sound'

type Mode = 'title' | 'playing' | 'paused' | 'over'

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const hud = document.querySelector<HTMLDivElement>('#hud')!
const screens = document.querySelector<HTMLDivElement>('#screens')!
const context = canvas.getContext('2d')!
const native = isNativeBridgeAvailable()
const platform = getPlatformInfo().platform

const input = new Input(canvas)
const sound = new Sound()
let safeArea: SafeArea = { top: 0, right: 0, bottom: 0, left: 0 }
let mode: Mode = 'title'
let best = 0
let panelOpen = false
/** When on, back requests aren't handled, so the app does the default (history, then leaving). */
let letBackThrough = false
const backLog: string[] = []
let quitDialog: ((quit: boolean) => void) | null = null
let fps = 0

const game = new Game(
  context,
  input,
  sound,
  {
    onHit: (lives) => {
      void Haptics.impact({ style: 'heavy' }).catch(() => {})
      renderHud()
      if (lives > 0) return
    },
    onScore: () => {
      void Haptics.impact({ style: 'light' }).catch(() => {})
      renderHud()
    },
    onGameOver: (score) => {
      void Haptics.notification({ type: 'error' }).catch(() => {})
      if (score > best) {
        best = score
        void Storage.set({ key: 'best', value: best }).catch(() => {})
      }
      setMode('over')
    },
  },
  safeArea,
)

// ---------------------------------------------------------------------------------------------------
// Screen size and the safe area

function resize() {
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * ratio)
  canvas.height = Math.round(window.innerHeight * ratio)
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  game.resize(window.innerWidth, window.innerHeight, safeArea)
}

window.addEventListener('resize', resize)
onSafeAreaChange((area) => {
  safeArea = area
  resize()
  if (panelOpen) void refreshPanel()
})
void getSafeArea().then((area) => {
  safeArea = area
  resize()
})
resize()

// ---------------------------------------------------------------------------------------------------
// Modes

function setMode(next: Mode) {
  mode = next
  input.clear()
  if (next === 'playing') {
    sound.unlock()
    sound.resume()
    sound.startMusic()
    void Screen.keepAwake().catch(() => {})
  } else {
    if (next === 'paused') sound.suspend()
    else sound.stopMusic()
    void Screen.allowSleep().catch(() => {})
  }
  renderHud()
  renderScreen()
}

function start() {
  game.reset()
  setMode('playing')
}

function renderHud() {
  hud.innerHTML =
    mode === 'playing'
      ? `<span>Score ${game.score}</span><span>${'♥'.repeat(Math.max(game.lives, 0))}</span>
         <span class="spacer"></span><button class="icon" data-action="pause" aria-label="Pause">❚❚</button>`
      : ''
}

/** Draws the card for the current mode, or the test panel. */
function renderScreen() {
  if (panelOpen) {
    screens.innerHTML = panelHtml()
    void refreshPanel()
    return
  }
  if (quitDialog) {
    screens.innerHTML = `<div class="card"><h2>Quit to the title?</h2>
      <p>This dialog is a promise the back listener is waiting for.</p>
      <div class="row"><button data-action="quit-no">Keep playing</button>
      <button class="primary" data-action="quit-yes">Quit</button></div></div>`
    return
  }
  switch (mode) {
    case 'title':
      screens.innerHTML = `<div class="card"><h1>DRIFT</h1>
        <p>Left thumb steers, right thumb fires. Best: ${best}</p>
        <div class="row"><button class="primary" data-action="play">Play</button>
        <button data-action="panel">Test panel</button>
        ${platform === 'android' ? '<button data-action="exit">Exit app</button>' : ''}</div></div>`
      break
    case 'paused':
      screens.innerHTML = `<div class="card"><h2>Paused</h2>
        <p>Score ${game.score}. Back again asks to quit.</p>
        <div class="row"><button class="primary" data-action="resume">Resume</button>
        <button data-action="restart">Restart</button>
        <button data-action="panel">Test panel</button>
        <button data-action="title">Quit</button></div></div>`
      break
    case 'over':
      screens.innerHTML = `<div class="card"><h2>Game over</h2>
        <p>Score ${game.score} · Best ${best}</p>
        <div class="row"><button class="primary" data-action="play">Play again</button>
        <button data-action="title">Title</button></div></div>`
      break
    default:
      screens.innerHTML = ''
  }
}

/** Asks whether to quit; the back listener waits for the answer. */
function askToQuit(): Promise<boolean> {
  return new Promise((resolve) => {
    quitDialog = (quit) => {
      quitDialog = null
      resolve(quit)
    }
    renderScreen()
  })
}

// ---------------------------------------------------------------------------------------------------
// Back

onBack(async (event: BackEvent) => {
  logBack(event)
  if (letBackThrough) return false
  if (quitDialog) {
    quitDialog(false)
    renderScreen()
    return true
  }
  if (panelOpen) {
    panelOpen = false
    renderScreen()
    return true
  }
  switch (mode) {
    case 'playing':
      setMode('paused')
      return true
    case 'paused': {
      const quit = await askToQuit()
      if (quit) setMode('title')
      else renderScreen()
      return true
    }
    case 'over':
      setMode('title')
      return true
    default:
      return false // at the title, back leaves the app (Android)
  }
})

function logBack(event: BackEvent) {
  const time = new Date().toLocaleTimeString()
  backLog.unshift(
    `${time} ${event.source}${event.edge ? ` from ${event.edge}` : ''} · canGoBack ${event.canGoBack} · ${mode}`,
  )
  backLog.length = Math.min(backLog.length, 6)
  if (panelOpen) void refreshPanel()
}

// ---------------------------------------------------------------------------------------------------
// The app leaving the screen

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mode === 'playing') setMode('paused')
    sound.suspend()
  } else if (mode === 'playing') {
    sound.resume()
  }
})

// ---------------------------------------------------------------------------------------------------
// Buttons

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')
  if (!target) return
  const action = target.dataset.action!
  const value = target.dataset.value
  switch (action) {
    case 'play':
    case 'restart':
      start()
      break
    case 'pause':
      setMode('paused')
      break
    case 'resume':
      setMode('playing')
      break
    case 'title':
      setMode('title')
      break
    case 'exit':
      void App.exitApp().catch(() => {})
      break
    case 'panel':
      sound.unlock()
      panelOpen = true
      renderScreen()
      break
    case 'close-panel':
      panelOpen = false
      renderScreen()
      break
    case 'quit-yes':
      quitDialog?.(true)
      break
    case 'quit-no':
      quitDialog?.(false)
      break
    case 'link':
      event.preventDefault()
      break
    default:
      void panelAction(action, value)
  }
})

// ---------------------------------------------------------------------------------------------------
// Test panel

let bars: SystemBars & { supported?: Record<string, boolean> } = { hidden: false, icons: 'auto' }
let gestures: Gestures & { supported?: Record<string, boolean> } = {
  swipeBack: 'history',
  zoom: true,
  longPress: true,
  overscroll: true,
  edgeProtection: false,
}

/** The joystick's corner, for `edgeProtection` areas. */
function joystickArea() {
  return [{ x: 0, y: Math.max(0, window.innerHeight - 220), width: 220, height: 220 }]
}

async function panelAction(action: string, value: string | undefined) {
  try {
    switch (action) {
      case 'bars-hidden':
        bars = await setSystemBars({ hidden: !bars.hidden })
        break
      case 'bars-icons':
        bars = await setSystemBars({ icons: value as SystemBars['icons'] })
        break
      case 'swipe':
        gestures = await setGestures({
          swipeBack: value === 'off' ? false : (value as 'history' | 'page'),
        })
        break
      case 'toggle':
        gestures = await setGestures({
          [value!]: !gestures[value as 'zoom' | 'longPress' | 'overscroll'],
        })
        break
      case 'edge':
        gestures = await setGestures({
          edgeProtection: value === 'area' ? joystickArea() : value === 'all',
        })
        break
      case 'back-through':
        letBackThrough = !letBackThrough
        break
      case 'touches':
        game.showTouches = !game.showTouches
        break
      case 'music':
        sound.musicOn = !sound.musicOn
        break
      case 'effects':
        sound.effectsOn = !sound.effectsOn
        sound.shoot()
        break
      case 'beep':
        sound.unlock()
        sound.hit()
        break
      case 'haptic':
        await Haptics.impact({ style: 'medium' })
        break
    }
  } catch (error) {
    backLog.unshift(`error: ${error instanceof Error ? error.message : String(error)}`)
  }
  screens.innerHTML = panelHtml()
  void refreshPanel()
}

function button(label: string, action: string, on: boolean, value?: string) {
  return `<button class="${on ? 'on' : ''}" data-action="${action}"${value ? ` data-value="${value}"` : ''}>${label}</button>`
}

function panelHtml(): string {
  const edge = Array.isArray(gestures.edgeProtection)
    ? 'area'
    : gestures.edgeProtection
      ? 'all'
      : 'off'
  const swipe = gestures.swipeBack === false ? 'off' : gestures.swipeBack
  return `<div class="card panel">
    <div class="row" style="justify-content:space-between;align-items:center">
      <h2 style="margin:0">Test panel</h2><button data-action="close-panel">Close</button></div>
    <h3>System bars</h3><div class="row">
      ${button(bars.hidden ? 'Bars hidden' : 'Bars shown', 'bars-hidden', bars.hidden)}
      ${(['auto', 'dark', 'light'] as const).map((icons) => button(`Icons ${icons}`, 'bars-icons', bars.icons === icons, icons)).join('')}
    </div>
    <h3>Swipe back (iOS)</h3><div class="row">
      ${['history', 'page', 'off'].map((value) => button(value, 'swipe', swipe === value, value)).join('')}
    </div>
    <h3>Gestures</h3><div class="row">
      ${button(`Zoom ${gestures.zoom ? 'on' : 'off'}`, 'toggle', gestures.zoom, 'zoom')}
      ${button(`Long press ${gestures.longPress ? 'on' : 'off'}`, 'toggle', gestures.longPress, 'longPress')}
      ${button(`Overscroll ${gestures.overscroll ? 'on' : 'off'}`, 'toggle', gestures.overscroll, 'overscroll')}
    </div>
    <h3>Edge protection</h3><div class="row">
      ${button('Off', 'edge', edge === 'off', 'off')}${button('All edges', 'edge', edge === 'all', 'all')}
      ${button('Joystick corner', 'edge', edge === 'area', 'area')}
    </div>
    <h3>Back, touches, sound</h3><div class="row">
      ${button(letBackThrough ? 'Back goes to the app' : 'Back handled by game', 'back-through', !letBackThrough)}
      ${button('Touch rings', 'touches', game.showTouches)}
      ${button('Music', 'music', sound.musicOn)}${button('Effects', 'effects', sound.effectsOn)}
      <button data-action="beep">Beep</button><button data-action="haptic">Haptic</button>
    </div>
    <h3>Try long press, selection and text size</h3>
    <p style="text-align:left;font-size:16px;color:var(--text)">Long-press this sentence, or
      <a href="https://wefter.dev" data-action="link" style="color:var(--accent)">this link</a>.
      Pinch here to zoom. This text is 16px.</p>
    <input placeholder="Text fields stay selectable" />
    <h3>What the app reports</h3><pre id="report">…</pre>
  </div>`
}

/** Fills in the report: what the app says about bars, gestures, safe area, back and sound. */
async function refreshPanel() {
  try {
    bars = await getSystemBars()
    gestures = await getGestures()
  } catch (error) {
    backLog.unshift(`error: ${error instanceof Error ? error.message : String(error)}`)
  }
  const report = document.querySelector('#report')
  if (!report) return
  const css = getComputedStyle(document.documentElement)
  const cssArea = ['top', 'right', 'bottom', 'left']
    .map((side) => `${side} ${css.getPropertyValue(`--wefter-safe-area-${side}`).trim() || '–'}`)
    .join(', ')
  const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  report.textContent = [
    `platform ${platform}${native ? '' : ' (no app: browser fallbacks)'} · ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x · ${fps} fps`,
    `fingers now ${input.fingers.size}, most at once ${input.maxFingers}`,
    `safe area ${JSON.stringify(safeArea)}`,
    `css vars ${cssArea}`,
    `bars ${JSON.stringify(bars)}`,
    `gestures ${JSON.stringify(gestures)}`,
    `audio ${sound.state()} · audioSession ${audioSession?.type ?? 'not available'}`,
    `back events:`,
    ...(backLog.length
      ? backLog
      : ['  none yet: press back, or swipe from the edge with swipe back "page"']),
  ].join('\n')
}

window.setInterval(() => {
  if (panelOpen) void refreshPanel()
}, 1000)

// ---------------------------------------------------------------------------------------------------
// Loop

let last = performance.now()
let frames = 0
let fpsAt = last

function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now
  frames += 1
  if (now - fpsAt >= 1000) {
    fps = frames
    frames = 0
    fpsAt = now
  }
  if (mode === 'playing' && !panelOpen && !quitDialog) game.update(dt)
  game.draw(now / 1000, mode === 'playing')
  requestAnimationFrame(frame)
}

void Storage.get({ key: 'best' })
  .then((result) => {
    best = typeof result.value === 'number' ? result.value : 0
    renderScreen()
  })
  .catch(() => {})
void refreshPanel()
renderScreen()
requestAnimationFrame(frame)
