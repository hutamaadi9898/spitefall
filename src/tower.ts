export type Platform = {
  id: string
  x: number
  y: number
  w: number
  h: number
  slope: number
  surface: string
  biome: number
  chunk: number
  shard?: number
}

export const gates = [
  { id: 'swinging_crucible', name: 'The Swinging Crucible', y: 120, biome: 0 },
  { id: 'sluice_cascade', name: 'The Sluice Cascade', y: 245, biome: 1 },
  { id: 'prism_chandelier', name: 'The Prism Chandelier', y: 370, biome: 2 },
  { id: 'bellfry_apex', name: 'The Bellfry Apex', y: 490, biome: 3 },
] as const

const weather = [
  ['none', 'none', 'quake_pulses'],
  ['crosswind_gusts', 'flash_frost'],
  ['shatter_resonance', 'updraft_vents'],
  ['crosswind_gusts', 'low_g_surge'],
]

export const dailySeed = (date: Date = new Date()) => date.toISOString().slice(0, 10)

export const biomeFor = (y: number) => Math.min(3, Math.max(0, Math.floor(y / 125)))

export function randomFor(seed: string): () => number {
  let state = 2166136261
  const salted = 'SPITEFALL-' + seed
  for (let i = 0; i < salted.length; i++) {
    state = Math.imul(state ^ salted.charCodeAt(i), 16777619)
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function weatherFor(seed: string, biome: number): string {
  const deck = weather[biome] ?? weather[0]
  return deck[Math.floor(randomFor(seed + ':' + biome + ':weather')() * deck.length)]
}

type Step = [number, number, number, string?]
type Plan = [string, Step[], string, number?]

const c = 'concrete', s = 'steel', i = 'ice', g = 'glass', b = 'bounce_pad', r = 'crumble'

const library: Plan[][] = [
  [
    ['Kiln Steps', [[4.5,3.4,4.9],[-0.8,7.4,4,s],[4.9,11.1,3.8]],s],
    ['Casting Line', [[4.5,3.4,4.9],[-0.9,7.5,3.7,s],[-5.7,11.1,3.8]],c],
    ['Hoist House', [[4.5,3.4,4.9],[-0.8,7.4,3.6],[-5.3,11.2,4,s]],s],
    ['Tack Weld', [[-4.6,3.1,3.4],[1.2,5.8,3.7,s],[-3.7,9,3.2],[2,12,3.5]],r],
    ['Slag Ladder', [[-5.5,2.8,3.9,s],[0.5,6.1,3.2],[-4.3,9.3,3.6,s],[1.5,12.3,3.8]],s,7],
    ['Gantry Run', [[-4.4,3.3,3.2],[0.8,6.6,3.3],[-4,9.5,3.2,s],[2.1,12.1,3.5]],r],
    ['Open Hearth', [[-5,3.4,3.3,s],[0.3,6.3,3.2],[-4.4,9.2,3.4],[1.7,12.2,3.2,s]],s,-6],
    ['Rivet Lift', [[5.5,3.8,3.1,s],[-0.7,7.1,3.2],[-5.6,11,3.4,s]],r],
    ['Tongs', [[4.9,4,3],[-1.1,7.8,3.3,s],[5.1,11.2,3.1]],s,-8],
    ['Iron Choir', [[5.8,3.7,3.4,s],[0.6,7.8,3],[-5.2,11.3,3.1,s]],r],
  ],
  [
    ['Frazil', [[4.9,3.5,4.1],[-0.6,7.3,3.8,s],[-5.7,11.4,3.6]],i,-5],
    ['Runoff', [[5.2,3.9,3.7,s],[0.4,7.7,3.4],[5.5,11.2,3.8]],i,9],
    ['Lock Stair', [[4.8,3.6,3.6],[-0.7,7.4,3.7],[-5.4,11.2,3.8,s]],i],
    ['Weir', [[-4.8,2.8,3.3],[0.2,5.9,3.6],[-4.5,8.9,3.3,s],[1.6,12.1,3.2]],i,12],
    ['Steel Sluice', [[-5.1,3.1,3.5,s],[0.8,6.4,3.4],[-3.8,9.4,3.4],[2.1,12.1,3.5,s]],i,-7],
    ['Frostbite', [[-4.9,3.3,3.5],[0.6,6,3.2,s],[-4.3,9.1,3.3],[1.3,12.3,3.4]],i,6],
    ['Spindrift', [[-5.6,3.3,3.4],[0,6.2,3.1],[-4.7,9.1,3.4],[1.4,12,3.2]],i,-10],
    ['Icefall', [[5.4,3.4,3.1],[-0.9,7.5,3.7,s],[-5.8,11.1,3.1]],i,4],
    ['Rime Fork', [[4.8,4.1,3.2,s],[-1.2,7.7,3.1],[4.7,11.4,3.3]],i,-12],
    ['Overflow', [[5.6,3.8,3.1],[0.7,7.1,3.3,s],[-5,10.9,3.3]],i,8],
  ],
  [
    ['Flux', [[5,3.3,3.6],[-0.3,7.4,3.8],[-5.2,11.4,3.7,s]],g],
    ['Annealing', [[5.6,3.7,3.5,s],[0.3,7.2,3.6],[5,11.3,3.4]],b],
    ['Facet', [[4.8,3.7,3.4],[-0.8,7.5,3.7],[-5.6,11.2,3.6,s]],g,8],
    ['Glass Harp', [[-5.2,3.3,3.4],[0.5,6.3,3.1,s],[-4.2,9.4,3.3],[1.9,12.2,3.2]],g,-6],
    ['Amber Mill', [[-5.6,2.8,3.3,s],[0.7,5.6,3.5],[-4.1,8.8,3.1],[1.7,11.9,3.2,s]],b],
    ['Proscenium', [[-4.7,3.4,3.3],[0.3,6.4,3.4],[-4.6,9.5,3.2,s],[1.4,12.3,3.1]],g],
    ['Furnace Vent', [[-5.4,3,3.2],[0.8,6.2,3.2,s],[-3.7,9,3.2],[2.2,11.9,3.1]],b],
    ['Rose Window', [[5.5,3.9,3,s],[0.8,7.4,3.1],[-5.3,11,3]],g,-9],
    ['Tuning Fork', [[5.7,3.4,3.2],[-0.5,7.3,3.2,s],[5.1,11.3,3]],b],
    ['Crackle', [[5.1,4.1,3.2],[-0.3,7.7,3.1],[-5.4,11.4,3,s]],g,4],
  ],
  [
    ['White Atrium', [[5.2,3.6,3.5],[-0.7,7.7,3.4,s],[5.5,11.5,3.2]],i,-6],
    ['Crenels', [[4.9,3.7,3.2],[-1.1,7.6,3.4],[-5.9,11.2,3.3,s]],g],
    ['Cloud Gutter', [[5.6,3.5,3.3,s],[0.5,7.4,3.5],[-5.1,11.5,3.3]],b],
    ['High Wire', [[-5.4,3.4,3.1],[0.1,6.1,3.1,s],[-4.7,9.3,3.4],[1.5,12.3,3.2]],r],
    ['Abutment', [[-4.7,3.2,3.3,s],[0.8,5.9,3.1],[-4,9.2,3.1],[2.1,12,3.1,s]],g,8],
    ['Vault', [[-5.6,3.1,3.1],[0.3,6.4,3.1],[-4.4,9.2,3.2,s],[1.5,12.4,3.1]],i,-8],
    ['Finial', [[-5.3,2.7,3.1],[0.7,5.8,3.3],[-4.1,8.7,3.1],[1.3,11.9,3.2]],b],
    ['North Face', [[5.2,4.1,3,s],[-1,7.6,3.1],[5,11.3,2.9]],r],
    ['Clockwork', [[5.7,3.9,3.2],[0.3,7.6,3.1,s],[-5.7,11,2.9]],g,-6],
    ['Last Light', [[5.4,3.6,2.9],[-0.8,7.3,3.4,s],[5.3,11.3,2.9]],i,9],
  ],
]

export type Chunk = {
  name: string
  biome: number
  index: number
  tier: number
  mirrorX: boolean
  entryX: number
  exitX: number
  startY: number
  chute: [number,number]
  platforms: Platform[]
}

function buildChunk(biome: number, slot: number, design: number, mirrorX: boolean): Chunk {
  const [name, steps, bonus, tilt = 0] = library[biome][design]
  const sign = mirrorX ? -1 : 1
  const backward = design === 5 || design === 6
  const bridge = steps.length === 4
  const entryX = backward ? 7 * sign : 0
  const exitX = bridge && !backward ? 7 * sign : 0
  const startY = biome * 125 + slot * 15
  const index = biome * 8 + slot
  const tier = [1,1,2,2,2,3,3,3,4,4][design]
  const chute: [number,number] = mirrorX ? [8,12] : [-12,-8]
  const platforms: Platform[] = []
  const add = (x:number, y:number, w:number, surface:string, slope=0, shard=0) => {
    const p: Platform = {
      id: index + ':' + name + ':' + platforms.length, x:x * sign, y:startY + y,
      w, h:surface === g ? 0.34 : 0.62, slope:slope * sign, surface, biome, chunk:index,
    }
    if (shard) p.shard = shard
    platforms.push(p)
  }
  for (const [x,y,w,surface = c] of steps) add(x,backward ? 15 - y : y,w,surface)
  add(bridge ? 5.5 : -5.2, backward ? 10.8 : 4.2, 2.8, bonus, tilt, Math.min(30,20 + 5 * (tier - 1)))
  add(exitX * sign, 15, biome === 0 && slot < 2 ? 4.1 : 3.6, c)
  platforms.sort((a,b) => a.y - b.y)
  return { name, biome, index, tier, mirrorX, entryX, exitX, startY, chute, platforms }
}

export function allChunkVariants(): Chunk[] {
  const chunks: Chunk[] = []
  library.forEach((plans, biome) => plans.forEach((_, design) => {
    for (const flip of [false,true]) {
      chunks.push(buildChunk(biome, design < 3 ? 0 : design < 5 ? 2 : design < 7 ? 3 : 7, design, flip))
    }
  }))
  return chunks
}

export function makeChunks(seed: string): Chunk[] {
  const random = randomFor(seed)
  const chunks: Chunk[] = []
  const pair = (start:number, n:number) => {
    const a = Math.floor(random() * n)
    return [start + a, start + ((a + 1 + Math.floor(random() * (n - 1))) % n)]
  }
  for (let biome = 0; biome < 4; biome++) {
    const opening = pair(0,3)
    const outbound = pair(3,2)
    const inbound = pair(5,2)
    const apex = pair(7,3)
    const first = random() < 0.5
    const second = random() < 0.5
    const sequence = [opening[0],opening[1],outbound[0],inbound[0],outbound[1],inbound[1],apex[0],apex[1]]
    const mirrors = [biome !== 0 && random() < 0.5,random() < 0.5,first,first,second,second,random() < 0.5,random() < 0.5]
    for (let slot = 0; slot < 8; slot++) {
      chunks.push(buildChunk(biome,slot,sequence[slot],mirrors[slot]))
    }
  }
  return chunks
}

export function generateTower(seed: string): Platform[] {
  const platforms: Platform[] = [
    { id:'camp', x:0, y:0, w:24, h:1, slope:0, surface:c, biome:0, chunk:0 },
  ]
  const rng = randomFor(seed + ':gates')
  for (const chunk of makeChunks(seed)) {
    platforms.push(...chunk.platforms)
    if (chunk.index % 8 !== 7) continue
    const { biome, index } = chunk
    const gate = gates[biome]
    const top = (biome + 1) * 125
    platforms.push(
      { id:gate.id, x:rng() < 0.5 ? 6.5 : -6.5, y:top - 2.5, w:3.1, h:0.55, slope:0, surface:s, biome, chunk:index },
      { id:biome === 3 ? 'summit' : 'landing-' + top, x:0, y:top, w:biome === 3 ? 1.8 : 4.2, h:0.62, slope:0, surface:c, biome:biomeFor(top), chunk:index },
    )
  }
  return platforms
}

export type Takeoff = {
  from: number
  to: number
  angle: number
  charge: number
  x: number
  landX: number
  ticks: number
}

const drag = 0.08
const frequency = 120
const k = Math.log1p(drag / frequency) * frequency
const freefall = 24 / drag
const radius = 0.55, bodyHeight = 1.22, margin = 0.35
const safeRadius = radius + margin
const durations = [116,119,122,125,113,110,107,104,101,98,95,92,89,86,83,80,77,74,71,68]
const effectiveTime = (s:number) => -Math.expm1(-k * s) / drag
const realTime = (a:number) => -Math.log1p(-drag * a) / k

function gateArc(
  from:number, to:number, x:number, landX:number, platforms:Platform[], nearby:Platform[],
): Takeoff | undefined {
  const a = platforms[from], z = platforms[to]
  const dx = landX - x, dy = z.y - a.y
  if (dy > 6.38 || dy <= 0 || Math.abs(dx) < 0.01) return
  for (const ticks of durations) {
    const seconds = ticks / frequency
    const distance = effectiveTime(seconds)
    const vx = dx / distance
    const vy = (dy + freefall * (seconds - distance)) / distance
    const speed = Math.hypot(vx,vy)
    if (speed > 17.5 || speed < 7.3) continue
    const angle = Math.atan2(vx,vy)
    if (Math.abs(angle) > 68 * Math.PI / 180) continue
    const peak = (1 - (freefall * drag / k) / (vy + freefall)) / drag
    const height = (t:number) => a.y + (vy + freefall) * t - freefall * realTime(t)
    if (peak >= distance || height(peak) < z.y + margin) continue
    let blocked = false
    for (const p of nearby) {
      if (p === a) continue
      const reach = p.w / 2 + safeRadius + Math.abs(Math.sin(p.slope * Math.PI / 180)) * p.h
      const t1 = (p.x - x - reach) / vx
      const t2 = (p.x - x + reach) / vx
      const enter = Math.max(0, Math.min(t1, t2))
      const leave = Math.min(distance, Math.max(t1, t2))
      if (enter > leave) continue
      const low = height(enter)
      if (p === z) {
        if (low < z.y + margin) { blocked = true; break }
        continue
      }
      const slope = Math.abs(Math.sin(p.slope * Math.PI / 180)) * p.w / 2
      const min = Math.min(low, height(leave))
      if (min >= p.y + slope + margin) continue
      const max = height(Math.max(enter,Math.min(leave,peak)))
      if (max + bodyHeight + margin > p.y - p.h - slope) { blocked = true; break }
    }
    if (!blocked) return {from,to,x,landX,angle,charge:(speed - 5.5) / 12,ticks}
  }
}

export function planJump(platforms: Platform[], from:number, to:number, x:number, landX = platforms[to].x) {
  const origin = platforms[from]
  const nearby = platforms.filter(p => p.y > origin.y - 1 && p.y < origin.y + 9)
  return gateArc(from,to,x,landX,platforms,nearby)
}

function footholds(p: Platform) {
  const points = [p.x]
  for (let delta = 0.5; delta <= p.w / 2 - safeRadius + 1e-8; delta += 0.5) {
    points.push(p.x - delta,p.x + delta)
  }
  return points
}

function hasEscapeLip(p: Platform, platforms: Platform[]) {
  for (const sign of [-1,1]) {
    const x = p.x + sign * (p.w / 2 + safeRadius + 0.12)
    if (Math.abs(x) + safeRadius > 12) continue
    const blocked = platforms.some(other => {
      if (other === p || other.y < p.y - 1.0 || other.y - other.h > p.y + 2.7) return false
      const side = Math.abs(Math.sin(other.slope * Math.PI / 180)) * other.h
      return Math.abs(other.x - x) < other.w / 2 + safeRadius + side
    })
    if (!blocked) return true
  }
  return false
}

export function validateTower(platforms:Platform[]): Takeoff[] {
  if (platforms.length < 2) throw Error('A route requires both entry and exit')
  const holds = platforms.map((p,n) => {
    if (![p.x,p.y,p.w,p.h,p.slope].every(Number.isFinite) || p.w <= 0 || p.h <= 0 ||
      Math.abs(p.x) + p.w / 2 > 12.0001 || (n > 0 && platforms[n-1].y > p.y)) {
      throw Error('Invalid ledge ' + p.id + ' at ' + p.x + ',' + p.y)
    }
    if (n > 0 && !hasEscapeLip(p, platforms)) throw Error('Closed pit at ' + p.id + ' (' + p.x + ', ' + p.y + ')')
    if (p.shard || p.w < 2 * safeRadius - 1e-8 || p.slope !== 0) return []
    return footholds(p)
  })
  if (!holds[0].length) throw Error('Invalid entry')
  const seen = holds.map(() => new Set<number>())
  type Node = { index:number, x:number, prev:number, jump?:Takeoff }
  const queue:Node[] = [{index:0,x:platforms[0].x,prev:-1}]
  let highest = platforms[0]
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]
    const a = platforms[node.index]
    if (node.index === platforms.length - 1) {
      const path:Takeoff[] = []
      for (let cursor = node; cursor.jump; cursor = queue[cursor.prev]) path.push(cursor.jump)
      return path.reverse()
    }
    if (a.y > highest.y) highest = a
    const nearby = platforms.filter(p => p.y >= a.y - 1 && p.y < a.y + 9)
    for (let j = node.index + 1; j < platforms.length; j++) {
      const p = platforms[j]
      if (p.y - a.y > 6.38) break
      for (const landX of holds[j]) {
        if (seen[j].has(landX)) continue
        const jump = gateArc(node.index,j,node.x,landX,platforms,nearby)
        if (!jump) continue
        seen[j].add(landX)
        queue.push({index:j, x:landX, prev:head, jump})
      }
    }
  }
  const next = platforms.find(p => p.y > highest.y && !p.shard)
  throw Error('Blocked after ' + highest.id + ' at (' + highest.x + ', ' + highest.y + ') towards (' + next?.x + ', ' + next?.y + ')')
}
