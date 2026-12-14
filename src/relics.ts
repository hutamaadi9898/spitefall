import spec from './data/relic-catalog.json'
import constants from './data/physics-constants.json'

export type Relic = (typeof spec.relics)[number]
export type Synergy = (typeof spec.synergies)[number]
export const slots = spec.slots
export const catalog = spec.relics
export const combinations = spec.synergies
const tuning = spec.tuning
const rules = constants.spiteEconomy
const launch = constants.launchControls
const index = new Map(catalog.map(r => [r.id,r]))
const params:Record<string,Record<string,number>> = Object.fromEntries(catalog.map(r => [r.id,
  Object.fromEntries(Object.entries(r.modifiers).filter((entry):entry is [string,number] => typeof entry[1] === 'number'))
]))
const find = (id:string) => index.get(id)!
const odds = (tier:number) => tuning.tierWeights[tier - 1] ?? 0
export type Pose = {
  x:number; y:number; vx:number; vy:number; rot:number; grounded:boolean; safe:boolean
  surface:string; impact:number; wall?:number; ceiling?:boolean; platform?:string
}
type Ledge = {x:number; y:number; w:number; h:number; surface:string}
type Point = {x:number; y:number; glass?:boolean}
export type Effect = {
  dx:number; dy:number; spin:number; earned:number; drop:number
  warp?:Point; label?:string
}
export function validateRelics() {
  if(index.size !== catalog.length || catalog.length !== 24 || slots.length !== 4) return false
  if(catalog.some(r => !slots.includes(r.slot) || !Number.isInteger(r.cost) || r.cost <= 0 ||
    !odds(r.tier) || !r.up || !r.down || Object.values(r.modifiers).some(v => typeof v === 'number' && !Number.isFinite(v)))) return false
  return combinations.length === 8 && combinations.every(s => s.requires.length === 2 && new Set(s.requires).size === 2 && s.requires.every(id => index.has(id)))
}
if (!validateRelics()) throw new Error('Invalid relic definitions')

export function bankDrop(peak:number, landing:number, bands:number[], impact=0, hits=0, multiplier=1) {
  const low = Math.max(0,landing)
  if (!Number.isFinite(peak) || !Number.isFinite(low) || peak-low < rules.minDropMetersForSpite) return 0
  let payout = 0
  const height = rules.bandHeightMeters
  for(let b = Math.floor(low/height); b*height < peak; b++) {
    const k = bands[b] ?? 0
    const end = Math.min((b+1)*height,peak)
    let segment = Math.max(b*height,low)
    while (segment<end) {
      const biome = Math.min(3,Math.floor(segment/tuning.biomeMeters))
      const next = biome===3 ? end : Math.min(end,(biome+1)*tuning.biomeMeters)
      payout += (next-segment)*rules.baseSpitePerMeter*(1+rules.biomeDepthStep*biome)/(1+rules.bandDecayFactor*k)
      segment=next
    }
    bands[b] = k+1
  }
  const style = (impact >= rules.highImpactSpeedThreshold ? rules.highImpactBonus : 0) +
    Math.min(rules.maxRicochetBonus,Math.max(0,hits)*rules.ricochetBonusPerHit)
  return Math.floor(payout*(1+style)*multiplier + 1e-9)
}

function hash(seed:string) {
  let value=2166136261
  for (const ch of seed) value=Math.imul(value ^ ch.charCodeAt(0),16777619)
  return value >>> 0
}
function cleanEffect(label?:string):Effect {
  return {dx:0,dy:0,spin:0,earned:0,drop:0,label}
}
export class RunEconomy {
  spite = 0
  purchases = 0
  peak = 0
  worst = 0
  lastEarned = 0
  lastDrop = 0
  total = 0
  drop = 0
  equipped:Relic[] = []
  synergies:Synergy[] = []
  offers:Relic[] = []
  private held = new Set<string>()
  private linked = new Set<string>()
  private mounts = new Map<string,string>()
  private paid = new Map<string,number>()
  private bands:number[] = []
  private randomState:number
  private rerolls = 0
  private milestone = 0
  private watermark = 0
  private lastSafe:Point = {x:0,y:0}
  private stable = 0
  private settled = true
  private hits = 0
  private maxImpact = 0
  private wall = 0
  private wallHits = 0
  private bounce = 0
  private strikeDelay = 0
  private airborneUse = new Map<string,number>()
  private timers = new Map<string,number>()
  private activeCursor = 0
  private tether:Point|null = null
  private tetherTime = 0
  private balloonReady = true
  private balloonLift = false
  private brakeReady = true
  private gliding = false
  private thermalTime = 0
  private slowTime = 0
  private spike = 0
  private hot = false
  private jetTime = 0
  private wait = 0
  private overcharged = false
  private recentLaunch = false
  private clock = 0
  private tiltTime = 0
  private tiltSign = 0
  private ceilingTime = 0
  private ceilingLock = false
  private touchedCeiling = false
  private overhold = 0
  private ledges:readonly Ledge[]
  constructor(readonly seed:string, ledges:readonly Ledge[] = []) {
    this.randomState = hash('altar:'+seed)
    this.ledges = ledges
    this.deal()
  }
  private random() {
    this.randomState = (this.randomState+0x6D2B79F5) >>> 0
    let n = this.randomState
    n = Math.imul(n ^ (n>>>15),n|1)
    n ^= n + Math.imul(n ^ (n>>>7),n|61)
    return ((n ^ (n>>>14))>>>0)/4294967296
  }
  private deal() {
    const pool = catalog.filter(r => !this.has(r.id))
    const drawn:Relic[] = []
    while (drawn.length < 3 && pool.length) {
      const usable = pool.filter(r=>this.mountFor(r)!==undefined)
      const maximum = this.equipped.length===0 ? tuning.openingCeilings[drawn.length] : undefined
      const available = usable.filter(r=>maximum===undefined || r.cost<=maximum)
      const options = available.length ? available : usable.length ? usable : pool
      const affordable = drawn.length===0 ? options.filter(r=>this.price(r)<=this.spite) : []
      const candidates = affordable.length ? affordable : options
      const fresh = drawn.length > 1 ? candidates : candidates.filter(r=>drawn.every(d=>d.slot!==r.slot))
      const choices = fresh.length ? fresh : candidates
      let n = this.random()*choices.reduce((sum,r)=>sum+odds(r.tier),0)
      const card = choices.find(r => (n -= odds(r.tier)) < 0) ?? choices[0]!
      drawn.push(card)
      pool.splice(pool.indexOf(card),1)
    }
    this.offers = drawn
  }
  has(id:string) { return this.held.has(id) }
  private combo(id:string) { return this.linked.has(id) }
  getSlot(id:string) { return this.mounts.get(id) }
  previewSynergy(id:string) {
    return combinations.find(s => s.requires.includes(id) && s.requires.every(key => key === id || this.has(key)))
  }
  private mountFor(r:Relic) {
    if (this.has(r.id) || this.equipped.length >= slots.length) return undefined
    const used = new Set(this.mounts.values())
    if (!used.has(r.slot)) return r.slot
    const pair = this.previewSynergy(r.id)
    if (!pair || !pair.requires.every(id => find(id).slot === r.slot)) return undefined
    return slots.find(slot=>!used.has(slot))
  }
  private refresh() {
    this.held = new Set(this.equipped.map(r=>r.id))
    this.synergies = combinations.filter(s=>s.requires.every(id=>this.has(id)))
    this.linked = new Set(this.synergies.map(s=>s.id))
    for (const r of this.equipped) {
      if (![...this.mounts.values()].includes(r.slot)) this.mounts.set(r.id,r.slot)
    }
  }
  get rerollCost() {
    return rules.altarBaseRerollCost+this.rerolls*rules.altarRerollIncrement
  }
  price(r:Relic) { return Math.ceil(r.cost*(this.has('greed_magnet') ? params.greed_magnet!.altarCostMultiplier! : 1)) }
  refund(id:string) { return (this.paid.get(id) ?? 0)*rules.jettisonRefundRatio }
  canBuy(id:string) {
    const r=this.offers.find(option=>option.id===id)
    return !!r && this.price(r)<=this.spite && !!this.mountFor(r)
  }
  buy(id:string) {
    if (!this.canBuy(id)) return false
    const r=find(id)
    const cost=this.price(r)
    this.spite-=cost
    this.purchases++
    this.paid.set(id,cost)
    this.mounts.set(id,this.mountFor(r)!)
    this.equipped.push(r)
    this.refresh()
    this.deal()
    return true
  }
  reroll() {
    if (this.rerollCost > this.spite || this.equipped.length>=slots.length) return false
    this.spite -= this.rerollCost
    this.rerolls++
    this.deal()
    return true
  }
  jettison(id:string) {
    if (!this.has(id)) return false
    this.spite += this.refund(id)
    this.paid.delete(id)
    this.mounts.delete(id)
    this.timers.delete(id)
    this.airborneUse.delete(id)
    this.equipped = this.equipped.filter(r=>r.id!==id)
    this.refresh()
    if (id==='cursed_crown') this.tiltTime=0
    if (id==='anchor_piton') this.tether=null
    if (id==='glass_wings') { this.gliding=false; this.thermalTime=0 }
    if (id==='chrono_pendulum') { this.slowTime=0; this.spike=0 }
    if (id==='nitro_vent') { this.jetTime=0; this.hot=false; this.wait=0 }
    if (id==='suction_plunger') this.ceilingLock=false
    if (id==='balloon_tether') this.balloonLift=false
    this.deal()
    return true
  }
  charges(id:string) {
    if(!this.has(id) || !find(id).active || this.cooldown(id)>0) return 0
    return Math.max(0,1 + (this.has('cursed_crown') ? params.cursed_crown!.bonusActiveCharges! : 0) - (this.airborneUse.get(id) ?? 0))
  }
  cooldown(id:string) { return this.timers.get(id) ?? 0 }
  get timeScale() { return this.slowTime > 0 ? params.chrono_pendulum!.timeScale! : 1 }
  get canBrake() { return this.combo('spite_engine') && this.spite >= tuning.brakeThreshold && this.brakeReady }
  get isGliding() { return this.gliding }
  get anchor() { return this.tether }
  get canCeilingLaunch() { return this.ceilingLock }
  mods(surface='',charge=1) {
    const feather = this.has('feather_core')
    const anvil = this.has('anvil_pendulum')
    const spring = this.has('spring_overclock')
    const gyro = this.has('gyro_flywheel')
    const magnet = this.has('magnetic_rim')
    const cleats = this.has('ice_cleats')
    const helium = this.has('helium_bell')
    const saw = this.has('sawblade_skirt')
    const power = this.has('spite_capacitor') ? Math.min(params.spite_capacitor!.maxBonus!,Math.floor(this.spite / params.spite_capacitor!.spiteStep!)*params.spite_capacitor!.bonusPerStep!) : 0
    const steel = surface==='steel'
    const wobble = spring && charge > params.spring_overclock!.wobbleThreshold!
    const intensity = Math.min(1,Math.max(0,charge))
    const tilt = this.tiltTime>0 ? this.tiltSign*params.cursed_crown!.fallCameraTiltDeg!*Math.PI/180 : 0
    const pogo = this.combo('pogo_menace')
    const bouncing = this.has('slime_cushion') && this.bounce<(pogo ? tuning.pogoCap+1 : params.slime_cushion!.minBounceCount!)
    const spider = this.combo('spider_bell') && this.ceilingLock && !!this.tether
    return {
      speed:(1+power)*(spring?params.spring_overclock!.launchSpeedMultiplier!:1)*(cleats&&steel ? params.ice_cleats!.steelLaunchMultiplier!:1),
      mass:magnet ? params.magnetic_rim!.massMultiplier! : 1,
      gravity:(feather ? params.feather_core!.gravityScaleMultiplier! : 1)*
        (this.has('obsidian_shell') && this.spite<params.obsidian_shell!.voidCatchSpiteCost! ? params.obsidian_shell!.bankruptGravityMultiplier!:1)*
        (this.spike>0 ? params.chrono_pendulum!.postGravitySpike!:1),
      restitution:bouncing ? params.slime_cushion!.restitutionOverride!*Math.sqrt(1+(pogo ? this.bounce*tuning.chargeBonus:0)) : undefined,
      launchSpin:gyro?0:undefined,
      vertical:(anvil ? params.anvil_pendulum!.verticalImpulseMultiplier!:1)*(helium ? 1+(params.helium_bell!.verticalBiasMultiplier!-1)*intensity:1),
      horizontal:(helium ? 1-(1-params.helium_bell!.horizontalBiasMultiplier!)*intensity:1)*(spider?tuning.spiderBoost:1),
      chargeTime:(spring ? params.spring_overclock!.fullChargeSecondsOverride! : launch.fullChargeSeconds)+(gyro?params.gyro_flywheel!.chargeDurationDelta!:0),
      minCharge:helium ? params.helium_bell!.minChargeOverride!:launch.minChargeRatio,
      hideTrajectory:wobble,
      wobble:wobble ? tuning.overdriveWobble*Math.sin(this.clock*tuning.overdriveHz):0,
      freeCharge:this.combo('industrial_magneto') && steel,
      wind:anvil ? 0 : (feather ? params.feather_core!.windForceMultiplier!:1)*(this.balloonLift?params.balloon_tether!.balloonWindMultiplier!:1),
      grip:cleats || saw ? params.ice_cleats!.iceFrictionOverride! : undefined,
      gyro:gyro ? params.gyro_flywheel!.uprightStiffness!:undefined,
      maxSlope:anvil ? params.anvil_pendulum!.maxStandableSlopeDeg!:undefined,
      magnet:magnet ? params.magnetic_rim!.steelSnapRadius!:undefined,
      glass:magnet ? params.magnetic_rim!.glassBreakSpeedMultiplier!:this.has('battering_ram') ? 0.1:1,
      crumble:(anvil?params.anvil_pendulum!.crumbleRateMultiplier!:1)*(this.has('greed_magnet')?params.greed_magnet!.crumbleRateMultiplier!:1)*(saw ? 0.8/params.sawblade_skirt!.crumbleInstantSeconds!:1),
      knockback:this.has('battering_ram') ? params.battering_ram!.pendulumKnockbackMultiplier!:feather ? params.feather_core!.knockbackMultiplier!:1,
      tilt,timeScale:this.timeScale,slip:this.has('rubber_hull'),scoreIce:saw,ceiling:this.ceilingLock
    }
  }
  launched(charge:number,overcharged=false) {
    this.recentLaunch=charge>0
    this.overcharged=overcharged
    this.bounce=0
    this.hot=false
    this.wait=0
    this.tether=null
    this.ceilingLock=false
    this.settled=false
    this.stable=0
  }
  private nearest(p:Pose,range:number,angle?:number):Point|null {
    let result=null
    let score=Infinity
    for (const ledge of this.ledges) {
      if (angle===undefined && ledge.surface!=='concrete' && ledge.surface!=='rock') continue
      const x=Math.max(ledge.x-ledge.w/2,Math.min(p.x,ledge.x+ledge.w/2))
      const y=Math.max(ledge.y-ledge.h,Math.min(p.y,ledge.y))
      const dx=x-p.x,dy=y-p.y
      const d=Math.hypot(dx,dy)
      if (d>range || d<0.05) continue
      const alignment=angle===undefined ? 1:(dx*Math.sin(angle)+dy*Math.cos(angle))/d
      const weight=d*(2-alignment)
      if (alignment<=0 || weight>=score) continue
      result={x,y,glass:ledge.surface==='glass'}
      score=weight
    }
    return result
  }
  trigger(angle:number,p:Pose,recoilAngle=angle):Effect|null {
    if(p.grounded && !this.ceilingLock) return null
    if (this.tether) {
      this.tether=null
      return cleanEffect('Tether released')
    }
    if (this.gliding) {
      this.gliding=false
      this.thermalTime=0
      return cleanEffect('Wings folded')
    }
    const boost=this.has('cursed_crown') ? params.cursed_crown!.activePowerMultiplier!:1
    const candidates=this.equipped.filter(r=>r.active)
    for(let i=0;i<candidates.length;i++) {
      const cursor=(this.activeCursor+i)%candidates.length
      const r=candidates[cursor]!
      if(!this.charges(r.id)) continue
      const v=params[r.id]!
      const e=cleanEffect(r.name)
      if(r.id==='recoil_blunderbuss') {
        const combo=this.combo('orbital_artillery')
        const speed=v.activeImpulse!*boost*(combo?tuning.orbitalBoost:1)
        e.dx=-Math.sin(recoilAngle)*speed
        e.dy=-Math.cos(recoilAngle)*speed
        e.spin=combo && Math.cos(recoilAngle)<-Math.cos(tuning.recoilSteadyAngle)?0:(e.dx<0?-1:1)*v.activeTorqueSpin!
      } else if(r.id==='anchor_piton') {
        const point=this.nearest(p,v.tetherRange!)
        if(!point) continue
        this.tether=point
        this.tetherTime=tuning.tetherTimeout
      } else if(r.id==='hookshot_spool') {
        const point=this.nearest(p,v.reelDistance!,angle)
        if(!point || point.glass) continue
        const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy)
        const speed=Math.min(v.hookSpeed!,Math.sqrt(2*Math.abs(constants.simulation.gravityY)*d))*boost
        e.dx=dx/d*speed-p.vx
        e.dy=dy/d*speed-p.vy
        e.spin=dx>0?tuning.hookSwing:-tuning.hookSwing
        if(this.combo('void_acrobat')) this.slowTime=tuning.microSlow
      } else if(r.id==='chrono_pendulum') {
        this.slowTime=v.durationSeconds!
        this.timers.set(r.id,v.cooldownSeconds!)
      } else if(r.id==='nitro_vent') {
        if(this.jetTime>0) continue
        this.jetTime=v.jetDurationSeconds!
        this.hot=true
      } else if(r.id==='glass_wings') {
        if(this.gliding) continue
        this.gliding=true
        this.thermalTime=this.combo('glass_cannon') && this.overcharged && this.recentLaunch ? tuning.thermalDuration:0
      } else continue
      this.activeCursor=(cursor+1)%candidates.length
      this.airborneUse.set(r.id,(this.airborneUse.get(r.id) ?? 0)+1)
      return e
    }
    if(this.canBrake) {
      this.brakeReady=false
      return {...cleanEffect('Spite Engine'),dx:-p.vx*(1-tuning.brakeScale),dy:-p.vy*(1-tuning.brakeScale)}
    }
    return null
  }
  resetFall(y=0) {
    this.watermark=Math.max(0,y)
    this.lastSafe={x:0,y:this.watermark}
    this.drop=0
    this.hits=0
    this.wall=0
    this.wallHits=0
    this.maxImpact=0
    this.stable=0
    this.settled=false
    this.tether=null
    this.balloonLift=false
    this.gliding=false
    this.jetTime=0
    this.wait=0
    this.hot=false
    this.ceilingLock=false
    this.touchedCeiling=false
    this.lastEarned=0
    this.lastDrop=0
  }
  private settle(p:Pose) {
    this.settled=true
    this.lastSafe.x=p.x
    this.lastSafe.y=p.y
    const drop=this.drop
    const peak=this.watermark
    this.watermark=Math.max(0,p.y)
    this.drop=0
    this.tether=null
    this.balloonLift=false
    this.gliding=false
    this.airborneUse.clear()
    this.brakeReady=true
    this.activeCursor=0
    this.wallHits=0
    this.bounce=0
    this.jetTime=0
    this.wait=0
    this.overcharged=false
    this.recentLaunch=false
    const impact=this.maxImpact,hits=this.hits
    this.maxImpact=0
    this.hits=0
    this.worst=Math.max(this.worst,drop)
    if(drop<rules.minDropMetersForSpite) return null
    if(this.has('spite_capacitor') && drop>params.spite_capacitor!.fallDischargeThresholdMeters!) {
      this.spite -= Math.ceil(this.spite*params.spite_capacitor!.fallSpiteBurnRatio!)
      this.spite = Math.max(0,this.spite)
    }
    const earned=bankDrop(peak,p.y,this.bands,impact,hits,this.has('greed_magnet')?params.greed_magnet!.spiteGainMultiplier!:1)
    this.spite+=earned
    this.total+=earned
    this.lastEarned=earned
    this.lastDrop=drop
    return {...cleanEffect(),drop,earned}
  }
  tick(p:Pose,dt=constants.simulation.fixedDt,charge=0):Effect|null {
    if(!Number.isFinite(p.y) || !Number.isFinite(dt) || dt <= 0) return null
    const y=Math.max(0,p.y)
    this.clock+=dt
    this.peak=Math.max(this.peak,y)
    this.watermark=Math.max(this.watermark,y)
    this.drop=Math.max(0,this.watermark-y)
    const milestone=Math.floor(this.peak/tuning.stepMeters)
    if(milestone>this.milestone) { this.milestone=milestone; this.rerolls=0 }
    this.tiltTime=Math.max(0,this.tiltTime-dt)
    this.spike=Math.max(0,this.spike-dt)
    this.strikeDelay=Math.max(0,this.strikeDelay-dt)
    if(this.slowTime>0) {
      this.slowTime=Math.max(0,this.slowTime-dt/this.timeScale)
      if(!this.slowTime && this.has('chrono_pendulum')) this.spike=tuning.timeSpike
    }
    if(this.timers.size) {
      for(const [id,left] of this.timers) {
        if(left<=dt+1e-9) this.timers.delete(id)
        else this.timers.set(id,left-dt)
      }
    }
    if(this.has('tesla_coil') && p.surface==='steel' && charge>0) {
      this.airborneUse.clear()
      this.timers.clear()
    }
    if(p.safe) this.balloonReady=true
    if(p.impact>0) {
      this.maxImpact=Math.max(this.maxImpact,p.impact)
      if(this.has('glass_wings') && !this.cooldown('glass_wings') && p.impact>(this.combo('glass_cannon') ? tuning.thermalShatter:params.glass_wings!.shatterImpactSpeed!)) {
        this.gliding=false
        this.thermalTime=0
        this.spite=Math.max(0,this.spite-params.glass_wings!.shatterSpiteLoss!)
        this.timers.set('glass_wings',params.glass_wings!.shatterCooldownSeconds!)
      }
      if(!p.grounded && !this.strikeDelay && p.vy>0 && this.drop>0) {
        this.hits++
        this.strikeDelay=tuning.strikeCooldown
        this.bounce=Math.min(tuning.pogoCap+1,this.bounce+1)
      }
    }
    if(p.grounded && Math.hypot(p.vx,p.vy)<constants.playerBody.groundedVelocityThreshold) {
      this.stable+=dt
      if (!this.settled && this.stable+1e-9 >= constants.playerBody.groundedSettleSeconds) return this.settle(p)
      if(this.hot && this.settled) {
        this.wait+=dt
        if(this.wait>=params.nitro_vent!.overheatForceHopSeconds!) {
          this.hot=false
          return {...cleanEffect('Overheat'),dy:tuning.jetHop}
        }
      }
      if(this.has('tesla_coil') && charge>=1) {
        this.overhold+=dt
        if(this.overhold>params.tesla_coil!.overholdZapSeconds!) {
          this.overhold=0
          return {...cleanEffect('Tesla Coil'),dx:params.tesla_coil!.zapLateralImpulse!*(this.random()<0.5?-1:1)}
        }
      } else this.overhold=0
      return null
    }
    this.stable=0
    this.settled=false
    this.overhold=0
    if(this.has('obsidian_shell') && this.drop>params.obsidian_shell!.voidCatchDropMeters! && this.spite>=params.obsidian_shell!.voidCatchSpiteCost!) {
      this.spite-=params.obsidian_shell!.voidCatchSpiteCost!
      const warp={...this.lastSafe}
      this.resetFall(warp.y)
      this.lastSafe=warp
      return {...cleanEffect('Void Catch'),warp}
    }
    if(this.has('balloon_tether') && this.balloonReady && this.drop>=params.balloon_tether!.autoTriggerDropMeters! && p.vy<0) {
      this.balloonReady=false
      this.balloonLift=true
      return {...cleanEffect('Balloon Tether'),dy:Math.sqrt(2*Math.abs(constants.simulation.gravityY)*params.balloon_tether!.liftMeters!)-p.vy}
    }
    if(this.has('cursed_crown') && this.drop>tuning.tiltDrop && this.tiltTime===0 && !p.grounded) {
      this.tiltTime=params.cursed_crown!.fallCameraTiltSeconds!
      this.tiltSign=this.random()<0.5?-1:1
    }
    if(this.has('suction_plunger') && p.ceiling && !this.touchedCeiling) {
      this.ceilingLock=true
      this.ceilingTime=params.suction_plunger!.ceilingStickSeconds!
      this.touchedCeiling=true
    }
    if(!p.ceiling) this.touchedCeiling=false
    if(this.ceilingLock) {
      this.ceilingTime-=dt
      if(this.ceilingTime<=0) this.ceilingLock=false
      return {...cleanEffect(),dx:-p.vx,dy:-p.vy+(this.ceilingLock?Math.abs(constants.simulation.gravityY)*dt:params.suction_plunger!.releasePopSpeed!)}
    }
    const wall=p.wall ?? 0
    if(wall && !this.wall) {
      this.wall=wall
      this.wallHits++
      if(this.drop>0 && !this.strikeDelay) {this.hits++; this.strikeDelay=tuning.strikeCooldown}
      if(this.combo('pinball_wizard') && this.wallHits%2===0) this.airborneUse.clear()
      const dx=this.has('battering_ram') && p.surface==='concrete' ? -wall*Math.abs(p.vx)*(params.battering_ram!.wallReboundMultiplier!-1):0
      const dy=this.has('rubber_hull') && !this.has('gyro_flywheel') ? params.rubber_hull!.wallKickBoostY!:0
      if(dx || dy) return {...cleanEffect('Ricochet'),dx,dy}
    }
    this.wall=wall
    if(this.tether) {
      this.tetherTime-=dt
      if(this.tetherTime<=0) {
        this.tether=null
        return cleanEffect('Tether released')
      }
      const x=this.tether.x-p.x,y=this.tether.y-p.y
      const d=Math.hypot(x,y)
      const tension=Math.max(0,d-params.anchor_piton!.tetherRestLength!)*tuning.tetherStiffness
      if(tension>params.anchor_piton!.snapTensionNewtons!) {
        this.tether=null
        return {...cleanEffect('Cable snapped'),dx:(x<0?-1:1)*tuning.tetherFling}
      }
      if(tension>0) return {...cleanEffect(),dx:x/d*tension*dt,dy:y/d*tension*dt}
    }
    if(this.jetTime>0) {
      const pulse=Math.min(this.jetTime,dt)
      this.jetTime=Math.max(0,this.jetTime-dt)
      return {...cleanEffect(),dy:params.nitro_vent!.jetThrustAccel!*pulse*(this.has('cursed_crown')?params.cursed_crown!.activePowerMultiplier!:1)}
    }
    if(this.gliding) {
      const lift=this.thermalTime>0 ? tuning.thermalRise:params.glass_wings!.glideMaxFallSpeed!
      this.thermalTime=Math.max(0,this.thermalTime-dt)
      if(p.vy<lift) return {...cleanEffect(),dy:lift-p.vy}
    }
    return null
  }
}
