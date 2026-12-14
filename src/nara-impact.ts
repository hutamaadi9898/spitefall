import type {NaraMotionPose} from './nara-motion'

export type NaraImpactState=Readonly<{age:number;facing:-1|1;anchorY:number;afterRebound?:true}>
export type NaraImpactSample=Readonly<Pick<NaraMotionPose,'y'|'vx'|'vy'|'grounded'|'surface'|'impact'>>&{wall?:number}
type ReplaySample=NaraImpactSample&{charge:number}
export type NaraImpactReplayFrame=(index:number)=>ReplaySample

type Contact=Readonly<{time:number;facing:-1|1;anchorY:number;braced?:boolean;afterRebound?:true}>
export const NARA_LONG_FALL_METERS=12
export const NARA_IMPACT_WINDOW=.70
export const NARA_REDUCED_IMPACT_WINDOW=.44
const supportHeight=.12,supportVy=1.6,minimumApproach=6,returnHeight=.82,returnWindow=.70,clipHz=60
const clean=(n:number)=>Number.isFinite(n)?n:0
const side=(n:number):-1|1=>n<0?-1:1
const isNear=(p:NaraImpactSample,contact:Contact)=>Math.abs(p.y-contact.anchorY)<=supportHeight&&
  (p.grounded||Math.abs(clean(p.vy))<=supportVy)
function present(contact:Contact|null,p:NaraImpactSample,time:number,charge:number,reduce:boolean):NaraImpactState|null{
  if(!contact||charge>0||!isNear(p,contact))return null
  const age=time-contact.time
  if(age<0||age>=(reduce?NARA_REDUCED_IMPACT_WINDOW:NARA_IMPACT_WINDOW))return null
  return {age,facing:contact.facing,anchorY:contact.anchorY,...(contact.afterRebound?{afterRebound:true}:null)}
}

function recoil(contact:Contact|null,p:NaraImpactSample,time:number,charge:number,reduce:boolean):NaraImpactState|null{
  if(!contact?.braced||charge>0||p.grounded||Math.abs(p.y-contact.anchorY)>returnHeight)return null
  const age=time-contact.time
  if(age<0||age>=(reduce?.095:returnWindow))return null
  return {age,facing:contact.facing,anchorY:contact.anchorY}
}

function createTracker(replay:boolean){
  let time=-Infinity,previousY=0,previousVy=0,previousGrounded=false,peak=-Infinity,fallSpeed=0
  let facing:-1|1=1,contact:Contact|null=null,pending:Contact|null=null
  function reset(){
    time=peak=-Infinity;previousY=previousVy=fallSpeed=0;previousGrounded=false;facing=1;contact=pending=null
  }
  function observe(p:NaraImpactSample,clock:number,charge=0){
    if(!Number.isFinite(clock)||!Number.isFinite(p.y))return
    if(clock<time)reset()
    if(clock===time)return
    const first=time===-Infinity,vy=clean(p.vy),vx=clean(p.vx),impact=clean(p.impact)
    if(contact&&(clock-contact.time>=NARA_IMPACT_WINDOW||!isNear(p,contact)||charge>0))contact=null
    if(pending&&(clock-pending.time>returnWindow||Math.abs(p.y-pending.anchorY)>returnHeight||charge>0))pending=null
    if(first||(!p.grounded&&previousGrounded&&!contact)){
      peak=first?p.y:Math.max(p.y,previousY)
      fallSpeed=0;facing=1
    }
    peak=Math.max(peak,p.y)
    if(!p.grounded&&vy< -1.1){
      fallSpeed=Math.max(fallSpeed,-vy)
      if(Math.abs(vx)>=.38)facing=side(vx)
    }
    const verticalReversal=!p.grounded&&!p.wall&&previousVy< -minimumApproach&&vy-previousVy>minimumApproach
    const supportImpact=!replay&&verticalReversal&&p.surface!=='air'&&p.surface!=='bounce_pad'&&
      Math.abs(vy)<=supportVy&&impact>=minimumApproach
    const touchdown=!previousGrounded&&(p.grounded||supportImpact)
    const highRebound=verticalReversal&&vy>supportVy&&
      (impact>=minimumApproach||(!replay&&p.surface==='bounce_pad')||replay)
    const longDescent=peak-p.y>=NARA_LONG_FALL_METERS&&Math.max(fallSpeed,-previousVy,impact)>=minimumApproach
    if(!contact&&charge<=0){
      if(touchdown&&(longDescent||(pending&&Math.abs(p.y-pending.anchorY)<=supportHeight))){
        contact={time:clock,anchorY:p.y,facing:pending?.facing??facing,...(pending?.braced?{afterRebound:true}:null)}
        pending=null
      }else if(highRebound&&longDescent){pending={time:clock,anchorY:p.y,facing,braced:vy<=7&&p.surface!=='bounce_pad'}}
    }
    if(p.grounded||highRebound){peak=p.y;fallSpeed=0;facing=1}
    time=clock;previousY=p.y;previousVy=vy;previousGrounded=p.grounded
  }
  return {observe,reset,get contact(){return contact},get pending(){return pending}}
}

export function createNaraImpact(){
  const tracker=createTracker(false)
  return {
    observe:tracker.observe,
    reset:tracker.reset,
    sample(p:NaraImpactSample,clock:number,charge:number,reduce:boolean){return present(tracker.contact,p,clock,charge,reduce)},
    rebound(p:NaraImpactSample,clock:number,charge:number,reduce:boolean){return recoil(tracker.pending,p,clock,charge,reduce)}
  }
}

export function createNaraReplayImpact(){
  let reader:NaraImpactReplayFrame|undefined,frames=0,contacts:(Contact|null)[]=[],rebounds:(Contact|null)[]=[],lastGrounded=false
  function bind(read:NaraImpactReplayFrame,length:number){
    if(reader===read&&frames===length)return
    reader=read;frames=length;contacts=[];rebounds=[];lastGrounded=false
    const tracker=createTracker(true)
    for(let i=0;i<length;i++){
      const frame=read(i)
      lastGrounded=frame.grounded
      tracker.observe(frame,i/clipHz,frame.charge)
      contacts.push(tracker.contact);rebounds.push(tracker.pending)
    }
  }
  return {
    sample(p:NaraImpactSample,clock:number,charge:number,reduce:boolean,read:NaraImpactReplayFrame,length:number){
      bind(read,length)
      const index=Math.max(0,Math.min(length-1,Math.floor(clock*clipHz)))
      return present(contacts[index]??null,p,clock,charge,reduce)
    },
    rebound(p:NaraImpactSample,clock:number,charge:number,reduce:boolean,read:NaraImpactReplayFrame,length:number){
      bind(read,length)
      const index=Math.max(0,Math.min(length-1,Math.floor(clock*clipHz)))
      return recoil(rebounds[index]??null,p,clock,charge,reduce)
    },
    tail(read:NaraImpactReplayFrame,length:number,reduce:boolean){
      if(!length)return 0
      bind(read,length)
      const contact=contacts[length-1]
      if(!contact||!lastGrounded)return 0
      return Math.max(0,contact.time+(reduce?NARA_REDUCED_IMPACT_WINDOW:NARA_IMPACT_WINDOW)-length/clipHz)
    },
    reset(){reader=undefined;frames=0;contacts=[];rebounds=[];lastGrounded=false}
  }
}
