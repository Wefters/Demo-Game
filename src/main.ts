/**
 * DRIFT entry point: game loop, screen routing, settings persistence, and Wefter native integration.
 */

import './style.css'
import { Sound } from './audio/sound'
import { Game } from './game/engine'
import { Input } from './input/input'
import {
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  dismissSplash,
  exitApp,
  getDeviceSummary,
  getGestures,
  getSystemBars,
  haptics,
  isNative,
  joystickArea,
  keepAwake,
  loadPersistedState,
  platform,
  saveBest,
  saveLeaderboard,
  saveSettings,
  saveStats,
  setGestures,
  setSystemBars,
  shareRun,
  subscribeAppState,
  subscribeBack,
  syncEdgeProtection,
  watchSafeArea,
  type BackEvent,
  type Gestures,
  type SafeArea,
  type SystemBars,
} from './native/wefter'
import { BOOSTER_DEFS, DIFFICULTY_SPECS, SHIP_SPECS, TRAIL_COLORS, UPGRADE_DEFS } from './game/specs'
import type { ActiveBoosters, BoosterKey, Difficulty, EnvMode, GameMode, HangarTab, PanelTab, PlayMode, PlayerStats, PowerUpKind, RunRecord, Settings, ShipSkin, TrailColor } from './types'
import { renderHangarRailBody, renderHudHtml, renderModPanelBody, renderScreenHtml, SHIP_CATALOG } from './ui/screens'

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const hud = document.querySelector<HTMLDivElement>('#hud')!
const screens = document.querySelector<HTMLDivElement>('#screens')!
const context = canvas.getContext('2d')!

const sound = new Sound()
let safeArea: SafeArea = { top: 0, right: 0, bottom: 0, left: 0 }
let mode: GameMode = 'title'
let best = 0
let settings: Settings = { ...DEFAULT_SETTINGS }
let leaderboard: RunRecord[] = []
let stats: PlayerStats = { ...DEFAULT_STATS }

let panelOpen = false
let panelTab: PanelTab = 'mods'
let settingsOpen = false
let hangarOpen = false
let hangarTab: HangarTab = 'chassis'
let exitDialogOpen = false
let masterResetDialogOpen = false
let manualEdgeOverride = false
/** When on, back requests aren't handled, so the app does the default (history, then leaving). */
let letBackThrough = false
const backLog: string[] = []
let quitDialog: ((quit: boolean) => void) | null = null
let fps = 0
let lastHudBucket = ''

const input = new Input(canvas, () => {
  if (mode === 'playing' && !panelOpen && !settingsOpen && !hangarOpen && !quitDialog) setMode('paused')
  else if (mode === 'paused' && !panelOpen && !settingsOpen && !hangarOpen && !quitDialog) setMode('playing')
})

const game = new Game(
  context,
  input,
  sound,
  {
    onHit: () => {
      haptics.heavy()
      renderHud()
    },
    onScore: () => {
      haptics.light()
      renderHud()
    },
    onDash: () => {
      haptics.medium()
      renderHud()
    },
    onPowerUp: () => {
      haptics.medium()
      renderHud()
    },
    onGameOver: (score, wave) => {
      haptics.error()
      stats = {
        gamesPlayed: stats.gamesPlayed + 1,
        rocksDestroyed: stats.rocksDestroyed + game.rocksDestroyed,
        bestScore: Math.max(stats.bestScore, score),
        bestWave: Math.max(stats.bestWave, wave),
        shards: stats.shards + game.runShards,
        upgrades: stats.upgrades,
        boosters: stats.boosters,
        unlockedShips: stats.unlockedShips,
        unlockedTrails: stats.unlockedTrails,
      }
      saveStats(stats)

      if (score > best) {
        best = score
        saveBest(best)
      }

      if (score > 0) {
        leaderboard = [...leaderboard, { score, wave, date: new Date().toISOString().slice(0, 10) }]
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
        saveLeaderboard(leaderboard)
      }

      setMode('over')
    },
  },
  safeArea,
)

function applySettings(next: Settings): void {
  settings = next
  sound.musicOn = next.musicOn
  sound.effectsOn = next.effectsOn
  haptics.enabled = next.hapticsOn
  input.autoFire = next.autoFire
  input.joystickMode = next.joystickMode
  game.showTouches = next.showTouches
  game.shipSkin = next.shipSkin
  game.trailColor = next.trailColor
  game.playMode = next.playMode
  game.difficulty = next.difficulty
  game.setEnvironment(next.envMode)
  saveSettings(next)
}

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
watchSafeArea((area) => {
  safeArea = area
  resize()
  if (panelOpen) void refreshPanel()
})
resize()

// ---------------------------------------------------------------------------------------------------
// Modes

function setMode(next: GameMode) {
  mode = next
  input.clear()
  const playing = next === 'playing'
  if (playing) {
    sound.unlock()
    sound.resume()
    sound.startMusic()
    keepAwake(true)
  } else {
    if (next === 'paused') sound.suspend()
    else sound.stopMusic()
    if (next === 'title') game.clearCombat()
    keepAwake(false)
  }
  void syncEdgeProtection(playing, manualEdgeOverride)
  renderHud()
  renderScreen()
}

function start() {
  game.reset()
  const armed: ActiveBoosters = { headstart: false, startShield: false, shardBoost: false }
  const nextBoosters = { ...stats.boosters }
  let consumed = false
  for (const key of ['headstart', 'startShield', 'shardBoost'] as BoosterKey[]) {
    if (settings.activeBoosters[key] && nextBoosters[key] > 0) {
      armed[key] = true
      nextBoosters[key] -= 1
      consumed = true
    }
  }
  if (consumed) {
    stats = { ...stats, boosters: nextBoosters }
    saveStats(stats)
    applySettings({ ...settings, activeBoosters: { headstart: false, startShield: false, shardBoost: false } })
    game.applyStartBoosters(armed)
  }
  setMode('playing')
}

function renderHud() {
  const dashRatio = game.dashReadyRatio()
  const mult = game.comboMultiplier()
  const comboPct = game.comboProgress()
  const buffs = game.activeBuffs()
  const boss = game.bossInfo()
  const sectorPct = game.sectorProgress()
  const bucket = `${mode}:${game.score}:${game.wave}:${Math.round(sectorPct * 20)}:${game.lives}:${game.maxLives}:${Math.floor(dashRatio * 10)}:${mult}:${Math.floor(comboPct * 10)}:${buffs.shield}:${Math.ceil(buffs.spread)}:${Math.ceil(buffs.rapid)}:${boss ? `${boss.hp}/${boss.maxHp}` : '0'}`
  if (bucket === lastHudBucket) return
  lastHudBucket = bucket
  hud.innerHTML = renderHudHtml(mode, game.score, game.wave, sectorPct, game.lives, game.maxLives, dashRatio, mult, comboPct, buffs, boss)
}

function syncButtonsInPlace(): void {
  const setSwitch = (selector: string, on: boolean) => {
    screens.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      el.classList.toggle('on', on)
      el.setAttribute('aria-checked', String(on))
    })
  }
  const setBtn = (selector: string, on: boolean, label?: string) => {
    screens.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      el.classList.toggle('on', on)
      if (label !== undefined) el.textContent = label
    })
  }

  if (settingsOpen) {
    setSwitch('[data-action="setting-music"]', settings.musicOn)
    setSwitch('[data-action="setting-effects"]', settings.effectsOn)
    setSwitch('[data-action="setting-haptics"]', settings.hapticsOn)
    setSwitch('[data-action="setting-autofire"]', settings.autoFire)
    setSwitch('[data-action="touches"]', settings.showTouches)
  } else {
    setBtn('[data-action="setting-music"]', settings.musicOn, 'Music')
    setBtn('[data-action="setting-effects"]', settings.effectsOn, 'Effects')
    setBtn('[data-action="touches"]', settings.showTouches, 'Touch rings')
  }

  setBtn('[data-action="setting-stick"][data-value="floating"]', settings.joystickMode === 'floating')
  setBtn('[data-action="setting-stick"][data-value="fixed"]', settings.joystickMode === 'fixed')
  setBtn('[data-action="back-through"]', !letBackThrough, letBackThrough ? 'Back goes to the app' : 'Back handled by game')

  screens.querySelectorAll<HTMLElement>('[data-action="setting-mode"]').forEach((el) => {
    el.classList.toggle('on', el.dataset.value === settings.playMode)
  })
  screens.querySelectorAll<HTMLElement>('[data-action="setting-diff"]').forEach((el) => {
    el.classList.toggle('on', el.dataset.value === settings.difficulty)
  })
  const diffHintEl = screens.querySelector<HTMLElement>('#diff-hint')
  if (diffHintEl) {
    const d = DIFFICULTY_SPECS[settings.difficulty]
    diffHintEl.textContent =
      d.armorDelta > 0
        ? `+${d.armorDelta} ARMOR · ${d.paceMult}x PACE · ${d.scoreMult}x PTS`
        : d.armorDelta < 0
          ? `${d.armorDelta} ARMOR · ${d.paceMult}x PACE · ${d.scoreMult}x PTS`
          : `STANDARD ARMOR · 1.0x PACE · 1.0x PTS`
  }
  screens.querySelectorAll<HTMLElement>('[data-action="setting-env"]').forEach((el) => {
    el.classList.toggle('on', el.dataset.value === settings.envMode)
  })
  screens.querySelectorAll<HTMLElement>('[data-action="mod-phase"]').forEach((el) => {
    el.classList.toggle('on', el.dataset.value === String(game.getPhase()))
  })
  screens.querySelectorAll<HTMLElement>('[data-action="toggle-booster"]').forEach((el) => {
    const key = el.dataset.value as BoosterKey
    const armed = Boolean(settings.activeBoosters[key]) && stats.boosters[key] > 0
    el.classList.toggle('on', armed)
    if (el.classList.contains('upgrade-btn')) el.textContent = armed ? 'ARMED' : 'ARM'
  })
  screens.querySelectorAll<HTMLElement>('[data-action="select-ship"]').forEach((el) => {
    const selected = el.dataset.value === settings.shipSkin
    el.classList.toggle('on', selected)
    const req = el.querySelector('.ship-req')
    if (req && !el.classList.contains('locked')) req.textContent = selected ? 'EQUIPPED' : 'SELECT'
  })
  if (hangarOpen) {
    screens.querySelectorAll<HTMLElement>('[data-action="hangar-tab"]').forEach((el) => {
      el.classList.toggle('on', el.dataset.value === hangarTab)
    })
    screens.querySelectorAll<HTMLElement>('[data-action="select-trail"]').forEach((el) => {
      const selected = el.dataset.value === settings.trailColor
      el.classList.toggle('on', selected)
      const req = el.querySelector('.trail-req')
      if (req) req.textContent = selected ? 'EQUIPPED' : 'SELECT'
    })
    const shardEl = screens.querySelector<HTMLElement>('#hangar-shards b')
    if (shardEl) shardEl.textContent = String(stats.shards)
    const bayName = screens.querySelector<HTMLElement>('.bay-badge h2')
    const bayRole = screens.querySelector<HTMLElement>('.bay-role')
    if (bayName) bayName.textContent = SHIP_SPECS[settings.shipSkin].name
    if (bayRole) bayRole.textContent = SHIP_SPECS[settings.shipSkin].role
  }

  if (panelOpen) {
    screens.querySelectorAll<HTMLElement>('[data-action="panel-tab"]').forEach((el) => {
      el.classList.toggle('on', el.dataset.value === panelTab)
    })
    setBtn('[data-action="mod-god"]', game.godMode, game.godMode ? 'GOD MODE ON' : 'GOD MODE OFF')
    const modShardsEl = screens.querySelector<HTMLElement>('#mod-shards-val')
    if (modShardsEl) modShardsEl.textContent = `◈ ${stats.shards}`
    const edge = Array.isArray(gestures.edgeProtection) ? 'area' : gestures.edgeProtection ? 'all' : 'off'
    const swipe = gestures.swipeBack === false ? 'off' : gestures.swipeBack
    setBtn('[data-action="bars-hidden"]', bars.hidden, bars.hidden ? 'Bars hidden' : 'Bars shown')
    screens.querySelectorAll<HTMLElement>('[data-action="bars-icons"]').forEach((el) => {
      el.classList.toggle('on', el.dataset.value === bars.icons)
    })
    screens.querySelectorAll<HTMLElement>('[data-action="swipe"]').forEach((el) => {
      el.classList.toggle('on', el.dataset.value === swipe)
    })
    setBtn('[data-action="toggle"][data-value="zoom"]', gestures.zoom, `Zoom ${gestures.zoom ? 'on' : 'off'}`)
    setBtn('[data-action="toggle"][data-value="longPress"]', gestures.longPress, `Long press ${gestures.longPress ? 'on' : 'off'}`)
    setBtn('[data-action="toggle"][data-value="overscroll"]', gestures.overscroll, `Overscroll ${gestures.overscroll ? 'on' : 'off'}`)
    screens.querySelectorAll<HTMLElement>('[data-action="edge"]').forEach((el) => {
      el.classList.toggle('on', el.dataset.value === edge)
    })
  }
}

function renderScreen(animateOverlay = true) {
  if (!animateOverlay) {
    syncButtonsInPlace()
    if (panelOpen) void refreshPanel()
    return
  }
  screens.innerHTML = renderScreenHtml({
    mode,
    score: game.score,
    wave: game.wave,
    best,
    runShards: game.runShards,
    leaderboard,
    stats,
    settings,
    platform,
    panelOpen,
    panelTab,
    godMode: game.godMode,
    settingsOpen,
    hangarOpen,
    hangarTab,
    currentPhase: game.getPhase(),
    hasQuitDialog: quitDialog !== null,
    hasExitDialog: exitDialogOpen,
    hasMasterResetDialog: masterResetDialogOpen,
    animateOverlay,
    bars,
    gestures,
    letBackThrough,
  })
  if (panelOpen) void refreshPanel()
}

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
// Back & Lifecycle

subscribeBack(async (event: BackEvent) => {
  logBack(event)
  if (letBackThrough) return false
  if (quitDialog) {
    quitDialog(false)
    renderScreen()
    return true
  }
  if (exitDialogOpen) {
    exitDialogOpen = false
    renderScreen()
    return true
  }
  if (masterResetDialogOpen) {
    masterResetDialogOpen = false
    renderScreen()
    return true
  }
  if (panelOpen) {
    panelOpen = false
    renderScreen()
    return true
  }
  if (settingsOpen) {
    settingsOpen = false
    renderScreen()
    return true
  }
  if (hangarOpen) {
    hangarOpen = false
    game.clearPreviewFire()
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
      return false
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

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mode === 'playing') setMode('paused')
    sound.suspend()
  } else if (mode === 'playing') {
    sound.resume()
  }
})

subscribeAppState((state) => {
  if (!state.isActive && mode === 'playing') setMode('paused')
})

// ---------------------------------------------------------------------------------------------------
// Buttons (instant pointerdown for HUD dash/pause; drag-safe tap for scrollable menus)

let pendingTap: {
  target: HTMLElement
  action: string
  value: string | undefined
  x: number
  y: number
  id: number
} | null = null

document.addEventListener('pointerdown', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')
  if (!target) return
  const action = target.dataset.action!
  if (action === 'link') return
  target.classList.add('pressed')
  if (action === 'dash' || action === 'pause') {
    event.preventDefault()
    handleAction(action, target.dataset.value)
    return
  }
  pendingTap = {
    target,
    action,
    value: target.dataset.value,
    x: event.clientX,
    y: event.clientY,
    id: event.pointerId,
  }
})

document.addEventListener('pointermove', (event) => {
  if (!pendingTap || event.pointerId !== pendingTap.id) return
  if (Math.hypot(event.clientX - pendingTap.x, event.clientY - pendingTap.y) > 10) {
    pendingTap.target.classList.remove('pressed')
    pendingTap = null
  }
})

const clearPressed = () => {
  document.querySelectorAll('.pressed').forEach((el) => el.classList.remove('pressed'))
}

window.addEventListener('pointerup', (event) => {
  clearPressed()
  if (!pendingTap || event.pointerId !== pendingTap.id) return
  const tap = pendingTap
  pendingTap = null
  if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= 10) {
    handleAction(tap.action, tap.value)
  }
})

window.addEventListener('pointercancel', () => {
  pendingTap = null
  clearPressed()
})

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action="link"]')
  if (target) event.preventDefault()
})

function handleAction(action: string, value: string | undefined) {
  haptics.select()

  switch (action) {
    case 'play':
    case 'restart':
      start()
      break
    case 'pause':
      setMode('paused')
      break
    case 'dash':
      input.triggerDash()
      break
    case 'resume':
      setMode('playing')
      break
    case 'title':
      setMode('title')
      break
    case 'share':
      void shareRun(game.score, game.wave)
      break
    case 'exit':
      exitDialogOpen = true
      renderScreen(true)
      break
    case 'exit-yes':
      exitDialogOpen = false
      exitApp()
      break
    case 'exit-no':
      exitDialogOpen = false
      renderScreen(true)
      break
    case 'settings':
      settingsOpen = true
      renderScreen(true)
      break
    case 'close-settings':
      settingsOpen = false
      renderScreen(true)
      break
    case 'hangar':
      hangarOpen = true
      renderScreen(true)
      break
    case 'close-hangar':
      hangarOpen = false
      game.clearPreviewFire()
      renderScreen(true)
      break
    case 'select-ship': {
      const ship = SHIP_CATALOG.find((s) => s.id === value)
      if (ship && (stats.unlockedShips.includes(ship.id) || ship.isUnlocked(stats))) {
        applySettings({ ...settings, shipSkin: ship.id as ShipSkin })
        renderScreen(false)
      }
      break
    }
    case 'prev-ship':
    case 'next-ship': {
      const unlocked = SHIP_CATALOG.filter((s) => stats.unlockedShips.includes(s.id) || s.isUnlocked(stats))
      if (unlocked.length <= 1) break
      const idx = unlocked.findIndex((s) => s.id === settings.shipSkin)
      const nextIdx = action === 'next-ship' ? (idx + 1) % unlocked.length : (idx - 1 + unlocked.length) % unlocked.length
      applySettings({ ...settings, shipSkin: unlocked[nextIdx]!.id })
      haptics.light()
      renderScreen(true)
      break
    }
    case 'buy-ship': {
      const ship = SHIP_CATALOG.find((s) => s.id === value)
      if (!ship || stats.shards < ship.unlockCost) break
      stats = {
        ...stats,
        shards: stats.shards - ship.unlockCost,
        unlockedShips: [...stats.unlockedShips, ship.id],
      }
      saveStats(stats)
      applySettings({ ...settings, shipSkin: ship.id })
      sound.powerUp()
      haptics.medium()
      const body = screens.querySelector<HTMLElement>('#hangar-rail-body')
      if (body) {
        const y = body.scrollTop
        body.innerHTML = renderHangarRailBody(stats, settings, hangarTab, game.getPhase())
        body.scrollTop = y
        renderScreen(false)
      } else {
        renderScreen(true)
      }
      break
    }
    case 'buy-booster': {
      const def = BOOSTER_DEFS.find((b) => b.key === value)
      if (!def || stats.shards < def.cost) break
      stats = {
        ...stats,
        shards: stats.shards - def.cost,
        boosters: { ...stats.boosters, [def.key]: stats.boosters[def.key] + 1 },
      }
      saveStats(stats)
      applySettings({ ...settings, activeBoosters: { ...settings.activeBoosters, [def.key]: true } })
      sound.powerUp()
      haptics.medium()
      const body = screens.querySelector<HTMLElement>('#hangar-rail-body')
      if (body) {
        const y = body.scrollTop
        body.innerHTML = renderHangarRailBody(stats, settings, hangarTab, game.getPhase())
        body.scrollTop = y
        renderScreen(false)
      } else {
        renderScreen(true)
      }
      break
    }
    case 'toggle-booster': {
      if (value === 'headstart' || value === 'startShield' || value === 'shardBoost') {
        const k = value as BoosterKey
        if (stats.boosters[k] <= 0) break
        applySettings({
          ...settings,
          activeBoosters: { ...settings.activeBoosters, [k]: !settings.activeBoosters[k] },
        })
        haptics.light()
        renderScreen(false)
      }
      break
    }
    case 'hangar-tab': {
      if (value === 'chassis' || value === 'upgrades' || value === 'trail' || value === 'env') {
        hangarTab = value
        const body = screens.querySelector<HTMLElement>('#hangar-rail-body')
        if (body) {
          body.innerHTML = renderHangarRailBody(stats, settings, hangarTab, game.getPhase())
          body.scrollTop = 0
        }
        renderScreen(false)
      }
      break
    }
    case 'buy-upgrade': {
      const def = UPGRADE_DEFS.find((u) => u.key === value)
      if (!def) break
      const lvl = stats.upgrades[def.key]
      if (lvl >= def.max) break
      const cost = def.costs[lvl] ?? 0
      if (cost <= 0 || stats.shards < cost) break
      stats = {
        ...stats,
        shards: stats.shards - cost,
        upgrades: { ...stats.upgrades, [def.key]: lvl + 1 },
      }
      saveStats(stats)
      game.upgrades = stats.upgrades
      sound.powerUp()
      haptics.medium()
      const body = screens.querySelector<HTMLElement>('#hangar-rail-body')
      if (body) {
        const y = body.scrollTop
        body.innerHTML = renderHangarRailBody(stats, settings, hangarTab, game.getPhase())
        body.scrollTop = y
        renderScreen(false)
      } else {
        renderScreen(true)
      }
      break
    }
    case 'buy-booster': {
      const def = BOOSTER_DEFS.find((b) => b.key === value)
      if (!def || stats.shards < def.cost) break
      stats = {
        ...stats,
        shards: stats.shards - def.cost,
        boosters: { ...stats.boosters, [def.key]: stats.boosters[def.key] + 1 },
      }
      saveStats(stats)
      applySettings({ ...settings, activeBoosters: { ...settings.activeBoosters, [def.key]: true } })
      sound.powerUp()
      haptics.medium()
      const body = screens.querySelector<HTMLElement>('#hangar-rail-body')
      if (body) {
        const y = body.scrollTop
        body.innerHTML = renderHangarRailBody(stats, settings, hangarTab, game.getPhase())
        body.scrollTop = y
        renderScreen(false)
      } else {
        renderScreen(true)
      }
      break
    }
    case 'toggle-booster': {
      if (value === 'headstart' || value === 'startShield' || value === 'shardBoost') {
        const k = value as BoosterKey
        if (stats.boosters[k] <= 0) break
        applySettings({
          ...settings,
          activeBoosters: { ...settings.activeBoosters, [k]: !settings.activeBoosters[k] },
        })
        haptics.light()
        renderScreen(false)
      }
      break
    }
    case 'select-trail': {
      if (value && value in TRAIL_COLORS) {
        const id = value as TrailColor
        if (TRAIL_COLORS[id].cost === 0 || stats.unlockedTrails.includes(id)) {
          applySettings({ ...settings, trailColor: id })
          haptics.light()
          renderScreen(false)
        }
      }
      break
    }
    case 'buy-trail': {
      if (value && value in TRAIL_COLORS) {
        const id = value as TrailColor
        const cost = TRAIL_COLORS[id].cost
        if (stats.shards >= cost) {
          stats = {
            ...stats,
            shards: stats.shards - cost,
            unlockedTrails: [...stats.unlockedTrails, id],
          }
          saveStats(stats)
          applySettings({ ...settings, trailColor: id })
          sound.powerUp()
          haptics.medium()
          const body = screens.querySelector<HTMLElement>('#hangar-rail-body')
          if (body) {
            const y = body.scrollTop
            body.innerHTML = renderHangarRailBody(stats, settings, hangarTab, game.getPhase())
            body.scrollTop = y
          }
          renderScreen(false)
        }
      }
      break
    }
    case 'noop':
      break
    case 'panel':
      sound.unlock()
      panelOpen = true
      renderScreen(true)
      break
    case 'close-panel':
      panelOpen = false
      renderScreen(true)
      break
    case 'panel-tab':
      if (value === 'mods' || value === 'system' || value === 'report') {
        panelTab = value
        const body = screens.querySelector<HTMLElement>('#mod-rail-body')
        if (body) {
          body.innerHTML = renderModPanelBody(bars, gestures, letBackThrough, settings, stats, panelTab, game.godMode, mode, game.getPhase())
          body.scrollTop = 0
        }
        renderScreen(false)
      }
      break
    case 'mod-shards': {
      const amount = Number(value) || 100
      stats = { ...stats, shards: stats.shards + amount }
      saveStats(stats)
      sound.shard()
      haptics.light()
      renderScreen(false)
      break
    }
    case 'mod-max-upgrades':
      stats = {
        ...stats,
        upgrades: {
          armor: 5,
          firepower: 5,
          thrusters: 5,
          dash: 5,
          magnet: 5,
          luck: 5,
          shieldGen: 3,
          overdrive: 5,
        },
        boosters: {
          headstart: Math.max(stats.boosters.headstart, 5),
          startShield: Math.max(stats.boosters.startShield, 5),
          shardBoost: Math.max(stats.boosters.shardBoost, 5),
        },
      }
      game.upgrades = stats.upgrades
      saveStats(stats)
      sound.powerUp()
      haptics.medium()
      renderScreen(false)
      break
    case 'mod-unlock-ships':
      stats = {
        ...stats,
        bestScore: Math.max(stats.bestScore, 5000),
        bestWave: Math.max(stats.bestWave, 15),
        rocksDestroyed: Math.max(stats.rocksDestroyed, 200),
        unlockedShips: SHIP_CATALOG.map((s) => s.id),
        unlockedTrails: Object.keys(TRAIL_COLORS) as TrailColor[],
      }
      saveStats(stats)
      sound.powerUp()
      haptics.medium()
      renderScreen(false)
      break
    case 'mod-reset-ask':
      masterResetDialogOpen = true
      renderScreen(true)
      break
    case 'mod-reset-no':
      masterResetDialogOpen = false
      renderScreen(true)
      break
    case 'mod-reset-yes':
      masterResetDialogOpen = false
      panelOpen = false
      stats = {
        ...DEFAULT_STATS,
        upgrades: { ...DEFAULT_STATS.upgrades },
        boosters: { ...DEFAULT_STATS.boosters },
        unlockedShips: [...DEFAULT_STATS.unlockedShips],
        unlockedTrails: [...DEFAULT_STATS.unlockedTrails],
      }
      best = 0
      leaderboard = []
      game.upgrades = stats.upgrades
      game.godMode = false
      applySettings({
        ...DEFAULT_SETTINGS,
        activeBoosters: { ...DEFAULT_SETTINGS.activeBoosters },
      })
      saveStats(stats)
      saveBest(0)
      saveLeaderboard([])
      game.reset()
      sound.emp()
      haptics.error()
      setMode('title')
      break
    case 'mod-god':
      if (mode !== 'playing' && mode !== 'paused') break
      game.godMode = !game.godMode
      haptics.light()
      renderScreen(false)
      break
    case 'mod-sector':
      if (mode !== 'playing' && mode !== 'paused') break
      game.modSkipSector(Number(value) || 1)
      haptics.light()
      renderHud()
      break
    case 'mod-boss':
      if (mode !== 'playing' && mode !== 'paused') break
      game.modSpawnBoss()
      haptics.medium()
      renderHud()
      break
    case 'mod-clear':
      if (mode !== 'playing' && mode !== 'paused') break
      game.modClearScreen()
      haptics.medium()
      break
    case 'mod-powerup':
      if (mode !== 'playing' && mode !== 'paused') break
      if (value === 'spread' || value === 'rapid' || value === 'shield' || value === 'emp') {
        game.modSpawnPowerUp(value as PowerUpKind)
        haptics.light()
        renderHud()
      }
      break
    case 'setting-env':
      if (value === 'auto' || value === 'void' || value === 'solar' || value === 'hive' || value === 'crimson' || value === 'glacial') {
        applySettings({ ...settings, envMode: value as EnvMode })
        haptics.light()
        renderScreen(false)
      }
      break
    case 'mod-phase': {
      const ph = Number(value) || 1
      game.setEnvironment(settings.envMode, ph)
      haptics.light()
      renderScreen(false)
      break
    }
    case 'quit-yes':
      quitDialog?.(true)
      break
    case 'quit-no':
      quitDialog?.(false)
      break
    case 'setting-music':
      applySettings({ ...settings, musicOn: !settings.musicOn })
      renderScreen(false)
      break
    case 'setting-effects':
      applySettings({ ...settings, effectsOn: !settings.effectsOn })
      sound.shoot()
      renderScreen(false)
      break
    case 'setting-haptics':
      applySettings({ ...settings, hapticsOn: !settings.hapticsOn })
      renderScreen(false)
      break
    case 'setting-autofire':
      applySettings({ ...settings, autoFire: !settings.autoFire })
      renderScreen(false)
      break
    case 'setting-stick':
      if (value === 'floating' || value === 'fixed') {
        applySettings({ ...settings, joystickMode: value })
        renderScreen(false)
      }
      break
    case 'setting-mode':
      if (value === 'campaign' || value === 'endless' || value === 'boss_rush') {
        applySettings({ ...settings, playMode: value as PlayMode })
        renderScreen(false)
      }
      break
    case 'setting-diff':
      if (value === 'cadet' || value === 'ace' || value === 'nightmare') {
        applySettings({ ...settings, difficulty: value as Difficulty })
        renderScreen(false)
      }
      break
    case 'touches':
      applySettings({ ...settings, showTouches: !settings.showTouches })
      renderScreen(false)
      break
    default:
      void panelAction(action, value)
  }
}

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
        manualEdgeOverride = true
        gestures = await setGestures({
          edgeProtection: value === 'area' ? joystickArea() : value === 'all',
        })
        break
      case 'back-through':
        letBackThrough = !letBackThrough
        break
      case 'beep':
        sound.unlock()
        sound.hit()
        break
      case 'haptic':
        haptics.medium()
        break
    }
  } catch (error) {
    backLog.unshift(`error: ${error instanceof Error ? error.message : String(error)}`)
  }
  renderScreen(false)
}

async function refreshPanel() {
  let deviceLine = 'device info unavailable'
  try {
    ;[bars, gestures, deviceLine] = await Promise.all([
      getSystemBars(),
      getGestures(),
      getDeviceSummary(),
    ])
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
    `platform ${platform}${isNative ? '' : ' (no app: browser fallbacks)'} · ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x · ${fps} fps`,
    `device ${deviceLine}`,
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
  if (mode === 'playing' && !panelOpen && !settingsOpen && !hangarOpen && !quitDialog) {
    game.update(dt)
    renderHud()
  } else if (hangarOpen) {
    game.updateIdle(dt, now / 1000, true)
  } else if (mode === 'title' && !panelOpen && !settingsOpen && !exitDialogOpen) {
    game.updateIdle(dt, now / 1000, false)
  }
  game.draw(now / 1000, mode === 'playing', hangarOpen)
  requestAnimationFrame(frame)
}

void Promise.all([loadPersistedState(), game.loadAssets()]).then(([persisted]) => {
  best = persisted.best
  leaderboard = persisted.leaderboard
  stats = persisted.stats
  game.upgrades = stats.upgrades
  applySettings(persisted.settings)
  renderScreen()
  dismissSplash()
})

renderScreen()
requestAnimationFrame(frame)
