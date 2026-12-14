import RAPIER from '@dimforge/rapier3d-deterministic-compat'
import type { Platform } from './tower'
import physics from './data/physics-constants.json'
import terrain from './data/biomes-and-chunks.json'

const { simulation, playerBody: shape, launchControls: controls } = physics
const { surfaceMaterials: materials } = terrain
const dt = simulation.fixedDt
const rad = Math.PI / 180
const halfHeight = shape.baseHalfHeight
const width = terrain.towerWidthMeters / 2
const safeTicks = Math.ceil(0.5 / dt)
const settleTicks = Math.ceil(shape.groundedSettleSeconds / dt)
const graceTicks = Math.floor(shape.coyoteTimeSeconds / dt)
const upright = { x: 0, y: 0, z: 0, w: 1 }
const zero = { x: 0, y: 0, z: 0 }
const down = { x: 0, y: -1, z: 0 }
const defaults: PhysicsMods = {}
const maxAim = controls.maxAimAngleFromVerticalDeg * rad
let ready: Promise<void> | undefined

export interface PhysicsMods {
  speed?: number
  mass?: number
  gravity?: number
  restitution?: number
  launchSpin?: number
  vertical?: number
  horizontal?: number
  grip?: number
  crumble?: number
  glass?: number
  gyro?: number
  magnet?: number
  maxSlope?: number
  slip?: boolean
  scoreIce?: boolean
  ceiling?: boolean
  frost?: number
  resonance?: number
}

export interface PlayerState {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  rot: number
  spin: number
  grounded: boolean
  settled: boolean
  safe: boolean
  impact: number
  surface: string
  platformIndex: number
  wall: -1 | 0 | 1
  ceiling: boolean
  canLaunch: boolean
}

export function launchSpeed(charge: number) {
  const c = Math.min(controls.maxChargeRatio, Math.max(controls.minChargeRatio, charge))
  const base = controls.minLaunchSpeed + c * (controls.maxLaunchSpeed - controls.minLaunchSpeed)
  return base * (charge > controls.maxChargeRatio ? controls.overchargeImpulseMultiplier : 1)
}

export async function createPhysics(platforms: Platform[]) {
  await (ready ??= RAPIER.init())
  const world = new RAPIER.World({x: 0, y: simulation.gravityY, z: 0})
  world.timestep = dt
  const platformIds = new Map<number, number>()
  const glass = materials.glass
  const crumble = materials.crumble
  const hidden = new Set<number>()
  const breaking = new Map<number, number>()
  const respawn = new Map<number, number>()
  const ice = new Set<RAPIER.Collider>()
  const grooved = new Set<RAPIER.Collider>()
  const steel: number[] = []
  const concrete: RAPIER.Collider[] = []
  const slabs = platforms.map((p, i) => {
    const angle = p.slope * rad
    const surface = materials[p.surface as keyof typeof materials] ?? materials.concrete
    const desc = RAPIER.ColliderDesc.cuboid(p.w * 0.5, p.h * 0.5, 1.5)
      .setTranslation(p.x + Math.sin(angle) * p.h * 0.5, p.y - Math.cos(angle) * p.h * 0.5, 0)
      .setRotation({x: 0, y: 0, z: Math.sin(angle * 0.5), w: Math.cos(angle * 0.5)})
      .setFriction(surface.friction)
      .setRestitution(surface.restitution)
    if (p.surface === 'ice') desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
    const collider = world.createCollider(desc)
    platformIds.set(collider.handle, i)
    if (p.surface === 'ice') ice.add(collider)
    if (p.surface === 'steel') steel.push(i)
    if (p.surface === 'concrete') concrete.push(collider)
    return collider
  })
  const roof = platforms.reduce((max,p) => Math.max(max, p.y), 0) + terrain.chunkHeightMeters * 4
  for (const sign of [-1, 1]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, roof, 2)
      .setTranslation((width + 0.5) * sign, roof - terrain.chunkHeightMeters, 0)
      .setFriction(materials.ice.friction).setRestitution(materials.steel.restitution))
  }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .enabledTranslations(true, true, false).enabledRotations(false, false, true)
    .setCcdEnabled(simulation.enableCcd).setCanSleep(false)
    .setLinearDamping(simulation.airLinearDamping).setAngularDamping(simulation.angularDamping))
  const base = world.createCollider(RAPIER.ColliderDesc.roundCylinder(
    halfHeight - shape.borderRadius, shape.baseRadius - shape.borderRadius, shape.borderRadius
  ).setMass(shape.baseMass * 0.8), body)
  const dome = world.createCollider(RAPIER.ColliderDesc.ball(shape.domeRadius)
    .setTranslation(0, shape.domeOffsetY, 0).setMass(shape.baseMass * 0.2), body)
  for (const part of [base, dome]) {
    part.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max)
    part.setRestitution(shape.defaultRestitution)
    part.setFriction(shape.defaultFriction)
  }

  const pos = {...zero}
  const vel = {...zero}
  const spin = {...zero}
  const rot = {...upright}
  const probe = {...zero}
  const foot = new RAPIER.Ball(0.025)
  const offsets = [0, shape.borderRadius - shape.baseRadius, shape.baseRadius - shape.borderRadius]
  let state: PlayerState = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, rot: 0, spin: 0, grounded: false, settled: false,
    safe: false, impact: 0, surface: 'air', platformIndex: -1, wall: 0, ceiling: false, canLaunch: false
  }
  let previous = {...state}
  let mods = defaults
  let frost = 1
  let otherContact = -1
  let scale = 1
  let gravity = 1
  let restitution = shape.defaultRestitution
  let grip = materials.ice.friction
  let stationaryTicks = 0
  let grace = 0
  let dead = false
  let tick = 0
  let lastPad = -1
  let contactIndex = -1
  let support = -1
  let activePart = base
  let momentumX = 0
  let momentumY = 0
  let impact = 0
  let lastHitAt = -Infinity
  let lastHitIndex = -1
  let wall: -1 | 0 | 1 = 0
  let ceiling = false

  function configure(next: PhysicsMods) {
    mods = next
    const m = next.mass ?? 1
    if (scale !== m) {
      scale = m
      base.setMass(shape.baseMass * scale * 0.8)
      dome.setMass(shape.baseMass * scale * 0.2)
      body.recomputeMassPropertiesFromColliders()
    }
    const g = next.gravity ?? 1
    if (g !== gravity) body.setGravityScale(gravity = g, true)
    const bounce = next.restitution ?? shape.defaultRestitution
    if (restitution !== bounce) {
      base.setRestitution(restitution = bounce)
      dome.setRestitution(restitution)
    }
    const friction = next.scoreIce ? materials.ice.friction : next.grip ?? materials.ice.friction
    if (grip !== friction) {
      grip = friction
      for (const collider of ice) {
        if (!grooved.has(collider)) collider.setFriction(grip)
      }
    }
    if ((next.frost ?? 1) !== frost) {
      frost = next.frost ?? 1
      for (const collider of concrete) {
        collider.setFriction(frost * materials.concrete.friction)
        collider.setFrictionCombineRule(frost < 1 ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Average)
      }
    }
  }

  function readBody() {
    body.translation(pos)
    body.linvel(vel)
    body.rotation(rot)
    body.angvel(spin)
    state.x = pos.x
    state.y = pos.y - halfHeight
    state.z = pos.z
    state.vx = vel.x
    state.vy = vel.y
    state.rot = Math.atan2(2 * rot.w * rot.z, 1 - 2 * rot.z * rot.z)
    state.spin = spin.z
  }

  function leave() {
    stationaryTicks = grace = 0
    state.canLaunch = state.grounded = state.settled = state.safe = false
    state.platformIndex = -1
    state.surface = 'air'
  }

  function reset(x: number, y: number) {
    pos.x = x
    pos.y = y + halfHeight
    pos.z = 0
    body.setTranslation(pos, true)
    body.setRotation(upright, true)
    body.setLinvel(zero, true)
    body.setAngvel(zero, true)
    world.propagateModifiedBodyPositionsToColliders()
    configure(defaults)
    leave()
    state.impact = state.wall = 0
    state.ceiling = false
    lastPad = -1
    lastHitAt = -Infinity
    readBody()
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i]!
      if (hidden.has(i) || Math.abs(p.x - x) > p.w / 2 || Math.abs(y - p.y) > 0.001 || p.slope !== 0) continue
      state.platformIndex = i
      state.grounded = state.canLaunch = true
      state.surface = p.surface
      if (p.y === 0) {
        stationaryTicks = safeTicks
        state.safe = state.settled = true
      }
      break
    }
  }

  function kick(x: number, y: number, twist = 0) {
    if (!Number.isFinite(x + y + twist)) return
    body.linvel(vel)
    vel.x += x
    vel.y += y
    body.setLinvel(vel, true)
    if (twist !== 0) {
      body.angvel(spin)
      spin.z += twist
      body.setAngvel(spin, true)
    }
    if (y > shape.groundedVelocityThreshold) leave()
    readBody()
  }

  function launch(angle: number, charge: number, next: PhysicsMods = defaults): boolean {
    if ((!state.canLaunch && !next.ceiling) || !Number.isFinite(angle + charge)) return false
    configure(next)
    const theta = Math.max(-maxAim, Math.min(maxAim, angle))
    const speed = launchSpeed(charge) * (next.speed ?? 1)
    vel.x = Math.sin(theta) * speed * (next.horizontal ?? 1)
    vel.y = Math.cos(theta) * speed * (next.vertical ?? 1) * (next.ceiling ? -1 : 1)
    vel.z = 0
    body.setLinvel(vel, true)
    spin.z = next.launchSpin ?? -Math.sin(theta) * 0.6
    body.setAngvel(spin, true)
    leave()
    readBody()
    return true
  }

  const normal = {...zero}
  function inspectContact(manifold: RAPIER.TempContactManifold, flipped: boolean) {
    if (manifold.numSolverContacts() === 0) return
    if (contactIndex >= 0) otherContact = contactIndex
    manifold.normal(normal)
    const dir = flipped ? 1 : -1
    const ny = dir * normal.y
    const nx = dir * normal.x
    if (ny > 0.7 && contactIndex >= 0) support = contactIndex
    if (ny < -0.7) ceiling = true
    if (Math.abs(nx) >= 0.7) wall = nx < 0 ? 1 : -1
    impact = Math.max(impact, -momentumX * nx - momentumY * ny)
  }
  function inspectPair(other: RAPIER.Collider) {
    contactIndex = platformIds.get(other.handle) ?? -1
    world.contactPair(activePart, other, inspectContact)
  }
  function groundProbe() {
    probe.y = state.y + 0.085
    for (let i = 0; i < offsets.length; i++) {
      probe.x = pos.x + offsets[i]!
      const hit = world.castShape(probe, upright, down, foot, 0, 0.14, true,
        RAPIER.QueryFilterFlags.ONLY_FIXED)
      if (hit && hit.normal1.y > 0.7) {
        const id = platformIds.get(hit.collider.handle)
        if (id !== undefined && !hidden.has(id)) return id
      }
    }
    return -1
  }
  function breakSlab(i: number) {
    breaking.delete(i)
    hidden.add(i)
    slabs[i]!.setEnabled(false)
    const seconds = platforms[i]!.surface === 'glass' ? glass.respawnSec : crumble.respawnSec
    respawn.set(i, tick + Math.round(seconds / dt))
  }
  function refreshSlabs() {
    if (breaking.size) {
      for (const [i, delay] of breaking) {
        const rate = platforms[i]!.surface === 'crumble' ? mods.crumble ?? 1 : 1 / (mods.resonance ?? 1)
        const remaining = delay - dt * rate
        if (remaining <= 1e-6) breakSlab(i)
        else breaking.set(i, remaining)
      }
    }
    if (respawn.size) {
      for (const [i, time] of respawn) {
        if (tick < time) continue
        const p = platforms[i]!
        if (Math.abs(state.x - p.x) < p.w / 2 + shape.baseRadius && Math.abs(state.y - p.y) < p.h + 1.3) continue
        slabs[i]!.setEnabled(true)
        hidden.delete(i)
        respawn.delete(i)
      }
    }
  }
  function applySurface(i: number) {
    const p = platforms[i]!
    if (p.surface === 'ice' && mods.scoreIce && !grooved.has(slabs[i]!)) {
      grooved.add(slabs[i]!)
      slabs[i]!.setFriction(mods.grip ?? materials.concrete.friction)
    }
    if (p.surface === 'glass') {
      if (impact > glass.shatterImpactSpeed * (mods.glass ?? 1)) {
        breakSlab(i)
        vel.y = Math.min(vel.y, momentumY * 0.65)
        body.setLinvel(vel, true)
        state.vy = vel.y
        return false
      }
      if (!breaking.has(i)) breaking.set(i, glass.shatterDelaySec)
    } else if (p.surface === 'crumble') {
      if (!breaking.has(i)) breaking.set(i, crumble.collapseDelaySec)
    } else if (p.surface === 'bounce_pad') {
      if (lastPad !== i) {
        lastPad = i
        vel.y = Math.max(materials.bounce_pad.minUpwardVelocity, Math.min(controls.maxLaunchSpeed * 1.5, -momentumY * materials.bounce_pad.restitution))
        body.setLinvel(vel, true)
        state.vy = vel.y
      }
      return false
    }
    return true
  }

  function autoRight() {
    const strength = mods.gyro || controls.selfRightingTorqueStrength
    const slope = state.platformIndex < 0 ? 0 : platforms[state.platformIndex]!.slope * rad
    const error = Math.atan2(Math.sin(slope - state.rot), Math.cos(slope - state.rot))
    if (Math.abs(error) + Math.abs(state.spin) < 0.0001) return
    const gain = state.grounded ? 4 : 1
    const decay = state.grounded ? 1.5 : 0.85
    spin.z += (error * strength * gain - spin.z * Math.sqrt(strength * gain) * decay) * dt
    body.setAngvel(spin, true)
  }
  function magneticCatch() {
    const radius = mods.magnet
    if (!radius || state.vy > 0 || state.grounded) return
    for (const i of steel) {
      const p = platforms[i]!
      const dx = state.x - p.x
      const offset = Math.abs(dx) - p.w * 0.5
      const footY = p.y + Math.tan(p.slope * rad) * dx
      const gap = state.y - footY
      if (offset > radius || gap < -radius || gap > radius || Math.hypot(Math.max(offset, 0), gap) > radius) continue
      const target = p.w / 2 - Math.min(shape.baseRadius, p.w / 2)
      const inset = Math.max(-target, Math.min(target, dx))
      pos.x = p.x + inset
      pos.y = p.y + Math.tan(p.slope * rad) * inset + halfHeight
      body.setTranslation(pos, true)
      body.setRotation(upright, true)
      body.setLinvel(zero, true)
      body.setAngvel(zero, true)
      readBody()
      return
    }
  }

  function frictionFor(i: number) {
    const p = platforms[i]!
    if (mods.slip && Math.abs(p.slope) >= shape.safeLedgeMaxSlopeDeg) return 0
    if (p.surface === 'ice') return grooved.has(slabs[i]!) ? materials.concrete.friction : grip
    if (p.surface === 'concrete') return materials.concrete.friction * frost
    return materials[p.surface as keyof typeof materials].friction
  }

  function absorbTangent(i: number) {
    const friction = frictionFor(i)
    const incoming = Math.abs(vel.x)
    const budget = friction * (Math.max(0, -momentumY) * 0.67 - simulation.gravityY * dt)
    const next = Math.sign(vel.x) * Math.max(incoming - budget, 0)
    if (next === vel.x) return
    vel.x = next
    if (Math.abs(vel.x) < 0.01) vel.x = 0
    body.setLinvel(vel, true)
    state.vx = vel.x
  }

  function step(next?: PhysicsMods) {
    const recycled = previous
    previous = state
    state = Object.assign(recycled, previous)
    tick++
    if (next) configure(next)
    refreshSlabs()
    magneticCatch()
    autoRight()
    momentumX = state.vx
    momentumY = state.vy
    world.step()
    readBody()
    support = -1
    otherContact = -1
    wall = 0
    ceiling = false
    impact = 0
    activePart = base
    world.contactPairsWith(activePart, inspectPair)
    activePart = dome
    world.contactPairsWith(activePart, inspectPair)
    if (support < 0 && Math.abs(vel.y) < shape.groundedVelocityThreshold) support = groundProbe()
    if (support < 0) lastPad = -1
    state.wall = wall
    state.ceiling = ceiling
    const striking = impact > 1.0
    const fresh = otherContact !== lastHitIndex || tick - lastHitAt > graceTicks
    state.impact = striking && fresh ? impact : 0
    if (striking) {
      lastHitAt = tick
      lastHitIndex = otherContact
    }
    const p = platforms[support]
    const viable = p && !hidden.has(support) && applySurface(support)
    const slope = viable ? Math.abs(p!.slope) : Infinity
    const maxSlope = mods.maxSlope || shape.maxStandableSlopeDeg
    if (viable && slope <= maxSlope && momentumY <= shape.groundedVelocityThreshold) absorbTangent(support)
    const angle = p ? p.slope * rad : 0
    const approach = Math.abs(vel.y * Math.cos(angle) - vel.x * Math.sin(angle))
    const grounded = !!viable && approach < shape.groundedVelocityThreshold && slope <= maxSlope
    const magnet = mods.magnet && p?.surface === 'steel'
    if (grounded && (magnet || maxSlope > shape.maxStandableSlopeDeg)) {
      body.setLinvel(zero, true)
      state.vx = state.vy = 0
    }
    if (!grounded || state.platformIndex !== support ||
        Math.hypot(state.vx, state.vy) >= shape.groundedVelocityThreshold) stationaryTicks = 0
    else stationaryTicks++
    if (grounded) grace = slope < shape.safeLedgeMaxSlopeDeg ? graceTicks + 1 : 0
    else if (grace > 0) grace--
    state.platformIndex = grounded ? support : -1
    state.surface = p?.surface ?? platforms[otherContact]?.surface ?? (wall ? 'concrete' : 'air')
    state.grounded = grounded
    state.canLaunch = grounded || grace > 0
    state.settled = stationaryTicks >= settleTicks
    state.safe = stationaryTicks >= safeTicks && slope < shape.safeLedgeMaxSlopeDeg
    if (grounded && slope === 0 && Math.abs(state.y - p!.y) < 0.012) state.y = p!.y
  }
  function dispose() {
    if (!dead) world.free()
    dead = true
  }
  reset(0, 0)
  return { step, player: () => state, launch, kick, reset, dispose, hidden, breaking }
}

export type Physics = Awaited<ReturnType<typeof createPhysics>>
