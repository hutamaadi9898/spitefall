import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createNaraMotion} from './nara-motion'

type Piece={geometry:T.BufferGeometry;x:number;y:number;z:number;tint:number;roll:number}
type Point=[number,number]
type Player = {x:number;y:number;vx:number;vy:number;rot:number;grounded:boolean;safe:boolean;impact:number;surface:string}
type Options = {charge:number;aim:number;reduce:boolean;relics:(string|null)[];replay?:boolean;clock?:number}

const palette={
  ink:0x1c1b24,hair:0x29242d,hairLight:0x453641,hairRim:0x82767a,
  face:0xce8455,faceLight:0xf2ac79,ear:0xbc6945,lip:0x7f302e,
  teal:0x349e9c,glass:0x9cddd8,ivory:0xffe9cb,barrette:0xd49752,
  orange:0xc65326,tangerine:0xf08746,seam:0xf6b479,hullShadow:0x80372e,
  navy:0x2d3448,denim:0x414d68,darkNavy:0x252b3a,
  leather:0xb18b62,flap:0xd2ac7c,rubber:0x26282e,steel:0x9b999a,silver:0xdbd0c0,strap:0x45353a
}
const c=palette
const clamp=T.MathUtils.clamp
const down=new T.Vector3(0,-1,0)
const forward=new T.Vector3(0,0,1)
const upperLength=.232,lowerLength=.221,soleOffset=.092,hipHeight=.022

function piece(geometry:T.BufferGeometry,x:number,y:number,z:number,tint:number,roll=0):Piece{
  return {geometry,x,y,z,tint,roll}
}
function block(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,roll=0){
  return piece(new T.BoxGeometry(w,h,d),x,y,z,tint,roll)
}
function round(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,roll=0){
  const geo=d<.018?new T.CircleGeometry(.5,10).scale(w,h,1):new T.SphereGeometry(.5,10,7).scale(w,h,d)
  return piece(geo,x,y,z,tint,roll)
}
function cut(x:number,y:number,z:number,d:number,tint:number,points:Point[],roll=0){
  const shape=new T.Shape()
  shape.moveTo(...points[0])
  for(let n=1;n<points.length;n++)shape.lineTo(...points[n])
  shape.closePath()
  return piece(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:1}).translate(0,0,-d/2),x,y,z,tint,roll)
}
function plate(x:number,y:number,z:number,w:number,h:number,d:number,r:number,tint:number,roll=0){
  const a=w/2,b=h/2,k=Math.min(r,a*.68,b*.68)
  return cut(x,y,z,d,tint,[[-a+k,b],[-a,b-k],[-a,-b+k],[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b]],roll)
}
function cuff(x:number,y:number,z:number,top:number,bottom:number,h:number,d:number,tint:number,roll=0){
  return piece(new T.CylinderGeometry(top/2,bottom/2,h,8).scale(1,1,d),x,y,z,tint,roll)
}
function form(parent:T.Group,material:T.Material,parts:Piece[],shadow=false){
  const layers=parts.map(({geometry:src,x,y,z,tint,roll})=>{
    const g=src.index?src.toNonIndexed():src
    if(src!==g)src.dispose()
    if(roll)g.rotateZ(roll)
    g.translate(x,y,z)
    const count=g.getAttribute('position').count
    const rgb=new Float32Array(count*3), color=new T.Color(tint)
    for(let i=0;i<count;i++)color.toArray(rgb,i*3)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    return g
  })
  const mesh=new T.Mesh(mergeGeometries(layers,false)!,material)
  layers.forEach(layer=>layer.dispose())
  mesh.castShadow=shadow
  parent.add(mesh)
  return mesh
}
function joint(parent:T.Object3D,name:string,x=0,y=0,z=0){
  const node=new T.Group()
  node.name=name
  node.position.set(x,y,z)
  parent.add(node)
  return node
}
class Coil extends T.Curve<T.Vector3>{
  constructor(){super()}
  getPoint(t:number,point=new T.Vector3()){
    return point.set(Math.cos(t*Math.PI*7)*.041,t*.113-.0565,Math.sin(t*Math.PI*7)*.031)
  }
}

export function createNaraRig(scene:T.Scene){
  const motion=createNaraMotion()
  const root=joint(scene,'Nara')
  const pelvis=joint(root,'Pelvis')
  const torso=joint(pelvis,'Torso',0,.036,0)
  const head=joint(torso,'Neck',0,.327,.001)
  head.scale.x=1.09
  const kit=joint(pelvis,'Tool pouch',-.18,.07,.077)
  const fabric=new T.MeshStandardMaterial({vertexColors:true,metalness:0,roughness:.87})
  const flat=new T.MeshBasicMaterial({vertexColors:true,fog:false})
  const hardware=new T.MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.53})
  const sensor=new T.MeshBasicMaterial({color:0xb8ffe8,fog:false})
  form(pelvis,fabric,[
    plate(0,.032,0,.36,.167,.278,.039,c.navy),
    plate(0,.072,.132,.364,.054,.069,.014,c.strap),
    plate(.122,.103,.153,.084,.057,.05,.014,c.leather),
    plate(0,.07,.178,.091,.049,.037,.010,c.flap),
    block(0,.071,.199,.051,.026,.018,c.strap),
    block(-.134,.071,.173,.024,.049,.024,c.flap),
    block(.127,.067,.175,.026,.049,.022,c.flap)
  ],true)
  form(kit,fabric,[
    plate(-.003,-.056,0,.114,.172,.184,.023,c.leather,-.10),
    plate(-.017,-.013,.099,.098,.078,.032,.016,c.flap,-.10),
    round(-.015,-.034,.12,.024,.023,.01,c.strap),
    block(-.036,-.110,.100,.031,.012,.021,c.flap)
  ],true)
  form(torso,fabric,[
    cut(0,0,.003,.262,c.orange,[[-.168,.066],[-.187,.158],[-.209,.276],[-.153,.312],[-.09,.329],
      [.1,.329],[.174,.308],[.204,.273],[.181,.152],[.163,.063],[.077,.039],[-.079,.039]]),
    cut(0,0,.143,.022,c.tangerine,[[-.159,.273],[-.079,.308],[-.011,.308],[-.027,.092],[-.136,.084],[-.167,.16]]),
    cut(0,0,.138,.025,c.tangerine,[[.015,.308],[.153,.276],[.166,.227],[.111,.129],[.017,.098]]),
    cut(0,0,.152,.025,c.hullShadow,[[.104,.156],[.15,.206],[.158,.154],[.126,.082],[.076,.052],[.024,.067]]),
    plate(0,.322,.012,.234,.103,.219,.03,c.hullShadow),
    plate(0,.342,.127,.208,.065,.038,.014,c.tangerine),
    block(.018,.365,.151,.169,.014,.014,c.seam,.034),
    block(-.083,.359,.151,.031,.029,.019,c.hullShadow),
    block(-.016,.218,.164,.014,.213,.018,c.seam,-.05),
    block(-.009,.343,.157,.014,.064,.018,c.seam),
    plate(-.023,.318,.174,.031,.021,.021,.008,c.steel),
    plate(-.094,.207,.171,.100,.075,.024,.012,c.orange,.08),
    plate(-.094,.232,.186,.104,.035,.015,.008,c.seam,.08),
    plate(.085,.201,.167,.078,.070,.024,.013,c.orange,-.10),
    plate(.084,.228,.182,.082,.031,.015,.009,c.seam,-.10),
    plate(.004,.06,.151,.276,.040,.054,.013,c.hullShadow),
    plate(0,.204,-.156,.241,.199,.098,.029,c.strap),
    plate(0,.192,-.219,.175,.147,.037,.020,c.navy),
    block(-.143,.244,.177,.031,.135,.022,c.strap,-.24),
    block(.146,.252,.172,.028,.139,.022,c.strap,.23),
    plate(-.128,.259,.188,.031,.049,.023,.006,c.flap,-.24)
  ],true)
  const beacon=new T.Mesh(new T.BoxGeometry(.057,.021,.012),sensor)
  beacon.position.set(.078,.056,.184)
  torso.add(beacon)
  form(head,fabric,[
    cuff(0,.028,-.019,.101,.114,.097,.95,c.face),
    round(0,.204,-.019,.369,.300,.309,c.hair,-.04),
    cut(0,0,.020,.188,c.hair,[[-.174,.252],[-.187,.159],[-.158,.068],[-.106,.022],[-.076,.025],
      [-.115,.099],[.097,.096],[.084,.033],[.14,.032],[.18,.078],[.183,.191],[.171,.253]]),
    round(-.134,.149,.077,.062,.081,.055,c.ear),round(.132,.147,.076,.048,.072,.056,c.ear),
    round(0,.153,.044,.283,.242,.238,c.faceLight)
  ],true)
  form(head,flat,[
    cut(0,0,.173,.012,c.face,[[-.125,.217],[-.085,.248],[.045,.247],[.114,.205],[.137,.16],
      [.108,.111],[.057,.055],[.012,.042],[-.049,.051],[-.109,.090],[-.137,.147]]),
    cut(0,0,.182,.012,c.faceLight,[[-.089,.224],[-.042,.244],[.050,.228],[.113,.183],[.118,.147],
      [.083,.102],[.021,.079],[-.054,.089],[-.112,.129],[-.119,.179]]),
    cut(0,0,.187,.054,c.hair,[[-.182,.249],[-.141,.294],[-.074,.320],[.041,.321],[.151,.276],
      [.181,.214],[.173,.110],[.141,.065],[.113,.057],[.127,.131],[.127,.193],[.105,.203],[.064,.156],
      [.071,.217],[.039,.224],[.002,.175],[.008,.243],[-.076,.190],[-.102,.185],[-.119,.146],
      [-.126,.089],[-.105,.048],[-.159,.066],[-.182,.118],[-.190,.203]]),
    cut(0,0,.219,.012,c.hairLight,[[-.165,.247],[-.122,.280],[-.066,.302],[.01,.309],[.064,.296],
      [-.013,.286],[-.064,.267],[-.118,.222],[-.158,.149]]),
    cut(0,0,.220,.011,c.hairRim,[[.103,.263],[.153,.233],[.173,.178],[.159,.105],[.142,.094],[.15,.167]]),
    plate(-.113,.228,.226,.079,.022,.014,.005,c.barrette,-.36),
    block(-.115,.229,.235,.045,.007,.01,c.strap,-.36),
    cut(-.066,.167,.208,.008,c.ink,[[-.049,.016],[-.027,.027],[.014,.023],[.042,.006],[.035,-.021],[-.026,-.021]]),
    cut(.066,.164,.210,.008,c.ink,[[-.042,.001],[-.027,.021],[.017,.025],[.043,.005],[.029,-.021],[-.023,-.024]]),
    round(-.069,.166,.217,.083,.046,.01,c.ivory,-.10),
    round(.067,.162,.218,.074,.044,.010,c.ivory,.15),
    round(-.062,.167,.224,.039,.044,.01,c.teal),
    round(.061,.163,.224,.040,.043,.01,c.teal),
    round(-.059,.169,.227,.017,.032,.01,c.ink),
    round(.064,.165,.227,.016,.031,.01,c.ink),
    round(-.068,.181,.229,.015,.010,.01,c.ivory),
    round(.055,.177,.229,.014,.010,.01,c.ivory),
    block(-.057,.205,.221,.064,.010,.012,c.hair,-.22),
    block(.075,.197,.223,.057,.010,.012,c.hair,.17),
    cut(.027,.130,.224,.01,c.ear,[[-.014,.011],[.009,.019],[.021,-.004],[.004,-.014],[-.011,-.007]]),
    cut(.020,.096,.222,.01,c.lip,[[-.043,.011],[-.013,.005],[.024,.006],[.041,.019],[.034,.001],
      [.017,-.008],[-.016,-.005],[-.034,.003]]),
    plate(-.003,.278,.151,.306,.042,.046,.016,c.strap,-.08),
    ...[-1,1].flatMap(side=>[
      round(side*.075,.295-side*.012,.186,.126,.088,.046,c.leather,-.17),
      round(side*.075,.298-side*.012,.217,.107,.071,.02,c.ink,-.17),
      round(side*.075,.301-side*.012,.232,.099,.061,.010,0x57a3a0,-.17),
      block(side*.075-.015,.315-side*.012,.238,.046,.007,.009,c.glass,-.17)
    ])
  ])
  const locks=[-1,1].map(side=>{
    const lock=joint(head,side===-1?'Hair.L':'Hair.R',side*.135,.183,.107)
    form(lock,flat,[
      cut(0,0,.069,.044,c.hair,[[side*-.012,.021],[side*.036,.037],[side*.056,-.045],[side*.039,-.102],
        [side*.014,-.134],[side*-.010,-.124],[side*.006,-.061]]),
      cut(0,0,.095,.008,c.hairLight,[[side*.025,.012],[side*.036,-.024],[side*.027,-.082],[side*.015,-.095]])
    ])
    return lock
  })
  const lids=joint(head,'Eyelids',0,.182,.001)
  form(lids,flat,[
    cut(-.069,0,.23,.009,c.face,[[-.045,.015],[.041,.014],[.043,-.029],[.019,-.045],[-.033,-.043],[-.048,-.021]]),
    cut(.067,-.005,.231,.009,c.face,[[-.040,.015],[.043,.005],[.039,-.031],[.018,-.044],[-.028,-.041],[-.046,-.017]]),
    block(-.067,-.042,.237,.066,.005,.006,c.ink,-.10),
    block(.067,-.043,.238,.058,.005,.006,c.ink,.14)
  ])
  lids.visible=false
  const arms=[-1,1].map(side=>{
    const name=side<0?'L':'R'
    const shoulder=joint(torso,'Shoulder.'+name,side*.163,.274,.008)
    const elbow=joint(shoulder,'Elbow.'+name,0,-.143,.002)
    const wrist=joint(elbow,'Wrist.'+name,0,-.115,.005)
    form(shoulder,fabric,[
      cuff(0,-.049,0,.143,.104,.155,.95,c.orange),
      round(0,-.013,-.003,.15,.113,.125,c.tangerine),
      plate(side*.019,-.069,.060,.090,.096,.027,.019,c.tangerine,side*.14),
      plate(0,-.119,.012,.118,.057,.111,.019,c.hullShadow),
      block(side*.016,-.127,.072,.066,.017,.024,c.seam)
    ],true)
    form(elbow,fabric,[
      cuff(0,-.062,.003,.095,.066,.121,.96,c.face),
      plate(0,-.018,.018,.104,.041,.107,.013,c.darkNavy),
      plate(0,-.101,.009,.086,.046,.090,.014,c.strap)
    ],true)
    form(wrist,fabric,[
      plate(0,-.026,.006,.087,.081,.076,.018,c.rubber),
      plate(0,-.03,.05,.073,.060,.023,.014,c.flap),
      cut(0,-.056,.053,.014,c.leather,[[-.041,.015],[.041,.015],[.029,-.015],[-.032,-.015]]),
      round(side*.033,-.016,.035,.034,.043,.040,c.leather,side*.23)
    ])
    return {shoulder,elbow,wrist,side}
  })
  const legs=[-1,1].map(side=>{
    const name=side<0?'L':'R'
    const hip=joint(pelvis,'Hip.'+name,side*.102,.008,.001)
    const knee=joint(hip,'Knee.'+name,0,-upperLength,0)
    const ankle=joint(knee,'Ankle.'+name,0,-lowerLength,0)
    const toe=joint(ankle,'Toe.'+name,0,0,.077)
    const thigh=form(hip,fabric,[
      cuff(0,-.109,0,.174,.127,.239,1.06,c.navy),
      plate(side*.031,-.090,.067,.111,.152,.045,.021,c.denim,side*.15),
      cut(0,-.152,.076,.027,c.darkNavy,[[-.060,.031],[.060,.063],[.046,-.035],[-.025,-.054]])
    ],true)
    const shin=form(knee,fabric,[
      cuff(0,-.047,0,.129,.118,.103,1.02,c.navy),
      plate(0,-.032,.065,.125,.065,.032,.020,c.denim),
      cuff(0,-.102,.004,.143,.136,.046,1.08,c.rubber)
    ],true)
    const brace=form(knee,hardware,[
      plate(0,-.12,.010,.146,.057,.155,.014,c.rubber),
      piece(new T.TubeGeometry(new Coil(),23,.012,5,false),0,-.164,.080,c.silver),
      plate(-side*.052,-.172,.018,.031,.105,.106,.01,c.steel,-side*.086),
      plate(side*.052,-.172,.018,.031,.105,.106,.01,c.rubber,side*.086),
      plate(side*.065,-.17,.077,.027,.067,.024,.008,c.orange),
      block(.028,-.12,.099,.027,.016,.016,c.steel),block(-.028,-.12,.099,.027,.016,.016,c.steel)
    ],true)
    form(ankle,hardware,[
      plate(0,-.042,-.027,.214,.093,.258,.024,c.rubber),
      plate(0,-.011,.005,.173,.085,.153,.023,c.steel),
      plate(0,-.070,-.003,.225,.043,.291,.010,c.rubber),
      block(-.075,-.068,.118,.023,.027,.022,c.steel),
      block(.075,-.068,.118,.023,.027,.022,c.steel)
    ],true)
    form(toe,hardware,[
      plate(0,-.042,.062,.221,.082,.186,.024,c.rubber),
      plate(0,-.028,.092,.192,.062,.070,.018,c.steel),
      plate(0,-.073,.072,.228,.04,.170,.009,c.rubber),
      ...[-.071,0,.071].map(x=>block(x,-.076,.159,.035,.022,.014,c.strap))
    ],true)
    return {hip,knee,ankle,toe,thigh,shin,brace,side}
  })
  const fittingColors=[0xffca57,0x54daca,0xe16754,0x80bafe,0xb9e97b,0xfb8c55]
  const fittings=fittingColors.map(color=>new T.MeshStandardMaterial({color,roughness:.50,metalness:.25}))
  const mounts=[
    [head,0,.313,-.112,.11,.051,.071],
    [torso,-.12,.13,-.19,.12,.064,.08],
    [torso,.12,.13,-.19,.12,.064,.08],
    [pelvis,.13,-.012,.13,.080,.07,.064]
  ].map(([parent,x,y,z,w,h,d])=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w as number,h as number,d as number),fittings[0])
    mesh.position.set(x as number,y as number,z as number)
    ;(parent as T.Group).add(mesh)
    mesh.visible=false
    return mesh
  })
  const target=new T.Vector3(),delta=new T.Vector3(),bend=new T.Vector3(),first=new T.Vector3(),second=new T.Vector3()
  const invPelvis=new T.Quaternion(),invHip=new T.Quaternion(),shinQ=new T.Quaternion(),bootQ=new T.Quaternion()
  function plant(leg:typeof legs[number],x:number,y:number,angle:number,flex:number,grounded:boolean,toeCurl:number,depth:number){
    const {hip,knee,ankle,toe,thigh,shin,brace,side}=leg
    target.set(x-Math.sin(angle)*soleOffset,y+Math.cos(angle)*soleOffset,grounded?depth:side*.017).sub(pelvis.position).applyQuaternion(invPelvis)
    delta.copy(target).sub(hip.position)
    const distance=Math.max(.00001,delta.length())
    const stretch=Math.max(1,(distance+.003)/(upperLength+lowerLength))
    const a=upperLength*stretch,b=lowerLength*stretch
    const along=clamp((distance*distance+a*a-b*b)/(2*distance),-a,a)
    const perpendicular=Math.sqrt(Math.max(0,a*a-along*along))
    delta.multiplyScalar(1/distance)
    bend.set(side*(.21+.17*flex),0,1).addScaledVector(delta,-bend.dot(delta)).normalize()
    first.copy(delta).multiplyScalar(along).addScaledVector(bend,perpendicular)
    second.copy(target).sub(hip.position).sub(first)
    hip.quaternion.setFromUnitVectors(down,first.normalize())
    shinQ.setFromUnitVectors(down,second.normalize())
    invHip.copy(hip.quaternion).invert()
    knee.position.y=-a
    knee.quaternion.copy(invHip).multiply(shinQ)
    thigh.scale.y=stretch
    shin.scale.y=brace.scale.y=stretch
    ankle.position.y=-b
    bootQ.setFromAxisAngle(forward,angle)
    ankle.quaternion.copy(shinQ).invert().multiply(invPelvis).multiply(bootQ)
    toe.rotation.x=grounded?0:toeCurl
  }
  function paint(p:Player,o:Options,dt:number){
    const v=motion.step(p,o,dt)
    root.position.set(p.x,p.y+.45,0)
    root.rotation.z=p.rot
    pelvis.position.y=hipHeight+v.pelvisY
    pelvis.rotation.z=v.lean
    invPelvis.copy(pelvis.quaternion).invert()
    const direction=o.reduce?0:clamp(p.vx*.029+(o.replay?0:o.aim*.13),-.23,.23)
    torso.rotation.set(o.reduce?0:clamp(-p.vy*.008,-.075,.09),direction,v.torsoTilt)
    head.rotation.set(v.headPitch,v.headYaw*.53,v.headTilt)
    kit.rotation.set(v.harnessSwing*.39,0,v.harnessSwing-.025)
    locks[0].rotation.set(v.hairLag*.45,0,v.hairLag)
    locks[1].rotation.set(-v.hairLag*.32,0,v.hairLag*.76)
    lids.visible=v.blink>.13
    lids.scale.y=Math.max(.04,v.blink)
    for(const {shoulder,elbow,wrist,side} of arms){
      const a=side<0?v.shoulderL:v.shoulderR,b=side<0?v.elbowL:v.elbowR
      shoulder.rotation.set(o.reduce?0:-.11-.20*Math.abs(a),0,a)
      elbow.rotation.set(o.reduce?-0.16:-.16-.39*Math.abs(b),0,b)
      wrist.rotation.z=-b*.28
    }
    const stagger=o.reduce?0:clamp(o.charge,0,1)*Math.sign(v.headYaw||1)*.064
    const toeCurl=o.reduce?0:clamp(-p.vy*.010,-.16,.16)
    const lift=p.grounded?Math.max(0,Math.min(v.footLY,v.footRY)+.45):0
    plant(legs[0],v.footLX,v.footLY-lift,v.footLRot,v.kneeBend,p.grounded,toeCurl,-stagger)
    plant(legs[1],v.footRX,v.footRY-lift,v.footRRot,v.kneeBend,p.grounded,toeCurl,stagger)
    sensor.color.setHex(o.charge>1?0xffdc87:o.charge>.42?0xe3fff2:0x7cbbb4)
    for(let i=0;i<mounts.length;i++){
      const id=o.relics[i],mount=mounts[i]
      mount.visible=!!id
      if(id)mount.material=fittings[(id.charCodeAt(0)+id.length)%fittings.length]
    }
  }
  return {root,pelvis,torso,head,legs,arms,kit,locks,lids,extraMaterials:fittings,paint}
}
