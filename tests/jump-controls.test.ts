import {expect,test} from 'vitest'
import {generateTower,planJump} from '../src/tower'
import {createPhysics} from '../src/physics'
import {aimStep,aimRepeatScale,heldJumpPower,jumpPreset} from '../src/jump-controls'

test('tap-to-hold power never drops as the button is held and deliberate overcharge is still available',()=>{
  const times=[0,.06,.12,.17,.45,.78,.95,1.12,1.49,1.5,1.6]
  for(const quick of [.6,.78,.94,1]){
    const power=times.map(t=>heldJumpPower(t,quick,.95,1.15))
    expect(power.slice(0,4)).toEqual([quick,quick,quick,quick])
    expect(power.every((q,i)=>i===0||q>=power[i-1])).toBe(true)
    expect(power[8]).toBe(1)
    expect(power[10]).toBe(1.1)
  }
})

for(const seed of ['2026-12-14','2026-12-15','2026-12-16']){
  test('quick through-charging timings land on the first ledge for '+seed,async()=>{
    const platforms=generateTower(seed)
    const world=await createPhysics(platforms)
    try{
      const preset=jumpPreset(platforms,0,0,world.hidden,planJump)
      for(const held of [.06,.12,.17,.45,.95]){
        world.reset(0,0)
        expect(world.launch(preset.angle!,heldJumpPower(held,preset.quick,.95,1.15))).toBe(true)
        for(let tick=0;tick<420;tick++)world.step()
        const p=world.player()
        expect(p.y,held+'s hold').toBeCloseTo(3.4)
        expect(p.settled).toBe(true)
      }
    }finally{world.dispose()}
  })
}

test('a removed ledge cannot serve as suggested takeoff and deep mode uses no solver and keeps the full power range',()=>{
  const ps=generateTower('2026-12-14')
  const hidden=new Set([1])
  expect(jumpPreset(ps,0,0,hidden,planJump)).not.toEqual(jumpPreset(ps,0,0,new Set(),planJump))
  const high=ps.findIndex(p=>p.y===15)
  const planner:typeof planJump=()=>{throw new Error('Manual mode invoked the planner')};
  expect(jumpPreset(ps,high,ps[high].x,new Set(),planner)).toEqual({angle:null,quick:.15,to:-1})
  expect(heldJumpPower(.95,.15,.95,1.15)).toBe(1)
})

test('recoverable camp offsets step out from below the shelf rather than hitting the same underside again',async()=>{
  const platforms=generateTower('2026-12-14')
  const world=await createPhysics(platforms)
  try{
    for(const x of [-10.5,-8,-4,-2,1,2,2.22,4,6,8,10.5]){
      world.reset(x,0)
      for(let attempts=0;attempts<4&&world.player().y<3;attempts++){
        const p=world.player()
        const preset=jumpPreset(platforms,p.platformIndex,p.x,world.hidden,planJump)
        expect(world.launch(preset.angle!,preset.quick),String(x)).toBe(true)
        for(let tick=0;tick<390;tick++)world.step()
      }
      expect(world.player().y,'after hops from '+x).toBeCloseTo(3.4)
    }
  }finally{world.dispose()}
})


test('a short tap is precise, but a deliberate manual hold can switch sides in under a second',()=>{
  const steps=Array.from({length:8},(_,i)=>i+1)
  expect(aimStep*180/Math.PI).toBeCloseTo(2.5)
  expect(steps.every(n=>aimRepeatScale(n,false)===1)).toBe(true)
  expect((1+steps.reduce((sum,n)=>sum+aimRepeatScale(n,true),0))*aimStep*180/Math.PI).toBeGreaterThanOrEqual(75)
})
