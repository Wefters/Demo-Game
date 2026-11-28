/**
 * Loads SVG sprite assets and pre-rasterizes them into DPR-scaled offscreen canvases
 * during the 3s boot splash, plus builds the cached deep-space ringed-planet backdrop.
 */

import boss1Url from '../assets/enemies/boss-1.svg'
import boss2Url from '../assets/enemies/boss-2.svg'
import boss3Url from '../assets/enemies/boss-3.svg'
import boss4Url from '../assets/enemies/boss-4.svg'
import boss5Url from '../assets/enemies/boss-5.svg'
import boss6Url from '../assets/enemies/boss-6.svg'
import boss7Url from '../assets/enemies/boss-7.svg'
import boss8Url from '../assets/enemies/boss-8.svg'
import boss9Url from '../assets/enemies/boss-9.svg'
import boss10Url from '../assets/enemies/boss-10.svg'
import carrierUrl from '../assets/enemies/carrier.svg'
import darterUrl from '../assets/enemies/darter.svg'
import podUrl from '../assets/enemies/pod.svg'
import saucerUrl from '../assets/enemies/saucer.svg'
import seekerUrl from '../assets/enemies/seeker.svg'
import sentinelUrl from '../assets/enemies/sentinel.svg'
import spitterUrl from '../assets/enemies/spitter.svg'
import wispUrl from '../assets/enemies/wisp.svg'
import empUrl from '../assets/powerups/emp.svg'
import rapidUrl from '../assets/powerups/rapid.svg'
import shieldUrl from '../assets/powerups/shield.svg'
import spreadUrl from '../assets/powerups/spread.svg'
import rock1Url from '../assets/rocks/rock-1.svg'
import rock2Url from '../assets/rocks/rock-2.svg'
import rock3Url from '../assets/rocks/rock-3.svg'
import rock4Url from '../assets/rocks/rock-4.svg'
import rock5Url from '../assets/rocks/rock-5.svg'
import rock6Url from '../assets/rocks/rock-6.svg'
import rock7Url from '../assets/rocks/rock-7.svg'
import rock8Url from '../assets/rocks/rock-8.svg'
import rock9Url from '../assets/rocks/rock-9.svg'
import rock10Url from '../assets/rocks/rock-10.svg'
import rock11Url from '../assets/rocks/rock-11.svg'
import rock12Url from '../assets/rocks/rock-12.svg'
import rock13Url from '../assets/rocks/rock-13.svg'
import rock14Url from '../assets/rocks/rock-14.svg'
import rock15Url from '../assets/rocks/rock-15.svg'

const BOSS_URLS = [
  boss1Url, boss2Url, boss3Url, boss4Url, boss5Url,
  boss6Url, boss7Url, boss8Url, boss9Url, boss10Url,
]

const ROCK_URLS = [
  rock1Url, rock2Url, rock3Url, rock4Url, rock5Url,
  rock6Url, rock7Url, rock8Url, rock9Url, rock10Url,
  rock11Url, rock12Url, rock13Url, rock14Url, rock15Url,
]
import interceptorUrl from '../assets/ships/interceptor.svg'
import novaUrl from '../assets/ships/nova.svg'
import phantomUrl from '../assets/ships/phantom.svg'
import solarisUrl from '../assets/ships/solaris.svg'
import spectreUrl from '../assets/ships/spectre.svg'
import titanUrl from '../assets/ships/titan.svg'
import valkyrieUrl from '../assets/ships/valkyrie.svg'
import vanguardUrl from '../assets/ships/vanguard.svg'
import type { BiomeId, EnemyKind, PowerUpKind, ShipSkin } from '../types'

export interface SpriteAtlas {
  ships: Record<ShipSkin, HTMLCanvasElement>
  rocks: HTMLCanvasElement[]
  rocksFlash: HTMLCanvasElement[]
  enemies: Record<EnemyKind, HTMLCanvasElement>
  enemiesFlash: Record<EnemyKind, HTMLCanvasElement>
  powerUps: Record<PowerUpKind, HTMLCanvasElement>
  bosses: HTMLCanvasElement[]
  bossesFlash: HTMLCanvasElement[]
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

function rasterizeSvg(url: string, w: number, h: number): Promise<HTMLCanvasElement> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const [c, ctx] = makeCanvas(w, h)
      ctx.drawImage(img, 0, 0, w, h)
      resolve(c)
    }
    img.onerror = () => {
      const [c] = makeCanvas(w, h)
      resolve(c)
    }
    img.src = url
  })
}

function makeFlashCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(source.width, source.height)
  ctx.drawImage(source, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  return c
}

export function createPlaceholderAtlas(): SpriteAtlas {
  const [ship] = makeCanvas(128, 96)
  const [rock] = makeCanvas(128, 128)
  const [enemy] = makeCanvas(96, 96)
  const [pu] = makeCanvas(72, 72)
  const [boss] = makeCanvas(192, 192)
  return {
    ships: {
      interceptor: ship,
      vanguard: ship,
      phantom: ship,
      nova: ship,
      spectre: ship,
      titan: ship,
      valkyrie: ship,
      solaris: ship,
    },
    rocks: Array.from({ length: ROCK_URLS.length }, () => rock),
    rocksFlash: Array.from({ length: ROCK_URLS.length }, () => rock),
    enemies: {
      darter: enemy,
      seeker: enemy,
      spitter: enemy,
      wisp: enemy,
      saucer: enemy,
      sentinel: enemy,
      carrier: enemy,
      pod: enemy,
    },
    enemiesFlash: {
      darter: enemy,
      seeker: enemy,
      spitter: enemy,
      wisp: enemy,
      saucer: enemy,
      sentinel: enemy,
      carrier: enemy,
      pod: enemy,
    },
    powerUps: { spread: pu, rapid: pu, shield: pu, emp: pu },
    bosses: Array.from({ length: BOSS_URLS.length }, () => boss),
    bossesFlash: Array.from({ length: BOSS_URLS.length }, () => boss),
  }
}

export async function loadSpriteAtlas(): Promise<SpriteAtlas> {
  const [
    [
      interceptor,
      vanguard,
      phantom,
      nova,
      spectre,
      titan,
      valkyrie,
      solaris,
      darter,
      seeker,
      spitter,
      wisp,
      saucer,
      sentinel,
      carrier,
      pod,
      spread,
      rapid,
      shield,
      emp,
    ],
    rocks,
    bosses,
  ] = await Promise.all([
    Promise.all([
      rasterizeSvg(interceptorUrl, 128, 96),
      rasterizeSvg(vanguardUrl, 128, 96),
      rasterizeSvg(phantomUrl, 128, 96),
      rasterizeSvg(novaUrl, 128, 96),
      rasterizeSvg(spectreUrl, 128, 96),
      rasterizeSvg(titanUrl, 128, 96),
      rasterizeSvg(valkyrieUrl, 128, 96),
      rasterizeSvg(solarisUrl, 128, 96),
      rasterizeSvg(darterUrl, 96, 96),
      rasterizeSvg(seekerUrl, 96, 96),
      rasterizeSvg(spitterUrl, 96, 96),
      rasterizeSvg(wispUrl, 96, 96),
      rasterizeSvg(saucerUrl, 96, 96),
      rasterizeSvg(sentinelUrl, 96, 96),
      rasterizeSvg(carrierUrl, 112, 112),
      rasterizeSvg(podUrl, 96, 96),
      rasterizeSvg(spreadUrl, 96, 96),
      rasterizeSvg(rapidUrl, 96, 96),
      rasterizeSvg(shieldUrl, 96, 96),
      rasterizeSvg(empUrl, 96, 96),
    ]),
    Promise.all(ROCK_URLS.map((url) => rasterizeSvg(url, 128, 128))),
    Promise.all(BOSS_URLS.map((url) => rasterizeSvg(url, 192, 192))),
  ])

  return {
    ships: { interceptor, vanguard, phantom, nova, spectre, titan, valkyrie, solaris },
    rocks,
    rocksFlash: rocks.map((r) => makeFlashCanvas(r)),
    enemies: { darter, seeker, spitter, wisp, saucer, sentinel, carrier, pod },
    enemiesFlash: {
      darter: makeFlashCanvas(darter),
      seeker: makeFlashCanvas(seeker),
      spitter: makeFlashCanvas(spitter),
      wisp: makeFlashCanvas(wisp),
      saucer: makeFlashCanvas(saucer),
      sentinel: makeFlashCanvas(sentinel),
      carrier: makeFlashCanvas(carrier),
      pod: makeFlashCanvas(pod),
    },
    powerUps: { spread, rapid, shield, emp },
    bosses,
    bossesFlash: bosses.map((b) => makeFlashCanvas(b)),
  }
}

const BIOME_COLORS: Record<
  BiomeId,
  { bg: string; neb1: string; neb2: string; planet: string; ring: string; accent: string }
> = {
  void: {
    bg: '#070b14',
    neb1: 'rgba(94, 231, 196, 0.14)',
    neb2: 'rgba(56, 102, 200, 0.11)',
    planet: 'rgba(94, 231, 196, 0.34)',
    ring: 'rgba(148, 173, 232, 0.28)',
    accent: '#5ee7c4',
  },
  solar: {
    bg: '#0e0805',
    neb1: 'rgba(255, 184, 107, 0.18)',
    neb2: 'rgba(217, 119, 6, 0.12)',
    planet: 'rgba(251, 191, 36, 0.42)',
    ring: 'rgba(253, 230, 138, 0.3)',
    accent: '#fbbf24',
  },
  hive: {
    bg: '#080612',
    neb1: 'rgba(192, 132, 252, 0.16)',
    neb2: 'rgba(74, 222, 128, 0.12)',
    planet: 'rgba(74, 222, 128, 0.32)',
    ring: 'rgba(192, 132, 252, 0.26)',
    accent: '#4ade80',
  },
  crimson: {
    bg: '#12060b',
    neb1: 'rgba(255, 92, 122, 0.18)',
    neb2: 'rgba(190, 24, 93, 0.13)',
    planet: 'rgba(244, 63, 94, 0.36)',
    ring: 'rgba(254, 205, 211, 0.24)',
    accent: '#ff5c7a',
  },
  glacial: {
    bg: '#050c18',
    neb1: 'rgba(147, 197, 253, 0.18)',
    neb2: 'rgba(56, 189, 248, 0.12)',
    planet: 'rgba(186, 230, 253, 0.38)',
    ring: 'rgba(224, 242, 254, 0.32)',
    accent: '#93c5fd',
  },
  nebula: {
    bg: '#0a0718',
    neb1: 'rgba(167, 139, 250, 0.18)',
    neb2: 'rgba(99, 102, 241, 0.14)',
    planet: 'rgba(167, 139, 250, 0.34)',
    ring: 'rgba(221, 214, 254, 0.25)',
    accent: '#a78bfa',
  },
  cyber: {
    bg: '#040b14',
    neb1: 'rgba(34, 211, 238, 0.16)',
    neb2: 'rgba(232, 121, 249, 0.11)',
    planet: 'rgba(34, 211, 238, 0.32)',
    ring: 'rgba(240, 171, 252, 0.25)',
    accent: '#22d3ee',
  },
  abyss: {
    bg: '#06060b',
    neb1: 'rgba(253, 224, 71, 0.12)',
    neb2: 'rgba(71, 85, 105, 0.12)',
    planet: 'rgba(253, 224, 71, 0.26)',
    ring: 'rgba(226, 232, 240, 0.2)',
    accent: '#fde047',
  },
}

export function createBackdropCanvas(
  width: number,
  height: number,
  biome: BiomeId = 'void',
  phase = 1,
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(Math.max(1, width), Math.max(1, height))
  const c = BIOME_COLORS[biome]
  const pNorm = Math.max(0, Math.min(1, (phase - 1) / 9))
  ctx.fillStyle = c.bg
  ctx.fillRect(0, 0, width, height)

  // Directional soft nebula wash (low-contrast so gameplay objects always pop)
  const g1 = ctx.createRadialGradient(
    width * (0.76 - pNorm * 0.14),
    height * (0.22 + pNorm * 0.1),
    12,
    width * 0.72,
    height * 0.28,
    width * (0.48 + pNorm * 0.18),
  )
  g1.addColorStop(0, c.neb1)
  g1.addColorStop(0.55, c.neb2)
  g1.addColorStop(1, 'transparent')
  ctx.fillStyle = g1
  ctx.fillRect(0, 0, width, height)

  const g2 = ctx.createRadialGradient(width * 0.18, height * 0.84, 10, width * 0.18, height * 0.84, width * (0.42 + pNorm * 0.14))
  g2.addColorStop(0, c.neb2)
  g2.addColorStop(1, 'transparent')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, width, height)

  // Phase 3-10: Biome-specific atmospheric currents (aurora, coronal shafts, lensing arcs, spore mist)
  if (phase >= 3) {
    ctx.save()
    if (biome === 'glacial') {
      // Polar aurora curtains
      const bands = 1 + Math.floor(pNorm * 3)
      for (let b = 0; b < bands; b++) {
        const y0 = height * (0.16 + b * 0.14)
        const grad = ctx.createLinearGradient(0, y0 - 40, width, y0 + 50)
        grad.addColorStop(0, 'transparent')
        grad.addColorStop(0.35, `rgba(147, 197, 253, ${0.06 + pNorm * 0.08})`)
        grad.addColorStop(0.65, `rgba(94, 231, 196, ${0.05 + pNorm * 0.06})`)
        grad.addColorStop(1, 'transparent')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.moveTo(0, y0)
        ctx.bezierCurveTo(width * 0.3, y0 - 45, width * 0.65, y0 + 45, width, y0 - 15)
        ctx.lineTo(width, y0 + 55)
        ctx.bezierCurveTo(width * 0.65, y0 + 95, width * 0.3, y0 + 10, 0, y0 + 50)
        ctx.closePath()
        ctx.fill()
      }
    } else if (biome === 'solar') {
      // Angled coronal light shafts from upper-right
      const rays = 2 + Math.floor(pNorm * 4)
      for (let r = 0; r < rays; r++) {
        ctx.fillStyle = `rgba(251, 191, 36, ${0.03 + pNorm * 0.04})`
        ctx.beginPath()
        const rx = width * (0.55 + r * 0.11)
        ctx.moveTo(rx, 0)
        ctx.lineTo(rx + 45, 0)
        ctx.lineTo(rx - 180, height)
        ctx.lineTo(rx - 240, height)
        ctx.closePath()
        ctx.fill()
      }
    } else if (biome === 'crimson') {
      // Curved gravitational lensing arcs
      ctx.strokeStyle = `rgba(255, 92, 122, ${0.07 + pNorm * 0.11})`
      ctx.lineWidth = 2
      const arcs = 2 + Math.floor(pNorm * 4)
      for (let a = 0; a < arcs; a++) {
        ctx.beginPath()
        ctx.arc(width * 0.88, height * 0.5, height * (0.32 + a * 0.12), Math.PI * 0.72, Math.PI * 1.28)
        ctx.stroke()
      }
    } else if (biome === 'hive') {
      // Floating bioluminescent spore pockets
      const pockets = 4 + Math.floor(pNorm * 6)
      for (let p = 0; p < pockets; p++) {
        const px = width * (0.14 + ((p * 0.19 + pNorm * 0.07) % 0.76))
        const py = height * (0.2 + ((p * 0.27) % 0.65))
        const pr = 26 + pNorm * 28
        const sg = ctx.createRadialGradient(px, py, 2, px, py, pr)
        sg.addColorStop(0, `rgba(74, 222, 128, ${0.07 + pNorm * 0.08})`)
        sg.addColorStop(1, 'transparent')
        ctx.fillStyle = sg
        ctx.beginPath()
        ctx.arc(px, py, pr, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (biome === 'cyber') {
      // Synth Grid: subtle perspective horizon grid lines
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.07 + pNorm * 0.1})`
      ctx.lineWidth = 1
      const hy = height * 0.72
      for (let g = 0; g < 6; g++) {
        const y = hy + g * g * 6
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }
      for (let c0 = -4; c0 <= 4; c0++) {
        ctx.beginPath()
        ctx.moveTo(width * 0.5 + c0 * 50, hy)
        ctx.lineTo(width * 0.5 + c0 * 160, height)
        ctx.stroke()
      }
    } else if (biome === 'nebula') {
      // Ion Storm: jagged faint plasma arcs
      ctx.strokeStyle = `rgba(167, 139, 250, ${0.08 + pNorm * 0.11})`
      ctx.lineWidth = 1.6
      const bolts = 1 + Math.floor(pNorm * 3)
      for (let b = 0; b < bolts; b++) {
        let bx = width * (0.2 + b * 0.28)
        let by = 0
        ctx.beginPath()
        ctx.moveTo(bx, by)
        for (let s = 1; s <= 5; s++) {
          bx += (s % 2 === 0 ? 28 : -28)
          by = (s / 5) * height * 0.75
          ctx.lineTo(bx, by)
        }
        ctx.stroke()
      }
    } else if (biome === 'abyss') {
      // Deep Abyss: concentric golden-rimmed void rings
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.06 + pNorm * 0.1})`
      ctx.lineWidth = 1.5
      const rings = 2 + Math.floor(pNorm * 4)
      for (let r = 0; r < rings; r++) {
        ctx.beginPath()
        ctx.arc(width * 0.78, height * 0.35, 50 + r * 38, 0, Math.PI * 2)
        ctx.stroke()
      }
    } else {
      // Orbital Debris: faint distant warp-gate rings
      ctx.strokeStyle = `rgba(94, 231, 196, ${0.06 + pNorm * 0.09})`
      ctx.lineWidth = 1.5
      const rings = 1 + Math.floor(pNorm * 3)
      for (let i = 0; i < rings; i++) {
        ctx.beginPath()
        ctx.ellipse(width * (0.68 + i * 0.08), height * 0.42, 65 + i * 32, 110 + i * 44, -0.2, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  // Faint horizon architectural silhouettes (kept subtle at 7%-16% opacity so incoming hazards never blend in)
  ctx.save()
  ctx.globalAlpha = 0.07 + pNorm * 0.09
  ctx.fillStyle = c.accent
  ctx.strokeStyle = c.accent
  const count = 3 + Math.floor(pNorm * 6)
  for (let i = 0; i < count; i++) {
    const sx = width * (0.08 + ((i * 0.17 + pNorm * 0.08) % 0.84))
    const sy = height * (0.76 + Math.sin(i * 2.1 + phase) * 0.1)
    if (biome === 'solar') {
      // Dyson hex solar collector panels
      ctx.lineWidth = 1.5
      ctx.beginPath()
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        const hx = sx + Math.cos(a) * 20
        const hy = sy + Math.sin(a) * 20
        if (k === 0) ctx.moveTo(hx, hy)
        else ctx.lineTo(hx, hy)
      }
      ctx.closePath()
      ctx.stroke()
    } else if (biome === 'hive') {
      // Organic chitinous hive spires
      ctx.beginPath()
      ctx.moveTo(sx, sy + 44)
      ctx.quadraticCurveTo(sx + 10, sy - 28, sx + 18, sy + 44)
      ctx.fill()
    } else if (biome === 'glacial') {
      // Faceted ice crystal pillars
      ctx.beginPath()
      ctx.moveTo(sx, sy + 40)
      ctx.lineTo(sx + 8, sy - 24)
      ctx.lineTo(sx + 18, sy - 10)
      ctx.lineTo(sx + 24, sy + 40)
      ctx.closePath()
      ctx.fill()
    } else if (biome === 'crimson') {
      // Fractured monolith slabs
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(0.18 * (i % 2 === 0 ? 1 : -1))
      ctx.fillRect(-7, -26, 14, 52)
      ctx.restore()
    } else {
      // Derelict orbital station trusses
      ctx.fillRect(sx - 22, sy, 44, 3)
      ctx.fillRect(sx - 2, sy - 16, 4, 34)
      ctx.strokeRect(sx - 12, sy - 10, 24, 20)
    }
  }
  ctx.restore()

  // Subtle edge vignette
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.35,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.75,
  )
  vig.addColorStop(0, 'transparent')
  vig.addColorStop(1, 'rgba(3, 5, 10, 0.62)')
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, width, height)

  return canvas
}
