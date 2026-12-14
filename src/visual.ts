import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Platform} from './tower'

type Player = {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  grounded: boolean
  safe: boolean
  impact: number
  surface: string
}
type Options = {
  charge: number
  aim: number
  preview: boolean
  reduce: boolean
  quality: string
  relics: (string | null)[]
  dt: number
  hidden?: Set<number>
  breaking?: Map<number,number>
  collected?: Set<string>
  gate?: {x:number,y:number,name:string} | null
  tilt?: number
  previewSpeed?: number
  gravity?: number
}

import spec from './data/biomes-and-chunks.json'

const clamp = T.MathUtils.clamp
const tau = Math.PI * 2
const surfaceNames = ['concrete','steel','ice','glass','bounce_pad','crumble'] as const

function painter(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}

function canvasMap(c: CanvasRenderingContext2D, repeat = false) {
  const t = new T.CanvasTexture(c.canvas)
  t.colorSpace = T.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}

function surfaceMap(kind: string) {
  const c = painter(512,512)
  let seed = 157
  function random() {
    seed = Math.imul(seed,1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  function line(x:number,y:number,x2:number,y2:number,color:string,width=1) {
    c.strokeStyle=color
    c.lineWidth=width
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x2,y2)
    c.stroke()
  }
  c.fillStyle = '#ddd'
  c.fillRect(0,0,512,512)
  for (let i=0;i<1250;i++) {
    const x=random()*512, y=random()*512
    c.fillStyle=i%2?'#0000000b':'#ffffff33'
    c.fillRect(x,y,kind==='steel'?170:random()*25,random()*8)
  }
  if (kind==='concrete' || kind==='crumble') {
    for(let x=0;x<512;x+=128) {
      line(x,0,x,512,'#414042a8',6)
      line(x+2,0,x+2,512,'#ffffffaa',2)
      for(let y=55;y<512;y+=200) for(const dx of [17,110]) {
        c.fillStyle='#565656'
        c.beginPath()
        c.arc(x+dx,y,8,0,tau)
        c.fill()
      }
    }
  }
  if(kind==='steel'||kind==='bounce_pad') {
    c.fillStyle='#777'
    c.fillRect(0,0,512,75)
    c.fillRect(0,443,512,69)
    for(let x=-128;x<610;x+=64) line(x,0,x+160,512,'#333333',28)
  }
  if(kind==='ice') {
    for(let i=0;i<36;i++) {
      const x=random()*512,y=random()*512
      c.fillStyle=i%2?'#ffffffaa':'#35566c30'
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+random()*130,y-175*random())
      c.lineTo(x+25,y+random()*140)
      c.fill()
    }
  }
  if(kind==='glass') {
    for(let x=-200;x<600;x+=142) line(x,512,x+132,0,'#ffffffa0',32)
    c.strokeStyle='#553f32'
    c.lineWidth=20
    c.strokeRect(0,0,512,512)
  }
  if(kind==='crumble') {
    for(let j=0;j<4;j++) {
      let x=55+j*128
      for(let y=0;y<512;y+=85) {
        const nx=x+random()*68-34
        line(x,y,nx,y+85,'#301b14',8)
        line(x,y,x+24,y-46,'#4c2d1c',4)
        x=nx
      }
    }
  }
  return canvasMap(c,true)
}

function skyMap() {
  const c = painter(512,512)
  const g = c.createLinearGradient(0,0,0,512)
  g.addColorStop(0,'#a6abbd')
  g.addColorStop(0.33,'#fff7dd')
  g.addColorStop(0.68,'#b79888')
  g.addColorStop(1,'#443638')
  c.fillStyle=g
  c.fillRect(0,0,512,512)
  for (let i=0;i<43;i++) {
    const x=(i*137)%512, y=90+(i*51)%210
    c.fillStyle='#11131d20'
    c.fillRect(x,y,14+(i*29)%63,512-y)
    c.fillRect(x+6,y-48,2,49)
  }
  return canvasMap(c)
}

function signMap(words:string, arrow=false) {
  const c=painter(768,192)
  c.fillStyle=arrow?'#fff3c7':'#e3dbcb'
  c.textAlign='center'
  c.textBaseline='middle'
  c.font=arrow?'700 95px "Barlow Condensed", sans-serif':'700 166px "Barlow Condensed", sans-serif'
  c.fillText(words,384,arrow?65:101,750)
  if(arrow) {
    c.strokeStyle='#ffc56b'
    c.lineWidth=13
    c.beginPath()
    c.moveTo(337,129)
    c.lineTo(384,169)
    c.lineTo(431,129)
    c.stroke()
  }
  return canvasMap(c)
}

function glowMap() {
  const c=painter(128,128)
  const g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#ffffffff')
  g.addColorStop(.2,'#ffffff9a')
  g.addColorStop(.55,'#ffffff2c')
  g.addColorStop(1,'#ffffff00')
  c.fillStyle=g
  c.fillRect(0,0,128,128)
  return canvasMap(c)
}

export function createVisual(canvas: HTMLCanvasElement, platforms: Platform[]) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const camera=new T.PerspectiveCamera(46,1,.3,180)
  const scene=new T.Scene()
  const fog=scene.fog=new T.FogExp2(0x312622,.015)
  const sky=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:skyMap(),fog:false}))
  scene.background=new T.Color(0x453630)
  scene.add(sky)
  const sun=new T.DirectionalLight(0xffcd9a,2.45)
  const hemi=new T.HemisphereLight(0xfff3e5,0x6e5752,1.6)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:1,far:66})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.035
  sun.shadow.bias=-.0003
  scene.add(sun,sun.target,hemi)
  const themes=spec.biomes.map((b,i)=>({
    fog:new T.Color(b.fogHex), bg:new T.Color(b.backgroundHex),
    sun:new T.Color(b.sunHex).lerp(new T.Color(0xffffff),.34),
    sky:new T.Color(b.ambientSkyHex).lerp(new T.Color(0xffffff),.60),
    ground:new T.Color(b.ambientGroundHex).lerp(new T.Color(0xb29074),.36),
    opening:new T.Color([0xffc27a,0x8becff,0xffca53,0xc3e7ff][i]),
    haze:b.fogDensity*.86
  }))
  const box=new T.BoxGeometry(1,1,1)
  const dummy=new T.Object3D()
  const swatch=new T.Color()
  function batch(mat:T.Material,n:number,geo:T.BufferGeometry=box,lit=false) {
    const b=new T.InstancedMesh(geo,mat,n)
    b.frustumCulled=false
    b.castShadow=lit
    b.receiveShadow=lit
    b.count=0
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(b)
    return b
  }
  function part(b:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,color:number=0xffffff,angle=0) {
    const i=b.count
    if(i>=b.instanceMatrix.count)return
    dummy.position.set(x,y,z)
    dummy.rotation.z=angle
    dummy.scale.set(w,h,d)
    dummy.updateMatrix()
    b.setMatrixAt(i,dummy.matrix)
    b.setColorAt(i,swatch.setHex(color))
    b.count++
  }
  function flush(b:T.InstancedMesh) {
    b.visible=b.count>0
    b.instanceMatrix.needsUpdate=true
    if(b.instanceColor)b.instanceColor.needsUpdate=true
  }
  const depth=batch(new T.MeshLambertMaterial(),680)
  const holes=batch(new T.MeshBasicMaterial({color:0x9b8973}),196)
  const frame=batch(new T.MeshStandardMaterial({roughness:.74}),700)
  const lights=batch(new T.MeshBasicMaterial(),480)
  const decks=surfaceNames.map((k,i)=>{
    const texture=surfaceMap(k)
    const def=spec.surfaceMaterials[k]
    return batch(new T.MeshStandardMaterial({
      color:[0xe3ded0,0xffb337,0x9fe9ff,0xffb64a,0xff487b,0xe78d55][i],
      map:texture, roughness:def.roughness, metalness:Math.min(.24,def.metalness),
      emissive:[0x191919,0x231807,0x285065,0x6b2f07,0x700e2b,0x351a0c][i]
    }),84,box,true)
  })
  const lip=[0xe8e0cb,0xdcb35f,0xc9faff,0xffda73,0xff90b6,0xd99264]
  const strut=[0x665f5b,0x38424c,0x428caa,0x7f4937,0x8c1942,0x8d4434]
  const badges:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[]=[]
  function plaque(txt:string,x:number,y:number,z:number,w:number,alpha:number,arrow=false) {
    const m=new T.Mesh(new T.PlaneGeometry(w,w/4),new T.MeshBasicMaterial({map:signMap(txt,arrow),transparent:true,depthWrite:false,opacity:alpha}))
    m.position.set(x,y,z)
    scene.add(m)
    badges.push(m)
    return m
  }
  const hint=plaque('DRAG TO LAUNCH',0,-1.15,1.37,5.45,.94,true)
  for(let i=1;i<=10;i++)plaque(i*50+'M',i%2?6.4:-6.4,i*50+1,-6.08,7.4,.56)
  const base=platforms.find(p=>Math.abs(p.y)<.5)
  const baseX=base?.x??0
  const baseY=base?.y??0
  hint.position.set(baseX,baseY-1.62,1.482)
  const glow=glowMap()
  const vent=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff952d,transparent:true,opacity:.26,blending:T.AdditiveBlending,depthWrite:false}))
  vent.scale.set(25,14,1)
  scene.add(vent)
  function industry(row:number) {
    depth.count=holes.count=0
    for(let col=-4;col<=4;col++) {
      const x=col*7
      const front=(col%2===0?-20:-13)
      part(depth,x,row*15,front,4.9,154,5,0x4b4444)
      part(depth,x-1.35,row*15,front+2.75,.25,154,.55,0x23292f)
      part(depth,x+1.5,row*15,front+2.75,.16,154,.5,0x25252a)
      part(depth,x+2.3,row*15,front+2.55,.07,154,.1,0xd3a66d)
      for(let i=row-4;i<=row+4;i++) {
        const y=i*15
        part(depth,x,y,front+3,5.2,.36,.5,0x474341)
        part(depth,x,y-.55,front+3,5.2,.15,.5,0x373638)
        part(depth,x,y+7.2,front+2.6,3.6,8.2,.2,0x242329)
        part(depth,x,y+7.2,front+2.8,.24,8.2,.31,0x615047)
        part(holes,x-1,y+10.8,front+2.9,1.3,.11,.14,0xe39651)
        part(holes,x+1,y+10.8,front+2.9,1.3,.11,.14,0xe39651)
        part(depth,x+3.45,y+7.5,front+.4,.44,16.6,.9,0x423b39,i%2?.436:-.436)
      }
    }
    flush(depth)
    flush(holes)
  }
  const rays=painter(512,512)
  for(let i=0;i<4;i++) {
    const u=90+i*84
    const ray=rays.createLinearGradient(u,0,u+80,512)
    ray.addColorStop(0,'#fff5e5b4')
    ray.addColorStop(.48,'#ffedb74b')
    ray.addColorStop(1,'#ffb96800')
    rays.fillStyle=ray
    rays.beginPath()
    rays.moveTo(u,0)
    rays.lineTo(u+(i===2?11:39),0)
    rays.lineTo(u-80,512)
    rays.lineTo(u-(i===2?110:168),512)
    rays.fill()
  }
  const shafts=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:canvasMap(rays),transparent:true,opacity:.30,blending:T.AdditiveBlending,depthWrite:false}))
  scene.add(shafts)
  const dust=batch(new T.MeshBasicMaterial({transparent:true,opacity:.65,depthWrite:false}),80,new T.OctahedronGeometry(1))
  const crystals=batch(new T.MeshLambertMaterial(),132,new T.ConeGeometry(1,1,5))
  const arches=batch(new T.MeshLambertMaterial(),32,new T.TorusGeometry(1,.047,5,22))
  function architecture(row:number){
    crystals.count=arches.count=0
    for(let j=row-3;j<=row+3;j++) {
      const worldY=j*15
      const zone=clamp(Math.floor(worldY/125),0,3)
      if(zone===0) {
        for(let i=-1;i<2;i+=2) {
          const u=i*7.5
          part(arches,u,worldY+7,-9.4,2.11,2.11,2.11,0x765444)
          part(arches,u,worldY+7,-9.4,1.72,1.72,1.72,0x583f39)
          for(let k=0;k<5;k++)part(middle,u,worldY+7,-9.64,.126,3.46,.11,0x423c3a,k*Math.PI/5)
        }
      }else if(zone===1){
        for(let i=0;i<15;i++){
          const v=(i*13+j*9)%19
          const h=.9+(v%7)*.59
          const x=(i<7?-10.6:3.7)+(i%8)*.96
          part(crystals,x,worldY+1-h*.5,-7.1,.25+v*.02,h,.41,0x87bbc8,Math.PI+.034*(v-9))
        }
      }else if(zone===2){
        for(let i=-1;i<2;i+=2){
          part(middle,i*6.75,worldY+6.6,-9.1,.24,12,.45,0x9a6730,i*.53)
          part(middle,i*6.75,worldY+6.6,-9.1,.24,12,.45,0x9a6730,-i*.53)
          part(crystals,i*6.75,worldY+6.6,-8.9,1.42,6,1.42,0xba7d32,Math.PI)
          part(crystals,i*6.75,worldY+11.1,-8.9,1.42,3,1.42,0xe5a946)
        }
      }else{
        for(let i=-1;i<2;i+=2){
          part(crystals,i*9.5,worldY+6,-9,1.75,12,1.75,0xc2bda6)
          part(arches,i*10,worldY+10.7,-11,3.98,3.98,3.98,0xe6c98b)
        }
      }
    }
    flush(crystals)
    flush(arches)
  }
  const middle=batch(new T.MeshLambertMaterial(),580)
  function shaft(row:number) {
    middle.count=0
    for(const s of [-1,1]) {
      part(middle,s*13.9,row*15,-4,3.8,156,8,0x4d4943)
      part(middle,s*12.65,row*15,.35,.56,156,.85,0x2f3437)
      part(middle,s*12.22,row*15,.25,.10,156,.55,0xbe6834)
      part(middle,s*10.9,row*15,-5.8,1.45,156,2,0x46423e)
      part(middle,s*10.46,row*15,-4.74,.16,156,.31,0x211e24)
      part(middle,s*9.6,row*15,-4.8,.115,156,.16,0x1e2024)
      part(middle,s*9.28,row*15,-4.8,.042,156,.085,0x342a23)
      for(let i=row-4;i<=row+4;i++) {
        const y=i*15
        part(middle,s*14.2,y+1.5,1.3,4.2,1.45,2,0x333237)
        part(middle,s*14.2,y+1.8,2.32,4.2,.10,.16,0x524946)
        part(middle,s*10.48,y+2,-4.64,2.5,.72,1.23,0x65605a)
        part(middle,s*7.5,y+5,-8,.34,10,1,0x49423e,s*-.655)
        part(middle,s*7.5,y+5,-7.55,.42,9.9,.16,0x353538,s*-.655)
        part(middle,s*7.75,y+1.1,-7,9.7,.4,1.25,0x443935)
        part(middle,s*7.75,y+1.32,-6.29,9.7,.05,.08,0x625647)
        for(let k=0;k<7;k++)part(middle,s*(3.7+k*1.36),y+1.83,-6.32,.055,1,.08,0x504945)
        part(middle,s*7.6,y+2.28,-6.32,9.6,.062,.08,0x574b42)
      }
    }
    part(middle,baseX,baseY-8.22,-.4,Math.max(7,base?.w??7),14.8,3.43,0x484241)
    for(let j=-3;j<=3;j++){
      const u=baseX+j*3.42
      part(middle,u,baseY-6.3,1.354,3.35,7.45,.1,0x322f2e)
      part(middle,u,baseY-6.3,1.407,3.04,7.32,.08,0x25252a)
      part(middle,u,baseY-2.69,1.46,2.84,.073,.045,0x725947)
      for(let i=0;i<8;i++)part(middle,u,baseY-3.17-i*.35,1.45,2.35,.15,.06,0x383537)
      if(Math.abs(j)>1){
        part(middle,u,baseY-1.7,1.345,3.3,1.23,.05,0x373536)
        for(let i=0;i<4;i++)part(middle,u-.64+i*.428,baseY-1.72,1.39,.14,.66,.031,0x594e3d,-.48)
        for(let k=-1;k<2;k+=2)part(middle,u+k*1.46,baseY-1.73,1.4,.088,.088,.07,0x827360)
      }
    }
    part(middle,baseX,baseY-2.42,1.31,Math.max(7,base?.w??7),.14,.14,0x222324)
    for(let i=1;i<=10;i++)part(middle,i%2?6.4:-6.4,i*50+1,-6.8,8.05,3.35,1.2,0x363431)
    architecture(row)
    flush(middle)
  }
  const gems=batch(new T.MeshStandardMaterial({color:0xffdf5b,emissive:0xe49805,roughness:.34}),24,new T.OctahedronGeometry(.37))
  const gates=batch(new T.MeshStandardMaterial({color:0xffffff,roughness:.7}),8,new T.CylinderGeometry(.84,.62,1,12))
  function ledges(p:Player,o:Options,time:number) {
    frame.count=lights.count=gems.count=gates.count=0
    for(let i=0;i<6;i++)decks[i].count=0
    let next=Infinity
    if(p.grounded){
      for(let j=0;j<platforms.length;j++){
        const a=platforms[j]
        if(a.y>p.y+.7&&a.y<p.y+6.4&&!a.shard&&!o.hidden?.has(j)&&a.y<next)next=a.y
      }
    }
    for(let i=0;i<platforms.length;i++) {
      const a=platforms[i]
      if(a.y<p.y-36||a.y>p.y+51||o.hidden?.has(i))continue
      const t=Math.max(0,surfaceNames.indexOf(a.surface as typeof surfaceNames[number]))
      const angle=a.slope*Math.PI/180
      const ca=Math.cos(angle),sa=Math.sin(angle)
      const broken=o.breaking?.get(i)
      const x=a.x+(broken&&!o.reduce?.025*Math.sin(time*87):0)
      const y=a.y
      const u=x+sa*a.h*.5,v=y-ca*a.h*.5
      const h=a.h,w=a.w
      part(decks[t],u,v,0,w,h,2.55,0xffffff,angle)
      part(frame,x+sa*.055,y-ca*.055,1.305,w,.11,.1,lip[t],angle)
      part(frame,x+sa*(h-.04),y-ca*(h-.04),1.298,w,.095,.08,strut[t],angle)
      part(frame,x+sa*(h+.055),y-ca*(h+.055),-.08,w*.92,.14,2.28,0x28262b,angle)
      if(t===1||t===4)part(frame,u,v,1.31,w*.70,h*.68,.1,strut[t],angle)
      if(t===1){
        part(frame,u,v,1.38,w*.57,.065,.056,0x15181d,angle)
        for(let j=0;j<3;j++) {
          const d=w*.26*(j-1)
          part(frame,u+ca*d,v+sa*d,1.385,.1,h*.69,.07,0x7a8991,angle)
        }
      }
      if(broken!==undefined) {
        for(let j=0;j<6;j++) {
          const k=w*(j/6-.4)
          part(frame,u+ca*k,v+sa*k,1.397,.063,h*.78,.04,0x3a1b1b,angle+(j%2?-.42:.41))
        }
        part(lights,x,y+.035,1.35,Math.max(.05,w*broken/(t===3?1.2:.8)),.06,.045,0xff5531,angle)
      }
      for(let side=-1;side<=1;side+=2) {
        const k=side*(w*.5-.12)
        part(frame,u+ca*k,v+sa*k,1.336,.16,h*.92,.1,strut[t],angle)
        part(lights,x+ca*k+sa*.086,y+sa*k-ca*.086,1.397,.14,.08,.065,0xffe096,angle)
      }
      if(t===4) {
        for(let j=-1;j<=1;j++)for(let side=-1;side<=1;side+=2) {
          const k=w*j*.18+.078*side
          part(lights,u+k*ca,v+k*sa,1.40,.22,.055,.05,0xffecb9,angle-side*.69)
        }
      }
      if(a.y===next) {
        part(lights,x+sa*.038,y-ca*.038,1.369,w-.22,.057,.055,0xfff3c5,angle)
        for(let side=-1;side<=1;side+=2) {
          const k=side*(w*.5-.16)
          part(lights,x+ca*k+sa*.14,y+sa*k-ca*.14,1.399,.059,.24,.064,0xfff3c5,angle)
        }
      }
      if(t===0&&w<10) {
        for(let j=-1;j<=1;j+=2) {
          const k=j*w*.32
          part(frame,u+k*ca,v+k*sa,1.348,.083,.083,.054,0x45403b,angle)
        }
      }
      if(a.shard&&!o.collected?.has(a.id)){
        part(lights,x+sa*.053,y-ca*.053,1.369,w-.22,.084,.055,0xffad29,angle)
        const fy=y+1.21+(o.reduce?0:.09*Math.sin(time*2.8))
        part(gems,x,fy,0,.88,1.4,.87,0xffffff,o.reduce?0:Math.sin(time*1.8)*.24)
        for(let j=0;j<4;j++){
          const k=j*Math.PI*.5+(o.reduce?0:time*.55)
          part(lights,x+Math.cos(k)*.53,fy+Math.sin(k)*.67,.2,.042,.085,.045,0xffe474,k-Math.PI/2)
        }
      }
    }
    if(o.gate&&Math.abs(o.gate.y-p.y)<37) {
      const {x,y}=o.gate
      part(gates,x,y,0,1.3,1.55,1.3,0x673731)
      part(gates,x,y+.6,0,1.45,.22,1.45,0xe8a745)
      part(gates,x,y-.72,0,1.12,.19,1.12,0xe47336)
      part(lights,x,y,1.06,1.46,.12,.07,0xff5228)
      for(let j=-1;j<=1;j+=2)part(frame,x+j*.55,y+5,-1.03,.065,9.2,.068,0x382b2a)
    }
    for(let i=0;i<6;i++)flush(decks[i])
    flush(frame)
    flush(lights)
    flush(gates)
    flush(gems)
  }

  const crawler=new T.Group()
  const chassis=new T.Group()
  crawler.add(chassis)
  scene.add(crawler)
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.56})
  const armor=new T.MeshStandardMaterial({vertexColors:true,metalness:.17,roughness:.61})
  const glowSteel=new T.MeshBasicMaterial({vertexColors:true,fog:false})
  const sensor=new T.MeshBasicMaterial({color:0xc5ffeb,fog:false})
  const springMetal=new T.MeshStandardMaterial({color:0xc1a998,metalness:.27,roughness:.44})
  const armMetal=new T.MeshStandardMaterial({color:0x403b3d,metalness:.28,roughness:.57})
  function model(parent:T.Object3D,geometry:T.BufferGeometry,material:T.Material,x=0,y=0,z=0,casts=false){
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(x,y,z)
    mesh.castShadow=casts
    parent.add(mesh)
    return mesh
  }
  type Piece={geo:T.BufferGeometry;x:number;y:number;z:number;color:number;angle?:number}
  const block=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0):Piece=>
    ({geo:new T.BoxGeometry(w,h,d),x,y,z,color,angle})
  function panel(x:number,y:number,z:number,w:number,h:number,d:number,cut:number,color:number,angle=0):Piece{
    const c=Math.min(cut,w*.39,h*.39)
    const a=w*.5,b=h*.5
    const shape=new T.Shape()
    shape.moveTo(-a+c,b)
    shape.lineTo(a-c,b)
    shape.lineTo(a,b-c)
    shape.lineTo(a,-b+c)
    shape.lineTo(a-c,-b)
    shape.lineTo(-a+c,-b)
    shape.lineTo(-a,-b+c)
    shape.lineTo(-a,b-c)
    shape.closePath()
    const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:1})
    geo.translate(0,0,-d*.5)
    return {geo,x,y,z,color,angle}
  }
  function assembly(parent:T.Object3D,mat:T.Material,pieces:Piece[],casts=false){
    const geos=pieces.map(({geo,x,y,z,color,angle})=>{
      const g=geo.index?geo.toNonIndexed():geo
      if(angle)g.rotateZ(angle)
      g.translate(x,y,z)
      const n=g.getAttribute('position').count
      const tint=new T.Color(color)
      const data=new Float32Array(n*3)
      for(let i=0;i<n;i++)tint.toArray(data,i*3)
      g.setAttribute('color',new T.BufferAttribute(data,3))
      if(g!==geo)geo.dispose()
      return g
    })
    const geo=mergeGeometries(geos,false)!
    geos.forEach(g=>g.dispose())
    return model(parent,geo,mat,0,0,0,casts)
  }
  assembly(chassis,metal,[
    panel(0,.198,0,1.06,.50,.81,.11,0x242a2e),
    panel(0,.12,.402,.92,.33,.08,.055,0x111b22),
    panel(0,-.067,0,.76,.14,.65,.042,0x322e2c),
    block(0,.027,.467,.34,.041,.03,0x534b45),
    block(0,-.015,.448,.27,.044,.034,0x2c2825),
    block(-.45,.075,.43,.099,.16,.094,0x59463c),
    block(.45,.075,.43,.099,.16,.094,0x59463c),
    block(-.41,.302,.437,.14,.075,.059,0x222a2e),
    block(.41,.302,.437,.14,.075,.059,0x222a2e)
  ],true)
  assembly(chassis,armor,[
    panel(0,.405,-.005,.99,.19,.83,.064,0xc15c3b),
    panel(0,.421,.412,.91,.118,.105,.05,0xe4814b),
    panel(0,.483,-.011,.71,.059,.57,.023,0xe38d5a),
    panel(-.461,.191,.008,.191,.37,.868,.056,0xbe5939),
    panel(.461,.191,.008,.191,.37,.868,.056,0xbe5939),
    block(-.48,.204,.452,.073,.155,.025,0xed925c),
    block(.48,.204,.452,.073,.155,.025,0xed925c),
    block(-.36,.059,.47,.14,.041,.036,0x9f572f),
    block(.36,.059,.47,.14,.041,.036,0x9f572f),
    block(0,.455,.469,.34,.016,.012,0xeeb572),
    block(.329,.457,.466,.05,.019,.011,0xf1bd81),
    block(-.329,.457,.466,.05,.019,.011,0xf1bd81)
  ],true)
  assembly(chassis,glowSteel,[
    panel(0,.217,.458,.757,.134,.033,.033,0x154646),
    panel(0,.217,.480,.678,.079,.018,.026,0x60d9c0),
    block(0,.211,.489,.600,.027,.015,0xbaedda),
    block(-.398,.090,.488,.045,.028,.031,0xffa15f),
    block(.398,.090,.488,.045,.028,.031,0xffa15f)
  ])
  const slit=model(chassis,new T.BoxGeometry(.465,.021,.015),sensor,0,.224,.495)
  const legs=[-1,1].map(side=>{
    const foot=new T.Group()
    crawler.add(foot)
    assembly(foot,metal,[
      panel(0,.024,0,.288,.134,.696,.039,0x333c43),
      block(0,-.014,.017,.260,.040,.661,0x131919),
      block(0,.053,.334,.227,.040,.068,0xc7bda8)
    ],true)
    assembly(foot,armor,[
      panel(0,.083,.185,.232,.071,.267,.019,0x923e27),
      block(0,.024,.364,.223,.021,.023,0xddd1b2)
    ])
    const arm=model(crawler,new T.BoxGeometry(.106,1,.144),armMetal,0,0,.24)
    const spring=model(crawler,new T.CylinderGeometry(.043,.046,1,8),springMetal,0,0,.317)
    const cap=assembly(foot,metal,[
      ...[-.041,0,.041].map(y=>block(0,.126+y,.31,.111,.018,.106,0xd1c2ae))
    ])
    return {foot,arm,spring,cap,side}
  })
  const fittings=[
    panel(0,.026,.0,.248,.13,.54,.042,0xffffff),
    panel(0,.017,.0,.17,.288,.39,.038,0xffffff),
    panel(0,.017,.0,.17,.288,.39,.038,0xffffff),
    panel(0,0,.0,.34,.16,.37,.035,0xffffff)
  ]
  const mounts=fittings.map((f,i)=>{
    const m=model(chassis,f.geo,metal)
    const [x,y,z]=([
      [0,.535,-.022],[-.48,.149,.29],[.48,.149,.29],[0,.005,.405]
    ] as const)[i]
    m.position.set(x,y,z)
    return m
  })
  const rimMats=[0xffca57,0x54daca,0xe16754,0x80bafe,0xb9e97b,0xfb8c55].map(color=>new T.MeshStandardMaterial({color,roughness:.46,metalness:.18,emissive:new T.Color(color).multiplyScalar(.22)}))
  let compression=0
  function character(p:Player,o:Options,dt:number){
    const q=clamp(o.charge,0,1)
    const contact=p.grounded?clamp((p.impact-2)*.024,0,.54):0
    compression=o.reduce?0:Math.max(contact,compression*Math.exp(-11*dt))
    const squat=clamp(q*.152+compression*.18,0,.175)
    const flight=p.grounded?0:clamp(-p.vy*.004,-.054,.054)
    crawler.position.set(p.x,p.y+.45,0)
    crawler.rotation.z=p.rot
    chassis.position.y=-squat+flight*.6
    for(const {foot,arm,spring,cap,side} of legs){
      const lowerX=side*(.36+squat*.19+(o.reduce?0:flight*.38))
      const lowerY=-.411+(p.grounded?0:.082+side*clamp(p.vx*.004,-.034,.034)+flight*.34)
      const upperX=side*.335,upperY=.047+chassis.position.y
      const dx=upperX-lowerX,dy=upperY-lowerY-.092
      const length=Math.hypot(dx,dy)
      foot.position.set(lowerX,lowerY,0)
      foot.rotation.z=p.grounded||o.reduce?0:side*(.16+flight*2.3)
      arm.position.set(lowerX+dx*.5,lowerY+.092+dy*.5,.234)
      arm.rotation.z=-Math.atan2(dx,dy)
      arm.scale.y=length
      spring.position.set(lowerX+dx*.548,lowerY+.092+dy*.548,.328)
      spring.rotation.z=arm.rotation.z
      spring.scale.y=Math.max(.04,length*.76)
      cap.position.y=length*.09
    }
    sensor.color.setHex(o.charge>1?0xffecaa:q>.42?0xe3fff2:0xb8ffe8)
    slit.scale.x=1+.25*q
    for(let n=0;n<4;n++) {
      const id=o.relics[n]
      mounts[n].visible=!!id
      if(!id)continue
      const k=(id.charCodeAt(0)+id.length)%rimMats.length
      mounts[n].material=rimMats[k]
    }
  }
  const dots=batch(new T.MeshBasicMaterial({fog:false,depthTest:false}),14,new T.SphereGeometry(1,7,5))
  dots.renderOrder=20
  function trajectory(p:Player,o:Options) {
    dots.count=0
    if(o.preview) {
      const speed=o.previewSpeed??((5.5+12*clamp(o.charge,.15,1))*(o.charge>1?1.1:1))
      const vx=speed*Math.sin(o.aim),vy=speed*Math.cos(o.aim)
      const g=Math.abs(o.gravity||24)
      const span=.7*vy/g
      for(let i=0;i<14;i++) {
        const u=(i+1)/14, t=u*span, r=(.087-.052*u)
        part(dots,p.x+vx*t,p.y+.53+vy*t-.5*g*t*t,.6,r,r,r,i>10?0xff9b3e:0xfff5cc)
      }
    }
    flush(dots)
  }
  const sparks=batch(new T.MeshBasicMaterial({fog:false}),44,new T.OctahedronGeometry(1))
  const puff=new T.Mesh(new T.RingGeometry(.81,1,26),new T.MeshBasicMaterial({color:0xffdc8e,transparent:true,depthWrite:false,side:T.DoubleSide}))
  puff.rotation.x=-Math.PI/2
  scene.add(puff)
  let impactTime=10,impactX=0,impactY=0
  function burst(p:Player,o:Options,dt:number){
    impactTime+=dt
    if(p.impact>16&&impactTime>.28&&!o.reduce) {
      impactX=p.x
      impactY=p.y+.13
      impactTime=0
    }
    sparks.count=0
    puff.visible=impactTime<.43&&!o.reduce
    if(puff.visible) {
      const t=impactTime
      puff.position.set(impactX,impactY,0)
      puff.scale.setScalar(.5+t*6)
      puff.material.opacity=(.43-t)*1.5
      for(let i=0;i<36;i++) {
        const a=i*2.39996,v=2+(i*13)%6
        const s=(.46-t)*.107
        part(sparks,impactX+Math.cos(a)*v*t,impactY+(2+(i*9)%7)*t-11*t*t,Math.sin(a)*v*t,s,3*s,s,i%3===0?0xffffff:0xffbc46,a+5*t)
      }
    }
    if(!p.grounded&&!o.reduce&&Math.hypot(p.vx,p.vy)>10)for(let i=1;i<=8;i++){
      const t=i*.01,side=i%2===0?-1:1
      const r=(9-i)*.006, x=p.x+side*.23-p.vx*t
      const y=p.y+.30-p.vy*t-3*t*t
      part(sparks,x,y,.13,r,r*(p.vy<-12?2.9:2.15),r,i<4?0x8dfadc:0x478775,Math.atan2(-p.vx,p.vy))
    }
    flush(sparks)
  }
  let time=0,fallTime=0,fall=0,viewRow=-999,cx=0,cy=0,cz=19.5,roll=0,started=false
  let width=0,height=0,pixelRatio=0
  const look=new T.Vector3()
  const tint=new T.Color()
  function render(p:Player,o:Options) {
    const dt=clamp(o.dt,0,.1)
    time+=dt
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight)
    const ratio=Math.min(devicePixelRatio,o.quality==='native'?3:o.quality==='low'?1:1.5)
    if(w!==width||h!==height||ratio!==pixelRatio) {
      width=w
      height=h
      pixelRatio=ratio
      renderer.setPixelRatio(ratio)
      renderer.setSize(w,h,false)
      renderer.shadowMap.enabled=o.quality!=='low'
      camera.aspect=w/h
      camera.updateProjectionMatrix()
      started=false
    }
    const snap=!started||Math.abs(cy-p.y)>24
    const blend=snap?1:1-Math.exp(-8*dt)
    if(p.vy<-12)fallTime+=dt
    else fallTime=0
    const targetFall=!o.reduce&&fallTime>.35?1:0
    fall+=(targetFall-fall)*(snap?1:1-Math.exp(-5*dt))
    const q=o.reduce?0:clamp(o.charge,0,1)
    const a=camera.aspect
    const fit=Math.max(19.5,17.7/Math.max(.30,a))
    const dz=fit-1.2*q+fall*13.5
    const horizontal=clamp((1.42-a)*.72,0,.42)
    const x=clamp(p.x*(.45+horizontal)+1.8*q*Math.sin(o.aim),-8.5,8.5)
    const y=p.y+2.4+clamp((1.05-a)*4,0,2.25)+q*1.8*Math.cos(o.aim)+clamp(p.vy*.13,-5,1.4)
    cx+=(x-cx)*blend
    cy+=(y-cy)*blend
    cz+=(dz-cz)*blend
    roll+=((o.reduce?0:o.tilt??0)-roll)*blend
    started=true
    const shake=o.reduce?0:Math.max(0,.2-impactTime)*.52
    camera.position.set(cx+shake*Math.cos(time*158),cy+cz*.096+shake*Math.sin(time*133),cz)
    camera.lookAt(look.set(cx,cy,0))
    camera.rotateZ(roll)
    const fov=46+fall*8
    if(Math.abs(camera.fov-fov)>.005){camera.fov=fov;camera.updateProjectionMatrix()}
    const row=Math.floor((p.y+7.5)/15)
    if(row!==viewRow) {
      industry(row)
      shaft(row)
      viewRow=row
    }
    const scale=clamp((p.y+5)/125,0,3)
    const left=Math.floor(scale)
    const from=themes[left],to=themes[Math.min(left+1,3)]
    const t=T.MathUtils.smoothstep(scale-left, .92,1)
    fog.color.copy(from.fog).lerp(to.fog,t)
    fog.density=T.MathUtils.lerp(from.haze,to.haze,t)*Math.min(1,22/cz)
    ;(scene.background as T.Color).copy(from.bg).lerp(to.bg,t)
    hemi.color.copy(from.sky).lerp(to.sky,t)
    hemi.groundColor.copy(from.ground).lerp(to.ground,t)
    sun.color.copy(from.sun).lerp(to.sun,t)
    sun.position.set(cx-11,cy+19,15)
    sun.target.position.set(cx,cy,0)
    sky.position.set(cx,cy-4,-54)
    const hh=1.17*(cz+54)
    sky.scale.set(hh*(a+.12),hh,1)
    tint.copy(from.opening).lerp(to.opening,t)
    sky.material.color.copy(tint)
    depth.visible=p.y<375
    holes.visible=p.y<375
    shafts.position.set(cx+3,cy+1,-4.1)
    shafts.scale.set(32,27,1)
    shafts.material.color.copy(tint)
    dust.count=0
    if(o.quality!=='low'){
      const drift=o.reduce?0:time
      for(let j=0;j<68;j++){
        const xx=((j*2311)%2400)*.01-12
        const yy=((j*4.13+(drift*(p.y<125?.49:-.6))-p.y+1024)%32)-16+p.y
        const r=.015+(j%5)*.008
        part(dust,xx+.16*Math.sin(drift*.33+j),yy,-1.7-(j%5),r,r*1.35,r,p.y<125?0xffbc67:0xfff5ea,drift*.36+j)
      }
    }
    flush(dust)
    vent.material.color.copy(tint)
    vent.position.set(-3,p.y+4.5,-3.8)
    hint.visible=p.y<7
    for(let i=1;i<badges.length;i++)badges[i].visible=Math.abs(p.y-i*50)<42
    ledges(p,o,time)
    character(p,o,dt)
    trajectory(p,o)
    burst(p,o,dt)
    renderer.render(scene,camera)
  }
  function stats() {
    return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  }
  function dispose() {
    const materials=new Set<T.Material>(rimMats)
    const geometries=new Set<T.BufferGeometry>()
    const textures=new Set<T.Texture>()
    scene.traverse(child=>{
      if(child instanceof T.Mesh||child instanceof T.Sprite) {
        const m=child.material
        if(Array.isArray(m))m.forEach(k=>materials.add(k))
        else materials.add(m)
        if(child instanceof T.Mesh)geometries.add(child.geometry)
        if(child instanceof T.InstancedMesh)child.dispose()
      }
    })
    materials.forEach(m=>{
      if('map' in m&&m.map instanceof T.Texture)textures.add(m.map)
      m.dispose()
    })
    geometries.forEach(g=>g.dispose())
    textures.forEach(t=>t.dispose())
    sun.shadow.dispose()
    renderer.dispose()
  }
  return {render,stats,dispose}
}
