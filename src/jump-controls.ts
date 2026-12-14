import type {Platform,planJump} from './tower'

export const starterAssistHeight=15
export const defaultAim=.27
export const aimStep=Math.PI/72
export const aimRepeatDelay=.26
export const aimRepeatInterval=.1
export const holdGrace=.17
export const overchargeDelay=.35
export const dragDeadZone=8
export const defaultTapPower=.72
export const manualTapPower=.15

export function aimRepeatScale(steps:number,manual:boolean) {
  return manual?Math.min(5,Math.max(1,steps)):1
}

export function jumpPreset(platforms:Platform[],from:number,x:number,hidden:ReadonlySet<number>,plan:typeof planJump){
  const origin=platforms[from]
  if(!origin)return {angle:defaultAim,quick:defaultTapPower,to:-1}
  if(origin.y>=starterAssistHeight)return {angle:null,quick:manualTapPower,to:-1}
  let fallback=defaultAim
  let target:Platform|undefined
  for(let to=from+1;to<platforms.length;to++){
    const ledge=platforms[to]
    if(ledge.y-origin.y>6.38)break
    if(ledge.y<=origin.y||ledge.shard||Math.abs(ledge.slope)>12||hidden.has(to)||ledge.surface==='bounce_pad')continue
    if(!target){
      target=ledge
      fallback=Math.max(-.55,Math.min(.55,Math.atan2(ledge.x-x,13)))
    }
    for(const dx of [0,.25,-.25,.5,-.5,.75,-.75,1,-1,1.25,-1.25,1.5,-1.5]){
      if(Math.abs(dx)>ledge.w/2-.9+1e-8)continue
      const shot=plan(platforms,from,to,x,ledge.x+dx)
      if(shot)return {angle:shot.angle,quick:shot.charge,to}
    }
  }
  if(origin.id==='camp'&&target){
    const side=x<=target.x?-1:1
    const stand=target.x+side*(target.w/2+2.75)
    const distance=stand-x
    const direction=Math.sign(distance)||side
    return {angle:direction*.98,quick:Math.max(.15,Math.min(.44,.14+(Math.abs(distance)-1.8)*.052)),to:-1}
  }
  return {angle:fallback,quick:defaultTapPower,to:-1}
}

export function heldJumpPower(held:number,quick:number,full:number,overcharge:number) {
  if(held>=Math.max(full+.12,overcharge+overchargeDelay))return 1.1
  const ramp=Math.max(0,Math.min(1,(held-holdGrace)/Math.max(.12,full-holdGrace)))
  return quick+(1-quick)*ramp
}
