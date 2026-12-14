import {expect,test} from 'vitest'
import * as T from 'three'
import {createNaraRig} from '../src/nara-rig'

const ground=()=>({x:2,y:15,vx:0,vy:0,rot:.09,grounded:true,safe:true,impact:0,surface:'steel'})
const opts={aim:.27,charge:0,reduce:false,relics:[] as string[]}
function strip(node:T.Object3D){
  const poses:{name:string;local:number[];rotation:number[];scale:number[];visible:boolean}[]=[]
  node.traverse(n=>{if(n instanceof T.Group)poses.push({name:n.name,local:n.position.toArray(),rotation:n.quaternion.toArray(),scale:n.scale.toArray(),visible:n.visible})})
  return poses
}
function localSole(rig:ReturnType<typeof createNaraRig>,side:number){
  const boot=rig.legs[side].ankle
  return rig.root.worldToLocal(boot.localToWorld(new T.Vector3(0,-.092,0)))
}

test('hierarchy has true pivots with elbow and wrist children and a complete leg linkage',()=>{
  const rig=createNaraRig(new T.Scene())
  const {shoulder,elbow,wrist}=rig.arms[1]
  const {hip,knee,ankle,toe}=rig.legs[0]
  expect(elbow.parent).toBe(shoulder)
  expect(wrist.parent).toBe(elbow)
  expect(hip.parent).toBe(rig.pelvis)
  expect(knee.parent).toBe(hip)
  expect(ankle.parent).toBe(knee)
  expect(toe.parent).toBe(ankle)
  expect(rig.head.parent).toBe(rig.torso)
  expect(rig.locks.every(lock=>lock.parent===rig.head)).toBe(true)
})

test('full charge bends independent rigs while planted 3D IK soles stay on the support line',()=>{
  const p=Object.freeze(ground()),before=JSON.stringify(p)
  const rig=createNaraRig(new T.Scene())
  rig.paint(p,opts,1/60)
  const beforePose=strip(rig.root)
  for(let i=0;i<40;i++)rig.paint(p,{...opts,charge:1},1/60)
  expect(rig.pelvis.position.y).toBeLessThan(-.17)
  expect(strip(rig.root)).not.toEqual(beforePose)
  expect(localSole(rig,0).y).toBeCloseTo(-.45,4)
  expect(localSole(rig,1).y).toBeCloseTo(-.45,4)
  const support=rig.root.localToWorld(new T.Vector3(0,-.45,0))
  expect(support.x).toBeCloseTo(p.x,8)
  expect(support.y).toBeCloseTo(p.y,8)
  expect(rig.root.scale.x).toBeGreaterThan(1.2)
  expect(rig.root.rotation.z).toBe(p.rot)
  expect(JSON.stringify(p)).toBe(before)
})

test('lead and trailing legs pose differently in flight, with no mutation to the clip samples',()=>{
  const p=Object.freeze({...ground(),vx:5,vy:12,grounded:false,safe:false})
  const rig=createNaraRig(new T.Scene())
  for(let i=0;i<10;i++)rig.paint(p,opts,1/60)
  expect(Math.abs(localSole(rig,0).y-localSole(rig,1).y)).toBeGreaterThan(.04)
  expect(Math.abs(rig.arms[0].elbow.rotation.z-rig.arms[1].elbow.rotation.z)).toBeGreaterThan(.2)
})

test('replay seek ignores live aim and input order for the complete joint transform tree',()=>{
  const rig=createNaraRig(new T.Scene()),p=ground()
  const at={...opts,replay:true,clock:3.9}
  rig.paint(p,at,.031)
  const initial=strip(rig.root)
  rig.paint({...p,vx:-7,vy:14,grounded:false},{...at,clock:6.1},.042)
  rig.paint(p,{...at,aim:-1.17},.007)
  expect(strip(rig.root)).toEqual(initial)
})


test('the first genuine landing immediately plants a boot despite filtered flight targets',()=>{
  const rig=createNaraRig(new T.Scene()),p=ground()
  for(let i=0;i<10;i++)rig.paint({...p,vx:5,vy:12,grounded:false,safe:false},opts,1/60)
  rig.paint({...p,impact:8},opts,1/60)
  expect(Math.min(localSole(rig,0).y,localSole(rig,1).y)).toBeCloseTo(-.45,5)
})
