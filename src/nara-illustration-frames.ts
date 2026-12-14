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
const apexKeys=[0,1,3] as const
const landingBeats=[0,.050] as const
const landingKeys=[1,3] as const
const recoverBeats=[0,.082,.151] as const
const recoverKeys=[0,2,3] as const
const sprawlBeats=[0,.052,.112,.186,.389,.469,.544,.618] as const
const riseBeats=[0,.070,.178] as const
const fallSpeedBeats=[0,4.2,7.1,9.7] as const
const fallBeats=[0,.104,.211,.314] as const
const fallKeys=[0,1,3,4] as const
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
function beat(beats:readonly number[],value:number){
  let index=0
  while(index+1<beats.length&&value>=beats[index+1])index++
  return index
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
    case 'launch':
      return age<.043?2:3
    case 'rise':
      return Number.isFinite(o.vy)?vy>11.8?1:vy>6.3?2:3:1+beat(riseBeats,age)
    case 'apex':
      return Number.isFinite(o.vy)?vy>1.13?0:vy>-.32?1:3:apexKeys[pick(3,progress(age,.163))]
    case 'fall':
      return fallKeys[Number.isFinite(o.vy)?beat(fallSpeedBeats,-vy):beat(fallBeats,age)]
    case 'land': return landingKeys[beat(landingBeats,age)]
    case 'recover': return recoverKeys[beat(recoverBeats,age)]
    case 'sprawl': return beat(sprawlBeats,positive(o.impact?.age))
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
