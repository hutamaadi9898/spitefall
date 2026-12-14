import * as T from 'three'
import {createNaraIllustrationMotion} from './nara-illustration-motion'
import {selectIllustrationFrame,NARA_FRAME_STARTS,type NaraFrameTrack} from './nara-illustration-frames'
import type {NaraImpactState} from './nara-impact'

type Paint = ReturnType<typeof createNaraIllustrationMotion>['step']
type Player = Parameters<Paint>[0]&{x:number;y:number;rot:number;grounded:boolean}
type Options = Parameters<Paint>[1]&{supportEdge?:number;naraImpact?:NaraImpactState|null;naraRebound?:NaraImpactState|null}
type RigPose = Parameters<Paint>[3]
type Pose = ReturnType<Paint>['pose']

const cellW=168,cellH=196,columns=8,rows=6
const imageW=cellW*columns,imageH=cellH*rows
export const NARA_PRESENTATION_SCALE=1.28
const artUnit=(.00659*8/7)*NARA_PRESENTATION_SCALE
const soleX=84,soleY=176
const physicalPivot=.45
const baseColumns={idle:0,load:3,launch:3,rise:2,apex:2,fall:5,land:2,recover:1,sprawl:3}
const airPivotY=113
const terminalFallCell=30,terminalFallPivotY=125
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
  const state={active:false,pose:'idle' as Pose,phase:'idle' as NaraFrameTrack|'recoil',face:1 as -1|1,frame:-1,grounded:false}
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
    const impact=o.naraImpact
    const exposureImpact=impact?.afterRebound?{age:impact.age+.052}:impact
    const pose=selectIllustrationFrame({pose:s.pose,clock:o.clock??0,age:s.phaseAge,charge:o.charge,vy:p.vy,reduce:o.reduce,impact:exposureImpact,baseColumns})
    const rebound=o.naraRebound
    const face=o.naraImpact?.facing??rebound?.facing??s.face
    state.phase=rebound?'recoil':pose.track
    state.face=face
    state.grounded=p.grounded
    if(!requested){
      requested=true
      void loadAtlas()?.then(mount)
    }
    if(!atlas||dead)return false

    const index=rebound?NARA_FRAME_STARTS.sprawl:pose.index
    if(frame!==index||shownFace!==face){
      const x=(index%columns)*cellW,y=Math.floor(index/columns)*cellH
      const u=(cellW-1)/imageW
      atlas.repeat.set(u*face,(cellH-1)/imageH)
      atlas.offset.set((x+(face>0?.5:cellW-.5))/imageW,1-(y+cellH-.5)/imageH)
      frame=index
      shownFace=face
    }
    const onGround=p.grounded||Boolean(o.naraImpact)
    const fromSoles=onGround||Boolean(rebound)||pose.track==='land'||(pose.track==='launch'&&pose.subframe<2)
    const scale=(fromSoles?1:clamp(s.scale,.965,1.04))*artUnit
    const y=impact?.anchorY??p.y
    const pivotY=fromSoles?soleY:index===terminalFallCell?terminalFallPivotY:airPivotY
    art.center.set((shownFace>0?soleX:cellW-soleX)/cellW,1-pivotY/cellH)
    art.position.set(p.x,y+(fromSoles?.002:physicalPivot+clamp(s.offsetY,-.035,.035)),.022)
    art.scale.set(cellW*scale,cellH*scale,1)
    mat.rotation=o.naraImpact?0:rebound?clamp(p.rot,-.12,.12):p.rot+(onGround?0:clamp(s.tilt,-.09,.09))
    art.visible=true
    const edge=o.replay?0:clamp(o.supportEdge??0,-1,1)
    shadow.visible=onGround
    shadow.position.set(p.x-edge*.067,y+.014,.02)
    shadow.scale.set((.86-Math.abs(edge)*.24)*NARA_PRESENTATION_SCALE,.43*NARA_PRESENTATION_SCALE,1)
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
