import { BOOSTER_DEFS, DIFFICULTY_SPECS, ENV_LIST, ENVIRONMENT_DEFS, PLAY_MODE_LABELS, SHIP_LIST, SHIP_SPECS, TRAIL_COLORS, UPGRADE_DEFS } from '../game/specs'
import type { Gestures, SystemBars } from '../native/wefter'
import type { Difficulty, GameMode, HangarTab, PanelTab, PlayMode, PlayerStats, RunRecord, Settings, TrailColor } from '../types'

export const SHIP_CATALOG = SHIP_LIST

const ICON = {
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  chip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>`,
  power: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>`,
  hangar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L19 19L12 15L5 19L12 2Z"/></svg>`,
  dash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>`,
}

function switchRow(label: string, hint: string, action: string, on: boolean): string {
  return `<button class="switch-row ${on ? 'on' : ''}" data-action="${action}" role="switch" aria-checked="${on}">
    <span class="sw-text"><span class="sw-lbl">${label}</span><span class="sw-hint">${hint}</span></span>
    <span class="sw-track"><span class="sw-thumb"></span></span>
  </button>`
}

export function toggleButton(label: string, action: string, on: boolean, value?: string): string {
  return `<button class="gbtn ${on ? 'on' : ''}" data-action="${action}"${value ? ` data-value="${value}"` : ''}>${label}</button>`
}

export function renderHudHtml(
  mode: GameMode,
  score: number,
  wave: number,
  sectorPct: number,
  lives: number,
  maxLives: number,
  dashRatio: number,
  comboMult: number,
  comboPct: number,
  buffs: { spread: number; rapid: number; shield: boolean },
  boss: { active: boolean; hp: number; maxHp: number; sector: number; name?: string } | null,
): string {
  if (mode !== 'playing') return ''
  const dashReady = dashRatio >= 1
  const dashDeg = Math.round(dashRatio * 360)
  const cells = Array.from({ length: maxLives }, (_, i) =>
    `<span class="armor-cell ${i < lives ? 'active' : 'empty'}"></span>`,
  ).join('')

  const comboHtml =
    comboMult > 1 || comboPct > 0
      ? `<div class="combo-pill ${comboMult > 1 ? 'hot' : ''}">
          <span>x${comboMult}</span>
          <span class="combo-bar"><span style="width:${Math.round(comboPct * 100)}%"></span></span>
        </div>`
      : ''

  const buffPills: string[] = []
  if (buffs.shield) buffPills.push(`<span class="buff-pill shield">SHIELD</span>`)
  if (buffs.spread > 0) buffPills.push(`<span class="buff-pill spread">SPREAD ${Math.ceil(buffs.spread)}s</span>`)
  if (buffs.rapid > 0) buffPills.push(`<span class="buff-pill rapid">RAPID ${Math.ceil(buffs.rapid)}s</span>`)

  const centerBar = boss
    ? `<div class="sector-progress boss">
        <div class="sp-head"><span>${boss.name ?? `SECTOR ${boss.sector} BOSS`}</span><span>${boss.hp}/${boss.maxHp}</span></div>
        <div class="sp-track"><div class="sp-fill boss-fill" style="width:${Math.max(0, Math.round((boss.hp / boss.maxHp) * 100))}%"></div></div>
      </div>`
    : `<div class="sector-progress">
        <div class="sp-head"><span>SECTOR ${wave}</span><span>${Math.round(sectorPct * 100)}%</span></div>
        <div class="sp-track"><div class="sp-fill" style="width:${Math.round(sectorPct * 100)}%"></div></div>
      </div>`

  return `
    <div class="hud-top">
      <div class="hud-left">
        <div class="hud-cluster">
          <div class="armor-bar" aria-label="Armor ${lives}">${cells}</div>
          <div class="hud-stat"><span class="hud-lbl">SCORE</span><span class="hud-val">${score}</span></div>
        </div>
        ${comboHtml}
        <div class="buff-row">${buffPills.join('')}</div>
      </div>
      ${centerBar}
      <button class="icon-btn hud-pause" data-action="pause" aria-label="Pause">${ICON.pause}</button>
    </div>
    <div class="hud-bottom">
      <span class="spacer"></span>
      <button class="dash-pad ${dashReady ? 'ready' : ''}" data-action="dash" aria-label="Dash">
        <span class="dash-ring" style="--deg:${dashDeg}deg"></span>
        <span class="dash-ic">${ICON.dash}</span>
      </button>
    </div>`
}

export function renderHangarRailBody(
  stats: PlayerStats,
  settings: Settings,
  hangarTab: HangarTab,
  currentPhase = 1,
): string {
  if (hangarTab === 'upgrades') {
    const upgradesHtml = UPGRADE_DEFS.map((u) => {
      const lvl = stats.upgrades[u.key]
      const maxed = lvl >= u.max
      const cost = maxed ? 0 : (u.costs[lvl] ?? 0)
      const canAfford = !maxed && stats.shards >= cost
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')
      return `<div class="upgrade-card">
        <div class="upgrade-info">
          <div class="upgrade-head">
            <span class="upgrade-name">${u.name}</span>
            <span class="upgrade-lvl">LV ${lvl}/${u.max}</span>
          </div>
          <span class="upgrade-desc">${u.desc}</span>
          <div class="upgrade-pips">${pips}</div>
        </div>
        <button class="gbtn upgrade-btn ${canAfford ? 'primary' : ''} ${maxed ? 'maxed' : !canAfford ? 'locked' : ''}"
          data-action="${canAfford ? 'buy-upgrade' : 'noop'}" data-value="${u.key}">
          ${maxed ? 'MAXED' : `◈ ${cost}`}
        </button>
      </div>`
    }).join('')

    const boostersHtml = BOOSTER_DEFS.map((b) => {
      const stock = stats.boosters[b.key]
      const armed = settings.activeBoosters[b.key] && stock > 0
      const canBuy = stats.shards >= b.cost
      return `<div class="upgrade-card">
        <div class="upgrade-info">
          <div class="upgrade-head">
            <span class="upgrade-name" style="color:${b.color}">${b.name}</span>
            <span class="upgrade-lvl">×${stock}</span>
          </div>
          <span class="upgrade-desc">${b.desc}</span>
        </div>
        <div class="row">
          <button class="gbtn upgrade-btn ${armed ? 'on' : ''} ${stock <= 0 ? 'locked' : ''}"
            data-action="${stock > 0 ? 'toggle-booster' : 'noop'}" data-value="${b.key}">
            ${armed ? 'ARMED' : 'ARM'}
          </button>
          <button class="gbtn upgrade-btn ${canBuy ? 'primary' : 'locked'}"
            data-action="${canBuy ? 'buy-booster' : 'noop'}" data-value="${b.key}">
            +1 ◈${b.cost}
          </button>
        </div>
      </div>`
    }).join('')

    return `<div class="upgrade-list">
      <div class="sub-kicker">START BOOSTERS (ONE-RUN)</div>
      ${boostersHtml}
      <div class="sub-kicker" style="margin-top:6px">PERMANENT SHIP UPGRADES</div>
      ${upgradesHtml}
    </div>`
  }

  if (hangarTab === 'trail') {
    return `<div class="trail-grid">${(Object.keys(TRAIL_COLORS) as TrailColor[])
      .map((id) => {
        const t = TRAIL_COLORS[id]
        const unlocked = t.cost === 0 || stats.unlockedTrails.includes(id)
        const canBuy = !unlocked && stats.shards >= t.cost
        const selected = settings.trailColor === id
        return `<button class="gbtn trail-card ${selected ? 'on' : ''} ${unlocked ? '' : 'locked'}"
          data-action="${unlocked ? 'select-trail' : canBuy ? 'buy-trail' : 'noop'}" data-value="${id}">
          <span class="trail-swatch" style="background:linear-gradient(135deg, ${t.primary}, ${t.secondary});box-shadow:0 0 14px ${t.primary}"></span>
          <span class="trail-name">${t.label}</span>
          <span class="trail-req">${selected ? 'EQUIPPED' : unlocked ? 'SELECT' : `◈ ${t.cost}`}</span>
        </button>`
      })
      .join('')}</div>`
  }

  if (hangarTab === 'env') {
    const envs = [
      toggleButton('AUTO (CYCLE)', 'setting-env', settings.envMode === 'auto', 'auto'),
      ...ENV_LIST.map((e) => toggleButton(ENVIRONMENT_DEFS[e].label, 'setting-env', settings.envMode === e, e)),
    ].join('')
    const phases = Array.from({ length: 10 }, (_, i) => i + 1)
      .map((ph) => toggleButton(`PHASE ${ph}`, 'mod-phase', currentPhase === ph, String(ph)))
      .join('')
    return `<div class="mod-section">
      <h3>SPACE ENVIRONMENT</h3>
      <div class="mod-grid">${envs}</div>
      <h3>PREVIEW PHASE (1–10)</h3>
      <div class="mod-grid">${phases}</div>
    </div>`
  }

  const cards = SHIP_CATALOG.map((ship) => {
    const unlocked = stats.unlockedShips.includes(ship.id) || ship.isUnlocked(stats)
    const canBuy = !unlocked && stats.shards >= ship.unlockCost
    const selected = settings.shipSkin === ship.id
    const speedPct = Math.round((ship.speedMult / 1.3) * 100)
    const firePct = Math.round((0.18 / ship.fireInterval) * 68)
    const dashPct = Math.round((2.8 / ship.dashCooldown) * 52)
    return `<button class="gbtn ship-card ${selected ? 'on' : ''} ${unlocked ? '' : 'locked'}"
      data-action="${unlocked ? 'select-ship' : canBuy ? 'buy-ship' : 'noop'}" data-value="${ship.id}">
      <div class="ship-card-head">
        <span class="ship-swatch" style="background:${ship.color}"></span>
        <span class="ship-name">${ship.name}</span>
      </div>
      <span class="ship-role">${ship.role}</span>
      <div class="stat-bars">
        <div class="stat-row"><span>ARM</span><span class="sbar"><i style="width:${ship.armor * 20}%;background:${ship.color}"></i></span></div>
        <div class="stat-row"><span>SPD</span><span class="sbar"><i style="width:${speedPct}%;background:${ship.color}"></i></span></div>
        <div class="stat-row"><span>FIR</span><span class="sbar"><i style="width:${Math.min(100, firePct)}%;background:${ship.color}"></i></span></div>
        <div class="stat-row"><span>DSH</span><span class="sbar"><i style="width:${Math.min(100, dashPct)}%;background:${ship.color}"></i></span></div>
      </div>
      <span class="ship-req">${selected ? 'EQUIPPED' : unlocked ? 'SELECT' : `${ship.unlockLabel} · ◈ ${ship.unlockCost}`}</span>
    </button>`
  }).join('')

  return `<div class="hangar-grid">${cards}</div>`
}

export function renderScreenHtml(params: {
  mode: GameMode
  score: number
  wave: number
  best: number
  runShards: number
  leaderboard: RunRecord[]
  stats: PlayerStats
  settings: Settings
  platform: string
  panelOpen: boolean
  panelTab: PanelTab
  godMode: boolean
  settingsOpen: boolean
  hangarOpen: boolean
  hangarTab: HangarTab
  currentPhase: number
  hasQuitDialog: boolean
  hasExitDialog: boolean
  hasMasterResetDialog: boolean
  animateOverlay: boolean
  bars: SystemBars & { supported?: Record<string, boolean> }
  gestures: Gestures & { supported?: Record<string, boolean> }
  letBackThrough: boolean
}): string {
  const {
    mode,
    score,
    wave,
    best,
    runShards,
    leaderboard,
    stats,
    settings,
    platform,
    panelOpen,
    panelTab,
    godMode,
    settingsOpen,
    hangarOpen,
    hangarTab,
    currentPhase,
    hasQuitDialog,
    hasExitDialog,
    hasMasterResetDialog,
    animateOverlay,
    bars,
    gestures,
    letBackThrough,
  } = params

  const animCls = animateOverlay ? '' : ' no-anim'

  if (hasMasterResetDialog) {
    return `<div class="overlay${animCls}">
      <div class="game-dialog${animCls}">
        <div class="dlg-kicker danger-txt">DANGER · MASTER RESET</div>
        <h2>WIPE ALL DATA?</h2>
        <p class="sub">Resets all Shards, Ships, Upgrades, Boosters, Leaderboard, Settings, and Stats to factory defaults.</p>
        <div class="row">
          <button class="gbtn" data-action="mod-reset-no">CANCEL</button>
          <button class="gbtn danger" data-action="mod-reset-yes">WIPE EVERYTHING</button>
        </div>
      </div>
    </div>`
  }

  if (panelOpen) {
    return panelHtml(bars, gestures, letBackThrough, settings, stats, panelTab, godMode, mode, currentPhase, animCls)
  }

  if (hasQuitDialog) {
    return `<div class="overlay${animCls}">
      <div class="game-dialog${animCls}">
        <div class="dlg-kicker">CONFIRM</div>
        <h2>ABORT MISSION?</h2>
        <p class="sub">Current sector progress will be lost.</p>
        <div class="row">
          <button class="gbtn" data-action="quit-no">RESUME</button>
          <button class="gbtn danger" data-action="quit-yes">ABORT</button>
        </div>
      </div>
    </div>`
  }

  if (hasExitDialog) {
    return `<div class="overlay${animCls}">
      <div class="game-dialog${animCls}">
        <div class="dlg-kicker danger-txt">EXIT</div>
        <h2>CLOSE DRIFT?</h2>
        <p class="sub">Return to your device home screen.</p>
        <div class="row">
          <button class="gbtn" data-action="exit-no">STAY</button>
          <button class="gbtn danger" data-action="exit-yes">EXIT</button>
        </div>
      </div>
    </div>`
  }

  if (hangarOpen) {
    const activeShip = SHIP_SPECS[settings.shipSkin]
    const tabs = (['chassis', 'upgrades', 'trail', 'env'] as HangarTab[])
      .map((t) => toggleButton(t.toUpperCase(), 'hangar-tab', hangarTab === t, t))
      .join('')
    return `<div class="hangar-stage${animCls}">
      <div class="hangar-bay">
        <div class="bay-badge">
          <div class="dlg-kicker">SHIPYARD · LIVE BAY</div>
          <h2>${activeShip.name}</h2>
          <span class="bay-role">${activeShip.role}</span>
        </div>
      </div>
      <aside class="hangar-rail">
        <div class="drawer-head">
          <div><div class="dlg-kicker">CUSTOMIZE</div><h2>HANGAR</h2></div>
          <div class="hangar-head-right">
            <span class="shard-pill" id="hangar-shards">◈ <b>${stats.shards}</b></span>
            <button class="gbtn primary" data-action="close-hangar">DONE</button>
          </div>
        </div>
        <div class="tab-bar">${tabs}</div>
        <div class="hangar-scroll" id="hangar-rail-body">
          ${renderHangarRailBody(stats, settings, hangarTab, currentPhase)}
        </div>
      </aside>
    </div>`
  }

  if (settingsOpen) {
    return `<div class="overlay${animCls}">
      <div class="game-drawer wide${animCls}">
        <div class="drawer-head">
          <div><div class="dlg-kicker">PREFERENCES</div><h2>SETTINGS</h2></div>
          <button class="gbtn primary" data-action="close-settings">DONE</button>
        </div>
        <div class="settings-cols">
          <div class="settings-group">
            <h3>AUDIO &amp; FEEDBACK</h3>
            ${switchRow('Music', 'Synthwave loop', 'setting-music', settings.musicOn)}
            ${switchRow('Sound Effects', 'Lasers & explosions', 'setting-effects', settings.effectsOn)}
            ${switchRow('Haptics', 'Tactile device vibration', 'setting-haptics', settings.hapticsOn)}
          </div>
          <div class="settings-group">
            <h3>CONTROLS</h3>
            ${switchRow('Auto-Fire', 'Fire continuously', 'setting-autofire', settings.autoFire)}
            ${switchRow('Touch Debug', 'Show touch rings', 'touches', settings.showTouches)}
            <div class="seg-block">
              <span class="sw-lbl">Joystick Mode</span>
              <div class="seg-group">
                ${toggleButton('FLOATING', 'setting-stick', settings.joystickMode === 'floating', 'floating')}
                ${toggleButton('FIXED', 'setting-stick', settings.joystickMode === 'fixed', 'fixed')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>`
  }

  switch (mode) {
    case 'title': {
      const modeBtns = (['campaign', 'endless', 'boss_rush'] as PlayMode[])
        .map((m) => toggleButton(PLAY_MODE_LABELS[m], 'setting-mode', settings.playMode === m, m))
        .join('')
      const diffBtns = (['cadet', 'ace', 'nightmare'] as Difficulty[])
        .map((d) => toggleButton(DIFFICULTY_SPECS[d].label, 'setting-diff', settings.difficulty === d, d))
        .join('')
      const activeShip = SHIP_SPECS[settings.shipSkin]
      const activeTrail = TRAIL_COLORS[settings.trailColor]
      const dSpec = DIFFICULTY_SPECS[settings.difficulty]
      const diffHint =
        dSpec.armorDelta > 0
          ? `+${dSpec.armorDelta} ARMOR · ${dSpec.paceMult}x PACE · ${dSpec.scoreMult}x PTS`
          : dSpec.armorDelta < 0
            ? `${dSpec.armorDelta} ARMOR · ${dSpec.paceMult}x PACE · ${dSpec.scoreMult}x PTS`
            : `STANDARD ARMOR · 1.0x PACE · 1.0x PTS`
      const rank =
        stats.bestWave >= 15 ? 'COMMANDER' : stats.bestWave >= 8 ? 'VETERAN' : stats.bestWave >= 4 ? 'PILOT' : 'ROOKIE'
      const speedPct = Math.round((activeShip.speedMult / 1.3) * 100)
      const firePct = Math.round((0.18 / activeShip.fireInterval) * 68)
      const dashPct = Math.round((2.8 / activeShip.dashCooldown) * 52)
      return `<div class="title-stage arcade-cockpit">
        <header class="arcade-topbar">
          <div class="brand-lockup">
            <div class="brand-kicker">RANK // ${rank}</div>
            <h1 class="brand-title">DRIFT</h1>
          </div>
          <div class="arcade-stats">
            <div class="astat"><span>BEST SCORE</span><b>${best}</b></div>
            <div class="astat"><span>MAX SECTOR</span><b>${stats.bestWave}</b></div>
            <div class="astat"><span>MISSIONS</span><b>${stats.gamesPlayed}</b></div>
            <div class="astat shard"><span>SHARDS</span><b id="title-shards">◈ ${stats.shards}</b></div>
          </div>
          <div class="title-icons">
            <button class="icon-btn" data-action="settings" aria-label="Settings">${ICON.gear}</button>
            <button class="icon-btn" data-action="panel" aria-label="Wefter Diagnostics">${ICON.chip}</button>
            ${platform === 'android' ? `<button class="icon-btn danger" data-action="exit" aria-label="Exit">${ICON.power}</button>` : ''}
          </div>
        </header>

        <div class="cockpit-bottom">
          <section class="ship-console">
            <div class="console-bar">
              <button class="gbtn nav-arrow" data-action="prev-ship" aria-label="Previous Ship">◀</button>
              <div class="console-ship-title">
                <span class="loadout-ship" style="color:${activeShip.color}">${activeShip.name}</span>
                <span class="console-role">${activeShip.role}</span>
              </div>
              <button class="gbtn nav-arrow" data-action="next-ship" aria-label="Next Ship">▶</button>
            </div>
            <div class="console-bars">
              <div class="stat-row"><span>ARM</span><span class="sbar"><i style="width:${activeShip.armor * 20}%;background:${activeShip.color}"></i></span></div>
              <div class="stat-row"><span>SPD</span><span class="sbar"><i style="width:${speedPct}%;background:${activeShip.color}"></i></span></div>
              <div class="stat-row"><span>FIR</span><span class="sbar"><i style="width:${Math.min(100, firePct)}%;background:${activeShip.color}"></i></span></div>
              <div class="stat-row"><span>DSH</span><span class="sbar"><i style="width:${Math.min(100, dashPct)}%;background:${activeShip.color}"></i></span></div>
            </div>
            <div class="console-foot">
              <span class="env-tag" style="border-color:${activeTrail.primary}">${settings.envMode === 'auto' ? 'ENV: AUTO' : ENVIRONMENT_DEFS[settings.envMode].label}</span>
              <button class="gbtn dock-btn" data-action="hangar"><span class="btn-ic">${ICON.hangar}</span>HANGAR</button>
            </div>
          </section>

          <section class="mission-console">
            <div class="console-label">MISSION SELECT</div>
            <div class="seg-group">${modeBtns}</div>
            <div class="console-label">DIFFICULTY</div>
            <div class="seg-group">${diffBtns}</div>
            <div class="diff-hint" id="diff-hint">${diffHint}</div>
            <div class="booster-strip">
              ${BOOSTER_DEFS.map((b) => {
                const stock = stats.boosters[b.key]
                const armed = settings.activeBoosters[b.key] && stock > 0
                const canBuy = stock <= 0 && stats.shards >= b.cost
                const action = stock > 0 ? 'toggle-booster' : canBuy ? 'buy-booster' : 'noop'
                const label = stock > 0 ? `${b.name.split(' ')[0]} ×${stock}` : `${b.name.split(' ')[0]} ◈${b.cost}`
                return `<button class="gbtn booster-chip ${armed ? 'on' : ''} ${stock <= 0 && !canBuy ? 'locked' : ''}"
                  data-action="${action}" data-value="${b.key}">${label}</button>`
              }).join('')}
            </div>
            <button class="launch-cta arcade-launch" data-action="play">LAUNCH MISSION</button>
          </section>
        </div>
      </div>`
    }

    case 'paused':
      return `<div class="overlay${animCls}">
        <div class="game-dialog${animCls}">
          <div class="dlg-kicker">STANDBY</div>
          <h2>PAUSED</h2>
          <p class="sub">SCORE <b>${score}</b> · SECTOR <b>${wave}</b></p>
          <div class="dialog-stack">
            <button class="gbtn primary" data-action="resume">RESUME</button>
            <div class="row">
              <button class="gbtn" data-action="restart">RESTART</button>
              <button class="gbtn" data-action="settings">SETTINGS</button>
              <button class="gbtn" data-action="panel">WEFTER</button>
            </div>
            <button class="gbtn danger" data-action="title">QUIT TO TITLE</button>
          </div>
        </div>
      </div>`

    case 'over': {
      const boardHtml = leaderboard.length
        ? `<div class="leaderboard">${leaderboard
            .map(
              (entry, i) =>
                `<div class="lb-row"><span class="rank">#${i + 1}</span><span>${entry.score} PTS</span><span class="muted">SEC ${entry.wave}</span></div>`,
            )
            .join('')}</div>`
        : ''
      return `<div class="overlay${animCls}">
        <div class="game-dialog${animCls}">
          <div class="dlg-kicker danger-txt">HULL BREACHED</div>
          <h2>MISSION OVER</h2>
          <p class="sub">SCORE <b>${score}</b> · SECTOR <b>${wave}</b> · BEST <b>${best}</b>${runShards > 0 ? ` · <span class="shard-gain">+${runShards} ◈</span>` : ''}</p>
          ${boardHtml}
          <div class="row">
            <button class="gbtn primary" data-action="play">PLAY AGAIN</button>
            <button class="gbtn" data-action="share">SHARE</button>
            <button class="gbtn" data-action="title">TITLE</button>
          </div>
        </div>
      </div>`
    }

    default:
      return ''
  }
}

export function renderModPanelBody(
  bars: SystemBars & { supported?: Record<string, boolean> },
  gestures: Gestures & { supported?: Record<string, boolean> },
  letBackThrough: boolean,
  settings: Settings,
  stats: PlayerStats,
  panelTab: PanelTab,
  godMode: boolean,
  mode: GameMode,
  currentPhase = 1,
): string {
  const inRun = mode === 'playing' || mode === 'paused'
  const runLock = inRun ? '' : ' locked'
  if (panelTab === 'mods') {
    return `<div class="mod-section">
      <h3>ECONOMY &amp; UNLOCKS · GLOBAL</h3>
      <div class="mod-grid">
        <button class="gbtn" data-action="mod-shards" data-value="100">+100 ◈</button>
        <button class="gbtn" data-action="mod-shards" data-value="1000">+1,000 ◈</button>
        <button class="gbtn" data-action="mod-max-upgrades">MAX UPGRADES</button>
        <button class="gbtn" data-action="mod-unlock-ships">UNLOCK SHIPS</button>
        <button class="gbtn danger" data-action="mod-reset-ask">MASTER RESET</button>
      </div>
      <h3>COMBAT SANDBOX · ${inRun ? 'LIVE RUN' : 'START A RUN TO USE'}</h3>
      <div class="mod-grid">
        <button class="gbtn${godMode ? ' on' : ''}${runLock}" data-action="${inRun ? 'mod-god' : 'noop'}">${godMode ? 'GOD MODE ON' : 'GOD MODE OFF'}</button>
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-sector' : 'noop'}" data-value="1">SECTOR +1</button>
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-sector' : 'noop'}" data-value="5">SECTOR +5</button>
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-boss' : 'noop'}">SPAWN BOSS</button>
        <button class="gbtn danger${runLock}" data-action="${inRun ? 'mod-clear' : 'noop'}">CLEAR SCREEN</button>
      </div>
      <h3>SPAWN POWER-UP · ${inRun ? 'LIVE RUN' : 'IN-RUN ONLY'}</h3>
      <div class="mod-grid">
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-powerup' : 'noop'}" data-value="spread">SPREAD</button>
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-powerup' : 'noop'}" data-value="rapid">RAPID</button>
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-powerup' : 'noop'}" data-value="shield">SHIELD</button>
        <button class="gbtn${runLock}" data-action="${inRun ? 'mod-powerup' : 'noop'}" data-value="emp">EMP</button>
      </div>
      <h3>ENVIRONMENT &amp; PHASE · GLOBAL</h3>
      <div class="mod-grid">
        ${toggleButton('AUTO', 'setting-env', settings.envMode === 'auto', 'auto')}
        ${ENV_LIST.map((e) => toggleButton(ENVIRONMENT_DEFS[e].label, 'setting-env', settings.envMode === e, e)).join('')}
      </div>
      <div class="row" style="margin-top:8px">
        ${[1, 3, 5, 8, 10].map((ph) => toggleButton(`PH ${ph}`, 'mod-phase', currentPhase === ph, String(ph))).join('')}
      </div>
      <div class="mod-note">Current Shards: <b id="mod-shards-val">◈ ${stats.shards}</b> · Rocks: <b>${stats.rocksDestroyed}</b> · Best Sector: <b>${stats.bestWave}</b></div>
    </div>`
  }

  if (panelTab === 'report') {
    return `<div class="mod-section">
      <h3>RUNTIME REPORT</h3>
      <pre id="report">Loading…</pre>
    </div>`
  }

  const edge = Array.isArray(gestures.edgeProtection)
    ? 'area'
    : gestures.edgeProtection
      ? 'all'
      : 'off'
  const swipe = gestures.swipeBack === false ? 'off' : gestures.swipeBack
  return `<div class="mod-section">
    <h3>SYSTEM BARS</h3><div class="row">
      ${toggleButton(bars.hidden ? 'Bars hidden' : 'Bars shown', 'bars-hidden', bars.hidden)}
      ${(['auto', 'dark', 'light'] as const).map((icons) => toggleButton(`Icons ${icons}`, 'bars-icons', bars.icons === icons, icons)).join('')}
    </div>
    <h3>SWIPE BACK (iOS)</h3><div class="row">
      ${['history', 'page', 'off'].map((value) => toggleButton(value, 'swipe', swipe === value, value)).join('')}
    </div>
    <h3>GESTURES</h3><div class="row">
      ${toggleButton(`Zoom ${gestures.zoom ? 'on' : 'off'}`, 'toggle', gestures.zoom, 'zoom')}
      ${toggleButton(`Long press ${gestures.longPress ? 'on' : 'off'}`, 'toggle', gestures.longPress, 'longPress')}
      ${toggleButton(`Overscroll ${gestures.overscroll ? 'on' : 'off'}`, 'toggle', gestures.overscroll, 'overscroll')}
    </div>
    <h3>EDGE PROTECTION</h3><div class="row">
      ${toggleButton('Off', 'edge', edge === 'off', 'off')}${toggleButton('All edges', 'edge', edge === 'all', 'all')}
      ${toggleButton('Joystick corner', 'edge', edge === 'area', 'area')}
    </div>
    <h3>BACK, TOUCHES &amp; AUDIO</h3><div class="row">
      ${toggleButton(letBackThrough ? 'Back goes to app' : 'Back handled', 'back-through', !letBackThrough)}
      ${toggleButton('Touch rings', 'touches', settings.showTouches)}
      ${toggleButton('Music', 'setting-music', settings.musicOn)}${toggleButton('Effects', 'setting-effects', settings.effectsOn)}
      <button class="gbtn" data-action="beep">Beep</button><button class="gbtn" data-action="haptic">Haptic</button>
    </div>
    <h3>SELECTION &amp; TEXT TEST</h3>
    <p class="hint" style="color:var(--text);font-size:14px">Long-press this sentence, or
      <a href="https://wefter.dev" data-action="link" style="color:var(--accent)">this link</a>.</p>
    <input placeholder="Text fields stay selectable" />
  </div>`
}

function panelHtml(
  bars: SystemBars & { supported?: Record<string, boolean> },
  gestures: Gestures & { supported?: Record<string, boolean> },
  letBackThrough: boolean,
  settings: Settings,
  stats: PlayerStats,
  panelTab: PanelTab,
  godMode: boolean,
  mode: GameMode,
  currentPhase: number,
  animCls: string,
): string {
  const tabs = (['mods', 'system', 'report'] as PanelTab[])
    .map((t) => toggleButton(t.toUpperCase(), 'panel-tab', panelTab === t, t))
    .join('')
  return `<div class="mod-stage${animCls}">
    <aside class="mod-rail dev-panel">
      <div class="drawer-head">
        <div><div class="dlg-kicker">WEFTER SANDBOX</div><h2>MOD &amp; SYSTEM</h2></div>
        <button class="gbtn primary" data-action="close-panel">CLOSE</button>
      </div>
      <div class="tab-bar">${tabs}</div>
      <div class="mod-scroll" id="mod-rail-body">
        ${renderModPanelBody(bars, gestures, letBackThrough, settings, stats, panelTab, godMode, mode, currentPhase)}
      </div>
    </aside>
  </div>`
}
