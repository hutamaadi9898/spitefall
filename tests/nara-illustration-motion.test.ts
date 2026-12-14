import {describe,expect,it} from 'vitest'
import {createNaraIllustrationMotion} from '../src/nara-illustration-motion'
import {createNaraMotion} from '../src/nara-motion'

const camp={x:0,y:0,vx:0,vy:0,rot:0,grounded:true,safe:true,impact:0,surface:'concrete'}
const air={...camp,grounded:false,safe:false,surface:'air'}
const options={charge:0,aim:.25,reduce:false}
const rig=createNaraMotion().step(camp,options,0)
const driver=()=>{
  const m=createNaraIllustrationMotion(),r=createNaraMotion()
  const step=(clock:number,p=camp,patch:Partial<typeof options>={})=>{
    const o={...options,...patch,clock}
    return m.step(p,o,1/120,r.step(p,o,1/120))
  }
  return {step,m}
}

describe('Nara illustrated motion bridge',()=>{
  it('plants both the charge and impact art at the existing contact pivot',()=>{
    const {step}=driver()
    expect(step(0)).toMatchObject({pose:'idle',scale:1,offsetY:0})
    expect(step(.1,camp,{charge:.16})).toMatchObject({pose:'load',scale:1,tilt:0,offsetY:0})
    expect(step(.25,camp,{charge:1.4})).toMatchObject({pose:'load',scale:1,tilt:0,offsetY:0})
    expect(step(.26,camp,{charge:.10}).pose).toBe('load')
    expect(step(.27,camp,{charge:0}).pose).toBe('idle')
    step(.31,{...air,vy:-11})
    expect(step(.39,{...camp,impact:10})).toMatchObject({pose:'land',scale:1,tilt:0,offsetY:0})
    expect(step(.50)).toMatchObject({pose:'land',offsetY:0})
    expect(step(.54)).toMatchObject({pose:'recover',offsetY:0})
    expect(step(.72)).toMatchObject({pose:'idle',offsetY:0})
  })

  it('shows an authored launch on an actual quick-tap takeoff without a charge frame',()=>{
    const {step}=driver()
    step(0)
    const kick=step(1/60,{...air,vy:13,vx:3})
    expect(kick).toMatchObject({pose:'launch',face:1})
    expect(step(.14,{...air,vy:9.9,vx:3}).pose).toBe('rise')
    expect(step(.42,{...air,vy:1.9,vx:2.8}).pose).toBe('rise')
    expect(step(.44,{...air,vy:1.8,vx:2.8}).pose).toBe('apex')
    expect(step(.52,{...air,vy:-1.84,vx:2.8}).pose).toBe('apex')
    expect(step(.55,{...air,vy:-1.90,vx:2.8}).pose).toBe('fall')
    expect(step(.57,{...air,vy:-1.80,vx:2.8}).pose).toBe('fall')
  })

  it('does not turn a support edge drop into a launch',()=>{
    const {step}=driver()
    step(0)
    expect(step(.05,{...air,vy:-.55,vx:1.9}).pose).toBe('apex')
    expect(step(.19,{...air,vy:-3.91,vx:1.9}).pose).toBe('fall')
  })

  it('turns on committed horizontal motion without flipping near vertical',()=>{
    const {step}=driver()
    expect(step(0,camp,{aim:-.44}).face).toBe(-1)
    expect(step(.01,camp,{aim:.01}).face).toBe(-1)
    expect(step(.03,{...air,vx:.16,vy:12},{aim:.6}).face).toBe(-1)
    expect(step(.20,{...air,vx:-.16,vy:8}).face).toBe(-1)
    expect(step(.21,{...air,vx:2.6,vy:7.8}).face).toBe(1)
    expect(step(.53,{...air,vx:-.35,vy:.3}).face).toBe(1)
    expect(step(.54,{...air,vx:-.73,vy:.1}).face).toBe(-1)
  })

  it('shows repeated true rebounds but refuses to use a wall scrape as landing',()=>{
    const {step}=driver()
    step(0)
    expect(step(.16,{...air,vy:-7,vx:3}).pose).toBe('fall')
    expect(step(.176,{...air,vy:-6.9,vx:-2,impact:7}).pose).toBe('fall')
    expect(step(.198,{...air,vy:5.1,vx:-2,impact:9}).pose).toBe('land')
    expect(step(.23,{...air,vy:4.3,vx:-2}).pose).toBe('land')
    expect(step(.28,{...air,vy:3.2,vx:-2}).pose).toBe('rise')
    expect(step(.63,{...air,vy:-7,vx:-1}).pose).toBe('fall')
    expect(step(.646,{...air,vy:9,vx:-1,impact:11}).pose).toBe('land')
    expect(step(.70,{...air,vy:7.8,vx:-1}).pose).toBe('rise')
    step(1.15,{...air,vy:-5,vx:-1})
    expect(step(1.17,{...camp,impact:6}).pose).toBe('land')
    expect(step(1.22,{...air,vy:12,vx:1}).pose).toBe('launch')
  })

  it('keeps the real terrace touchdown through a brief low-speed support blink',()=>{
    const {step}=driver()
    step(1.50)
    expect(step(1.617,{...air,y:3.3814,vy:-10.398}).pose).toBe('fall')
    expect(step(1.633,{...air,y:3.3931,vy:.908,surface:'concrete'}).pose).toBe('land')
    expect(step(1.667,{...camp,y:3.4,vy:.107}).pose).toBe('land')
    expect(step(1.700,{...air,y:3.4012,vy:-.429,surface:'concrete'}).pose).toBe('land')
    expect(step(1.717,{...camp,y:3.4,vy:-.002}).pose).toBe('land')
    expect(step(1.770,{...camp,y:3.4}).pose).toBe('recover')
    expect(step(1.950,{...camp,y:3.4}).pose).toBe('idle')
  })

  it('keeps the incoming facing through contact and turns at recovery',()=>{
    const {step}=driver()
    step(0,camp,{aim:.27})
    expect(step(.65,{...air,vx:4,vy:-10}).face).toBe(1)
    expect(step(.667,{...air,vx:.35,vy:.91,surface:'concrete'})).toMatchObject({pose:'land',face:1})
    expect(step(.70,camp,{aim:-.62})).toMatchObject({pose:'land',face:1})
    expect(step(.72,{...air,vx:-.8,vy:-.43,surface:'concrete'},{aim:-.62})).toMatchObject({pose:'land',face:1})
    expect(step(.755,camp,{aim:-.62})).toMatchObject({pose:'land',face:1})
    expect(step(.80,camp,{aim:-.62})).toMatchObject({pose:'recover',face:-1})
  })

  it('takes replay contact facing from the recorded approach, not the skid or live aim',()=>{
    const m=createNaraIllustrationMotion()
    const record=(i:number)=>({...(i<20?{...air,vx:-3,vy:-8}:{...camp,vx:i===20?1:.6,impact:i===20?9:0}),charge:0})
    const sample=(i:number,aim:number)=>m.step(record(i),{...options,aim,replay:true,clock:(i+.2)/60,
      illustrationReplayFrame:record},0,rig)
    expect(sample(24,.7)).toMatchObject({pose:'land',face:-1})
    expect(sample(28,.7).pose).toBe('recover')
    expect(sample(20,-.7)).toMatchObject({pose:'land',face:-1})
    expect(sample(24,-.7)).toEqual(sample(24,.7))
  })

  it('sees a bounce pad from real support when render samples miss its one-tick impulse',()=>{
    const {step}=driver()
    step(1.433,{...air,y:3.1724,vy:-13.208})
    expect(step(1.467,{...air,y:3.0884,vy:15.419,surface:'bounce_pad'}).pose).toBe('land')
    expect(step(1.533,{...air,y:4,vy:13}).pose).toBe('rise')
  })

  it('only moves inside small rig bounds and uses no secondary visual motion when reduced',()=>{
    const {step}=driver()
    const noisy={...rig,pelvisY:4,footLY:2,footRY:5,torsoTilt:5,headTilt:7,harnessSwing:10}
    const m=createNaraIllustrationMotion()
    const drawing=m.step({...air,vy:4},options,0,noisy)
    expect(drawing.scale).toBeLessThanOrEqual(1.013)
    expect(drawing.tilt).toBeLessThanOrEqual(.085)
    expect(drawing.offsetY).toBeLessThanOrEqual(.031)
    expect(step(0,camp,{charge:.44,reduce:true})).toMatchObject({pose:'load',scale:1,tilt:0,offsetY:0})
    expect(step(.05,{...air,vy:14},{reduce:true})).toMatchObject({pose:'rise',scale:1,tilt:0,offsetY:0})
    expect(step(.6,{...air,vy:-12},{reduce:true}).pose).toBe('fall')
    expect(step(.65,{...camp,impact:11},{reduce:true}).pose).toBe('land')
    expect(step(.80,camp,{reduce:true}).pose).toBe('idle')
  })

  it('uses the fixed clock instead of render dt and clears timing on a new run',()=>{
    const m=createNaraIllustrationMotion()
    const jump={...air,vy:13,vx:-4}
    m.step(camp,{...options,clock:0},0,rig)
    const first=m.step(jump,{...options,clock:.1},.1,rig)
    for(let i=0;i<20;i++)expect(m.step(jump,{...options,clock:.1},.08,rig)).toEqual(first)
    expect(m.step({...jump,vy:8},{...options,clock:.22},0,rig).pose).toBe('rise')
    expect(m.step(camp,{...options,aim:0,clock:0},1/120,rig)).toMatchObject({pose:'idle',face:1})
  })

  it('replays launch and impact/recovery solely from sampled absolute clip history',()=>{
    const m=createNaraIllustrationMotion()
    const record=(i:number)=>{
      if(i<10)return {...camp,charge:i>2?.65:0}
      if(i<30)return {...air,vx:-3,vy:13-1.15*(i-10),charge:0}
      return {...camp,impact:i===30?10.2:0,charge:0}
    }
    const scrub=(i:number,aim:number,reduce=false)=>{
      const p=record(i),o={...options,aim,reduce,replay:true,charge:p.charge,clock:(i+.28)/60,illustrationReplayFrame:record}
      return m.step(p,o,.09,rig)
    }
    const load=scrub(4,-.9),lift=scrub(11,1.1),land=scrub(30,1),recovery=scrub(40,1)
    expect(load.pose).toBe('load')
    expect(lift).toMatchObject({pose:'launch',face:-1})
    expect(land).toMatchObject({pose:'land',face:-1})
    expect(recovery).toMatchObject({pose:'recover',scale:1,offsetY:0})
    expect(scrub(51,-1).pose).toBe('idle')
    expect(scrub(40,-1)).toEqual(recovery)
    expect(scrub(30,-1)).toEqual(land)
    expect(scrub(11,-1)).toEqual(lift)
    expect(scrub(4,-1)).toEqual(load)
    expect(scrub(40,-1,true)).toMatchObject({pose:'idle',tilt:0,offsetY:0})
  })

  it('leaves an active live pose untouched by a replay seek',()=>{
    const m=createNaraIllustrationMotion()
    const v={...rig,pelvisY:0}
    m.step(camp,{...options,clock:.6},0,v)
    const p={...air,vy:11,vx:2}
    const before=m.step(p,{...options,clock:.65},1/60,v)
    m.step(camp,{...options,clock:1,replay:true,charge:.8,aim:-.8},0,v)
    expect(m.step(p,{...options,clock:.65},1/60,v)).toEqual(before)
  })
})
