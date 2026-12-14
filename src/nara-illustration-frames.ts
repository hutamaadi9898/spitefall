import type {NaraIllustrationPose} from './nara-illustration-motion'

export const NARA_FRAME_ROWS=['idle','load','launch','rise','apex','fall','land','recover'] as const
export type NaraFrameTrack=NaraIllustrationPose|'sprawl'
export const NARA_FRAME_COUNTS:Readonly<Record<NaraFrameTrack,number>>={
  idle:9,load:5,launch:4,rise:4,apex:4,fall:6,land:4,recover:4,sprawl:8
}
export const NARA_FRAME_STARTS:Readonly<Record<NaraFrameTrack,number>>={
  idle:0,load:9,launch:14,rise:18,apex:22,fall:26,land:32,recover:36,sprawl:40
}
export const NARA_POSE_FRAME_TOTAL=40
export const NARA_FRAME_TOTAL=48

export type NaraIllustrationFrame={
  pose:NaraIllustrationPose;track:NaraFrameTrack;row:number;subframe:number;index:number
}
export type NaraFrameOptions={
  pose:NaraIllustrationPose;clock:number;age?:number;charge?:number;vy?:number;reduce?:boolean;
  baseColumns?:Partial<Readonly<Record<NaraFrameTrack,number>>>;
  impact?:Readonly<{age:number}>|null;
}
const rows:Readonly<Record<NaraFrameTrack,number>>={
  idle:0,load:1,launch:2,rise:3,apex:4,fall:5,land:6,recover:7,sprawl:8
}
const idleHolds=[52,25,30,19,23,4,5,13,24] as const
const idlePeriod=idleHolds.reduce((total,hold)=>total+hold,0)
const fallLoop=[3,4,5,4] as const
const sprawlBeats=[0,.048,.115,.195,.500,.565,.654,.755] as const
const contactHold=.122,releaseHold=.110,recoverHold=.193
const clean=(n:number|undefined)=>typeof n==='number'&&Number.isFinite(n)?n:0
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x))
const positive=(n:number|undefined)=>Math.max(0,clean(n))
const tick=(seconds:number)=>Math.min(Number.MAX_SAFE_INTEGER,Math.floor(seconds*60+1e-7))
const progress=(age:number,duration:number)=>clamp(age/duration,0,1)
function pick(count:number,q:number){
  return clamp(Math.floor(clamp(q,0,1)*count+1e-7),0,count-1)
}
function idle(clock:number){
  let cycle=tick(clock)%idlePeriod
  for(let i=0;i<idleHolds.length;i++){
    const hold=idleHolds[i]
    if(cycle<hold)return i
    cycle-=hold
  }
  return 0
}
function falling(clock:number,age?:number){
  const elapsed=tick(age===undefined?clock:positive(age))
  if(age!==undefined&&elapsed<24)return Math.floor(elapsed/4)
  const settled=age===undefined?elapsed:elapsed-24
  return fallLoop[Math.floor(settled/5)%fallLoop.length]
}
function impactFrame(age:number){
  let frame=0
  for(let i=1;i<sprawlBeats.length&&age>=sprawlBeats[i];i++)frame=i
  return frame
}
function exposure(o:NaraFrameOptions,track:NaraFrameTrack){
  const clock=positive(o.clock),age=positive(o.age),vy=clean(o.vy)
  switch(track){
    case 'idle':return idle(clock)
    case 'load':{
      const strength=clamp(clean(o.charge),0,1)
      const limit=.30+.70*strength
      return pick(5,Math.min(limit,o.age===undefined?limit:progress(age,.155)))
    }
    case 'launch':return pick(4,progress(age,releaseHold))
    case 'rise':return pick(4,Number.isFinite(o.vy)?progress(14.3-vy,12.2):progress(age,.35))
    case 'apex':return pick(4,Number.isFinite(o.vy)?progress(2.10-vy,3.95):progress(age,.163))
    case 'fall':{
      if(o.age===undefined&&Number.isFinite(o.vy)&&vy>-11.45)return pick(6,progress(-vy-1.8,9.65))
      return falling(clock,o.age)
    }
    case 'land':return pick(4,progress(age,contactHold))
    case 'recover':return pick(4,progress(age,recoverHold))
    case 'sprawl':return impactFrame(positive(o.impact?.age))
  }
}
export function selectIllustrationFrame(o:NaraFrameOptions):NaraIllustrationFrame{
  const track=o.impact?'sprawl':o.pose
  const count=NARA_FRAME_COUNTS[track]
  const subframe=o.reduce?
    clamp(Math.trunc(clean(o.baseColumns?.[track]??(track==='sprawl'?4:0))),0,count-1):
    clamp(exposure(o,track),0,count-1)
  return {pose:o.pose,track,row:rows[track],subframe,index:NARA_FRAME_STARTS[track]+subframe}
}
