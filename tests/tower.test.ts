import { expect, test } from 'vitest'
import { gatePosition } from '../src/climate'
import { createPhysics } from '../src/physics'
import {
  allChunkVariants, biomeFor, dailySeed, gates, generateTower, makeChunks,
  planJump, randomFor, validateTower, weatherFor, type Platform,
} from '../src/tower'

const daily = '2026-12-14'

test('FNV-seeded Mulberry32 repeats 10,000 draws, across UTC date boundaries', () => {
  expect(dailySeed(new Date('2026-12-14T06:59:59+07:00'))).toBe('2026-12-13')
  expect(dailySeed(new Date('2026-12-14T07:00:00+07:00'))).toBe(daily)
  const a = randomFor(daily), b = randomFor(daily)
  const left = Float64Array.from({ length:10000 }, () => a())
  expect(left).toEqual(Float64Array.from({ length:10000 }, () => b()))
  expect(Math.min(...left)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...left)).toBeLessThan(1)
  expect(generateTower(daily)).toEqual(generateTower(daily))
  expect(generateTower('2026-12-15')).not.toEqual(generateTower(daily))
  expect(makeChunks(daily).map(c => weatherFor(daily, c.biome))).toEqual(
    makeChunks(daily).map(c => weatherFor(daily, c.biome)),
  )
  expect([-20,0,124.9,125,250,375,500].map(biomeFor)).toEqual([0,0,0,1,2,3,3])
})

test('40 authored layouts × two orientations have a clear 0.35m-margin base jump graph and open drop lane', () => {
  const variants = allChunkVariants()
  expect(variants.length).toBe(80)
  expect(new Set(variants.map(c => c.name)).size).toBe(40)
  for (const chunk of variants) {
    const entry:Platform = {
      id:'entry', x:chunk.entryX, y:chunk.startY, w:3.6, h:0.62, slope:0,
      surface:'concrete', biome:chunk.biome, chunk:chunk.index,
    }
    const ps = [entry, ...chunk.platforms]
    const path = validateTower(ps)
    expect(path[0].from).toBe(0)
    expect(path.at(-1)?.to).toBe(ps.length-1)
    expect(path.every(q => q.charge <= 1 && q.charge >= 0.15 && Math.abs(q.angle) <= Math.PI * 68 / 180)).toBe(true)
    expect(ps.at(-1)?.x).toBeCloseTo(chunk.exitX)
    expect(ps.at(-1)?.y).toBe(chunk.startY + 15)
    expect(ps.filter(p => p.shard)).toHaveLength(1)
    const [lo,hi] = chunk.chute
    expect(hi-lo).toBeGreaterThanOrEqual(4)
    expect(ps.every(p => p.x + p.w / 2 <= lo || p.x - p.w / 2 >= hi)).toBe(true)
  }
})

test('365 daily assemblies connect from camp to 500m without mandatory relics or blocked side pockets', () => {
  const weather = new Set<string>()
  for (let n = 0; n < 365; n++) {
    const seed = dailySeed(new Date(Date.UTC(2027,0,n+1)))
    const chunks = makeChunks(seed)
    expect(chunks).toHaveLength(32)
    expect(new Set(chunks.map(q => q.name)).size).toBe(32)
    for (let index = 0; index < 32; index++) {
      const q = chunks[index]
      if (q.entryX !== (chunks[index-1]?.exitX ?? 0)) throw Error('Unmatched socket at ' + q.name)
      const slot = index % 8
      const min = slot < 2 ? 1 : slot < 6 ? 2 : 3
      if (q.tier < min || q.tier > min + 1) throw Error('Tier mismatch at ' + q.name)
      weather.add(weatherFor(seed,q.biome))
    }
    const platforms = generateTower(seed)
    expect(new Set(platforms.map(p => p.id)).size).toBe(platforms.length)
    expect(platforms.filter(p => p.y % 125 === 0 && p.surface === 'concrete').map(p => p.y)).toEqual([0,125,250,375,500])
    expect(platforms.slice(1).every(p => p.x + p.w / 2 + 0.9 < 10.5)).toBe(true)
    expect(validateTower(platforms).at(-1)?.to).toBe(platforms.length-1)
  }
  expect(weather.size).toBe(7)
}, 30000)

test('validator rejects an impossible rise and a boxed-in landing', () => {
  const a = generateTower(daily)[0]
  expect(() => validateTower([a,{...a,id:'far',w:4,y:7}])).toThrow('Blocked after camp')
  const lip = {...a,id:'pocket',w:4,y:3}
  expect(() => validateTower([a,lip,{...a,id:'roof',y:4}])).toThrow('Closed pit at pocket')
})

const offsets = [0,.25,-.25,.5,-.5,.75,-.75,1,-1,1.25,-1.25,1.5,-1.5]

for (const seed of ['2026-12-14','2026-12-15','2026-12-16']) {
  test('Rapier-only unassisted ascent plus safe moving-gate timing windows • ' + seed, async () => {
    const platforms = generateTower(seed)
    const path = validateTower(platforms)
    const world = await createPhysics(platforms)
    const pose = world.player()
    const zones = new Set<string>()
    try {
      for (const jump of path) {
        const { from, to } = jump
        const destination = platforms[to]
        const src = platforms[from]
        const context = src.id + ' → ' + destination.id
        let shot
        for (const dx of offsets) {
          if (Math.abs(dx) > destination.w / 2 - 0.9 + 1e-8) continue
          shot = planJump(platforms, from, to, pose.x, destination.x + dx)
          if (shot) break
        }
        if (!shot) throw Error('No launch from settled position at ' + context)
        expect(world.launch(shot.angle,shot.charge),context).toBe(true)
        const near = gates.find(g => g.y >= src.y - 2 && g.y <= destination.y + 4)
        const trace: { x:number, y:number, tick:number }[] = []
        for (let tick = 0; tick < 350; tick++) {
          if (near && Math.abs(pose.y - near.y) < 4 && Math.abs(pose.vy) > 1) {
            trace.push({x:pose.x,y:pose.y,tick})
          }
          world.step()
          if (pose.safe && tick > 80) break
        }
        expect(pose.platformIndex,context).toBe(to)
        expect(pose.safe,context).toBe(true)
        if (near && trace.some(p => Math.abs(p.y + .45 - near.y) < 1.9)) {
          zones.add(near.id)
          let clear = 0
          for (let wait = 0; wait < 480; wait += 4) {
            const hit = trace.some(p => {
              const gate = gatePosition(near, (wait + p.tick) / 120)
              return Math.abs(gate.x - p.x) < 1.1 && Math.abs(gate.y - p.y - .45) < .9
            })
            if (!hit) clear++
          }
          expect(clear, 'No safe start time for ' + context).toBeGreaterThan(0)
        }
      }
      expect(zones.size).toBe(4)
      expect(path).toHaveLength(152)
      for (let tick = 0; tick < 240; tick++) {
        world.step()
        if (!pose.safe || pose.y < 499.75) throw Error('Unstable summit')
      }
    } finally {
      world.dispose()
    }
  }, 60000)
}

test('39 intended opening pulls settle; the three vertical negative controls do not', async () => {
  const panel = [
    [42,140],[39,140],[36,140],[33,140],[30,140],[26,96],[30,110],
    [35,120],[38,130],[22,125],[22,112],[20,128],[19,144],[0,133],
  ]
  for (const seed of ['2026-12-14','2026-12-15','2026-12-16']) {
    const world = await createPhysics(generateTower(seed))
    try {
      for (const [left,down] of panel) {
        world.reset(0,0)
        const shot = world.launch(Math.atan2(left,down),Math.min(1, Math.hypot(left,down) / 145))
        expect(shot).toBe(true)
        for (let tick = 0; tick < 480; tick++) world.step()
        const p = world.player()
        const caught = p.safe && p.platformIndex === 1 && Math.abs(p.y - 3.4) < .2
        expect(caught, seed + ': drag (' + (-left) + ', ' + down + ')').toBe(left !== 0)
      }
    } finally {
      world.dispose()
    }
  }
}, 30000)
