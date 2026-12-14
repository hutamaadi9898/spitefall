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
  previewHint?: boolean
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

function noise(seed:number) {
  return ()=>{
    seed=Math.imul(seed,1664525)+1013904223|0
    return (seed>>>0)/4294967296
  }
}

function surfaceMap(kind:string,index:number) {
  const c=painter(512,256)
  const random=noise(173+index*89)
  const matrix=['#d9d6cc','#b2ac9f','#b6dbe2','#d3a96d','#b6a2ac','#ccad94']
  const side=['#b7afa3','#94897e','#9eb9c7','#a77b55','#887780','#a78372']
  const pipe=(x:number,y:number,x2:number,y2:number,color:string,width=1)=>{
    c.strokeStyle=color
    c.lineWidth=width
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x2,y2)
    c.stroke()
  }
  for(let face=0;face<2;face++){
    c.save()
    c.translate(face*256,0)
    c.beginPath()
    c.rect(0,0,256,256)
    c.clip()
    const gradient=c.createLinearGradient(0,0,0,256)
    gradient.addColorStop(0,face?'#ded8cd':'#f1ece1')
    gradient.addColorStop(face?.22:.58,face?side[index]:matrix[index])
    gradient.addColorStop(1,face?'#6e625d':side[index])
    c.fillStyle=gradient
    c.fillRect(0,0,256,256)
    for(let i=0;i<155;i++){
      const x=random()*256,y=random()*256
      const w=1+random()*(kind==='steel'?102:28)
      const h=.35+random()*(kind==='concrete'||kind==='crumble'?3.2:1.45)
      c.fillStyle=i%2?'#3d363417':'#fef5de31'
      c.fillRect(x,y,w,h)
    }
    for(let i=0;i<720;i++){
      const x=random()*256,y=random()*256
      c.fillStyle=i%3?'#30272823':'#f8f2e146'
      c.fillRect(x,y,.47+random()*2.7,.70+random()*2.0)
    }
    if(kind==='concrete'||kind==='crumble'){
      for(let i=0;i<61;i++){
        const x=random()*256,y=random()*256,r=.7+random()*6.4
        c.fillStyle='#40363369'
        c.fillRect(x,y,r,1+r*.5)
        c.fillStyle='#fff4d45a'
        c.fillRect(x+.45,y+r*.48,r*.69,1)
      }
      for(let i=0;i<12;i++){
        const x=random()*256,y=random()*256,w=7+random()*38,h=6+random()*31
        const patch=c.createRadialGradient(x,y,0,x,y,w)
        patch.addColorStop(0,i%3===0?'#54433b4e':'#eee0c766')
        patch.addColorStop(1,'#53494200')
        c.fillStyle=patch
        c.fillRect(x-w,y-h,w*2,h*2)
      }
      const rows=face?[36,203]:[8,249]
      for(const y of rows){
        pipe(0,y,256,y,'#564d4763',2)
        pipe(0,y+3,256,y+3,'#f7ebd578',1)
      }
      for(const x of [23,109,197,242]){
        const y=face?59+random()*32:19+random()*202
        c.fillStyle='#60524e74'
        c.beginPath()
        c.arc(x,y,2.5+random()*1.1,0,tau)
        c.fill()
        pipe(x-1,y+1.8,x+1,y+1.8,'#e8d0b18e',.8)
      }
    }
    if(kind==='steel'||kind==='bounce_pad'){
      if(!face&&kind==='steel'){
        c.fillStyle='#d9b787'
        c.fillRect(0,16,256,224)
      }
      for(const y of [19,237]){
        c.fillStyle='#332c2b81'
        c.fillRect(0,y-3,256,7)
        pipe(0,y-4,256,y-4,'#fff2d18f',1)
      }
      if(!face||kind==='steel'){
        for(let i=-3;i<10;i++){
          const x=i*53
          pipe(x,22,x+115,233,kind==='steel'?face?'#302a296d':'#272323e9':'#432030a0',27)
          pipe(x-14,23,x+101,232,'#ffeacc5c',1.8)
        }
      }
      for(let j=1;j<7;j++)for(let i=0;i<9;i++){
        const x=9+i*30+(j%2)*8,y=18+j*31
        pipe(x,y,x+7,y-3,'#251f1ec5',face?1.1:2.2)
        pipe(x,y-1,x+7,y-4,'#d8c2a477',.75)
      }
    }
    if(kind==='ice'||kind==='glass'){
      for(let j=0;j<8;j++){
        const x=(j*39+7)%256
        const a=kind==='ice'?'#e3fbff':'#ffefd6'
        const b=kind==='ice'?'#4b879b':'#6f4831'
        const stain=c.createLinearGradient(x-24,0,x+42,24)
        stain.addColorStop(0,b+'00')
        stain.addColorStop(.30,b+'52')
        stain.addColorStop(.43,a+'8c')
        stain.addColorStop(.58,a+'3f')
        stain.addColorStop(1,a+'00')
        c.fillStyle=stain
        c.beginPath()
        c.moveTo(x-26,0)
        c.lineTo(x+29,0)
        c.lineTo(x+92,256)
        c.lineTo(x+34,256)
        c.fill()
      }
      const imp=face?3:5
      for(let j=0;j<imp;j++){
        let x=8+random()*238,y=random()*48
        for(let k=0;k<6;k++){
          const n=x+random()*26-12,d=y+13+random()*32
          pipe(x,y,n,d,kind==='ice'?'#3c697b89':'#73523682',1+random())
          pipe(x-.85,y,n-.85,d,'#f5ffff70',.55)
          if(k%2===0)pipe(x,y,n+9+random()*14,d-14,'#eef7ef67',.7)
          x=n;y=d
        }
      }
      if(kind==='glass'&&!face){
        for(let i=-1;i<6;i++){
          const x=i*65
          pipe(x,3,x+104,256,'#ebc993ad',10)
          pipe(x+6,4,x+112,256,'#6a45395d',3)
        }
      }
      c.strokeStyle=kind==='ice'?'#dae9efad':'#664832a3'
      c.lineWidth=5
      c.strokeRect(5,5,246,246)
    }
    if(kind==='crumble'){
      for(let j=0;j<5;j++){
        let x=19+j*53
        for(let y=5;y<256;y+=28){
          const nx=x+random()*40-20
          pipe(x,y,nx,y+28,'#48342fba',1.6+random()*1.9)
          pipe(x-.7,y+2,nx-.7,y+29,'#e4b99a94',.65)
          if(random()>.43)pipe(x,y,nx+12+random()*20,y+11,'#533b34a9',.87)
          x=nx
        }
      }
    }
    c.restore()
  }
  return canvasMap(c)
}

function deckGeometry() {
  type Vertex=[number,number,number]
  const inside=[.484,.411,.464]
  const positions:number[]=[],uv:number[]=[],colors:number[]=[]
  const vector=(a:number,x:number,b:number,y:number,c:number,z:number)=>{
    const p:Vertex=[0,0,0]
    p[a]=x;p[b]=y;p[c]=z
    return p
  }
  function face(points:Vertex[],uAxis:number,vAxis:number,top:boolean,down=false){
    const [a,b,c]=points
    const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2]
    const bx=c[0]-a[0],by=c[1]-a[1],bz=c[2]-a[2]
    const winding=(ay*bz-az*by)*a[0]+(az*bx-ax*bz)*a[1]+(ax*by-ay*bx)*a[2]
    if(winding<0)points.reverse()
    for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]]){
      positions.push(...p)
      uv.push((top?0:.5)+.011+(p[uAxis]+.5)*.478,.019+(p[vAxis]+.5)*.962)
      const light=top?1:down?.78:.88+.12*(p[1]+.5)
      colors.push(light,light,light)
    }
  }
  for(let a=0;a<3;a++){
    const u=(a===0?2:0),v=(a===1?2:1)
    for(const side of [-1,1])face([
      vector(a,side*.5,u,-inside[u],v,-inside[v]),
      vector(a,side*.5,u,inside[u],v,-inside[v]),
      vector(a,side*.5,u,inside[u],v,inside[v]),
      vector(a,side*.5,u,-inside[u],v,inside[v])
    ],u,v,a===1&&side>0,a===1&&side<0)
  }
  for(let c=0;c<3;c++){
    const a=(c+1)%3,b=(c+2)%3
    for(const i of [-1,1])for(const j of [-1,1]){
      const top=(a===1&&i>0)||(b===1&&j>0)
      const u=(c===0?0:2),v=(c===1?1:top?(c===0?2:0):1)
      face([
        vector(a,i*.5,b,j*inside[b],c,-inside[c]),
        vector(a,i*inside[a],b,j*.5,c,-inside[c]),
        vector(a,i*inside[a],b,j*.5,c,inside[c]),
        vector(a,i*.5,b,j*inside[b],c,inside[c])
      ],u,v,top)
    }
  }
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])face([
    [x*.5,y*inside[1],z*inside[2]],
    [x*inside[0],y*.5,z*inside[2]],
    [x*inside[0],y*inside[1],z*.5]
  ],0,y>0?2:1,y>0,y<0)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

function wallMap() {
  const c=painter(128,256)
  const random=noise(1079)
  const wash=c.createLinearGradient(0,0,128,0)
  wash.addColorStop(0,'#96908d')
  wash.addColorStop(.045,'#d4ceca')
  wash.addColorStop(.22,'#c8c5c3')
  wash.addColorStop(.80,'#c6c2c1')
  wash.addColorStop(1,'#a09c9a')
  c.fillStyle=wash
  c.fillRect(0,0,128,256)
  for(let i=0;i<260;i++){
    c.fillStyle=i%3===0?'#fdf9ed28':'#302e2e1c'
    c.fillRect(random()*128,random()*256,.45+1.2*random(),2+random()*(i%2?179:19))
  }
  for(const y of [8,94,183,247]){
    c.fillStyle='#34303130'
    c.fillRect(0,y,128,1.3)
    c.fillStyle='#fef9eb27'
    c.fillRect(0,y+1.7,128,.7)
  }
  return canvasMap(c)
}

function structuralPatina() {
  const c=painter(128,256), random=noise(2704)
  const wash=c.createLinearGradient(0,0,128,0)
  wash.addColorStop(0,'#817c78')
  wash.addColorStop(.032,'#aaa6a3')
  wash.addColorStop(.064,'#d5d0ca')
  wash.addColorStop(.28,'#c8c2bf')
  wash.addColorStop(.70,'#c3beba')
  wash.addColorStop(.96,'#9b9898')
  wash.addColorStop(1,'#817e80')
  c.fillStyle=wash
  c.fillRect(0,0,128,256)
  for(let i=0;i<42;i++){
    const x=random()*128,y=random()*256,w=4+random()*27,h=10+random()*57
    c.save()
    c.translate(x,y)
    c.scale(w,h)
    const stain=c.createRadialGradient(0,0,.09,0,0,1)
    stain.addColorStop(0,i%4===0?'#ece2d168':'#534d4871')
    stain.addColorStop(.54,i%4===0?'#e9dfca22':'#594f4b30')
    stain.addColorStop(1,'#776a6500')
    c.fillStyle=stain
    c.fillRect(-1,-1,2,2)
    c.restore()
  }
  for(let i=0;i<655;i++){
    const x=random()*128,y=random()*256,w=.3+random()*2.1
    c.fillStyle=i%3===0?'#fef2df37':'#382e2e24'
    c.fillRect(x,y,w,(1+random()*18)*(i%5===0?3:.14))
  }
  for(const y of [61,169]){
    c.fillStyle='#33282d50'
    c.fillRect(0,y,128,2.1)
    c.fillStyle='#e8dacc54'
    c.fillRect(0,y+2.2,128,.8)
    for(const x of [7,116]){
      c.fillStyle='#554b48c9'
      c.beginPath()
      c.arc(x,y-3.4,1.31,0,tau)
      c.fill()
      c.fillStyle='#f2e0c26c'
      c.fillRect(x-.69,y-2.74,1.35,.49)
    }
  }
  return canvasMap(c)
}

function runoffMap() {
  const c=painter(128,256), random=noise(744)
  const bed=c.createLinearGradient(0,0,128,0)
  bed.addColorStop(0,'#91b9ca00')
  bed.addColorStop(.12,'#60889935')
  bed.addColorStop(.32,'#8fbdcb87')
  bed.addColorStop(.53,'#9ac8cfb0')
  bed.addColorStop(.76,'#779caf80')
  bed.addColorStop(1,'#62899f00')
  c.fillStyle=bed
  c.fillRect(0,0,128,256)
  for(let i=0;i<76;i++){
    const x=15+random()*105, y=random()*256
    const h=13+random()*180,w=.1+random()*1.8
    const thread=c.createLinearGradient(x,y,x+1,y+h)
    const ice=i%3===0?'#d3e6e1':'#759bae'
    thread.addColorStop(0,ice+'00')
    thread.addColorStop(.17,ice+'ad')
    thread.addColorStop(.64,ice+'6b')
    thread.addColorStop(1,ice+'00')
    c.fillStyle=thread
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+w,y)
    c.lineTo(x+w*.45+Math.sin(i)*2,y+h)
    c.lineTo(x+Math.sin(i)*2,y+h)
    c.fill()
  }
  const cap=c.createLinearGradient(0,0,0,256)
  cap.addColorStop(0,'#00000000')
  cap.addColorStop(.14,'#000000ff')
  cap.addColorStop(.79,'#000000ff')
  cap.addColorStop(1,'#00000000')
  c.globalCompositeOperation='destination-in'
  c.fillStyle=cap
  c.fillRect(0,0,128,256)
  return canvasMap(c)
}

function skyMap() {
  const c=painter(512,512)
  const g=c.createLinearGradient(0,0,0,512)
  g.addColorStop(0,'#586577')
  g.addColorStop(.25,'#adb4bb')
  g.addColorStop(.47,'#fff1de')
  g.addColorStop(.74,'#bba8a4')
  g.addColorStop(1,'#6b5e68')
  c.fillStyle=g
  c.fillRect(0,0,512,512)
  for(let tier=0;tier<3;tier++){
    c.fillStyle=['#5c657221','#28344433','#24293543'][tier]
    for(let i=0;i<16;i++){
      const x=(i*227+tier*55)%541-26
      const y=143+tier*57+(i*137+tier*21)%216
      const w=9+(i*21)%32+tier*5
      c.beginPath()
      c.moveTo(x,512)
      c.lineTo(x,y+28)
      c.lineTo(x+w*.31,y+17)
      c.lineTo(x+w*.52,y)
      c.lineTo(x+w*.74,y+16)
      c.lineTo(x+w,y+20)
      c.lineTo(x+w,512)
      c.fill()
    }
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
  const hemi=new T.HemisphereLight(0xfff3e5,0x6e5752,1.46)
  const rim=new T.DirectionalLight(0xaac7d6,.34)
  rim.position.set(9,7,-10)
  scene.add(rim)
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
    opening:new T.Color([0xe9a363,0x8bbdcc,0xd89a78,0xb7d8eb][i]),
    rays:[.25,.13,.16,.10][i],
    rim:new T.Color([0xa3aab8,0x86d1e9,0xc195bb,0xc0d4df][i]),
    bloom:[.29,.20,.19,.10][i],
    ventX:[-6.35,6.8,-6.0,4.1][i],
    haze:b.fogDensity*.86
  }))
  const box=new T.BoxGeometry(1,1,1)
  const deckBox=deckGeometry()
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
    if(!b.visible)return
    const matrix=b.instanceMatrix
    matrix.clearUpdateRanges()
    matrix.addUpdateRange(0,b.count*matrix.itemSize)
    matrix.needsUpdate=true
    const color=b.instanceColor
    if(color){
      color.clearUpdateRanges()
      color.addUpdateRange(0,b.count*color.itemSize)
      color.needsUpdate=true
    }
  }
  const finish=wallMap()
  const depth=batch(new T.MeshLambertMaterial({map:finish}),680)
  const outerSkin=batch(new T.MeshLambertMaterial({map:structuralPatina()}),160)
  const holes=batch(new T.MeshBasicMaterial({color:0x9b8973}),196)
  const frame=batch(new T.MeshStandardMaterial({roughness:.74}),700)
  const lights=batch(new T.MeshBasicMaterial(),480)
  const decks=surfaceNames.map((k,i)=>{
    const texture=surfaceMap(k,i)
    const def=spec.surfaceMaterials[k]
    return batch(new T.MeshStandardMaterial({
      color:[0xe6ded2,0xfdb943,0xa9eeff,0xffbf66,0xff5c84,0xe99561][i],
      map:texture,vertexColors:true,roughness:clamp(def.roughness,.21,.89),metalness:Math.min(.29,def.metalness),
      emissive:[0x232020,0x2d2116,0x2d5260,0x6a310a,0x6b1534,0x3c2117][i]
    }),84,deckBox,true)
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
  const hint=plaque('BASE CAMP',0,-1.15,1.37,5.45,.94)
  for(let i=1;i<=10;i++)plaque(i*50+'M',i%2?8.7:-8.7,i*50+1,-9.05,5.35,.45)
  const base=platforms.find(p=>Math.abs(p.y)<.5)
  const baseX=base?.x??0
  const baseY=base?.y??0
  hint.position.set(baseX,baseY-1.62,1.482)
  const glow=glowMap()
  const vent=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff952d,transparent:true,opacity:.26,blending:T.AdditiveBlending,depthWrite:false}))
  vent.scale.set(25,14,1)
  scene.add(vent)
  const region=(y:number)=>clamp(Math.floor(y/125),0,3)
  function industry(row:number) {
    depth.count=holes.count=outerSkin.count=0
    for(let i=row-4;i<=row+4;i++){
      const y=i*15, zone=region(y)
      if(zone===0){
        part(depth,-.16,y+7.5,-19.35,2.35,15.05,2.4,0x4c3938)
        part(depth,-.53,y+7.5,-18.05,.31,15.04,.21,0x674840)
      }
      for(const side of [-1,1]){
        if(zone===0){
          for(let j=0;j<3;j++){
            const x=side*(2.8+j*8.3)
            const z=-16-j*5
            part(j===0?outerSkin:depth,x,y+7.5,z,3.7+j*.43,15.04,2.4,0x413638)
            part(depth,x+side*1.1,y+7.5,z+1.29,.27,15.04,.35,0x281f25)
            part(depth,x-side*1.54,y+7.5,z+1.25,.085,14.98,.14,0x9f724a)
            part(depth,x-side*2.9,y+7.5,z-.2,.45,16.2,.44,0x45413d,side*(i%2?.32:-.32))
          }
          part(depth,side*11.2,y+2,-18,7.25,2.75,1.1,0x45352e)
          part(holes,side*11.2,y+2.22,-17.4,5.62,.11,.08,0xaa653c)
        }else if(zone===1){
          for(let j=0;j<3;j++){
            const x=side*(6.8+j*4.9)
            const z=-16-j*4.5
            part(depth,x,y+7.5,z,4.16,15.04,2.9,[0x30434d,0x3b5664,0x2e3f4d][j],side*(j%2?.105:-.055))
            part(depth,x+side*.85,y+7.5,z+1.5,.16,14.2,.27,0x597685,side*(j%2?.105:-.055))
          }
          part(depth,side*10.2,y+3.4,-16,7.5,1.35,.68,0x3b505d,.18*side)
        }else if(zone===2){
          for(let j=0;j<3;j++){
            const x=side*(5.3+j*5.1)
            const z=-20-j*5.2
            part(depth,x,y+7.5,z,3.3,15.02,1.6,[0x4c414c,0x62515b,0x54444e][j],j===1?.12*side:0)
            part(depth,x+side*1.5,y+7.5,z+1,.15,15.04,.28,0x78625f,j===1?.12*side:0)
            part(depth,x-side*1.2,y+7.5,z+1.1,.12,13.4,.16,0x342933,j===1?.12*side:0)
          }
          part(depth,side*4.8,y+3.7,-20,5.1,.27,.25,0x705959,.3*side)
        }
      }
    }
    if(row>=22)for(const side of [-1,1])for(let i=0;i<4;i++){
      const x=side*(8.1+i*7.35+(side===1?2:0))
      const h=83+i*19+(side===1?15:0)
      const z=-32-i*5
      part(depth,x,355+h*.5,z,3.3+i*.83,h,3.5,[0x677b8b,0x6e838e,0x7d8e98,0x8799a4][i])
      part(depth,x,355+h+2.4,z,1.09+i*.39,5.2,1.8,0x586d7d)
      part(depth,x-side*1.2,355+h*.5,z+1.8,.12,h,.14,0x899da6)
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
  const crystals=batch(new T.MeshLambertMaterial(),160,new T.ConeGeometry(1,1,5))
  const arches=batch(new T.MeshLambertMaterial(),36,new T.TorusGeometry(1,.049,5,22))
  const crownRibs=batch(new T.MeshLambertMaterial(),2,new T.TorusGeometry(1,.041,5,26,Math.PI*1.26))
  function architecture(row:number){
    crystals.count=arches.count=crownRibs.count=0
    for(let j=row-4;j<=row+4;j++) {
      const y=j*15
      const zone=region(y)
      const phase=((j%4)+4)%4
      if(zone===0) {
        const main=phase===0||phase===2
        for(const side of (main?(phase===0?[1]:[-1,1]):[phase===1?-1:1])){
          const x=side*(main?7.9:9.7)
          const r=main?2.2:3.15
          part(arches,x,y+6.4,-9.7,r,r,r,0x775340)
          if(!main)part(arches,x,y+6.4,-9.85,r*.76,r*.76,r*.76,0x4b3e40)
          for(let k=0;k<(main?4:6);k++)part(middle,x,y+6.4,-9.74,.13,r*1.9,.14,0x453734,k*Math.PI/(main?4:6))
          if(!main){
            part(middle,x,y+2.1,-10,1.9,5,1.9,0x4a3836)
            part(middle,x,y+10.9,-10,1.9,5,1.9,0x4a3836)
          }
        }
      }else if(zone===1){
        for(const side of [-1,1]){
          const x=side*(9.7+phase*.6)
          part(crystals,x,y+6.8,-11.6,3.7,17.4,2.4,0x3c5867,-side*.23)
          part(crystals,x-side*1.16,y+8.5,-10.5,1.19,9.1,1.2,0x4f6b75,Math.PI-side*.18)
          for(let i=0;i<5;i++){
            const value=(i*13+j*9+170)%17
            const h=1.05+(value%7)*.66
            const xx=side*(5.7+i*.89)
            part(crystals,xx,y+2.2-h*.5,-8.6,.21+value*.025,h,.43,[0x638895,0x7293a1][i%2],Math.PI+side*.086)
          }
        }
        if(phase===0){
          for(const side of [-1,1])part(middle,side*8.4,y+9.4,-16.3,.29,8.9,1.21,0x46626e,side*.68)
        }
      }else if(zone===2){
        for(const side of [-1,1]){
          const x=side*(8.4+(phase%2)*1.1)
          const z=-13.6-phase*.42
          const y2=y+6.3+(side===1?2.3:0)
          part(arches,x,y2,z,2.02,5.4,2.05,0x6d5a62)
          part(middle,x,y2,z-1.6,2.55,8.7,.27,0x57424d)
          part(middle,x+side*.78,y2,z-.28,.12,8.3,.24,0x77534f)
          part(middle,x-side*.76,y2,z-.27,.13,7.2,.24,0x83635f)
          part(middle,x+side*2.9,y2,z-2.2,.29,12.25,.92,0x574950,side*.26)
          for(let k=-2;k<=2;k++)part(middle,x,y2+k*1.44,z-.72,2.48,.07,.12,0x6b5656)
        }
        if(phase===0)part(arches,0,y+13,-24,9.8,10.5,4,0x695761)
      }else if(phase===1||phase===3){
        for(const side of [-1,1]){
          const x=side*(phase===1?12.2:10.25)
          const z=phase===1?-16.2:-14.6
          part(middle,x,y-1.4,z,2.1,21.6,2.5,0x5f737f)
          part(crystals,x,y+12,z,1.48,4.7,1.32,0x91a2a4)
          part(middle,x-side*.64,y-1.45,z+1.31,.09,21.2,.16,0x8a9da0)
        }
      }
    }
    if(row>=29){
      part(crownRibs,0,499,-24,10.35,14.6,6.7,0x73818b,-.13*Math.PI)
      part(crownRibs,0,499,-23.7,8.85,12.8,5.7,0x65737e,-.13*Math.PI)
      for(const side of [-1,1]){
        part(middle,side*10.25,493,-23,1.3,17,1.37,0x687982)
        part(middle,side*11.2,484,-22.2,2.15,4.6,1.6,0x667681)
      }
    }
    flush(crystals)
    flush(arches)
    flush(crownRibs)
  }
  const middle=batch(new T.MeshLambertMaterial({map:finish}),580)
  const conduits=batch(new T.MeshStandardMaterial({color:0xeadac7,roughness:.66,metalness:.18}),172,new T.CylinderGeometry(.5,.5,1,8))
  const runoff=batch(new T.MeshLambertMaterial({map:runoffMap(),color:0x9bbdc6,transparent:true,depthWrite:false,opacity:.78}),6,new T.PlaneGeometry(1,1))
  runoff.renderOrder=1
  function mechanical(row:number){
    runoff.count=0
    for(const level of [0,4,7]){
      if(Math.abs(row-level)>3)continue
      const y=level*15+6.35
      const x=level===0?7.19:level===4?-6.78:8.2
      const side=Math.sign(x),z=level===4?-11.94:-11.48
      part(middle,x,y,z-.72,3.46,6.58,1.95,0x4d3932)
      part(middle,x,y,z+.29,2.81,5.78,.13,0x352c2c)
      part(middle,x,y+.27,z+.43,1.97,3.01,.28,0x4b3a33)
      for(const j of [-1,1]){
        part(middle,x+j*1.33,y,z+.42,.12,5.3,.18,0x8b6d50)
        part(middle,x+j*1.40,y-.19,z+.44,.17,1.29,.22,0x62483d)
        part(conduits,x+j*1.06,y+1.06,z+.62,.43,3.1,.43,0x90705a,-j*.32)
        part(conduits,x+j*1.51,y+.34,z+.62,.65,.23,.65,0x796157,-j*.32)
        part(conduits,x+j*.57,y-2.25,z+.63,.45,4.41,.45,0x6e5246)
        part(conduits,x+j*.57,y-2.31,z+.64,.68,.31,.69,0x927662)
        for(const h of [-2.21,2.15])part(middle,x+j*1.22,y+h,z+.49,.135,.135,.15,0x977f69)
        part(middle,x+j*.83,y+2.43,z+.63,.62,.084,.19,0x725e4e,j*.42)
      }
      for(let j=0;j<8;j++){
        const tx=x-.81+j*.234
        part(middle,tx,y+.28,z+.60,j===2||j===5?.115:.081,2.61,.14,j%3===0?0x846449:0x73553f)
        if(j%2===1)part(middle,tx-.10,y-.46-j*.16,z+.56,.032,.92,.048,0xa17048)
      }
      part(middle,x-side*.64,y+2.09,z+.48,.94,.39,.09,0x796958)
      part(middle,x-side*.64,y+2.195,z+.535,.64,.038,.07,0xab8e6e)
      part(middle,x+side*1.92,y-1.32,z-.55,.32,3.82,.54,0x3e332d,side*.54)
    }
    for(const level of [9,12,14,15]){
      if(Math.abs(row-level)>3)continue
      const y=level*15+6.1
      const x=level===12?-5.65:level===15?-7.05:6.72
      const z=level===12?-10.05:-10.59-(level%3)*.51
      const s=Math.sign(x),h=level===12?17.7:10.5
      part(middle,x,y,z-1.62,3.08,h,2.05,0x293f48,s*.05)
      part(middle,x+s*1.42,y,z-.35,.36,h,.74,0x435c63,s*.05)
      part(middle,x-s*1.35,y+1,z-.88,.28,h*.72,.46,0x52717b,s*.05)
      part(middle,x,y+h*.5-.61,z-.88,2.96,1.12,.78,0x415860,s*.05)
      part(middle,x,y+h*.5-.95,z-.43,2.35,.52,.20,0x26383f,s*.04)
      part(conduits,x+s*1.13,y+1.24,z,.39,h*.85,.39,0x71828a,s*.04)
      for(const j of [-1,1]){
        part(conduits,x+s*1.13,y+j*(h*.28),z,.565,.29,.55,0x8a9ca5,s*.04)
        part(middle,x+j*.8,y+h*.41,z-.33,.24,.90,.32,0x5d7c87)
      }
      if(level===12){
        part(middle,x+s*.62,y+1.6,z-.35,.86,h*.54,.22,0x2c444d,s*.044)
        part(middle,x-s*.35,y+.52,z-.43,.12,h*.92,.21,0x7391a0,s*.072)
        part(middle,x-s*.63,y+2.2,z-.54,.19,h*.62,.17,0x507787,s*.042)
      }
      part(runoff,x-s*.38,y-.3,z-.265,level===12?2.51:2.12,h*.96,1,level===12?0xb4d2d3:0xadc6c9,s*.035)
    }
    flush(runoff)
  }
  function shaft(row:number) {
    middle.count=conduits.count=0
    for(const s of [-1,1]) {
      for(let i=row-4;i<=row+4;i++) {
        const y=i*15
        const zone=region(y)
        const z=zone===3?-8.6:zone===2?-5.5:-4.2
        const wall=[0x49403e,0x34434c,0x4e3f46,0x4a575e][zone]
        const beam=[0x342d2d,0x303c45,0x423440,0x46545e][zone]
        const accent=[0x70482e,0x536575,0x6b4e45,0x74818a][zone]
        const x=s*(zone===3?15.35:13.85)
        part(zone<=1?outerSkin:middle,x,y+7.5,z,3.4,15.04,4.65,wall)
        part(middle,x-s*1.5,y+7.5,z+2.35,.47,15.04,.65,beam)
        part(middle,x-s*1.71,y+7.5,z+2.71,.085,14.95,.15,accent)
        if(zone===0){
          if(s<0){
            const px=-7.83,pz=-10.25
            part(conduits,px,y+7.5,pz,1.10,15.04,1.10,0x6e4940)
            part(conduits,px-.87,y+7.5,pz-.34,.43,15.04,.43,0x85604a)
            for(const height of [3.1,10.2])part(conduits,px,y+height,pz,1.33,.30,1.31,0x786053)
            part(conduits,px-.87,y+5.7,pz-.34,.61,.38,.61,0x665149)
            if(i%3===0){
              part(conduits,px-.48,y+3.4,pz+.08,1.18,3.1,1.17,0x72554b,-.3)
              part(conduits,px-.88,y+2.4,pz+.08,1.39,.34,1.32,0x836f5c,-.3)
              part(middle,px-.77,y+3.5,pz-1.5,2.33,5.8,1.28,0x322628)
            }
          }else if(i%3!==0){
            part(conduits,9.31,y+7.5,-11.2,.36,15.03,.36,0x6d5449)
            part(conduits,9.31,y+8.4,-11.2,.53,.19,.53,0x725b51)
          }
        }else if(zone===1){
          if(s>0){
            const px=7.96,pz=-9.85
            part(middle,px+.54,y+7.5,pz-.95,2.16,15.04,1.54,0x3d5f70)
            part(middle,px-.39,y+7.5,pz-.09,.14,15.04,.17,0x7697a0)
            part(conduits,px+.23,y+7.5,pz,.77,15.04,.78,0x688791)
            part(conduits,px+.23,y+4.0,pz,1.02,.36,1.02,0x5d767f)
            if(i%3===2)part(conduits,px+.24,y+6.45,pz,.93,2.65,.93,0x6e8288)
          }else{
            part(conduits,-10.0,y+7.5,-10.84,.36,15.04,.37,0x617b89)
            part(conduits,-10.0,y+10.3,-10.84,.51,.26,.51,0x728791)
          }
        }else if(zone===2&&s===1){
          part(conduits,10.16,y+7.5,-12.38,.32,15.04,.32,0x7c6261)
          part(conduits,10.16,y+7.9,-12.38,.5,.31,.5,0x52444c)
        }
        if(zone===0){
          part(middle,s*10.95,y+2,-4.64,2.25,.70,.93,0x554843)
          part(middle,s*7.65,y+5,-8,.38,11.8,.63,0x463a3a,s*-.655)
          part(middle,s*7.65,y+5,-7.66,.15,11.7,.18,0x655447,s*-.655)
          if(i%2===0){
            part(middle,s*10.1,y+1,-10.5,4.1,.29,1.17,0x4e3e3a,s*.085)
            part(middle,s*10.1,y+1.48,-9.87,4.10,.05,.11,0x574741,s*.085)
            for(let k=0;k<3;k++)part(middle,s*(8.72+k*1.36),y+1.14,-9.9,.075,.63,.09,0x4f4139)
          }
        }else if(zone===1){
          part(middle,s*10.5,y+5.4,-6.5,.41,9.4,.6,0x456270,s*.31)
          part(middle,s*10.5,y+5.4,-6.16,.084,9.4,.14,0x66808e,s*.31)
        }else if(zone===2){
          part(middle,s*11.00,y+6.8,-6.95,.27,10.5,.47,0x694c46,s*.61)
          part(middle,s*11.00,y+6.8,-6.95,.27,10.5,.47,0x694c46,s*-.61)
        }else{
          part(middle,s*12.5,y+1,-8.9,.30,8.4,.7,0x596b75,s*.43)
        }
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
    for(let i=Math.max(1,Math.ceil((row*15-52)/50));i<=Math.min(10,Math.floor((row*15+59)/50));i++){
      part(middle,i%2?8.7:-8.7,i*50+1,-9.18,5.4,2.5,.10,0x424146)
    }
    architecture(row)
    mechanical(row)
    flush(middle)
    flush(conduits)
    flush(outerSkin)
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
  function oval(x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0):Piece {
    const geo=new T.SphereGeometry(.5,12,8).scale(w,h,d)
    return {geo,x,y,z,color,angle}
  }
  function cut(x:number,y:number,z:number,d:number,color:number,points:[number,number][]):Piece {
    const shape=new T.Shape()
    shape.moveTo(...points[0])
    for(let i=1;i<points.length;i++)shape.lineTo(...points[i])
    const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:1}).translate(0,0,-d*.5)
    return {geo,x,y,z,color}
  }
  const ink=0x231b23,sable=0x36232a,chestnut=0x54313a,umber=0x75424a
  const jacket=0xea7741,stitch=0xffac63,hem=0x9b4230,slate=0x2a3548,canvasBlue=0x354560
  const skin=0xd48f67,skinLight=0xf2ae82,ear=0xd5835e,cream=0xfff5dc,turquoise=0x53dbce
  const fabric=new T.MeshStandardMaterial({vertexColors:true,metalness:0,roughness:.85})
  assembly(chassis,fabric,[
    panel(0,.034,.01,.44,.20,.36,.045,slate),
    panel(0,.113,-.19,.51,.35,.18,.09,0x46373c),
    panel(0,.163,.028,.55,.36,.42,.082,jacket),
    panel(0,.305,.038,.36,.145,.37,.042,hem),
    panel(0,.324,.217,.338,.07,.043,.023,stitch),
    panel(0,.056,.252,.483,.104,.065,.035,hem),
    block(0,.158,.252,.029,.194,.027,0xfab679),
    block(-.145,.166,.258,.132,.04,.027,stitch),
    block(.144,.138,.259,.077,.092,.018,0xad5034),
    panel(0,.037,.289,.136,.087,.050,.018,0x45333b),
    panel(-.148,.224,.278,.052,.23,.05,.016,0x433342,-.22),
    panel(.148,.224,.278,.052,.23,.05,.016,0x433342,.22),
    ...[-1,1].flatMap(side=>[
      panel(side*.291,.177,.033,.196,.322,.30,.055,jacket,side*.25),
      panel(side*.328,.073,.092,.147,.1,.263,.032,hem,side*.25),
      oval(side*.337,.021,.153,.133,.133,.204,skinLight),
      panel(side*.248,.005,.061,.153,.14,.258,.045,canvasBlue),
      panel(side*.283,.163,.183,.102,.048,.035,.014,stitch,side*.25)
    ]),
    oval(0,.334,.034,.172,.18,.19,skin)
  ],true)
  function fitCrown(mesh:T.Mesh) {
    const pos=mesh.geometry.getAttribute('position')
    const normals=mesh.geometry.getAttribute('normal')
    for(let i=0;i<pos.count;i++){
      if(pos.getY(i)<=.60)continue
      pos.setY(i,.60+(pos.getY(i)-.60)*.42)
      const x=normals.getX(i),y=normals.getY(i)/.42,z=normals.getZ(i),mag=Math.hypot(x,y,z)||1
      normals.setXYZ(i,x/mag,y/mag,z/mag)
    }
  }
  fitCrown(assembly(chassis,fabric,[
    oval(0,.604,-.038,.77,.675,.619,sable),
    cut(0,0,.10,.37,sable,[[-.362,.616],[-.387,.492],[-.332,.358],[-.237,.335],[-.272,.438],
      [.265,.438],[.235,.336],[.328,.362],[.385,.485],[.361,.624]]),
    oval(-.299,.536,.084,.116,.156,.152,ear),
    oval(.299,.536,.084,.116,.156,.152,ear),
    oval(0,.558,.105,.592,.527,.463,skinLight),
    cut(0,0,.274,.14,chestnut,[[-.364,.655],[-.318,.773],[-.19,.873],[.029,.895],[.19,.868],[.343,.765],
      [.366,.628],[.309,.512],[.288,.421],[.242,.434],[.281,.571],[.235,.657],[.17,.649],[.075,.658],
      [-.028,.616],[.039,.715],[-.147,.642],[-.255,.588],[-.284,.541],[-.271,.429],[-.326,.439],[-.355,.537]]),
    cut(0,0,.345,.015,umber,[[-.302,.745],[-.203,.824],[-.011,.867],[.159,.854],[.239,.814],
      [.089,.828],[-.031,.823],[-.173,.768],[-.282,.678]]),
    cut(0,0,.347,.015,0x94574b,[[.227,.805],[.311,.741],[.341,.644],[.294,.576],[.305,.673]]),
    panel(.283,.714,.369,.118,.049,.038,.013,0xffa861,-.74)
  ],true))
  fitCrown(assembly(chassis,glowSteel,[
    cut(0,0,.337,.012,0xd9956d,[[-.260,.644],[-.199,.697],[-.096,.727],[.083,.724],[.201,.695],[.264,.622],
      [.274,.546],[.238,.460],[.148,.398],[.038,.372],[-.079,.379],[-.176,.416],[-.240,.472],[-.272,.549]]),
    cut(0,0,.347,.014,0xf0aa7a,[[-.239,.645],[-.123,.701],[.053,.708],[.203,.655],[.247,.586],[.223,.491],
      [.122,.43],[.009,.412],[-.116,.434],[-.218,.503],[-.263,.584]]),
    ...[-1,1].flatMap(side=>[
      cut(side*.139,.573,.337,.021,ink,[[-.101,.041],[-.071,.069],[.026,.078],[.098,.041],
        [.087,-.032],[.057,-.065],[-.058,-.059],[-.088,-.019]]),
      oval(side*.139,.566,.362,.172,.125,.018,cream,-side*.06),
      oval(side*.136,.568,.377,.092,.117,.018,0x126e7b),
      oval(side*.136,.561,.387,.072,.087,.018,turquoise),
      oval(side*.135,.579,.397,.047,.074,.014,0x184356),
      oval(side*.122,.604,.406,.034,.035,.012,cream),
      oval(side*.151,.544,.398,.021,.022,.012,0xc3faf0),
      oval(side*.213,.479,.365,.094,.047,.014,0xe4987e,side*.08)
    ]),
    cut(0,.473,.372,.014,0x943e47,[[-.062,.018],[0,.006],[.062,.019],[.048,-.017],[.023,-.033],[-.023,-.034],[-.048,-.017]]),
    oval(0,.46,.386,.052,.018,.013,0xf7ad99),
    panel(0,.877,.36,.61,.088,.052,.037,ink,.05),
    ...[-1,1].flatMap(side=>[
      panel(side*.125,.878+side*.011,.390,.221,.131,.061,.040,ink,.09),
      panel(side*.125,.878+side*.011,.426,.179,.091,.034,.029,0x408899,.09),
      panel(side*.125+.018,.887+side*.011,.446,.13,.064,.017,.02,0x5ac8c9,.09),
      block(side*.125-.023,.905+side*.011,.458,.053,.014,.011,0xadede7,.09)
    ])
  ]))
  const slit=model(chassis,new T.BoxGeometry(.138,.043,.021),sensor,0,.061,.324)
  class BootCoil extends T.Curve<T.Vector3> {
    constructor(){super()}
    getPoint(t:number,target=new T.Vector3()){
      return target.set(Math.cos(t*Math.PI*7)*.064,t-.5,Math.sin(t*Math.PI*7)*.055)
    }
  }
  const springGeometry=new T.TubeGeometry(new BootCoil(),28,.017,5,false)
  const legs=[-1,1].map(side=>{
    const foot=new T.Group()
    crawler.add(foot)
    assembly(foot,metal,[
      panel(0,.041,.008,.301,.167,.631,.041,0x2c3443),
      panel(0,-.012,.024,.313,.057,.656,.023,0x25222e),
      panel(0,.074,.285,.243,.089,.108,.024,0xaeb3be)
    ],true)
    assembly(foot,armor,[
      panel(0,.135,.049,.268,.12,.366,.041,canvasBlue),
      block(0,.08,.326,.191,.033,.027,0xc9653e),
      block(0,.019,.361,.218,.017,.022,0xc6b3a7)
    ])
    const arm=model(crawler,new T.BoxGeometry(.121,1,.20),armMetal,0,0,.125)
    const spring=model(crawler,springGeometry,springMetal,0,0,.317)
    const cap=assembly(foot,metal,[
      panel(0,.124,.278,.15,.052,.092,.015,0xb6b1bb)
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
      [0,.697,-.060],[-.307,.171,-.095],[.307,.171,-.095],[0,-.010,.234]
    ] as const)[i]
    m.position.set(x,y,z)
    return m
  })
  const rimMats=[0xffca57,0x54daca,0xe16754,0x80bafe,0xb9e97b,0xfb8c55].map(color=>new T.MeshStandardMaterial({color,roughness:.46,metalness:.18,emissive:new T.Color(color).multiplyScalar(.22)}))
  let windup=0, release=0, damper=0
  let lastX=0,lastY=0,lastVY=0,lastCharge=0
  function character(p:Player,o:Options,dt:number){
    const q=clamp(o.charge,0,1)
    const snap=dt===0||Math.abs(p.x-lastX)+Math.abs(p.y-lastY)>.5+(Math.abs(p.vx)+Math.abs(p.vy)+24)*dt
    if(snap||o.reduce){
      windup=release=damper=0
    }else{
      const loading=p.grounded?q:0
      windup+=(loading-windup)*(1-Math.exp(-(loading>windup?22:50)*dt))
      if(!p.grounded&&lastCharge>0&&q===0&&p.vy>3)release=.65+.35*lastCharge
      else release*=Math.exp(-19*dt)
      if(damper<.018&&lastVY<-2.6&&p.vy-lastVY>2.1&&(p.grounded||p.vy>-.25)){
        damper=clamp((-lastVY-1.5)*.012,.024,.15)
      }else damper*=Math.exp(-14*dt)
    }
    lastX=p.x
    lastY=p.y
    lastVY=p.vy
    lastCharge=q
    const flight=!o.reduce&&!p.grounded
    const rise=flight?clamp(p.vy/14,0,1):0
    const brace=flight?clamp((-p.vy-2)/12,0,1):0
    const planted=Math.max(brace,clamp(damper/.05,0,1))
    const tuck=flight?(.115+.065*rise)*(1-planted)*(1-release):0
    const heading=flight?clamp(p.vx/12,-1,1):0
    const squat=clamp(windup*.17+damper,0,.185)
    const lean=-.19*windup*Math.sin(o.aim)-heading*(.058*rise+.085*release)
    const c=Math.cos(lean),s=Math.sin(lean)
    crawler.position.set(p.x,p.y+.45,0)
    crawler.rotation.z=p.rot
    chassis.position.y=-squat+.044*release
    chassis.rotation.z=lean
    for(const {foot,arm,spring,cap,side} of legs){
      const lowerX=side*(.36+.022*windup+.026*planted-.066*tuck/.18)
      const lowerY=-.411+tuck*(1-side*heading*.2)
      const upperX=side*.237*c-.029*s,upperY=side*.237*s+.029*c+chassis.position.y
      const dx=upperX-lowerX,dy=upperY-lowerY-.092
      const length=Math.hypot(dx,dy)
      foot.position.set(lowerX,lowerY,0)
      foot.rotation.z=flight?side*tuck*1.85:0
      arm.position.set(lowerX+dx*.5,lowerY+.092+dy*.5,.125)
      arm.rotation.z=-Math.atan2(dx,dy)
      arm.scale.y=length
      spring.position.set(lowerX+dx*.548,lowerY+.092+dy*.548,.328)
      spring.rotation.z=arm.rotation.z
      spring.scale.y=Math.max(.04,length*.76)
      cap.position.y=length*.09
    }
    sensor.color.setHex(o.charge>1?0xffecaa:q>.42?0xe3fff2:0xb8ffe8)
    slit.scale.x=1+(o.reduce?0:.25*q)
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
      const count=o.previewHint?6:14
      for(let i=0;i<count;i++) {
        const u=(i+1)/count,t=u*span,r=o.previewHint?.071-.029*u:.087-.052*u
        part(dots,p.x+vx*t,p.y+.53+vy*t-.5*g*t*t,.6,r,r,r,o.previewHint?0xaad9cf:i>10?0xff9b3e:0xfff5cc)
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
      renderer.setDrawingBufferSize(w,h,ratio)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
      started=false
    }
    renderer.shadowMap.enabled=o.quality!=='low'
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
    conduits.visible=conduits.count>0&&o.quality!=='low'
    runoff.visible=runoff.count>0&&o.quality!=='low'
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
    rim.color.copy(from.rim).lerp(to.rim,t)
    sun.position.set(cx-11,cy+19,15)
    sun.target.position.set(cx,cy,0)
    const skyAnchor=clamp(cy,0,500)
    sky.position.set(cx*.37,cy-4-Math.sin(skyAnchor*.018)*3,-62)
    const hh=1.22*(cz+62)
    sky.scale.set(hh*(a+.30),hh,1)
    tint.copy(from.opening).lerp(to.opening,t)
    sky.material.color.copy(tint)
    shafts.position.set(cx*.58+3,cy+2,-8.85)
    shafts.scale.set(39,31,1)
    shafts.material.opacity=T.MathUtils.lerp(from.rays,to.rays,t)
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
    vent.material.opacity=T.MathUtils.lerp(from.bloom,to.bloom,t)
    vent.position.set(T.MathUtils.lerp(from.ventX,to.ventX,t),cy+4.0,-10.70)
    vent.scale.y=14+Math.abs(from.ventX)*.84
    hint.visible=p.y<7
    for(let i=1;i<badges.length;i++)badges[i].visible=Math.abs(p.y-i*50)<42
    ledges(p,o,time)
    character(p,o,dt)
    trajectory(p,o)
    burst(p,o,dt)
    renderer.render(scene,camera)
  }
  function stats() {
    return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,shadows:renderer.shadowMap.enabled}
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
