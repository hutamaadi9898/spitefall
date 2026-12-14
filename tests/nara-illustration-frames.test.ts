import {describe,expect,it} from 'vitest'
import {NARA_FRAME_COUNTS,NARA_FRAME_ROWS,NARA_FRAME_STARTS,NARA_FRAME_TOTAL,NARA_POSE_FRAME_TOTAL,
  selectIllustrationFrame,type NaraFrameOptions} from '../src/nara-illustration-frames'

const f=(pose:NaraFrameOptions['pose'],patch:Partial<NaraFrameOptions>={})=>
  selectIllustrationFrame({pose,clock:0,...patch})
const seq=(max:number,n=600)=>Array.from({length:n+1},(_,i)=>max*i/n)
const unique=(xs:number[])=>Array.from(new Set(xs)).sort((a,b)=>a-b)

describe('Nara illustrated exposure scheduler',()=>{
  it('assigns all regular and separate impact cells dense indices without overlap',()=>{
    let index=0
    for(const [row,pose] of NARA_FRAME_ROWS.entries()){
      expect(NARA_FRAME_STARTS[pose]).toBe(index)
      for(const subframe of seq(NARA_FRAME_COUNTS[pose]-1,NARA_FRAME_COUNTS[pose]-1)){
        expect(f(pose,{reduce:true,baseColumns:{[pose]:subframe}})).toEqual({
          pose,track:pose,row,subframe,index:index+subframe
        })
      }
      index+=NARA_FRAME_COUNTS[pose]
    }
    expect(index).toBe(NARA_POSE_FRAME_TOTAL)
    expect(NARA_FRAME_STARTS.sprawl+NARA_FRAME_COUNTS.sprawl).toBe(NARA_FRAME_TOTAL)
  })
  it('breathes in a deterministic authored 9-cell loop from absolute 60 Hz clock',()=>{
    expect(unique(seq(195/60).map(clock=>f('idle',{clock}).subframe))).toEqual([0,1,2,3,4,5,6,7,8])
    for(const frame of [0,5,14,20,39,53,74,80]){
      const clock=frame/60
      expect(f('idle',{clock:clock+3*195/60})).toEqual(f('idle',{clock}))
    }
    expect(f('idle',{clock:9.5167})).toEqual(f('idle',{clock:9.5167,age:3,vy:0} as Partial<NaraFrameOptions>))
  })
  it('uses all 5 crouch cells at full charge but does not instantly crouch or overdrive a light tap',()=>{
    expect(f('load',{charge:1,age:0}).subframe).toBe(0)
    const samples=seq(.20).map(age=>f('load',{age,charge:1}).subframe)
    expect(unique(samples)).toEqual([0,1,2,3,4])
    expect(samples.every((x,i)=>!i||x>=samples[i-1])).toBe(true)
    expect(f('load',{charge:.15,age:4}).subframe).toBeLessThan(4)
    expect(f('load',{charge:1.1,age:4}).subframe).toBe(4)
  })
  it('uses only airborne release drawings, separates descent from a looping kick, and holds pose endpoints',()=>{
    expect(unique(seq(.11).map(age=>f('launch',{age}).subframe))).toEqual([2,3])
    for(const [pose,seconds,expected] of [['land',.122,[1,3]],['recover',.193,[0,2,3]]] as const){
      expect(unique(seq(seconds).map(age=>f(pose,{age}).subframe))).toEqual(expected)
      expect(f(pose,{age:seconds*3}).subframe).toBe(3)
    }
    expect(unique(seq(12.2).map(d=>f('rise',{vy:14.3-d}).subframe))).toEqual([1,2,3])
    expect(unique(seq(3.95).map(d=>f('apex',{vy:2.1-d}).subframe))).toEqual([0,1,3])
    const descent=seq(45).map(d=>f('fall',{vy:-1.85-d}).subframe)
    expect([...new Set(descent)]).toEqual([0,1,3,4])
    expect(descent.every((x,i)=>!i||x>=descent[i-1])).toBe(true)
    expect(unique(seq(4).map(clock=>f('fall',{clock,age:clock+.8,vy:-22}).subframe))).toEqual([4])
    expect(unique(seq(4).map(clock=>f('fall',{clock,age:clock+.8}).subframe))).toEqual([4])
  })
  it('repeats the same replay frame after arbitrary seeks and ignores unrelated frame phase age',()=>{
    for(const pose of ['idle','load','launch','rise','apex','land','recover','fall'] as const){
      const input={pose,clock:4.25,age:.077,charge:1,vy:2}
      const frame=selectIllustrationFrame(input)
      selectIllustrationFrame({...input,clock:8055,pose:'land',age:.9})
      selectIllustrationFrame({...input,clock:.006,pose:'idle',age:.0008})
      expect(selectIllustrationFrame(input)).toEqual(frame)
    }
  })
  it('uses real impact flags before the generic pose, retaining the base pose for replay and diagnostics',()=>{
    const impact={age:0}
    expect(f('land',{impact})).toEqual({pose:'land',track:'sprawl',row:8,subframe:0,index:40})
    for(const offset of [0,1/120,1/60,1/40]){
      const observed30Hz=Array.from({length:21},(_,i)=>offset+i/30)
      expect(unique(observed30Hz.map(age=>f('land',{impact:{age}}).subframe))).toEqual([0,1,2,3,4,5,6,7])
    }
    expect(f('idle',{impact:{age:.30}}).subframe).toBe(3)
    expect(f('idle',{impact:{age:.50}}).subframe).toBe(5)
    expect(f('idle',{impact:{age:.59}}).subframe).toBe(6)
    expect(f('recover',{impact:null}).track).toBe('recover')
    expect(f('land',{impact:null}).track).toBe('land')
  })
  it('retains an explicit authored base in reduced motion and rejects out-of-range or poisoned coordinates',()=>{
    const opts={reduce:true,baseColumns:{idle:4,load:2,sprawl:6}}
    expect(f('idle',{...opts,clock:1.8}).subframe).toBe(4)
    expect(f('idle',{...opts,clock:944}).subframe).toBe(4)
    expect(f('load',{...opts,charge:.94,age:1.9}).subframe).toBe(2)
    expect(f('land',{...opts,impact:{age:.2}}).subframe).toBe(6)
    expect(f('land',{reduce:true,baseColumns:{land:999}}).subframe).toBe(3)
    expect(f('rise',{clock:NaN,age:Infinity,vy:NaN}).subframe).toBe(1)
    expect(f('idle',{clock:-7}).subframe).toBe(0)
  })
})
