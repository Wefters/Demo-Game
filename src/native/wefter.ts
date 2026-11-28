/**
 * Centralized Wefter native bridge wrapper: safe area, back navigation, dynamic edge protection,
 * haptics, keep-awake, lifecycle, and persistent storage.
 */

import { App, type AppState } from '@wefterjs/app'
import {
  getGestures,
  getPlatformInfo,
  getSafeArea,
  getSystemBars,
  hideSplash,
  isNativeBridgeAvailable,
  onBack,
  onSafeAreaChange,
  setGestures,
  setSystemBars,
  type BackEvent,
  type BackListener,
  type Gestures,
  type SafeArea,
  type SystemBars,
} from '@wefterjs/core'
import { Device } from '@wefterjs/device'
import { Haptics } from '@wefterjs/haptics'
import { Screen } from '@wefterjs/screen'
import { Share } from '@wefterjs/share'
import { Storage } from '@wefterjs/storage'
import type { PlayerStats, RunRecord, Settings } from '../types'

export const DEFAULT_SETTINGS: Settings = {
  musicOn: true,
  effectsOn: true,
  hapticsOn: true,
  autoFire: false,
  joystickMode: 'floating',
  showTouches: true,
  shipSkin: 'interceptor',
  trailColor: 'teal',
  playMode: 'campaign',
  difficulty: 'ace',
  envMode: 'auto',
  activeBoosters: { headstart: false, startShield: false, shardBoost: false },
}

export const DEFAULT_STATS: PlayerStats = {
  gamesPlayed: 0,
  rocksDestroyed: 0,
  bestScore: 0,
  bestWave: 1,
  shards: 0,
  upgrades: {
    armor: 0,
    firepower: 0,
    thrusters: 0,
    dash: 0,
    magnet: 0,
    luck: 0,
    shieldGen: 0,
    overdrive: 0,
  },
  boosters: { headstart: 1, startShield: 1, shardBoost: 1 },
  unlockedShips: ['interceptor'],
  unlockedTrails: ['teal', 'gold', 'violet', 'crimson'],
}

export const isNative = isNativeBridgeAvailable()
export const platform = getPlatformInfo().platform

/** The bottom-left joystick corner, for Android `edgeProtection`. */
export function joystickArea(): [{ x: number; y: number; width: number; height: number }] {
  return [{ x: 0, y: Math.max(0, window.innerHeight - 220), width: 220, height: 220 }]
}

export const haptics = {
  enabled: true,
  light(): void {
    if (this.enabled) void Haptics.impact({ style: 'light' }).catch(() => {})
  },
  medium(): void {
    if (this.enabled) void Haptics.impact({ style: 'medium' }).catch(() => {})
  },
  heavy(): void {
    if (this.enabled) void Haptics.impact({ style: 'heavy' }).catch(() => {})
  },
  error(): void {
    if (this.enabled) void Haptics.notification({ type: 'error' }).catch(() => {})
  },
  select(): void {
    if (this.enabled) void Haptics.selection().catch(() => {})
  },
}

export function keepAwake(active: boolean): void {
  if (active) void Screen.keepAwake().catch(() => {})
  else void Screen.allowSleep().catch(() => {})
}

export function exitApp(): void {
  void App.exitApp().catch(() => {})
}

export function subscribeAppState(listener: (state: AppState) => void): () => void {
  const sub = App.onStateChange(listener)
  return () => sub.remove()
}

export function subscribeBack(listener: BackListener): () => void {
  return onBack(listener)
}

export function watchSafeArea(onChange: (area: SafeArea) => void): void {
  onSafeAreaChange(onChange)
  void getSafeArea().then(onChange).catch(() => {})
}

export function dismissSplash(): void {
  void hideSplash().catch(() => {})
}

export async function shareRun(score: number, wave: number): Promise<void> {
  const text = `I reached Sector ${wave} with ${score} points in DRIFT!`
  try {
    await Share.share({ title: 'DRIFT', text, dialogTitle: 'Share your DRIFT run' })
  } catch {
    if (navigator.share) {
      await navigator.share({ title: 'DRIFT', text }).catch(() => {})
    }
  }
}

export async function getDeviceSummary(): Promise<string> {
  try {
    const [info, battery] = await Promise.all([Device.getInfo(), Device.getBatteryInfo()])
    const pct = battery.batteryLevel >= 0 ? `${Math.round(battery.batteryLevel * 100)}%` : 'n/a'
    const chg = battery.isCharging ? ' (charging)' : ''
    return `${info.manufacturer} ${info.model} · ${info.operatingSystem} ${info.osVersion} · battery ${pct}${chg}`
  } catch {
    return 'device info unavailable (browser)'
  }
}

/** Applies dynamic edge protection while playing, unless overridden in the Test Panel. */
export async function syncEdgeProtection(playing: boolean, manualOverride: boolean): Promise<void> {
  if (manualOverride) return
  try {
    await setGestures({ edgeProtection: playing ? joystickArea() : false })
  } catch {
    // Browser fallback: ignore
  }
}

export async function loadPersistedState(): Promise<{
  best: number
  settings: Settings
  leaderboard: RunRecord[]
  stats: PlayerStats
}> {
  const [bestRes, settingsRes, boardRes, statsRes] = await Promise.allSettled([
    Storage.get({ key: 'best' }),
    Storage.get({ key: 'settings' }),
    Storage.get({ key: 'leaderboard' }),
    Storage.get({ key: 'stats' }),
  ])

  const best =
    bestRes.status === 'fulfilled' && typeof bestRes.value.value === 'number'
      ? bestRes.value.value
      : 0

  const rawSettings =
    settingsRes.status === 'fulfilled' &&
    settingsRes.value.value &&
    typeof settingsRes.value.value === 'object'
      ? (settingsRes.value.value as Partial<Settings>)
      : {}

  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    activeBoosters: { ...DEFAULT_SETTINGS.activeBoosters, ...(rawSettings.activeBoosters ?? {}) },
  }

  const leaderboard =
    boardRes.status === 'fulfilled' && Array.isArray(boardRes.value.value)
      ? (boardRes.value.value as RunRecord[])
      : []

  const rawStats =
    statsRes.status === 'fulfilled' &&
    statsRes.value.value &&
    typeof statsRes.value.value === 'object'
      ? (statsRes.value.value as Partial<PlayerStats>)
      : {}

  const stats: PlayerStats = {
    ...DEFAULT_STATS,
    ...rawStats,
    bestScore: Math.max(best, rawStats.bestScore ?? 0),
    bestWave: Math.max(1, rawStats.bestWave ?? 1),
    shards: Math.max(0, rawStats.shards ?? 0),
    upgrades: { ...DEFAULT_STATS.upgrades, ...(rawStats.upgrades ?? {}) },
    boosters: { ...DEFAULT_STATS.boosters, ...(rawStats.boosters ?? {}) },
    unlockedShips: Array.isArray(rawStats.unlockedShips) ? rawStats.unlockedShips : DEFAULT_STATS.unlockedShips,
    unlockedTrails: Array.isArray(rawStats.unlockedTrails) ? rawStats.unlockedTrails : DEFAULT_STATS.unlockedTrails,
  }

  return { best, settings, leaderboard, stats }
}

export function saveBest(best: number): void {
  void Storage.set({ key: 'best', value: best }).catch(() => {})
}

export function saveSettings(settings: Settings): void {
  void Storage.set({ key: 'settings', value: settings }).catch(() => {})
}

export function saveLeaderboard(board: RunRecord[]): void {
  void Storage.set({ key: 'leaderboard', value: board }).catch(() => {})
}

export function saveStats(stats: PlayerStats): void {
  void Storage.set({ key: 'stats', value: stats }).catch(() => {})
}

export { getGestures, getSystemBars, setGestures, setSystemBars, type BackEvent, type Gestures, type SafeArea, type SystemBars }
