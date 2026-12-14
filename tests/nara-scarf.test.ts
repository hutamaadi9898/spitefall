import {expect,test} from 'vitest'
import * as T from 'three'
import {createNaraRig} from '../src/nara-rig'

const base={x:4,y:3.4,vx:0,vy:0,rot:0,grounded:true,safe:true,impact:0,surface:'concrete'}
const opts={aim:.27,charge:0,reduce:false,relics:[] as string[]}
const dt=1/60
const angles=(r:ReturnType<typeof createNaraRig>)=>r.scarf.map(p=>[p.rotation.x,p.rotation.y,p.rotation.z])

test('scarf shoulder, mid and fringe are a real linked fabric chain under torso',()=>{
  const rig=createNaraRig(new T.Scene())
  const [shoulder,mid,fringe]=rig.scarf
  expect(shoulder.parent).toBe(rig.torso)
  expect(mid.parent).toBe(shoulder)
  expect(fringe.parent).toBe(mid)
})

test('cloth follows launch and descent without mutating pose or leaving its visual envelope',()=>{
  const rig=createNaraRig(new T.Scene())
  rig.paint(Object.freeze(base),opts,dt)
  const idle=angles(rig)
  for(const vy of [17,12,0,-8,-18,0]){
    const p=Object.freeze({...base,vy,grounded:vy===0,vx:4})
    for(let k=0;k<12;k++)rig.paint(p,opts,dt)
    const tail=rig.root.worldToLocal(rig.scarf[2].localToWorld(new T.Vector3(-.119,0,0)))
    expect(Math.abs(tail.x)).toBeLessThan(.55)
    expect(tail.y).toBeGreaterThan(-.45)
    expect(tail.y).toBeLessThan(.77)
    if(vy===17)expect(angles(rig)).not.toEqual(idle)
  }
})

test('reduced motion keeps the scarf still and a replay seek reproduces every joint angle',()=>{
  const rig=createNaraRig(new T.Scene())
  rig.paint(base,{...opts,reduce:true},dt)
  const still=angles(rig)
  const flight={...base,grounded:false,vy:12,vx:4}
  rig.paint(flight,{...opts,reduce:true},dt)
  expect(angles(rig)).toEqual(still)
  rig.paint(flight,{...opts,replay:true,clock:1.25},dt)
  const at=angles(rig)
  rig.paint({...flight,vy:-18,vx:-3},{...opts,replay:true,clock:6.35},.032)
  rig.paint(flight,{...opts,replay:true,clock:1.25,aim:-1.12},.014)
  expect(angles(rig)).toEqual(at)
})
