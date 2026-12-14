import { afterEach, expect, test } from 'vitest'
import { createPhysics, launchSpeed, type Physics, type PhysicsMods } from '../src/physics'
import { generateTower, type Platform } from '../src/tower'
import settings from '../src/data/physics-constants.json'

const { fixedDt, maxFrameDt } = settings.simulation
const base: Platform = { id: 'base', x: 0, y: 0, w: 24, h: 1, slope: 0, surface: 'concrete', biome: 0, chunk: 0 }
const slab = (surface = 'concrete', slope = 0): Platform => ({
  ...base, id: 'ledge', y: 3, w: 10, h: 0.4, surface, slope
})
const games: Physics[] = []

afterEach(() => {
  for (const g of games) g.dispose()
  games.length = 0
})

async function create(platforms = [base]) {
  const g = await createPhysics(platforms)
  games.push(g)
  return g
}

function advance(g: Physics, ticks: number, mods?: PhysicsMods) {
  for (let i = 0; i < ticks; ++i) g.step(mods)
  return g.player()
}

test('ten launches over 3,600 fixed ticks reproduce both transforms and contacts', async () => {
  async function run() {
    const g = await create()
    const trace = []
    for (let n = 0; n < 3600; n++) {
      if (n % 360 === 0) {
        expect(g.launch(n % 720 ? -0.33 : 0.33, 0.86, { launchSpin: n % 720 ? 3 : -3 })).toBe(true)
        expect(g.launch(0, 1)).toBe(false)
      }
      g.step()
      const p = g.player()
      if (n % 60 === 0 || n === 3599) trace.push([p.x, p.y, p.rot, p.z, p.impact])
    }
    return trace
  }
  const one = await run()
  const two = await run()
  expect(one).toEqual(two)
  expect(one.every(a => a[3] === 0)).toBe(true)
  expect(one.some(a => Math.abs(a[2]!) > 0.1)).toBe(true)
  expect(one.some(a => a[1]! > 2)).toBe(true)
})

test('a daily first jump is physically identical at 30, 60 and 120 Hz including a clamped resume frame', async () => {
  const platforms = generateTower('2026-12-14')
  async function run(fps: number) {
    const g = await create(platforms)
    let acc = 0
    let tick = 0
    let frame = 0
    const trace = []
    while (tick < 300) {
      const change = frame === 15 ? 1.5 : 1 / fps
      acc += Math.min(change, maxFrameDt)
      const before = tick
      while (acc + 1e-9 >= fixedDt && tick < 300) {
        if (tick === 8) expect(g.launch(0.27, 1, { launchSpin: 0 })).toBe(true)
        g.step()
        acc -= fixedDt
        tick++
        if (tick % 20 === 0) trace.push({ ...g.player() })
      }
      if (frame++ === 15) expect(tick - before).toBe(6)
    }
    expect(g.player().safe).toBe(true)
    expect(g.player().y).toBeGreaterThan(2)
    return trace
  }
  const reference = await run(120)
  expect(await run(60)).toEqual(reference)
  expect(await run(30)).toEqual(reference)
})

test('a 45m drop lands at camp without tunneling and waits before becoming safe', async () => {
  const g = await create(generateTower('2026-12-14'))
  g.reset(10.5, 45)
  expect(g.player().safe).toBe(false)
  expect(g.launch(0, 1)).toBe(false)
  let maxImpact = 0
  let settledAt = -1
  let safeAt = -1
  let minY = Infinity
  for (let n = 0; n < 480; n++) {
    g.step()
    const p = g.player()
    if (p.settled && settledAt < 0) settledAt = n
    if (p.safe && safeAt < 0) safeAt = n
    maxImpact = Math.max(maxImpact, p.impact)
    minY = Math.min(minY, p.y)
  }
  expect(maxImpact).toBeGreaterThan(35)
  expect(minY).toBeGreaterThan(-0.2)
  expect(settledAt).toBeGreaterThan(0)
  expect(safeAt - settledAt).toBeGreaterThanOrEqual(30)
  expect(g.player()).toMatchObject({ safe: true, grounded: true, y: 0, z: 0 })
  g.reset(0, 0)
  expect(g.launch(0, 1)).toBe(true)
})

test('high-speed CCD catches the thinner platform below, not a lower floor', async () => {
  const g = await create([base, slab()])
  g.reset(0, 80)
  g.kick(0, -35)
  expect(advance(g, 660)).toMatchObject({ platformIndex: 1, safe: true, y: 3 })
})

test('a 6-degree slope stops a resting idol; a 32-degree one cannot unlock the altar', async () => {
  const gentle = await create([base, slab('steel', 6)])
  gentle.reset(0, 5)
  expect(advance(gentle, 360)).toMatchObject({ safe: true, surface: 'steel' })
  const steep = await create([base, slab('steel', 32)])
  steep.reset(0, 5)
  for (let i = 0; i < 180; i++) {
    steep.step()
    if (steep.player().y > 1) expect(steep.player().safe).toBe(false)
  }
})

test('crumble and glass disable, drop the rider, and respawn on their own clocks', async () => {
  for (const [surface, delay, duration] of [['crumble', 96, 600], ['glass', 144, 720]] as const) {
    const g = await create([base, slab(surface)])
    g.reset(0, 3)
    g.step()
    expect(g.breaking.has(1)).toBe(true)
    advance(g, delay - 1)
    expect(g.hidden.has(1)).toBe(false)
    g.step()
    expect(g.hidden.has(1)).toBe(true)
    expect(advance(g, duration - 1)).toMatchObject({ y: 0, safe: true })
    expect(g.hidden.has(1)).toBe(true)
    g.step()
    expect(g.hidden.has(1)).toBe(false)
  }
})

test('an impact over the glass threshold shatters it immediately and maintains the fall', async () => {
  const g = await create([base, slab('glass')])
  g.reset(0, 13)
  for (let i = 0; i < 200 && !g.hidden.has(1); i++) g.step()
  expect(g.hidden.has(1)).toBe(true)
  expect(g.player().vy).toBeLessThan(-4)
  expect(advance(g, 320).y).toBe(0)
})

test('a bounce pad returns at least 14m/s on low impacts', async () => {
  const g = await create([base, slab('bounce_pad')])
  g.reset(0, 4)
  for (let i = 0; i < 90 && g.player().vy <= 0; i++) g.step()
  expect(g.player().vy).toBeGreaterThanOrEqual(14)
  expect(g.player().grounded).toBe(false)
})

test('feather, overcharge, launch multipliers, and impulse kicks act on physical velocity', async () => {
  const regular = await create()
  const light = await create()
  expect(launchSpeed(1)).toBe(17.5)
  expect(launchSpeed(1.1)).toBeCloseTo(19.25)
  regular.launch(0, 1)
  light.launch(0, 1, { gravity: 0.62, mass: 1.45 })
  expect(advance(light, 90).y).toBeGreaterThan(advance(regular, 90).y + 2)
  regular.reset(0, 0)
  regular.launch(Math.PI / 6, 1, { speed: 1.28, vertical: 0.82, launchSpin: 0 })
  expect(regular.player().vx).toBeCloseTo(17.5 * 1.28 / 2)
  expect(regular.player().vy).toBeCloseTo(17.5 * 1.28 * Math.cos(Math.PI / 6) * 0.82)
  const old = { ...regular.player() }
  regular.kick(-4, 2, 9)
  expect(regular.player().vx).toBeCloseTo(old.vx - 4)
  expect(regular.player().vy).toBeCloseTo(old.vy + 2)
  expect(regular.player().spin).toBeCloseTo(9)
})

test('ice cleats brake, a magnetic rim catches a near miss, and ordinary air has no second launch', async () => {
  const slide = await create([base, slab('ice')])
  const cleats = await create([base, slab('ice')])
  for (const g of [slide, cleats]) {
    g.reset(0, 3)
    g.kick(3, 0)
  }
  expect(advance(slide, 60).x).toBeGreaterThan(advance(cleats, 60, { grip: 0.85 }).x + 0.5)
  const magnetic = await create([base, slab('steel')])
  magnetic.reset(5.65, 3.1)
  expect(advance(magnetic, 90, { magnet: 0.75 })).toMatchObject({ safe: true, surface: 'steel' })
  magnetic.launch(0, 1)
  expect(magnetic.launch(0, 1)).toBe(false)
})

test('one grazing contact is not counted as a new impact every solver tick', async () => {
  const g = await create()
  g.reset(0, 45)
  const events: number[] = []
  for (let tick = 0; tick < 400; tick++) {
    g.step()
    if (g.player().impact > 1) events.push(tick)
  }
  expect(events.length).toBeGreaterThanOrEqual(1)
  expect(events.length).toBeLessThanOrEqual(3)
  for (let i = 1; i < events.length; i++) expect(events[i]! - events[i - 1]!).toBeGreaterThan(7)
})

test('grace after leaving flat ice only lasts seven 120Hz ticks and never provides a double jump', async () => {
  for (const ticks of [7, 8]) {
    const g = await create([base, { ...slab('ice'), w: 2 }])
    g.reset(0, 3)
    g.kick(8, 0)
    for (let i = 0; i < 50 && g.player().grounded; i++) g.step()
    expect(g.player().grounded).toBe(false)
    advance(g, ticks - 1)
    expect(g.launch(0, 1)).toBe(ticks === 7)
    expect(g.launch(0, 1)).toBe(false)
  }
})

test('only a ceiling attachment allows an inverted launch', async () => {
  const g = await create([base, slab()])
  g.launch(0, 1)
  for (let i = 0; i < 96 && !g.player().ceiling; ++i) g.step()
  expect(g.player().ceiling).toBe(true)
  expect(g.launch(0, 1)).toBe(false)
  expect(g.launch(0, 1, { ceiling: true })).toBe(true)
  expect(g.player().vy).toBeCloseTo(-17.5)
})

test('a saw blade scores ice permanently, but only where it lands', async () => {
  const g = await create([base, slab('ice'), { ...slab('ice'), y: 6, id: 'upper' }])
  g.reset(0, 3)
  advance(g, 48, { grip: 0.85, scoreIce: true })
  g.kick(3, 0)
  const scoredX = advance(g, 60, {}).x
  g.reset(0, 6)
  g.kick(3, 0)
  expect(advance(g, 60).x).toBeGreaterThan(scoredX + 0.5)
})
