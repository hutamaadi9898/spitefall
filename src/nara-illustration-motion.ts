import type {NaraMotionOptions,NaraMotionPose,NaraRigPose} from './nara-motion'

export type NaraIllustrationPose='idle'|'load'|'launch'|'rise'|'apex'|'fall'|'land'|'recover'
export type NaraIllustrationState={
  pose:NaraIllustrationPose;face:-1|1;
  scale:number;tilt:number;offsetY:number;phaseAge?:number;
}

type Player=Readonly<Pick<NaraMotionPose,'grounded'|'impact'|'surface'|'vx'|'vy'>>
type Rig=Pick<NaraRigPose,'pelvisY'|'footLY'|'footRY'|'torsoTilt'|'headTilt'|'harnessSwing'>
type ReplayFrame=Player&{charge:number}
export type NaraIllustrationOptions=NaraMotionOptions&{
  illustrationReplayFrame?:(index:number)=>ReplayFrame;
}

const launchHold=.110,landHold=.122,recoverEnd=.315,bounceHold=.062,contactGap=.052
const clean=(n:number)=>Number.isFinite(n)?n:0
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
const side=(n:number):-1|1=>n<0?-1:1
const flight=(vy:number,last?:NaraIllustrationPose):NaraIllustrationPose=>
  vy>(last==='rise'?1.89:2.1)?'rise':vy<(last==='fall'?-1.62:-1.85)?'fall':'apex'
const airContact=(p:Player,before:Player,live:boolean)=>!p.grounded&&!before.grounded&&clean(before.vy)<-1.2&&
  clean(p.vy)>Math.max(-1.4,clean(before.vy)+2.0)&&
  (clean(p.impact)>=2.1||(live&&(p.surface==='bounce_pad'||(p.surface!=='air'&&clean(p.vy)<2.25))))

function state(p:Player,v:Readonly<Rig>,pose:NaraIllustrationPose,face:-1|1,reduce:boolean,phaseAge?:number):NaraIllustrationState{
  if(reduce||p.grounded||pose==='land')return {pose,face,scale:1,tilt:0,offsetY:0,phaseAge}
  const tilt=clamp(clean(v.torsoTilt)*.22+clean(v.headTilt)*.14+clean(v.harnessSwing)*.075,-.085,.085)
  const soles=clamp(Math.min(clean(v.footLY),clean(v.footRY))+.45,0,.29)
  const offsetY=clamp((clean(v.pelvisY)-.035)*.13+soles*.061,-.018,.031)
  const scale=clamp(1+clean(v.pelvisY)*.065,.991,1.013)
  return {pose,face,scale,tilt,offsetY,phaseAge}
}

function select(p:Player,charge:number,liftAge:number,contactAge:number,charging:boolean,reduce:boolean,last?:NaraIllustrationPose):NaraIllustrationPose{
  const vy=clean(p.vy)
  if(p.grounded){
    if(charge>=(charging?.062:.14))return 'load'
    if(contactAge>=0&&contactAge<landHold)return 'land'
    if(!reduce&&contactAge>=landHold&&contactAge<recoverEnd)return 'recover'
    return 'idle'
  }
  if(reduce)return vy< -1.85?'fall':'rise'
  if(liftAge>=0&&liftAge<launchHold&&vy>2.25)return 'launch'
  if(contactAge>=0&&contactAge<(vy>=6?.044:Math.abs(vy)<1.55?landHold:bounceHold)&&vy>=-2)return 'land'
  return flight(vy,last)
}

function directAge(pose:NaraIllustrationPose,liftAge:number,contactAge:number){
  const age=pose==='launch'?liftAge:pose==='land'?contactAge:pose==='recover'?contactAge-landHold:Infinity
  return Number.isFinite(age)?Math.max(0,age):undefined
}
function clipAge(pose:NaraIllustrationPose,clock:number,index:number,frameAt:NaraIllustrationOptions['illustrationReplayFrame']){
  if(!frameAt||(pose!=='load'&&pose!=='fall'))return undefined
  const window=pose==='load'?12:26
  const begin=Math.max(0,index-window)
  for(let i=index;i>begin;i--){
    const before=frameAt(i-1)
    const match=pose==='load'?before.grounded&&before.charge>=.062:!before.grounded&&before.vy< -1.85
    if(!match)return Math.max(0,clock-i/60)
  }
  if(begin===0||pose==='load')return Math.max(0,clock-begin/60)
  return undefined
}
function replayState(p:Player,o:NaraIllustrationOptions,v:Readonly<Rig>):NaraIllustrationState{
  const clock=Math.max(0,clean(o.clock??0)),index=Math.min(Number.MAX_SAFE_INTEGER,Math.floor(clock*60)),charge=clean(o.charge)
  const frameAt=o.illustrationReplayFrame
  let liftAge=Infinity,contactAge=Infinity,face:-1|1=side(clean(p.vx))
  let near:ReplayFrame|undefined,faceResolved=Math.abs(clean(p.vx))>=.29,contactIndex=-1
  if(frameAt&&index>0){
    near=frameAt(index-1)
    const oldest=Math.max(1,index-(p.grounded?19:7))
    let now=p
    for(let i=index;i>=oldest;i--){
      const before=i===index?near:frameAt(i-1)
      const age=Math.max(0,clock-i/60)
      if(liftAge===Infinity&&contactAge===Infinity&&!now.grounded&&before.grounded&&now.vy>2.25)liftAge=age
      if(contactAge===Infinity&&((now.grounded&&!before.grounded)||airContact(now,before,false))){
        contactAge=age
        contactIndex=i
      }
      if(!faceResolved){
        const travel=Math.abs(now.vx)>=.50?now.vx:before.vx
        if(Math.abs(travel)>=.50){face=side(travel);faceResolved=true}
      }
      if(now.grounded&&(contactAge!==Infinity||!p.grounded))break
      now=before
    }
  }else if(p.grounded&&clean(p.impact)>=1.45)contactAge=0
  const pose=select(p,charge,liftAge,contactAge,!!near?.grounded&&near.charge>=.14,o.reduce)
  if(pose==='land'&&frameAt&&contactIndex>0){
    face=1
    for(let i=contactIndex-1;i>=Math.max(0,contactIndex-12);i--){
      const incoming=frameAt(i)
      if(!incoming.grounded&&incoming.vy<-.65&&Math.abs(incoming.vx)>=.29){face=side(incoming.vx);break}
    }
  }
  return state(p,v,pose,face,o.reduce,directAge(pose,liftAge,contactAge)??clipAge(pose,clock,index,frameAt))
}

export function createNaraIllustrationMotion(){
  let primed=false,previous={grounded:true,vx:0,vy:0,impact:0,surface:'air'}
  let at=0,lastClock:number|undefined,airAt=-Infinity,liftAt=-Infinity,contactAt=-Infinity
  let target:NaraIllustrationPose='idle',face:-1|1=1,phaseAt=0
  function reset(){
    primed=false;lastClock=undefined;at=0;airAt=liftAt=contactAt=-Infinity
    target='idle';face=1;phaseAt=0
  }
  function step(p:Player,o:NaraIllustrationOptions,dt:number,v:Readonly<Rig>):NaraIllustrationState{
    if(o.replay)return replayState(p,o,v)
    const clock=Number.isFinite(o.clock)?Math.max(0,o.clock!):undefined
    if(clock!==undefined&&lastClock!==undefined&&clock<lastClock)reset()
    at=clock??at+clamp(clean(dt),0,.10)
    lastClock=clock
    const vx=clean(p.vx),vy=clean(p.vy),aim=clean(o.aim)
    if(primed&&previous.grounded&&!p.grounded){
      airAt=at
      if(at-contactAt>=landHold||Math.abs(vy)>1.55||p.surface==='air')contactAt=-Infinity
      if(vy>2.25)liftAt=at
      else liftAt=-Infinity
    }
    if(primed&&!previous.grounded&&p.grounded){
      if(at-contactAt>=contactGap&&(clean(previous.vy)<-.85||clean(p.impact)>1.3||at-airAt>.072))contactAt=at
      liftAt=-Infinity
    }
    if(primed&&airContact(p,previous,true)&&at-contactAt>=contactGap){
      contactAt=at
      liftAt=-Infinity
    }
    const next=select(p,clean(o.charge),at-liftAt,at-contactAt,target==='load',o.reduce,target)
    if(!primed||next!==target)phaseAt=at
    target=next
    if(target!=='land'){
      if(p.grounded&&Math.abs(aim)>.13)face=side(aim)
      else if(Math.abs(vx)>(p.grounded?.75:.50))face=side(vx)
    }
    previous.grounded=p.grounded;previous.vx=vx;previous.vy=vy;previous.impact=clean(p.impact);previous.surface=p.surface
    primed=true
    return state(p,v,target,face,o.reduce,directAge(target,at-liftAt,at-contactAt)??Math.max(0,at-phaseAt))
  }
  return {step,reset}
}
