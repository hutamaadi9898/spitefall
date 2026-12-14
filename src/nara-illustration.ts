import * as T from 'three'
import {createNaraIllustrationMotion} from './nara-illustration-motion'

type Paint = ReturnType<typeof createNaraIllustrationMotion>['step']
type Player = Parameters<Paint>[0]&{x:number;y:number;rot:number;grounded:boolean}
type Options = Parameters<Paint>[1]&{supportEdge?:number}
type RigPose = Parameters<Paint>[3]
type Pose = ReturnType<Paint>['pose']

const cellW=256,cellH=320,columns=4,rows=2
const imageW=cellW*columns,imageH=cellH*rows
const artUnit=.00468
const soleX=128,soleY=286
const physicalPivot=.45
const cells:Record<Pose,number>={idle:0,load:1,launch:2,rise:3,apex:4,fall:5,land:6,recover:7}
const airPivotY=soleY-physicalPivot/artUnit
const clamp=T.MathUtils.clamp
let cachedImage:Promise<HTMLImageElement|null>|undefined

function loadAtlas(){
  if(typeof Image==='undefined')return
  return cachedImage??=new Promise(resolve=>{
    const img=new Image()
    img.decoding='async'
    img.onload=()=>resolve(img.naturalWidth===imageW&&img.naturalHeight===imageH?img:null)
    img.onerror=()=>resolve(null)
    img.src=import.meta.env.BASE_URL+'art/nara-poses.webp'
  })
}

const groundVertex=`
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`
const groundFragment=`
uniform float shade;
varying vec2 vUv;
void main(){
  float r=length(vUv*2.0-1.0);
  float weight=1.0-smoothstep(0.17,0.99,r);
  gl_FragColor=vec4(0.115,0.13,0.21,shade*weight*weight);
  #include <colorspace_fragment>
}
`

export function createNaraIllustration(scene:T.Scene){
  const playerMotion=createNaraIllustrationMotion()
  const mat=new T.SpriteMaterial({transparent:true,depthWrite:false,alphaTest:.018,fog:false,toneMapped:false})
  const art=new T.Sprite(mat)
  art.name='Nara illustrated pose'
  art.visible=false
  art.renderOrder=10
  scene.add(art)

  const shadowMat=new T.ShaderMaterial({
    uniforms:{shade:{value:.21}},transparent:true,depthWrite:false,vertexShader:groundVertex,
    fragmentShader:groundFragment,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  })
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1),shadowMat)
  shadow.name='Nara contact shadow'
  shadow.rotation.x=-Math.PI/2
  shadow.visible=false
  shadow.renderOrder=9
  scene.add(shadow)

  let atlas:T.Texture|undefined
  let requested=false,dead=false,frame=-1,shownFace:1|-1=1
  const state={active:false,pose:'idle' as Pose,face:1 as -1|1,frame:-1,grounded:false}
  function mount(image:HTMLImageElement|null){
    if(!image||dead)return
    const map=new T.Texture(image)
    map.colorSpace=T.SRGBColorSpace
    map.wrapS=T.ClampToEdgeWrapping
    map.wrapT=T.ClampToEdgeWrapping
    map.generateMipmaps=true
    map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter
    map.anisotropy=4
    map.needsUpdate=true
    atlas=map
    mat.map=map
    mat.needsUpdate=true
  }
  function render(p:Player,o:Options,dt:number,v:RigPose){
    const s=playerMotion.step(p,o,dt,v)
    state.pose=s.pose
    state.face=s.face
    state.grounded=p.grounded
    if(!requested){
      requested=true
      void loadAtlas()?.then(mount)
    }
    if(!atlas||dead)return false

    const index=cells[s.pose]??0
    if(frame!==index||shownFace!==s.face){
      const x=(index%columns)*cellW,y=Math.floor(index/columns)*cellH
      const u=(cellW-1)/imageW
      atlas.repeat.set(u*s.face,(cellH-1)/imageH)
      atlas.offset.set((x+(s.face>0?.5:cellW-.5))/imageW,1-(y+cellH-.5)/imageH)
      frame=index
      shownFace=s.face
    }
    const scale=clamp(s.scale,.965,1.04)*artUnit
    const onGround=p.grounded
    art.center.set((shownFace>0?soleX:cellW-soleX)/cellW,1-(onGround?soleY:airPivotY)/cellH)
    art.position.set(p.x,p.y+(onGround?.002:physicalPivot+clamp(s.offsetY,-.035,.035)),.022)
    art.scale.set(cellW*scale,cellH*scale,1)
    mat.rotation=p.rot+(onGround?0:clamp(s.tilt,-.09,.09))
    art.visible=true
    const edge=o.replay?0:clamp(o.supportEdge??0,-1,1)
    shadow.visible=onGround
    shadow.position.set(p.x-edge*.067,p.y+.014,.02)
    shadow.scale.set(.86-Math.abs(edge)*.24,.43,1)
    shadowMat.uniforms.shade.value=.26-Math.abs(edge)*.075
    state.active=true
    state.frame=index
    return true
  }
  function dispose(){
    dead=true
    state.active=false
    art.visible=false
    shadow.visible=false
    atlas?.dispose()
    atlas=undefined
    mat.map=null
  }
  return {render,dispose,state,art,shadow}
}
