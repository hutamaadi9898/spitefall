import {expect,it} from 'vitest'
import {NARA_FRAME_ROWS,selectIllustrationFrame,type NaraFrameTrack} from '../src/nara-illustration-frames'

it('drives the authored exposures with a real 120-Hz Rapier jump and replays exact scrub samples',async()=>{
  const {createPhysics}=await import('../src/physics')
  const {generateTower}=await import('../src/tower')
  const {createNaraIllustrationMotion}=await import('../src/nara-illustration-motion')
  const {createNaraMotion}=await import('../src/nara-motion')
  const w=await createPhysics(generateTower('2026-12-14'))
  const semantic=createNaraIllustrationMotion(),rig=createNaraMotion()
  const frames:{p:ReturnType<typeof w.player>;charge:number}[]=[]
  const shown=new Map<NaraFrameTrack,Set<number>>()
  try{
    for(let index=0;index<381;index++){
      const charge=index>=4&&index<18?1:0
      if(index===18)expect(w.launch(Math.atan2(36,140),1)).toBe(true)
      if(index>0){w.step();w.step()}
      const p=Object.freeze({...w.player()})
      frames.push({p,charge})
      const o={clock:index/60,aim:.251,replay:false,charge,reduce:false}
      const s=semantic.step(p,o,1/60,rig.step(p,o,1/60))
      const frame=selectIllustrationFrame({pose:s.pose,age:s.phaseAge,clock:o.clock,vy:p.vy,charge})
      const phases=shown.get(frame.track)??new Set<number>()
      phases.add(frame.subframe)
      shown.set(frame.track,phases)
    }
    expect(w.player().safe).toBe(true)
    expect(w.player().y).toBeCloseTo(3.4,2)
    expect(shown.size).toBe(NARA_FRAME_ROWS.length)
    expect(shown.get('idle')?.size).toBe(9)
    expect([...(shown.get('launch')??[])]).toEqual([2,3])
    for(const track of ['load','rise','apex','fall','recover'] as const)
      expect(shown.get(track)?.size,track).toBeGreaterThanOrEqual(3)
    expect([...(shown.get('land')??[])]).toEqual([1,3])
    const at=(index:number)=>{
      const s=frames[Math.min(frames.length-1,Math.max(0,index))]
      return {...s.p,charge:s.charge}
    }
    const replay=(index:number)=>{
      const p=at(index),clock=(index+.001)/60
      const o={clock,replay:true,illustrationReplayFrame:at,charge:p.charge,aim:0,reduce:false}
      const s=semantic.step(p,o,1/60,rig.step(p,o,1/60))
      return selectIllustrationFrame({pose:s.pose,age:s.phaseAge,clock,charge:p.charge,vy:p.vy})
    }
    const expected=frames.map((_,i)=>replay(i))
    for(const i of [28,14,110,3,99,21,210,90,17,50,100,6,0,117,80,20,109,124])
      expect(replay(i)).toEqual(expected[i])
    expect(new Set(expected.map(p=>p.track)).size).toBe(NARA_FRAME_ROWS.length)
  }finally{w.dispose()}
})
