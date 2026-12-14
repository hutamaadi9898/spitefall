import { describe, expect, it } from 'vitest'
import { bankDrop, catalog, combinations, RunEconomy, type Pose, validateRelics } from '../src/relics'

const air:Pose = {x:0,y:6,vx:0,vy:-5,rot:0,grounded:false,safe:false,surface:'air',impact:0}
const ground:Pose = {...air,y:0,grounded:true,safe:true,surface:'concrete',vy:0}
const concrete = [{x:0,y:9,w:3,h:.5,surface:'concrete'}]
const find = (id:string) => catalog.find(r=>id===r.id)!
function equip(...ids:string[]) {
  const e=new RunEconomy('2026-12-14',concrete)
  e.spite=2000
  for(const id of ids) {
    e.offers=[find(id)]
    expect(e.buy(id),id).toBe(true)
  }
  return e
}
function land(e:RunEconomy,y=0,impact=0) {
  let event=null
  for(let i=0;i<60;i++) {
    const outcome=e.tick({...ground,y,impact:i===0 ? impact:0})
    if(outcome?.drop) event=outcome
  }
  return event
}

describe('Spite economy',()=>{
  it('requires twelve meters, awards only actual band segments, and floors once',()=>{
    const bands:number[]=[]
    expect(bankDrop(23.99,12,bands)).toBe(0)
    expect(bands.length).toBe(0)
    expect(bankDrop(24,12,bands)).toBe(24)
    expect(bands[1]).toBe(1)
    expect(bands[2]).toBe(1)
    expect(bankDrop(50,0,[])).toBe(100)
    expect(bankDrop(45,0,[],22)).toBe(103)
    expect(bankDrop(50,0,[],22,100)).toBe(145)
    expect(bankDrop(50,0,[],21,6)).toBe(130)
    expect(bankDrop(150,130,[])).toBe(50)
    expect(bankDrop(400,380,[])).toBe(70)
  })
  it('splits depth inside a shared 10m band and harvests that band only once',()=>{
    const bands:number[]=[]
    expect(bankDrop(135,105,bands)).toBe(65)
    expect(bands[12]).toBe(1)
    expect(bankDrop(135,105,bands)).toBe(26)
    expect(bands[12]).toBe(2)
    expect(bankDrop(385,370,bands)).toBe(50)
    expect(bands[37]).toBe(1)
    expect(bankDrop(385,370,bands)).toBe(20)
  })
  it('repeated drops only decay bands that were harvested',()=>{
    const bands:number[]=[]
    const yields=Array.from({length:10},()=>bankDrop(15,0,bands))
    expect(yields.slice(0,5)).toEqual([30,12,7,5,4])
    expect(yields[9]!).toBeLessThan(yields[0]!*0.1)
    expect(bankDrop(40,20,bands)).toBe(40)
    expect(bankDrop(22,10,bands)).toBe(2)
    for(let i=0;i<100;i++) bankDrop(15,0,bands)
    expect(bankDrop(15,0,bands)).toBe(0)
  })
  it('settles for 30 ticks, remembers impact and pays a fall exactly once',()=>{
    const e=new RunEconomy('a')
    e.tick({...air,y:45})
    for(let i=0;i<29;i++) expect(e.tick({...ground,impact:i===0?23:0})).toBeNull()
    expect(e.spite).toBe(0)
    expect(e.tick(ground)).toMatchObject({drop:45,earned:103})
    expect(e.spite).toBe(103)
    expect(e.peak).toBe(45)
    expect(e.worst).toBe(45)
    expect(e.total).toBe(103)
    expect(land(e)).toBeNull()
    expect(e.spite).toBe(103)
    e.tick({...air,y:40})
    e.resetFall()
    expect(land(e)).toBeNull()
    expect(e.spite).toBe(103)
  })
  it('does not aggregate a staircase of sub-threshold slips',()=>{
    const e=new RunEconomy('a')
    for(const altitude of [50,40,30,20,10]) {
      e.tick({...air,y:altitude})
      expect(land(e,altitude-10)).toBeNull()
    }
    expect(e.spite).toBe(0)
  })
  it('does not let chip contact add unbounded style bonuses',()=>{
    const e=new RunEconomy('a')
    e.tick({...air,y:50})
    for(let i=0;i<20;i++) {
      e.tick({...air,y:40,wall:1,impact:2})
      e.tick({...air,y:40,wall:0,impact:0})
    }
    const outcome=land(e)
    expect(outcome!.earned).toBeLessThanOrEqual(130)
  })
})

describe('Seeded draft and slots',()=>{
  it('validates every relic and combination, guarantees an accessible opening pick',()=>{
    expect(validateRelics()).toBe(true)
    const seen=new Set<string>()
    for(let i=0;i<150;i++) {
      const e=new RunEconomy('tower'+i)
      const b=new RunEconomy('tower'+i)
      expect(e.offers).toEqual(b.offers)
      expect(e.offers[0]!.cost).toBeLessThanOrEqual(80)
      expect(new Set(e.offers.map(r=>r.id)).size).toBe(3)
      e.offers.forEach(r=>seen.add(r.id))
      expect(e.reroll()).toBe(false)
      expect(e.buy(e.offers[0]!.id)).toBe(false)
      expect(e.buy('fake')).toBe(false)
      e.spite=b.spite=100
      expect(e.reroll()).toBe(true)
      expect(e.spite).toBe(75)
      expect(e.rerollCost).toBe(40)
      b.reroll()
      expect(b.offers).toEqual(e.offers)
      e.tick({...air,y:51})
      expect(e.rerollCost).toBe(25)
    }
    expect(seen.size).toBe(catalog.length)
  })
  it('offers different affordable routes for a 45m plummet across 1,000 seeds',()=>{
    const seen=new Set<string>()
    for(let i=0;i<1000;i++) {
      const e=new RunEconomy('audit'+i)
      e.spite=bankDrop(45,0,[],24)
      const picks=e.offers.filter(r=>e.canBuy(r.id))
      expect(new Set(picks.map(r=>r.slot)).size).toBeGreaterThanOrEqual(2)
      e.offers.forEach(r=>seen.add(r.id))
      expect(e.reroll()).toBe(true)
      expect(e.offers.some(r=>e.canBuy(r.id))).toBe(true)
    }
    expect(seen.size).toBe(24)
  })
  it('rejects occupied sockets, duplicate copies and unoffered items',()=>{
    const e=equip('anvil_pendulum')
    e.offers=[find('ice_cleats'),find('anvil_pendulum')]
    expect(e.buy('ice_cleats')).toBe(false)
    expect(e.buy('anvil_pendulum')).toBe(false)
    expect(e.buy('magnetic_rim')).toBe(false)
    expect(e.jettison('missing')).toBe(false)
    const full=equip('anvil_pendulum','feather_core','recoil_blunderbuss','magnetic_rim')
    expect(full.offers.every(r=>!full.canBuy(r.id))).toBe(true)
    expect(full.equipped.every(r=>!full.offers.includes(r))).toBe(true)
    expect(new Set(full.equipped.map(r=>full.getSlot(r.id))).size).toBe(4)
  })
  it('refunds half the paid price, even after a change in tax',()=>{
    const e=equip('greed_magnet','recoil_blunderbuss')
    expect(e.refund('greed_magnet')).toBe(55)
    expect(e.refund('recoil_blunderbuss')).toBe(53.5)
    const paid=e.spite
    e.jettison('greed_magnet')
    e.jettison('recoil_blunderbuss')
    expect(e.spite).toBe(paid+108.5)
    expect(e.jettison('recoil_blunderbuss')).toBe(false)
  })
  it.each(combinations)('makes $name reachable, with no duplicate occupied socket',s=>{
    const [a,b]=s.requires as [string,string]
    const e=equip(a,b)
    expect(e.synergies).toEqual([s])
    expect(e.getSlot(a)).not.toBe(e.getSlot(b))
    expect(e.jettison(a)).toBe(true)
    expect(e.synergies).toEqual([])
    expect(e.getSlot(b)).toBe(find(b).slot)
  })
})

describe('Relic effects and tradeoffs',()=>{
  it('recoil is exactly opposite aim and refreshes only after settling',()=>{
    const e=equip('recoil_blunderbuss')
    const angle=1.07
    e.launched(1)
    expect(e.trigger(angle,ground)).toBeNull()
    const blast=e.trigger(angle,air)!
    expect(blast.dx).toBeCloseTo(-Math.sin(angle)*14)
    expect(blast.dy).toBeCloseTo(-Math.cos(angle)*14)
    expect(Math.abs(blast.spin)).toBe(9)
    expect(e.trigger(angle,air)).toBeNull()
    land(e)
    expect(e.charges('recoil_blunderbuss')).toBe(1)
  })
  it('feather, recoil synergy and jettison restore the baseline',()=>{
    const e=equip('feather_core','recoil_blunderbuss')
    expect(e.mods().gravity).toBe(.62)
    expect(e.mods().wind).toBe(2.2)
    const blast=e.trigger(Math.PI,air)!
    expect(blast.dy).toBeCloseTo(19.6)
    expect(blast.spin).toBe(0)
    const before=e.spite
    e.jettison('feather_core')
    expect(e.spite).toBe(before+47.5)
    expect(e.mods().gravity).toBe(1)
    expect(e.mods().wind).toBe(1)
  })
  it('steel and alloy tradeoffs include magnetism, ice cleats, Tesla and anvil',()=>{
    const e=equip('magnetic_rim','ice_cleats','tesla_coil')
    expect(e.mods('steel')).toMatchObject({speed:.8,freeCharge:true,mass:1.45,magnet:.75,glass:.45})
    expect(e.mods('ice')).toMatchObject({speed:1,freeCharge:false,grip:.85})
    expect(Math.abs(e.tick(ground,.81,1)!.dx)).toBe(3)
    expect(equip('anvil_pendulum').mods()).toMatchObject({wind:0,vertical:.82,maxSlope:28,crumble:2})
  })
  it('gyro and pogo improve chained rebounds; pressure raises power but taxes losses',()=>{
    const e=equip('slime_cushion','gyro_flywheel')
    expect(e.mods()).toMatchObject({gyro:35,chargeTime:1.2,restitution:.78})
    e.tick({...air,y:30})
    e.tick({...air,y:15,vy:7,impact:6})
    expect(e.mods().restitution).toBeCloseTo(.78*Math.sqrt(1.12))
    const cap=equip('spite_capacitor')
    cap.spite=100
    expect(cap.mods().speed).toBeCloseTo(1.12)
    cap.tick({...air,y:25})
    land(cap)
    expect(cap.spite).toBe(125)
  })
  it('greed taxes equipment, buffs falls and unlocks a one-use brake with capacitor',()=>{
    const e=equip('greed_magnet','spite_capacitor')
    expect(e.price(find('feather_core'))).toBe(119)
    expect(e.mods().crumble).toBe(1.3)
    e.tick({...air,y:20})
    expect(land(e)!.earned).toBe(58)
    expect(e.trigger(0,air)!.dy).toBe(4)
    expect(e.trigger(0,air)).toBeNull()
  })
  it('overclock and wings require timing and pay shatter penalties',()=>{
    const e=equip('spring_overclock','glass_wings')
    expect(e.mods('air',.84)).toMatchObject({speed:1.28,chargeTime:.65,hideTrajectory:false})
    expect(e.mods('air',.9).hideTrajectory).toBe(true)
    e.launched(1.1,true)
    e.trigger(0,air)
    expect(e.tick(air)!.dy).toBe(9)
    const before=e.spite
    e.tick({...ground,impact:7})
    expect(e.spite).toBe(before-20)
    expect(e.cooldown('glass_wings')).toBe(20)
    expect(e.charges('glass_wings')).toBe(0)
    e.jettison('glass_wings')
    expect(e.cooldown('glass_wings')).toBe(0)
  })
  it('balloon lifts once per safe ledge; obsidian rescues and taxes bankruptcy',()=>{
    const balloon=equip('balloon_tether')
    balloon.tick({...air,y:30})
    expect(balloon.tick({...air,y:12})!.dy).toBeGreaterThan(20)
    expect(balloon.tick({...air,y:11})).toBeNull()
    expect(balloon.mods().wind).toBe(3)
    const e=equip('obsidian_shell')
    e.spite=60
    e.tick({...air,y:50})
    land(e,50)
    e.tick({...air,y:50})
    expect(e.tick({...air,y:14})?.warp).toEqual({x:0,y:50})
    expect(e.spite).toBe(0)
    expect(e.mods().gravity).toBe(2)
    expect(e.total).toBe(0)
  })
  it('crown adds extra uses, recoil power and view tilt',()=>{
    const e=equip('cursed_crown','recoil_blunderbuss')
    expect(e.charges('recoil_blunderbuss')).toBe(2)
    expect(e.trigger(Math.PI,air)!.dy).toBeCloseTo(16.8)
    expect(e.charges('recoil_blunderbuss')).toBe(1)
    e.tick({...air,y:30})
    e.tick({...air,y:14})
    expect(Math.abs(e.mods().tilt)).toBeCloseTo(Math.PI/15)
    e.jettison('cursed_crown')
    expect(e.mods().tilt).toBe(0)
  })
  it('an anchor attaches to a ledge and breaks under enough strain',()=>{
    const e=equip('anchor_piton','suction_plunger')
    expect(e.trigger(0,air)?.label).toBe('Anchor Piton')
    expect(e.tick({...air,y:4})!.dy).toBeGreaterThan(0)
    e.tick({...air,ceiling:true})
    expect(e.mods().ceiling).toBe(true)
    expect(e.mods().horizontal).toBe(1.5)
    e.launched(1)
    expect(e.mods().ceiling).toBe(false)
    const tether=equip('anchor_piton')
    tether.trigger(0,air)
    expect(tether.tick({...air,y:0})!.label).toBe('Cable snapped')
  })
  it('lets the player release glides and tethers, and expires a hanging tether',()=>{
    const e=equip('anchor_piton')
    e.trigger(0,air)
    expect(e.trigger(0,air)?.label).toBe('Tether released')
    expect(e.anchor).toBeNull()
    expect(e.trigger(0,air)).toBeNull()
    const held=equip('anchor_piton')
    held.trigger(0,air)
    expect(held.tick(air,4)?.label).toBe('Tether released')
    expect(held.anchor).toBeNull()
    const glide=equip('glass_wings')
    glide.trigger(0,air)
    expect(glide.isGliding).toBe(true)
    expect(glide.trigger(0,air)?.label).toBe('Wings folded')
    expect(glide.isGliding).toBe(false)
  })
  it('chrono slows, recovers with a gravity spike, and shares a hook combo',()=>{
    const e=equip('chrono_pendulum')
    e.trigger(0,air)
    expect(e.timeScale).toBe(.35)
    e.tick(air,.64)
    expect(e.timeScale).toBe(1)
    expect(e.mods().gravity).toBe(1.35)
    expect(e.cooldown('chrono_pendulum')).toBeGreaterThan(0)
    e.tick(air,1.1)
    expect(e.mods().gravity).toBe(1)
    const hook=equip('hookshot_spool','chrono_pendulum')
    expect(hook.trigger(0,air)!.dy).toBeGreaterThan(0)
    expect(hook.timeScale).toBe(.35)
  })
  it('pinball restores charges on the second wall hit and rewards ricochet',()=>{
    const e=equip('rubber_hull','battering_ram','recoil_blunderbuss')
    e.trigger(0,air)
    expect(e.charges('recoil_blunderbuss')).toBe(0)
    expect(e.mods().knockback).toBe(.2)
    expect(e.mods().slip).toBe(true)
    expect(e.tick({...air,wall:1,vx:5,surface:'concrete'})!.dx).toBeCloseTo(-2)
    e.tick(air)
    expect(e.tick({...air,wall:-1})!.dy).toBe(6)
    expect(e.charges('recoil_blunderbuss')).toBe(1)
  })
  it('helium biases strong jumps upward and saw teeth shred crumble',()=>{
    const e=equip('helium_bell','sawblade_skirt')
    expect(e.mods()).toMatchObject({vertical:1.32,horizontal:.65,grip:.85,scoreIce:true,minCharge:.45,crumble:16})
  })
  it('nitro adds continuous thrust, then kicks after an idle landing',()=>{
    const e=equip('nitro_vent')
    e.launched(.7)
    expect(e.trigger(0,air)!.label).toBe('Nitro Vent')
    expect(e.tick(air,.4)!.dy).toBeCloseTo(13.6)
    expect(e.tick(air,.4)!.dy).toBeCloseTo(13.6)
    expect(e.tick(air,.4)).toBeNull()
    land(e)
    expect(e.tick(ground,2)?.label).toBe('Overheat')
  })
})
