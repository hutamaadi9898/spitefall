import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createNaraMotion} from './nara-motion'

type Piece={geometry:T.BufferGeometry;x:number;y:number;z:number;tint:number;roll:number}
type Point=[number,number]
type Player = {x:number;y:number;vx:number;vy:number;rot:number;grounded:boolean;safe:boolean;impact:number;surface:string}
type Options = {charge:number;aim:number;reduce:boolean;relics:(string|null)[];replay?:boolean;clock?:number}

const palette={
  ink:0x252134,hair:0x2d2b3b,hairLight:0x514353,hairRim:0x92a1ad,
  face:0xd99162,faceLight:0xf7b783,ear:0xba6651,lip:0x7a3840,
  teal:0x3ba8ae,glass:0x9ad0cb,ivory:0xffeed9,barrette:0xffb65b,
  orange:0xc65a2d,tangerine:0xf18c4c,seam:0xffc790,hullShadow:0x873643,
  navy:0x39465d,denim:0x56667d,darkNavy:0x2e293e,
  leather:0xae794b,flap:0xe4b67f,rubber:0x353644,steel:0x8997a6,silver:0xf3e7d2,strap:0x513746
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
    if(material.userData.cel){
      const hue=color.getHSL({h:0,s:0,l:0})
      const cool=hue.h>.46&&hue.h<.82
      const metal=material.userData.cel==='metal'
      const shadow=color.clone().offsetHSL(cool?.035:-.025,.03,-.093)
      const light=color.clone().offsetHSL(cool?-.026:.018,metal?-.115:-.025,metal?.125:.085)
      const normals=g.getAttribute('normal')
      for(let i=0;i<count;i+=3){
        const j=i+1,k=i+2
        const nx=(normals.getX(i)+normals.getX(j)+normals.getX(k))/3
        const ny=(normals.getY(i)+normals.getY(j)+normals.getY(k))/3
        const nz=(normals.getZ(i)+normals.getZ(j)+normals.getZ(k))/3
        const facing=-nx*.49+ny*.61+nz*.62
        const painted=facing<.30?shadow:facing>.80?light:color
        for(let m=i;m<=k;m++)painted.toArray(rgb,m*3)
      }
    }else for(let i=0;i<count;i++)color.toArray(rgb,i*3)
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
  const fabric=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const flat=new T.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false})
  const hardware=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  fabric.userData.cel='cloth'
  hardware.userData.cel='metal'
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
    cut(0,0,.174,.015,0xa9473b,[[-.172,.283],[-.153,.251],[-.112,.239],[-.092,.246],[-.14,.278],[-.165,.301]]),
    cut(0,0,.169,.019,0xfcb263,[[.028,.287],[.126,.286],[.156,.266],[.12,.257],[.051,.259]]),
    cut(0,0,.166,.013,0x973d44,[[.08,.112],[.151,.157],[.139,.1],[.102,.076],[.043,.068]]),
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
    cut(0,0,.182,.012,c.faceLight,[[-.095,.213],[-.044,.237],[.060,.229],[.119,.181],[.131,.141],
      [.094,.092],[.027,.067],[-.051,.077],[-.105,.104],[-.132,.147]]),
    cut(0,0,.193,.009,0xc7775a,[[-.126,.205],[-.072,.222],[-.014,.231],[.066,.224],[.121,.198],[.129,.168],
      [.099,.171],[.066,.191],[.005,.194],[-.057,.181],[-.103,.169],[-.129,.167]]),
    cut(0,0,.193,.008,0xe3916e,[[.121,.136],[.104,.101],[.052,.069],[.027,.063],[.045,.081],[.085,.119]]),
    round(-.102,.119,.195,.046,.021,.009,0xe38a72,-.31),
    round(.107,.108,.196,.037,.017,.008,0xe18c71,.21),
    cut(0,0,.187,.054,c.hair,[[-.182,.249],[-.141,.294],[-.074,.320],[.041,.321],[.151,.276],
      [.181,.214],[.173,.110],[.141,.065],[.113,.057],[.127,.131],[.127,.193],[.105,.203],[.064,.156],
      [.071,.217],[.039,.224],[.002,.175],[.008,.243],[-.076,.190],[-.102,.185],[-.119,.146],
      [-.126,.089],[-.105,.048],[-.159,.066],[-.182,.118],[-.190,.203]]),
    cut(0,0,.220,.013,c.hairLight,[[-.165,.247],[-.122,.280],[-.066,.302],[.01,.309],[.064,.296],
      [-.013,.286],[-.064,.267],[-.118,.222],[-.158,.149]]),
    cut(0,0,.226,.010,0x675267,[[-.133,.249],[-.084,.285],[-.009,.300],[.042,.292],[-.018,.281],[-.068,.258],[-.11,.209]]),
    cut(0,0,.226,.011,c.hairRim,[[.104,.274],[.153,.242],[.173,.206],[.176,.163],[.16,.114],
      [.155,.119],[.164,.168],[.16,.211],[.135,.246]]),
    plate(-.119,.235,.232,.088,.024,.014,.005,c.barrette,-.36),
    block(-.122,.236,.240,.047,.009,.01,c.strap,-.36),
    cut(-.068,.168,.218,.010,c.ink,[[-.057,.023],[-.04,.031],[-.008,.038],[.025,.023],[.049,.003],
      [.040,-.025],[.015,-.032],[-.027,-.025],[-.05,-.01],[-.061,.01]]),
    cut(.068,.164,.220,.010,c.ink,[[-.048,.011],[-.024,.031],[.012,.037],[.039,.029],[.055,.025],
      [.051,.006],[.034,-.026],[.001,-.032],[-.031,-.025],[-.046,-.01]]),
    cut(-.067,.164,.229,.009,c.ivory,[[-.048,.011],[-.022,.024],[.002,.024],[.033,.012],[.041,-.003],
      [.027,-.021],[.002,-.024],[-.029,-.017],[-.045,-.001]]),
    cut(.067,.160,.229,.008,c.ivory,[[-.040,.007],[-.016,.022],[.009,.026],[.033,.021],[.043,.008],
      [.029,-.013],[.009,-.024],[-.019,-.020],[-.036,-.009]]),
    round(-.064,.165,.239,.046,.051,.009,0x28576c,-.14),
    round(.063,.163,.240,.043,.044,.009,0x28576c,.11),
    round(-.061,.158,.241,.035,.031,.009,c.teal),
    round(.063,.156,.241,.035,.029,.009,c.teal),
    round(-.061,.170,.243,.016,.030,.008,c.ink),
    round(.063,.166,.244,.017,.028,.008,c.ink),
    round(-.073,.179,.247,.018,.012,.008,c.ivory),
    round(.053,.176,.247,.016,.011,.008,c.ivory),
    cut(-.067,.208,.225,.009,c.hair,[[-.043,.008],[-.017,.021],[.008,.021],[.039,.004],
      [.026,.002],[.008,.008],[-.021,.009],[-.042,.002]]),
    cut(.072,.207,.225,.008,c.hair,[[-.035,.003],[-.012,.018],[.01,.022],[.033,.014],
      [.025,.008],[.012,.011],[-.008,.008],[-.032,0]]),
    cut(.021,.129,.224,.010,c.ear,[[-.005,.021],[.003,.019],[.013,-.006],[.001,-.013],[-.014,-.007]]),
    cut(.014,.092,.228,.010,c.lip,[[-.035,.014],[-.011,.001],[.012,-.005],[.029,.001],
      [.038,.008],[.035,-.001],[.021,-.011],[-.003,-.008],[-.029,.006]]),
    plate(-.003,.278,.151,.306,.042,.046,.016,c.strap,-.08),
    ...[-1,1].flatMap(side=>[
      round(side*.075,.295-side*.012,.186,.127,.092,.046,0xb38461,-.17),
      round(side*.075,.298-side*.012,.217,.107,.071,.02,c.ink,-.17),
      round(side*.075,.301-side*.012,.232,.099,.061,.010,0x4c9595,-.17),
      block(side*.075-.015,.315-side*.012,.238,.052,.009,.009,c.glass,-.17)
    ])
  ])
  const locks=[-1,1].map(side=>{
    const lock=joint(head,side===-1?'Hair.L':'Hair.R',side*.135,.183,.107)
    form(lock,flat,[
      cut(0,0,.069,.044,c.hair,[[side*-.012,.021],[side*.036,.037],[side*.056,-.045],[side*.039,-.102],
        [side*.014,-.134],[side*-.010,-.124],[side*.006,-.061]]),
      cut(0,0,.095,.008,c.hairLight,[[side*.025,.012],[side*.036,-.024],[side*.027,-.082],[side*.015,-.095]]),
      cut(0,0,.100,.008,0x787f90,[[side*.035,-.016],[side*.046,-.038],[side*.032,-.091],[side*.024,-.1]])
    ])
    return lock
  })
  const lids=joint(head,'Eyelids',0,.182,.001)
  form(lids,flat,[
    cut(-.069,0,.253,.009,c.face,[[-.045,.015],[.041,.014],[.043,-.029],[.019,-.045],[-.033,-.043],[-.048,-.021]]),
    cut(.067,-.005,.254,.009,c.face,[[-.040,.015],[.043,.005],[.039,-.031],[.018,-.044],[-.028,-.041],[-.046,-.017]]),
    block(-.067,-.042,.259,.066,.005,.006,c.ink,-.10),
    block(.067,-.043,.259,.058,.005,.006,c.ink,.14)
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

      cut(0,-.090,.074,.018,0xa03b39,[[side*.014,.039],[side*.059,.018],[side*.048,-.021],[side*.030,-.015]]),
      plate(-side*.018,-.058,.069,.075,.084,.023,.018,c.tangerine,side*.14),
      block(-side*.031,-.028,.077,.028,.014,.013,c.seam,side*.2),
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
      cut(0,-.103,.085,.018,c.denim,[[side*-.042,.050],[side*.064,.073],[side*.079,.02],[side*.027,-.052],[side*-.039,-.065]]),
      cut(0,-.153,.095,.013,c.darkNavy,[[side*-.051,.014],[side*.049,.034],[side*.025,.006],[side*-.021,-.008]]),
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
      cut(0,-.015,.132,.018,0xa9bcc7,[[-.067,.013],[.024,.014],[.066,-.005],[.038,-.012],[-.059,-.002]]),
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
