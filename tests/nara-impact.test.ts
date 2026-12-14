import {describe,expect,it} from 'vitest'
import {createNaraImpact,createNaraReplayImpact,NARA_IMPACT_WINDOW,NARA_REDUCED_IMPACT_WINDOW,type NaraImpactSample} from '../src/nara-impact'

const ground:NaraImpactSample={y:0,vx:0,vy:0,grounded:true,surface:'concrete',impact:0}
const air:NaraImpactSample={...ground,y:41,grounded:false,surface:'air'}
const liveFall=(height=41)=>{
  const tracker=createNaraImpact()
  tracker.observe({...air,y:height},0)
  tracker.observe({...air,y:height*.6,vy:-12,vx:-3},.8)
  tracker.observe({...air,y:.2,vy:-17,vx:-.8},1.8)
  return tracker
}

describe('Nara non-blocking long-fall presentation',()=>{
  it('requires true fall height rather than a high impact speed alone',()=>{
    const short=liveFall(7)
    short.observe({...ground,impact:22},1.82)
    expect(short.sample(ground,1.84,0,false)).toBeNull()
    const long=liveFall(31)
    long.observe({...ground,impact:18},1.82)
    expect(long.sample(ground,1.84,0,false)).toMatchObject({anchorY:0,facing:-1})
  })

  it('reserves the pronounced sprawl for a real downward arrival, not a wall scrape',()=>{
    const tracker=liveFall()
    const scrape={...air,y:.06,vy:-17,impact:25,surface:'concrete',wall:1}
    tracker.observe(scrape,1.82)
    expect(tracker.sample(scrape,1.82,0,false)).toBeNull()
    const braking=createNaraImpact()
    braking.observe({...air,y:25,vy:-2},0)
    braking.observe({...air,y:.06,vy:-2},5)
    braking.observe(ground,5.03)
    expect(braking.sample(ground,5.03,0,false)).toBeNull()
  })

  it('keeps a qualified impact through a tiny rebound without displaying prone during airtime',()=>{
    const tracker=liveFall()
    const touch={...air,y:.025,vy:1.2,impact:17,surface:'concrete'}
    tracker.observe(touch,1.82)
    expect(tracker.sample(touch,1.82,0,false)).toMatchObject({anchorY:.025,facing:-1})
    const blink={...air,y:.09,vy:-.43,impact:0,surface:'air'}
    tracker.observe(blink,1.95)
    expect(tracker.sample(blink,1.95,0,false)?.age).toBeCloseTo(.13)
    tracker.observe(ground,1.98)
    expect(tracker.sample(ground,1.98,0,false)?.age).toBeCloseTo(.16)
    const departed={...air,y:.39,vy:5,impact:0}
    tracker.observe(departed,2.05)
    expect(tracker.sample(departed,2.05,0,false)).toBeNull()
    tracker.observe(ground,2.12)
    expect(tracker.sample(ground,2.12,0,false)).toBeNull()
  })

  it('waits out the recorded half-meter floor rebound before showing the full sprawl',()=>{
    const tracker=liveFall(55)
    const hardStrike={...air,y:-.00038,vy:5.36627,impact:48.567,surface:'concrete'}
    tracker.observe(hardStrike,2.217)
    expect(tracker.sample(hardStrike,2.217,0,false)).toBeNull()
    expect(tracker.rebound(hardStrike,2.217,0,false)).toMatchObject({age:0,facing:-1})
    const crest={...air,y:.58808,vy:.12}
    tracker.observe(crest,2.433)
    expect(tracker.sample(crest,2.433,0,false)).toBeNull()
    expect(tracker.rebound(crest,2.433,0,false)?.age).toBeCloseTo(.216)
    expect(tracker.rebound(crest,2.433,0,true)).toBeNull()
    tracker.observe({...air,y:.023,vy:-2.92,impact:5.03,surface:'concrete'},2.658)
    tracker.observe(ground,2.675)
    expect(tracker.rebound(ground,2.675,0,false)).toBeNull()
    expect(tracker.sample(ground,2.675,0,false)).toEqual({age:0,anchorY:0,facing:-1,afterRebound:true})
    expect(tracker.sample(ground,3.24,0,false)?.age).toBeCloseTo(.565)
  })

  it('reconstructs a braced low rebound before supported sprawl on existing replay samples',()=>{
    const replay=createNaraReplayImpact()
    const samples:NaraImpactSample[]=[
      {...air,y:35,vy:-2},{...air,y:16,vy:-18,vx:-3},{...air,y:.22,vy:-24,vx:-2},
      {...air,y:.03,vy:5.1,impact:25},{...air,y:.21,vy:3.2},{...air,y:.29,vy:-.6},ground
    ]
    const clip=(i:number)=>({...samples[Math.min(samples.length-1,i)],charge:0})
    expect(replay.rebound(clip(3),3/60,0,false,clip,samples.length)).toMatchObject({facing:-1})
    expect(replay.sample(clip(3),3/60,0,false,clip,samples.length)).toBeNull()
    expect(replay.rebound(ground,6/60,0,false,clip,samples.length)).toBeNull()
    expect(replay.sample(ground,6/60,0,false,clip,samples.length)).toMatchObject({facing:-1,afterRebound:true})
  })

  it('does not inherit the old drop after a real high-energy pad rebound',()=>{
    const tracker=liveFall()
    const pad={...air,y:.1,vy:14,impact:17,surface:'bounce_pad'}
    tracker.observe(pad,1.82)
    expect(tracker.sample(pad,1.82,0,false)).toBeNull()
    expect(tracker.rebound(pad,1.82,0,false)).toBeNull()
    tracker.observe({...air,y:4.1,vy:0},2.42)
    tracker.observe({...air,y:.1,vy:-12},2.93)
    tracker.observe({...ground,impact:13},2.95)
    expect(tracker.sample(ground,2.95,0,false)).toBeNull()
  })

  it('never blocks charges or jumps, and a reset clears previous fall history',()=>{
    const tracker=liveFall()
    tracker.observe(ground,1.82)
    expect(tracker.sample(ground,1.90,.15,false)).toBeNull()
    tracker.observe(ground,1.91,.15)
    expect(tracker.sample(ground,1.95,0,false)).toBeNull()
    tracker.reset()
    tracker.observe(ground,0)
    expect(tracker.sample(ground,0,0,false)).toBeNull()
  })

  it('uses simulation time with a brief static reduced-motion window',()=>{
    const tracker=liveFall()
    tracker.observe(ground,1.82)
    const same=tracker.sample(ground,2.0,0,false)
    for(let i=0;i<10;i++)expect(tracker.sample(ground,2.0,0,false)).toEqual(same)
    expect(tracker.sample(ground,1.82+NARA_REDUCED_IMPACT_WINDOW+.01,0,true)).toBeNull()
    expect(tracker.sample(ground,1.82+NARA_REDUCED_IMPACT_WINDOW+.01,0,false)).not.toBeNull()
    expect(tracker.sample(ground,1.82+NARA_IMPACT_WINDOW+.01,0,false)).toBeNull()
  })

  it('reconstructs absolute playback and tail from a clip without altering or appending frames',()=>{
    const impact=createNaraReplayImpact()
    const length=72,landing=60
    let calls=0
    const clip=(i:number)=>{
      calls++
      return {...(i>=landing?ground:{...air,y:30*(1-i/landing),vx:-1,vy:-12}),charge:0}
    }
    expect(impact.sample(clip(30),.5,0,false,clip,length)).toBeNull()
    const end=clip(length-1),count=calls,tail=impact.tail(clip,length,false)
    expect(calls-count).toBe(0)
    expect(tail).toBeCloseTo(.50)
    expect(impact.tail(clip,length,true)).toBeCloseTo(.24)
    const during=impact.sample(end,1.60,0,false,clip,length)
    expect(during).toMatchObject({anchorY:0,facing:-1})
    expect(during?.age).toBeCloseTo(.6)
    expect(impact.sample(end,1.60,0,true,clip,length)).toBeNull()
    expect(impact.sample(end,1.89,0,false,clip,length)).toBeNull()
    expect(impact.sample(end,1.60,0,false,clip,length)).toEqual(during)
    expect(impact.tail(clip,landing,false)).toBe(0)
  })
})
