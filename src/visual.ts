import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Platform} from './tower'
import {createNaraRig} from './nara-rig'
import type {NaraIllustrationOptions} from './nara-illustration-motion'
import type {NaraImpactState} from './nara-impact'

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
  replay?: boolean
  illustrationReplayFrame?: NaraIllustrationOptions['illustrationReplayFrame']
  naraImpact?: NaraImpactState | null
  naraRebound?: NaraImpactState | null
  clock?: number
  supportEdge?: number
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

const inkStone=[
  ['#f5e8c9','#a5b3cb','#7285a9','#fff4d8'],
  ['#e9b057','#5a7191','#344c70','#f5ce8e'],
  ['#97dcf1','#609cc8','#345e97','#e5fbff'],
  ['#f9c47d','#c88996','#7b608c','#fff1bc'],
  ['#e77f94','#a1497a','#6a3761','#ffbfc9'],
  ['#d6a284','#a67b86','#655878','#f7d5ad']
] as const

function paintedPoly(c:CanvasRenderingContext2D,fill:string,points:number[]){
  c.fillStyle=fill
  c.beginPath()
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.fill()
}

function surfaceMap(kind:string,index:number) {
  const c=painter(512,256), random=noise(173+index*89)
  const [light,mid,shade,edge]=inkStone[index]
  const line=(x:number,y:number,x2:number,y2:number,color:string,w:number)=>{
    c.strokeStyle=color
    c.lineWidth=w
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
    c.fillStyle=face?mid:light
    c.fillRect(0,0,256,256)
    if(face){
      paintedPoly(c,shade,[0,200,54,181,131,203,191,178,256,190,256,256,0,256])
      paintedPoly(c,edge,[0,0,256,0,256,20,191,24,166,12,109,26,75,19,46,28,0,29])
    }else{
      paintedPoly(c,edge,[0,0,256,0,256,19,216,23,174,14,114,22,63,11,0,32])
      paintedPoly(c,mid,[0,233,58,231,133,235,185,226,256,228,256,256,0,256])
    }
    if(kind==='steel'){
      for(let j=-3;j<9;j++){
        const x=j*47
        paintedPoly(c,face?'#3a4d70':'#343f57',[x,24,x+22,24,x+151,230,x+126,230])
        if(!face)line(x+22,28,x+149,229,'#fff3af80',1.8)
      }
    }
    if(kind==='ice'||kind==='glass'){
      const fill=kind==='ice'?'#2d60935c':'#8a505668'
      const bright=kind==='ice'?'#c5f4fa88':'#ffe5b494'
      for(let k=0;k<4;k++){
        const x=11+k*83
        if(k%2===0)paintedPoly(c,fill,[x,0,x+22,0,x+104,256,x+46,241])
        paintedPoly(c,bright,[x-7,6,x-2,0,x+98,251,x+91,251])
      }
      if(kind==='ice')for(let j=0;j<4;j++){
        const x=30+j*66,y=47+(j*57)%126
        line(x,y,x+23,y+19,'#e5f5f3b8',1.8)
        line(x+23,y+19,x+45,y+11,'#d9f3ed81',1.5)
        line(x+23,y+19,x+12,y+42,'#e7faf980',1.2)
      }
    }
    if(kind==='bounce_pad'){
      for(let j=0;j<7;j++){
        const y=29+j*31
        paintedPoly(c,'#723e65',[5,y,207,y-2,246,y+4,244,y+15,22,y+14])
        line(23,y+2,225,y+3,'#ffc0bd',2)
      }
    }
    if(kind==='crumble')for(let j=0;j<4;j++){
      let x=14+j*74
      for(let y=16;y<256;y+=44){
        const nx=x+random()*61-33
        line(x,y,nx,y+44,'#402633',3.5)
        line(x-3,y,nx-3,y+44,'#e4a485',1.4)
        x=nx
      }
    }
    if(kind==='concrete'||kind==='crumble'){
      for(let j=0;j<12;j++){
        const x=random()*256,y=random()*256,w=4+random()*14
        paintedPoly(c,j%3===0?'#262e475b':'#f0c7a23a',[x,y,x+w,y-3,x+w*.42,y+3,x+2,y+8])
      }
      if(face)for(const x of [31,211]){
        paintedPoly(c,shade,[x,59,x+6,53,x+13,56,x+14,65,x+6,67])
        line(x+2,60,x+8,57,edge,1.2)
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

function wallMap(near=false) {
  const c=painter(128,256)
  c.fillStyle='#e5dece'
  c.fillRect(0,0,128,256)
  paintedPoly(c,'#b8b9c6',[0,0,21,0,34,249,7,256,0,256])
  paintedPoly(c,'#9da9bc',[91,0,128,0,128,256,110,256,102,94])
  paintedPoly(c,'#f8edcc',[10,0,15,0,33,244,30,256])
  paintedPoly(c,'#faf1df78',[38,0,82,0,93,114,73,148,55,237,41,178])
  for(const y of near?[53,179]:[121]){
    paintedPoly(c,'#66748c6b',[0,y,124,y+2,128,y+5,0,y+3])
    paintedPoly(c,'#fff3dc64',[37,y+4,106,y+6,100,y+8,39,y+6])
    paintedPoly(c,'#929db763',[12,y,16,y-11,20,y-11,27,y-3,23,y+4])
    paintedPoly(c,'#7798aa66',[81,y+4,87,y+13,89,y+26,83,y+23])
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
  const sky=c.createLinearGradient(0,0,0,512)
  sky.addColorStop(0,'#489ddb')
  sky.addColorStop(.48,'#84cbe9')
  sky.addColorStop(1,'#c3e6ef')
  c.fillStyle=sky
  c.fillRect(0,0,512,512)
  for(let tier=0;tier<3;tier++)for(let j=0;j<7;j++){
    const x=(j*113+tier*68)%542-30,y=113+tier*61+(j*73+tier*37)%124
    const w=17+(j*29)%36+tier*4
    paintedPoly(c,['#93c8dc80','#77b6d1a0','#5da0bea0'][tier],[x,512,x,y+54,x+w*.17,y+26,x+w*.36,y+36,x+w*.43,y,x+w*.61,y+24,x+w*.72,y+34,x+w,y+38,x+w,512])
  }
  for(const [x,y,k] of [[-111,249,1.06],[338,309,1.2],[-34,390,.64],[187,166,.49]]){
    c.save()
    c.translate(x,y)
    c.scale(k,k)
    paintedPoly(c,'#dbf5f5b3',[0,52,28,28,70,29,75,12,100,0,128,17,167,14,183,28,220,37,201,53])
    paintedPoly(c,'#f6fcf4d4',[0,50,41,28,68,29,78,9,101,1,127,17,146,16,160,29,119,26,98,37,77,29,53,44])
    c.restore()
  }
  return canvasMap(c)
}

function sprigGeometry() {
  const rng=noise(366),p:number[]=[],color:number[]=[]
  const paint=new T.Color()
  const row=(x:number,y:number,z:number)=>{p.push(x,y,z);paint.toArray(color,color.length)}
  for(let i=0;i<12;i++){
    const spread=i%2===0?-1:1
    const at=i*.087
    const x=.11*Math.sin(at*4),y=at-.37,z=(rng()-.5)*.17
    const r=(.25+rng()*.25)*(1-at*.39)
    const t=(.06+rng()*.09)
    paint.setHex(i%3===0?0x82d0bd:0x55acaa)
    row(x,y,z);row(x+spread*r*.57,y+t,z+.095);row(x+spread*r,y+t*.15,z-.048)
    paint.setHex(i%3===0?0x508d98:0x257d83)
    row(x,y,z);row(x+spread*r,y+t*.15,z-.048);row(x+spread*r*.52,y-t*.72,z+.028)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.computeVertexNormals()
  return geo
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
  let artReady=false,disposed=false
  const matte=new T.TextureLoader().load(import.meta.env.BASE_URL+'art/shaft-mattes.webp',()=>{
    if(disposed){matte.dispose();return}
    artReady=true
  },undefined,()=>{})
  matte.colorSpace=T.SRGBColorSpace
  matte.minFilter=matte.magFilter=T.LinearFilter
  matte.generateMipmaps=false
  const firstCrop=new T.Vector4(),nextCrop=new T.Vector4()
  const paintedSky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{matte:{value:matte},a:{value:firstCrop},b:{value:nextCrop},blend:{value:0}},
    vertexShader:`varying vec2 displayUv;
    void main(){displayUv=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`uniform sampler2D matte;
    uniform vec4 a;
    uniform vec4 b;
    uniform float blend;
    varying vec2 displayUv;
    void main(){
      vec3 base=texture2D(matte,a.xy+displayUv*a.zw).rgb;
      vec3 next=texture2D(matte,b.xy+displayUv*b.zw).rgb;
      gl_FragColor=vec4(mix(base,next,blend),1.);
      #include <colorspace_fragment>
    }`,
    depthWrite:false,depthTest:false
  }))
  paintedSky.visible=false
  paintedSky.frustumCulled=false
  paintedSky.renderOrder=-100
  scene.add(paintedSky)
  const matteAnchors=[.745,.725,.442,.71]
  function setMatteCrop(out:T.Vector4,index:number,aspect:number,p:Player,o:Options){
    const w=Math.min(1,aspect/1.5)*.948,h=Math.min(1,1.5/aspect)*.948
    const drift=o.reduce?0:clamp(p.x*.008,-.05,.05)
    const rise=o.reduce?0:(clamp((p.y-index*125)/125,0,1)-.5)*.072
    const x=clamp(matteAnchors[index]+drift,w*.5+.018,1-w*.5-.018)
    const y=clamp(.52+rise,h*.5+.018,1-h*.5-.018)
    out.set((index%2+x-w*.5)*.5,((index<2?1:0)+y-h*.5)*.5,w*.5,h*.5)
  }
  const sun=new T.DirectionalLight(0xffefd8,2.48)
  const hemi=new T.HemisphereLight(0xf1f8ff,0x718bb6,1.61)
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
    fog:new T.Color([0x8bb8d4,0x99c9e8,0xb5abda,0xadcaec][i]),
    bg:new T.Color([0x73b5e0,0x83c2e6,0xbeaad9,0xacd9f0][i]),
    sun:new T.Color([0xfff2ce,0xf0faff,0xffe3c3,0xfff8df][i]),
    sky:new T.Color([0xe5f6ff,0xdeefff,0xe8e9ff,0xe9f7ff][i]),
    ground:new T.Color([0x6888a7,0x7598cc,0x9480b3,0x809cc0][i]),
    opening:new T.Color([0xadd7e9,0xaacde5,0xe1bade,0xd4e8fa][i]),
    rays:[.11,.13,.12,.095][i],
    rim:new T.Color([0xc1e9e3,0xb4e3fb,0xe0bddd,0xc2e5ef][i]),
    bloom:[.066,.097,.075,.053][i],
    ventX:[-6.35,6.8,-6,4.1][i],
    haze:b.fogDensity*.82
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
  const celRamp=new T.DataTexture(new Uint8Array([51,110,194,255]),4,1,T.RedFormat)
  celRamp.minFilter=celRamp.magFilter=T.NearestFilter
  celRamp.generateMipmaps=false
  celRamp.needsUpdate=true
  const depth=batch(new T.MeshLambertMaterial({map:finish}),680)
  const outerSkin=batch(new T.MeshLambertMaterial({map:wallMap(true)}),160)
  const holes=batch(new T.MeshBasicMaterial({color:0x9b8973}),196)
  const frame=batch(new T.MeshToonMaterial({gradientMap:celRamp}),700)
  const ink=batch(new T.MeshBasicMaterial({side:T.BackSide}),84,deckBox)
  const lights=batch(new T.MeshBasicMaterial(),480)
  const decks=surfaceNames.map((k,i)=>{
    const texture=surfaceMap(k,i)
    return batch(new T.MeshToonMaterial({
      color:[0xe9eadf,0xf1d8a5,0xa9eefe,0xffd6c3,0xffc3d6,0xf2dbcf][i],
      map:texture,vertexColors:true,gradientMap:celRamp,
      emissive:[0x151820,0x19130e,0x132432,0x28151e,0x27111b,0x21141f][i]
    }),84,deckBox,true)
  })
  const lip=[0xffebbb,0xf8bd65,0xc6f3fc,0xffd891,0xffadc9,0xe9a987]
  const strut=[0x687994,0x3b5173,0x467fb3,0x995f9e,0x914574,0x8f627a]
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
            part(depth,x,y+7.5,z,3.7+j*.43,15.04,2.4,0x413638)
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
          part(arches,x,y+6.4,-9.7,r,r,r,0xb49b68)
          if(!main)part(arches,x,y+6.4,-9.85,r*.76,r*.76,r*.76,0x657da4)
          for(let k=0;k<(main?4:6);k++)part(middle,x,y+6.4,-9.74,.13,r*1.9,.14,0x709194,k*Math.PI/(main?4:6))
          if(!main){
            part(middle,x,y+2.1,-10,1.9,5,1.9,0xcbb68c)
            part(middle,x,y+10.9,-10,1.9,5,1.9,0xcbb68c)
          }
        }
      }else if(zone===1){
        for(const side of [-1,1]){
          const x=side*(9.7+phase*.6)
          part(crystals,x,y+6.8,-11.6,3.7,17.4,2.4,0x8bb8dd,-side*.23)
          part(crystals,x-side*1.16,y+8.5,-10.5,1.19,9.1,1.2,0x90abd2,Math.PI-side*.18)
          for(let i=0;i<5;i++){
            const value=(i*13+j*9+170)%17
            const h=1.05+(value%7)*.66
            const xx=side*(5.7+i*.89)
            part(crystals,xx,y+2.2-h*.5,-8.6,.21+value*.025,h,.43,[0xa8cdec,0xb4d7e9][i%2],Math.PI+side*.086)
          }
        }
        if(phase===0){
          for(const side of [-1,1])part(middle,side*8.4,y+9.4,-16.3,.29,8.9,1.21,0x7293b3,side*.68)
        }
      }else if(zone===2){
        for(const side of [-1,1]){
          const x=side*(8.4+(phase%2)*1.1)
          const z=-13.6-phase*.42
          const y2=y+6.3+(side===1?2.3:0)
          part(arches,x,y2,z,2.02,5.4,2.05,0xb295b3)
          part(middle,x,y2,z-1.6,2.55,8.7,.27,0x8d8cba)
          part(middle,x+side*.78,y2,z-.28,.12,8.3,.24,0xb99d91)
          part(middle,x-side*.76,y2,z-.27,.13,7.2,.24,0xc8a994)
          part(middle,x+side*2.9,y2,z-2.2,.29,12.25,.92,0xb398b5,side*.26)
          for(let k=-2;k<=2;k++)part(middle,x,y2+k*1.44,z-.72,2.48,.07,.12,0xa580a3)
        }

      }else if(phase===1||phase===3){
        for(const side of [-1,1]){
          const x=side*(phase===1?12.2:10.25)
          const z=phase===1?-16.2:-14.6
          part(middle,x,y-1.4,z,2.1,21.6,2.5,0xd1d2c9)
          part(crystals,x,y+12,z,1.48,4.7,1.32,0xa1afcf)
          part(middle,x-side*.64,y-1.45,z+1.31,.09,21.2,.16,0xe8dbb6)
        }
      }
    }
    if(row>=29){
      part(crownRibs,0,499,-24,10.35,14.6,6.7,0xe4d6b2,-.13*Math.PI)
      part(crownRibs,0,499,-23.7,8.85,12.8,5.7,0xc6afd1,-.13*Math.PI)
      for(const side of [-1,1]){
        part(middle,side*10.25,493,-23,1.3,17,1.37,0xb6b3ca)
        part(middle,side*11.2,484,-22.2,2.15,4.6,1.6,0xc1bed0)
      }
    }
    flush(crystals)
    flush(arches)
    flush(crownRibs)
  }
  const middle=batch(new T.MeshLambertMaterial({map:finish}),580)
  const foliage=batch(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),36,sprigGeometry())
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
      part(middle,x,y,z-.72,3.46,6.58,1.95,0xcbbd9b)
      part(middle,x,y,z+.29,2.81,5.78,.13,0x6594a7)
      part(middle,x,y+.27,z+.43,1.97,3.01,.28,0x6b9b9d)
      for(const j of [-1,1]){
        part(middle,x+j*1.33,y,z+.42,.12,5.3,.18,0xd2b37c)
        part(middle,x+j*1.40,y-.19,z+.44,.17,1.29,.22,0xa69177)
        part(conduits,x+j*1.06,y+1.06,z+.62,.43,3.1,.43,0xbda779,-j*.32)
        part(conduits,x+j*1.51,y+.34,z+.62,.65,.23,.65,0xb08e61,-j*.32)
        part(conduits,x+j*.57,y-2.25,z+.63,.45,4.41,.45,0x9d976f)
        part(conduits,x+j*.57,y-2.31,z+.64,.68,.31,.69,0xd1b17d)
        for(const h of [-2.21,2.15])part(middle,x+j*1.22,y+h,z+.49,.135,.135,.15,0xe2c894)
        part(middle,x+j*.83,y+2.43,z+.63,.62,.084,.19,0xc5aa75,j*.42)
      }
      for(let j=0;j<8;j++){
        const tx=x-.81+j*.234
        part(middle,tx,y+.28,z+.60,j===2||j===5?.115:.081,2.61,.14,j%3===0?0xb5bf99:0x8eb4b1)
        if(j%2===1)part(middle,tx-.10,y-.46-j*.16,z+.56,.032,.92,.048,0xb6b776)
      }
      part(middle,x-side*.64,y+2.09,z+.48,.94,.39,.09,0x598d9b)
      part(middle,x-side*.64,y+2.195,z+.535,.64,.038,.07,0xd9bd81)
      part(middle,x+side*1.92,y-1.32,z-.55,.32,3.82,.54,0x948f97,side*.54)
    }
    for(const level of [9,12,14,15]){
      if(Math.abs(row-level)>3)continue
      const y=level*15+6.1
      const x=level===12?-5.65:level===15?-7.05:6.72
      const z=level===12?-10.05:-10.59-(level%3)*.51
      const s=Math.sign(x),h=level===12?17.7:10.5
      part(middle,x,y,z-1.62,3.08,h,2.05,0x719ba8,s*.05)
      part(middle,x+s*1.42,y,z-.35,.36,h,.74,0xc5cede,s*.05)
      part(middle,x-s*1.35,y+1,z-.88,.28,h*.72,.46,0xa9c6ce,s*.05)
      part(middle,x,y+h*.5-.61,z-.88,2.96,1.12,.78,0xc3ccdd,s*.05)
      part(middle,x,y+h*.5-.95,z-.43,2.35,.52,.20,0x6ba1ae,s*.04)
      part(conduits,x+s*1.13,y+1.24,z,.39,h*.85,.39,0x8fb1ba,s*.04)
      for(const j of [-1,1]){
        part(conduits,x+s*1.13,y+j*(h*.28),z,.565,.29,.55,0xbdd0d7,s*.04)
        part(middle,x+j*.8,y+h*.41,z-.33,.24,.90,.32,0xadc6df)
      }
      if(level===12){
        part(middle,x+s*.62,y+1.6,z-.35,.86,h*.54,.22,0x79a8bf,s*.044)
        part(middle,x-s*.35,y+.52,z-.43,.12,h*.92,.21,0xdfecee,s*.072)
        part(middle,x-s*.63,y+2.2,z-.54,.19,h*.62,.17,0x7fb3ca,s*.042)
      }
      part(runoff,x-s*.38,y-.3,z-.265,level===12?2.51:2.12,h*.96,1,level===12?0xb4d2d3:0xadc6c9,s*.035)
    }
    flush(runoff)
  }
  function shaft(row:number) {
    middle.count=conduits.count=foliage.count=0
    for(const s of [-1,1]) {
      for(let i=row-4;i<=row+4;i++) {
        const y=i*15
        const zone=region(y)
        const z=zone===3?-8.6:zone===2?-5.5:-4.2
        const wall=[0xd6c8aa,0x9bb5cd,0xc1abbe,0xc8cbd5][zone]
        const beam=[0x879ab0,0x6b98b4,0xb095ba,0x9eaecb][zone]
        const accent=[0xbd9c66,0x80b4bc,0xc5aa80,0xc8a975][zone]
        const x=s*(zone===3?15.35:13.85)
        part(zone<=1?outerSkin:middle,x,y+7.5,z,3.02,15.04,4.45,wall)
        if((zone===0&&i%2===0)||(zone===3&&i%3===1)){
          const ox=s*(zone===0?(i%4===0?8.9:10.03):11.2)
          const oz=zone===0?-8.15:-12.8
          part(middle,ox,y+2.7,oz-.37,1.08,6.1,.72,zone===0?0x97a8ad:0xbfcace)
          part(middle,ox,y+.14,oz-.04,1.33,.59,.8,zone===0?0xaab6ad:0xd4cfb5)
          part(middle,ox+s*.39,y+3.12,oz+.02,.073,5.43,.21,0xa4a985)
          for(let q=0;q<3;q++){
            const dx=s*(q*.30-.28),yy=y+1.42+q*.42
            part(foliage,ox+dx,yy,oz+.45+q*.05,1.22-q*.18,1.55-q*.12,1.16,q===2?0xccebc0:0xd8f3f1,(q-1)*s*.41)
          }
        }
        part(middle,x-s*1.5,y+7.5,z+2.35,.47,15.04,.65,beam)
        part(middle,x-s*1.71,y+7.5,z+2.71,.085,14.95,.15,accent)
        if(zone===0){
          if(s<0){
            const px=-7.83,pz=-10.25
            part(conduits,px,y+7.5,pz,1.10,15.04,1.10,0x579fa5)
            part(conduits,px-.87,y+7.5,pz-.34,.43,15.04,.43,0xa89f73)
            for(const height of [3.1,10.2])part(conduits,px,y+height,pz,1.33,.30,1.31,0xb4ad8b)
            part(conduits,px-.87,y+5.7,pz-.34,.61,.38,.61,0x97a5a4)
            if(i%3===0){
              part(conduits,px-.48,y+3.4,pz+.08,1.18,3.1,1.17,0x8aa9a5,-.3)
              part(conduits,px-.88,y+2.4,pz+.08,1.39,.34,1.32,0xc1bb8b,-.3)
              part(middle,px-.77,y+3.5,pz-1.5,2.33,5.8,1.28,0x7c9fad)
            }
          }else if(i%3!==0){
            part(conduits,9.31,y+7.5,-11.2,.36,15.03,.36,0x77a4a5)
            part(conduits,9.31,y+8.4,-11.2,.53,.19,.53,0xb4b38e)
          }
        }else if(zone===1){
          if(s>0){
            const px=7.96,pz=-9.85
            part(middle,px+.54,y+7.5,pz-.95,2.16,15.04,1.54,0x92b9d1)
            part(middle,px-.39,y+7.5,pz-.09,.14,15.04,.17,0xc3d6df)
            part(conduits,px+.23,y+7.5,pz,.77,15.04,.78,0x78a9c5)
            part(conduits,px+.23,y+4.0,pz,1.02,.36,1.02,0x7fa8bd)
            if(i%3===2)part(conduits,px+.24,y+6.45,pz,.93,2.65,.93,0xa9c2d4)
          }else{
            part(conduits,-10.0,y+7.5,-10.84,.36,15.04,.37,0x82b6c9)
            part(conduits,-10.0,y+10.3,-10.84,.51,.26,.51,0xa6c3cf)
          }
        }else if(zone===2&&s===1){
          part(conduits,10.16,y+7.5,-12.38,.32,15.04,.32,0xa894b2)
          part(conduits,10.16,y+7.9,-12.38,.5,.31,.5,0x937c9f)
        }
        if(zone===0){
          part(middle,s*10.95,y+2,-4.64,2.25,.70,.93,0x9ea9ba)
          if(i%3===0){
            part(middle,s*9.05,y+5,-8,.30,9.4,.62,0x9daeb5,s*-.53)
            part(middle,s*9.05,y+5,-7.66,.109,9.3,.18,0xd7c4a3,s*-.53)
          }
          if(i%2===0){
            part(middle,s*10.1,y+1,-10.5,4.1,.29,1.17,0x9ba9aa,s*.085)
            part(middle,s*10.1,y+1.48,-9.87,4.10,.05,.11,0xb6bea7,s*.085)
            for(let k=0;k<3;k++)part(middle,s*(8.72+k*1.36),y+1.14,-9.9,.075,.63,.09,0x9eaea6)
          }
        }else if(zone===1){
          part(middle,s*10.5,y+5.4,-6.5,.41,9.4,.6,0x9bbed4,s*.31)
          part(middle,s*10.5,y+5.4,-6.16,.084,9.4,.14,0xc2d4dc,s*.31)
        }else if(zone===2){
          part(middle,s*11.00,y+6.8,-6.95,.27,10.5,.47,0xb8a0bb,s*.61)
          part(middle,s*11.00,y+6.8,-6.95,.27,10.5,.47,0xb8a0bb,s*-.61)
        }else{
          part(middle,s*12.5,y+1,-8.9,.30,8.4,.7,0xbac5d6,s*.43)
        }
      }
    }
    part(middle,baseX,baseY-8.22,-.4,Math.max(7,base?.w??7),14.8,3.43,0xc6c1aa)
    part(middle,baseX,baseY-1.48,1.389,5.18,1.15,.123,0x34596e)
    part(middle,baseX,baseY-2.14,1.473,5.5,.09,.12,0xc5a978)
    part(middle,baseX,baseY-.86,1.473,5.5,.083,.12,0xbdac87)
    for(let j=-3;j<=3;j++){
      const u=baseX+j*3.42
      part(middle,u,baseY-6.3,1.354,3.35,7.41,.104,0xd0c8b2)
      part(middle,u,baseY-5.91,1.421,2.34,5.84,.06,0x719bab)
      part(middle,u,baseY-6.1,1.459,1.99,5.34,.043,0x537b99)
      for(const x of [-.95,.95]){
        part(middle,u+x,baseY-5.88,1.491,.18,5.88,.064,0x9eb4b3)
        part(middle,u+x*.72,baseY-3.78,1.518,.063,1.24,.065,0xb9a987,x*.26)
      }
      part(middle,u,baseY-3.08,1.49,2.71,.198,.14,0xb5aa8e)
      part(middle,u,baseY-8.74,1.49,2.66,.21,.14,0xacb1a5)
      if(Math.abs(j)>1){
        part(middle,u,baseY-1.64,1.445,2.33,.63,.087,0x99a598)
        part(middle,u,baseY-1.64,1.50,1.81,.064,.063,0xc5af80)
        for(const d of [-1,1])part(middle,u+d*.96,baseY-1.64,1.52,.15,.15,.045,0xbfb896,d*.785)
      }
    }
    part(middle,baseX,baseY-2.42,1.39,Math.max(7,base?.w??7),.17,.18,0xa8b7b4)
    for(let i=Math.max(1,Math.ceil((row*15-52)/50));i<=Math.min(10,Math.floor((row*15+59)/50));i++){
      part(middle,i%2?8.7:-8.7,i*50+1,-9.18,5.4,2.5,.10,0x506c93)
    }
    architecture(row)
    mechanical(row)
    flush(middle)
    flush(conduits)
    flush(outerSkin)
    flush(foliage)
  }
  const gemShape=new T.OctahedronGeometry(.37)
  const gems=batch(new T.MeshStandardMaterial({color:0xffcf43,emissive:0xb9640b,roughness:.34}),24,gemShape)
  const gemInk=batch(new T.MeshBasicMaterial({color:0x2b4159,side:T.BackSide,fog:false}),24,gemShape)
  const gates=batch(new T.MeshStandardMaterial({color:0xffffff,roughness:.7}),8,new T.CylinderGeometry(.84,.62,1,12))
  function ledges(p:Player,o:Options,time:number) {
    frame.count=lights.count=gems.count=gates.count=ink.count=0
    gemInk.count=0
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
      part(ink,u,v,0,w+.075,h+.060,2.61,0x263b62,angle)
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
        const twist=o.reduce?0:Math.sin(time*1.8)*.24
        const stroke=1.12
        part(gemInk,x,fy,0,.88*stroke,1.4*stroke,.87*stroke,0xffffff,twist)
        part(gems,x,fy,0,.88,1.4,.87,0xffffff,twist)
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
    flush(ink)
    flush(frame)
    flush(lights)
    flush(gates)
    flush(gems)
    flush(gemInk)
  }

  const nara=createNaraRig(scene)
  function guideDotGeometry(){
    const face=new T.CircleGeometry(1,16),rim=new T.RingGeometry(1,1.44,16)
    for(const [shape,tint] of [[face,0xffffff],[rim,0x25354c]] as const){
      const rgb=new T.Color(tint),count=shape.getAttribute('position').count
      const colors=new Float32Array(count*3)
      for(let i=0;i<count;i++)rgb.toArray(colors,i*3)
      shape.setAttribute('color',new T.BufferAttribute(colors,3))
    }
    const geometry=mergeGeometries([face,rim])
    face.dispose();rim.dispose()
    return geometry
  }
  const dots=batch(new T.MeshBasicMaterial({fog:false,depthTest:false,depthWrite:false,vertexColors:true}),14,guideDotGeometry())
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
  const motionInkMaterial=new T.MeshBasicMaterial({fog:false})
  const crescent=new T.Shape()
  crescent.moveTo(-.52,.28)
  crescent.quadraticCurveTo(-.29,-.38,.18,-.46)
  crescent.quadraticCurveTo(.45,-.46,.54,-.11)
  crescent.quadraticCurveTo(.18,-.22,-.08,-.06)
  crescent.quadraticCurveTo(-.29,.08,-.52,.28)
  const tapered=new T.Shape()
  tapered.moveTo(-.55,-.08)
  tapered.quadraticCurveTo(-.05,.16,.41,.45)
  tapered.quadraticCurveTo(.55,.36,.52,.02)
  tapered.quadraticCurveTo(.45,-.31,.25,-.31)
  tapered.closePath()
  const dustCut=new T.Shape()
  dustCut.moveTo(-.52,-.42)
  for(const [x,y] of [[-.47,-.23],[-.33,-.2],[-.28,.09],[-.16,.14],[-.10,.38],[.04,.51],[.18,.41],[.28,.13],[.39,.11],[.50,-.16],[.45,-.38],[.06,-.46]])dustCut.lineTo(x,y)
  dustCut.closePath()
  const launchInk=batch(motionInkMaterial,4,new T.ShapeGeometry(crescent,5))
  const flightInk=batch(motionInkMaterial,4,new T.ShapeGeometry(tapered,5))
  const contactInk=batch(motionInkMaterial,4,new T.ShapeGeometry(dustCut))
  let groundedBefore:boolean|undefined,approach=0,launchAge=1,contactAge=1
  let launchX=0,launchY=0,contactX=0,contactY=0,contactPush=0
  function inkMark(batch:T.InstancedMesh,x:number,y:number,w:number,h:number,angle:number,color:number){
    part(batch,x,y,.48,w*1.07,h*1.23,1,0x262327,angle)
    part(batch,x,y+.008,.492,w,h,1,color,angle)
  }
  function motionInk(p:Player,o:Options,dt:number){
    launchInk.count=flightInk.count=contactInk.count=0
    if(o.reduce||o.replay){
      groundedBefore=undefined
      approach=0
      launchAge=contactAge=1
    }else{
      launchAge+=dt
      contactAge+=dt
      if(!p.grounded)approach=Math.max(approach-32*dt,-p.vy,p.impact)
      if(groundedBefore===true&&!p.grounded&&p.vy>5){
        launchAge=0
        launchX=p.x-p.vx*dt
        launchY=p.y-p.vy*dt
      }
      if(groundedBefore===false&&p.grounded&&contactAge>=.20){
        contactPush=clamp((Math.max(approach,p.impact)-2.5)/9,.2,1)
        if(approach>2.5||p.impact>2.5){contactAge=0;contactX=p.x;contactY=p.y}
      }
      if(p.grounded)approach=0
      groundedBefore=p.grounded
      if(impactTime>=.43){
        if(!p.grounded&&launchAge<.16){
          const k=launchAge/.16
          inkMark(launchInk,launchX-.47-k*.24,launchY+.23+k*.10,.56+k*.18,.18-.10*k,-.26,0xd9c3a0)
          inkMark(launchInk,launchX+.50+k*.25,launchY+.32+k*.09,.50+k*.15,.15-.08*k,.31,0xe8d3ad)
        }else if(contactAge<.20){
          const k=contactAge/.20,spread=.42+k*.24,h=(.23+.12*contactPush)*(1-k*.70)
          inkMark(contactInk,contactX-spread,contactY+.14,.39+k*.15,h,-.13,0xd7c2a1)
          inkMark(contactInk,contactX+spread+.10,contactY+.12,.41+k*.11,h*.76,.13,0xbaa993)
        }else if(!p.grounded){
          const speed=Math.hypot(p.vx,p.vy)
          if(speed>8.8){
            const ux=p.vx/speed,uy=p.vy/speed,angle=Math.atan2(uy,ux)
            const w=clamp(speed*.061,.57,.98)
            inkMark(flightInk,p.x-ux*.83-uy*.34,p.y+.73-uy*.83+ux*.34,w,.076,angle,0xded2ba)
            if(speed>12.8)inkMark(flightInk,p.x-ux*.96+uy*.30,p.y+.73-uy*.96-ux*.30,w*.66,.063,angle,0xb3c8c4)
          }
        }
      }
    }
    flush(launchInk)
    flush(flightInk)
    flush(contactInk)
  }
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
    flush(sparks)
    motionInk(p,o,dt)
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
    sky.visible=!artReady
    paintedSky.visible=artReady
    depth.visible=!artReady&&depth.count>0
    holes.visible=!artReady&&holes.count>0
    if(artReady){
      setMatteCrop(firstCrop,left,a,p,o)
      setMatteCrop(nextCrop,Math.min(left+1,3),a,p,o)
      paintedSky.material.uniforms.blend.value=t
    }
    shafts.position.set(cx*.58+3,cy+2,-8.85)
    shafts.scale.set(39,31,1)
    shafts.material.opacity=T.MathUtils.lerp(from.rays,to.rays,t)*(artReady?.44:1)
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
    vent.material.color.copy(tint).lerp(from.sun,.38)
    vent.material.opacity=T.MathUtils.lerp(from.bloom,to.bloom,t)
    vent.position.set(T.MathUtils.lerp(from.ventX,to.ventX,t),cy+4.0,-10.70)
    vent.scale.y=14+Math.abs(from.ventX)*.84
    hint.visible=p.y<7
    for(let i=1;i<badges.length;i++)badges[i].visible=Math.abs(p.y-i*50)<42
    ledges(p,o,time)
    nara.paint(p,o,dt)
    trajectory(p,o)
    burst(p,o,dt)
    renderer.render(scene,camera)
  }
  function stats() {
    const avatar=nara.illustration.state
    return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,shadows:renderer.shadowMap.enabled,
      avatar:avatar.active?'illustrated':'rig',pose:avatar.pose,face:avatar.face,frame:avatar.frame,phase:avatar.phase,guideDots:dots.count}
  }
  function dispose() {
    disposed=true
    nara.illustration.dispose()
    const materials=new Set<T.Material>(nara.extraMaterials)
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
    celRamp.dispose()
    matte.dispose()
    renderer.dispose()
  }
  return {render,stats,dispose}
}
