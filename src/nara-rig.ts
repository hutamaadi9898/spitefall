import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createNaraMotion} from './nara-motion'
import {createNaraIllustration,NARA_PRESENTATION_SCALE} from './nara-illustration'

type Piece={geometry:T.BufferGeometry;x:number;y:number;z:number;tint:number;roll:number}
type Point=[number,number]
type Player = {x:number;y:number;vx:number;vy:number;rot:number;grounded:boolean;safe:boolean;impact:number;surface:string}
type Options = {charge:number;aim:number;reduce:boolean;relics:(string|null)[];replay?:boolean;clock?:number;supportEdge?:number}

const palette={
  ink:0x252036,hair:0x322e42,hairLight:0x50425a,hairRim:0x91aabf,
  face:0xd6966a,faceLight:0xf7bd8b,ear:0xbe745f,lip:0x8a4654,
  teal:0x59bda8,glass:0xcef3dc,ivory:0xfff1d7,barrette:0xffbb72,
  lagoon:0x226579,lapis:0x2f527b,mantle:0x36768d,mist:0x68a4ac,seam:0xe3be81,hullShadow:0x2f4365,
  cream:0xf2e5c8,pearl:0xfff2d5,linenShade:0xc9cad5,
  scarf:0xec7044,scarfLight:0xffad67,scarfShade:0xb44750,
  navy:0x323c59,denim:0x51658a,darkNavy:0x282d49,
  leather:0x9e7355,flap:0xe4b988,rubber:0x343749,steel:0x71929c,silver:0xf3ebd0,strap:0x4d465c,
  bronze:0xb78553,brass:0xe2b273,foam:0xaed9cc,amber:0xc38845,amberShade:0x774633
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
function softCut(x:number,y:number,z:number,d:number,tint:number,points:Point[],hard:number[]=[]){
  const shape=new T.Shape(),count=points.length
  for(let n=0;n<count;n++){
    const a=points[(n+count-1)%count],b=points[n],c=points[(n+1)%count]
    const round=hard.includes(n)?0:.22
    const sx=b[0]+(a[0]-b[0])*round,sy=b[1]+(a[1]-b[1])*round
    if(n===0)shape.moveTo(sx,sy)
    else shape.lineTo(sx,sy)
    if(round)shape.quadraticCurveTo(b[0],b[1],b[0]+(c[0]-b[0])*round,b[1]+(c[1]-b[1])*round)
  }
  shape.closePath()
  return piece(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:3}).translate(0,0,-d/2),x,y,z,tint)
}
function blouse(){
  const section=[[-.126,0],[-.126,.047],[-.112,.058],[-.094,.063],[-.069,.074],[-.041,.081],
    [-.017,.079],[.009,.068],[.026,.047],[.034,.020],[.035,0]]
  return new T.LatheGeometry(section.map(([y,r])=>new T.Vector2(r,y)),14).scale(1,1,.91)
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
      const shadow=color.clone().offsetHSL(cool?.051:-.039,.045,-Math.min(.118,hue.l*.55))
      const dusk=color.clone().offsetHSL(cool?.019:-.013,.016,-Math.min(.051,hue.l*.27))
      const light=color.clone().offsetHSL(cool?-.023:.024,metal?-.095:-.024,metal?.139:.097)
      const normals=g.getAttribute('normal')
      for(let i=0;i<count;i+=3){
        const j=i+1,k=i+2
        const nx=(normals.getX(i)+normals.getX(j)+normals.getX(k))/3
        const ny=(normals.getY(i)+normals.getY(j)+normals.getY(k))/3
        const nz=(normals.getZ(i)+normals.getZ(j)+normals.getZ(k))/3
        const facing=-nx*.49+ny*.61+nz*.62
        const painted=facing<.07?shadow:facing<.43?dusk:facing>.89?light:color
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
  const illustration=createNaraIllustration(scene)
  const root=joint(scene,'Nara')
  root.scale.setScalar(NARA_PRESENTATION_SCALE)
  const pelvis=joint(root,'Pelvis')
  const torso=joint(pelvis,'Torso',0,.036,0)
  const head=joint(torso,'Neck',0,.327,.001)
  head.scale.x=1.09
  const kit=joint(pelvis,'Tool pouch',-.18,.07,.077)
  const scarfRoot=joint(torso,'Scarf shoulder',-.103,.334,.055)
  const scarfMid=joint(scarfRoot,'Scarf mid',-.121,-.002,.008)
  const scarfTip=joint(scarfMid,'Scarf fringe',-.119,.008,.005)
  const fabric=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const flat=new T.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false})
  const hardware=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  fabric.userData.cel='cloth'
  hardware.userData.cel='metal'
  const sensor=new T.MeshBasicMaterial({color:0xb8ffe8,fog:false})
  form(pelvis,fabric,[
    plate(0,.032,0,.36,.167,.278,.039,c.navy),
    plate(0,.072,.132,.364,.054,.069,.014,c.strap),
    cut(0,0,.188,.013,c.scarf,[[.038,.064],[.075,.086],[.155,.064],[.147,-.043],[.117,-.022],[.091,-.035],[.072,.001]]),
    plate(.122,.103,.153,.084,.057,.05,.014,c.leather),
    plate(0,.07,.199,.091,.049,.037,.010,c.brass),
    block(0,.071,.219,.051,.026,.018,c.strap),
    block(-.134,.071,.173,.024,.049,.024,c.flap),
    block(.127,.067,.175,.026,.049,.022,c.flap)
  ],true)
  form(kit,fabric,[
    plate(-.003,-.056,0,.114,.172,.184,.023,c.leather,-.10),
    plate(-.017,-.013,.099,.098,.078,.032,.016,c.flap,-.10),
    round(-.015,-.034,.12,.024,.023,.01,c.strap),
    block(-.036,-.110,.100,.031,.012,.021,c.flap)
  ],true)
  form(scarfRoot,fabric,[
    cut(0,0,0,.045,c.scarf,[[-.145,.036],[-.083,.060],[-.027,.045],[.010,.019],[.012,-.025],
      [-.024,-.039],[-.074,-.021],[-.133,-.037]]),
    cut(0,0,.027,.014,c.scarfLight,[[-.140,.036],[-.082,.060],[-.034,.044],[.007,.017],[-.018,.016],
      [-.081,.039],[-.143,.014]]),
    cut(0,0,.025,.013,c.scarfShade,[[-.134,-.036],[-.075,-.021],[-.026,-.037],[.007,-.019],
      [-.018,-.012],[-.059,-.005],[-.107,-.010]])
  ])
  form(scarfMid,fabric,[
    cut(0,0,0,.027,c.scarf,[[-.136,.045],[-.100,.030],[-.064,.031],[-.022,.049],[.020,.036],
      [.019,-.030],[-.028,-.044],[-.076,-.035],[-.112,-.015],[-.140,-.027]]),
    cut(0,0,.020,.013,c.scarfLight,[[-.134,.044],[-.101,.033],[-.065,.034],[-.025,.050],[.017,.038],
      [-.022,.030],[-.069,.004],[-.103,.011],[-.137,.025]]),
    cut(0,0,.020,.011,c.scarfShade,[[-.131,-.028],[-.100,-.015],[-.075,-.035],[-.029,-.045],[.004,-.034],
      [-.028,-.026],[-.067,-.014],[-.106,-.005]])
  ])
  form(scarfTip,fabric,[
    cut(0,0,0,.023,c.scarf,[[-.117,.032],[-.106,.013],[-.121,-.017],[-.105,-.024],[-.104,-.041],
      [-.077,-.031],[-.045,-.026],[-.011,-.036],[.019,-.033],[.017,.038],[-.015,.042],[-.059,.032]]),
    cut(0,0,.018,.010,c.scarfLight,[[-.116,.034],[-.073,.032],[-.022,.043],[.017,.037],[.003,.023],
      [-.023,.024],[-.070,.016],[-.105,.019]]),
    cut(0,0,.018,.012,c.seam,[[-.104,.031],[-.09,.034],[-.09,-.028],[-.107,-.039],[-.111,-.023],
      [-.103,-.012],[-.108,.008]])
  ])
  form(torso,fabric,[
    cut(0,0,.003,.262,c.lapis,[[-.160,.044],[-.173,.145],[-.208,.271],[-.151,.312],[-.083,.329],
      [.100,.329],[.178,.304],[.203,.266],[.181,.148],[.169,.038],[.120,.015],[.040,.045],[-.051,.029],[-.116,.019]]),
    cut(0,0,.143,.022,c.lagoon,[[-.172,.274],[-.075,.313],[.050,.304],[.063,.253],[-.011,.137],
      [-.059,.083],[-.140,.026],[-.150,.135]]),
    cut(0,0,.149,.025,c.mantle,[[-.144,.278],[-.071,.310],[.019,.311],[.067,.281],[.099,.230],
      [.083,.209],[.012,.233],[-.064,.178],[-.149,.169],[-.180,.226]]),
    cut(0,0,.165,.013,c.mist,[[-.154,.267],[-.079,.309],[-.002,.307],[.029,.284],[-.061,.286],
      [-.110,.242],[-.160,.217],[-.169,.236]]),
    cut(0,0,.150,.026,c.hullShadow,[[.106,.170],[.173,.215],[.161,.112],[.147,.054],[.117,.025],[.052,.060]]),
    cut(0,0,.168,.016,c.seam,[[-.170,.232],[-.158,.199],[-.131,.178],[-.064,.186],[.005,.241],
      [.033,.236],[.013,.219],[-.056,.168],[-.130,.155],[-.171,.179],[-.182,.213]]),
    cut(0,0,.177,.009,c.cream,[[-.118,.051],[-.091,.094],[-.058,.130],[-.033,.126],[-.063,.092],[-.098,.041]]),
    cut(0,0,.164,.019,c.lagoon,[[.062,.038],[.113,.065],[.154,.093],[.149,.058],[.121,.023],[.068,.016]]),
    plate(0,.322,.012,.226,.103,.219,.031,c.hullShadow),
    cut(0,0,.155,.059,c.scarf,[[-.118,.351],[-.079,.385],[-.008,.371],[.075,.380],[.112,.357],
      [.093,.313],[.027,.298],[-.045,.315],[-.104,.316]]),
    cut(0,0,.191,.018,c.scarfLight,[[-.108,.346],[-.065,.373],[-.001,.358],[.079,.368],[.098,.348],
      [.044,.342],[-.009,.346],[-.054,.331],[-.087,.324]]),
    cut(0,0,.197,.012,c.scarfShade,[[.023,.347],[.062,.346],[.095,.360],[.086,.331],[.055,.316],[.012,.315]]),
    cut(0,0,.192,.031,c.scarf,[[.106,.346],[.104,.312],[.137,.287],[.126,.251],[.147,.262],
      [.171,.258],[.170,.290],[.136,.322]]),
    plate(.056,.321,.215,.054,.031,.025,.010,c.brass,-.13),
    round(-.085,.313,.220,.061,.060,.025,c.brass),
    round(-.084,.316,.237,.039,.040,.010,c.lagoon),
    round(-.09,.323,.245,.018,.013,.009,c.foam),
    block(.059,.323,.232,.029,.014,.010,c.bronze,-.13),
    plate(.065,.249,.197,.057,.022,.024,.009,c.brass,.28),
    plate(.092,.198,.188,.056,.020,.024,.009,c.brass,.28),
    plate(.109,.155,.182,.051,.020,.024,.007,c.brass,.28),
    plate(-.089,.090,.185,.069,.047,.024,.013,c.lagoon,.22),
    plate(-.122,.114,.189,.028,.031,.021,.009,c.brass,.22),
    plate(0,.204,-.156,.241,.199,.098,.029,c.strap),
    plate(0,.192,-.219,.175,.147,.037,.020,c.navy),
    block(-.145,.25,.182,.027,.093,.022,c.strap,-.24),
    block(.149,.252,.181,.025,.087,.022,c.strap,.22),
    plate(-.131,.27,.196,.029,.038,.022,.007,c.brass,-.24)
  ],true)
  const beacon=new T.Mesh(new T.BoxGeometry(.057,.021,.012),sensor)
  beacon.position.set(.078,.056,.184)
  torso.add(beacon)
  form(head,fabric,[
    cuff(0,.028,-.019,.101,.114,.097,.95,c.face),
    piece(new T.SphereGeometry(.5,16,10).scale(.369,.300,.309),0,.204,-.019,c.hair,-.04),
    softCut(0,0,.020,.188,c.hair,[[-.174,.252],[-.187,.159],[-.158,.068],[-.106,.022],[-.076,.025],
      [-.115,.099],[.097,.096],[.084,.033],[.14,.032],[.18,.078],[.183,.191],[.171,.253]]),
    round(-.134,.149,.077,.062,.081,.055,c.ear),round(.132,.147,.076,.048,.072,.056,c.ear),
    round(0,.153,.044,.283,.242,.238,c.faceLight)
  ],true)
  form(head,flat,[
    cut(0,0,.173,.012,c.face,[[-.125,.217],[-.085,.248],[.045,.247],[.114,.205],[.137,.16],
      [.108,.111],[.057,.055],[.012,.042],[-.049,.051],[-.109,.090],[-.137,.147]]),
    cut(0,0,.182,.012,c.faceLight,[[-.095,.213],[-.044,.237],[.060,.229],[.119,.181],[.131,.141],
      [.094,.092],[.027,.067],[-.051,.077],[-.105,.104],[-.132,.147]]),
    cut(0,0,.193,.009,0xca8667,[[-.126,.205],[-.072,.222],[-.014,.231],[.066,.224],[.121,.198],[.129,.168],
      [.099,.171],[.066,.191],[.005,.194],[-.057,.181],[-.103,.169],[-.129,.167]]),
    cut(0,0,.193,.008,0xe6a479,[[.121,.136],[.104,.101],[.052,.069],[.027,.063],[.045,.081],[.085,.119]]),
    round(-.102,.119,.195,.046,.021,.009,0xe38a72,-.31),
    round(.107,.108,.196,.037,.017,.008,0xe18c71,.21),
    softCut(0,0,.187,.054,c.hair,[[-.182,.249],[-.141,.294],[-.074,.320],[.041,.321],[.151,.276],
      [.181,.214],[.173,.110],[.141,.065],[.113,.057],[.127,.131],[.127,.193],[.105,.203],[.064,.156],
      [.071,.217],[.039,.224],[.002,.175],[.008,.243],[-.076,.190],[-.102,.185],[-.119,.146],
      [-.126,.089],[-.105,.048],[-.159,.066],[-.182,.118],[-.190,.203]],[10,13,16,19,22]),
    softCut(0,0,.220,.013,c.hairLight,[[-.165,.247],[-.122,.280],[-.066,.302],[.01,.309],[.064,.296],
      [-.013,.286],[-.064,.267],[-.118,.222],[-.158,.149]]),
    cut(0,0,.226,.010,0x636281,[[-.133,.249],[-.084,.285],[-.009,.300],[.042,.292],[-.018,.281],[-.068,.258],[-.11,.209]]),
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
    round(-.064,.165,.239,.046,.051,.009,c.amberShade,-.14),
    round(.063,.163,.240,.043,.044,.009,c.amberShade,.11),
    round(-.061,.158,.241,.035,.031,.009,c.amber),
    round(.063,.156,.241,.035,.029,.009,c.amber),
    round(-.061,.170,.243,.016,.030,.008,c.ink),
    round(.063,.166,.244,.017,.028,.008,c.ink),
    round(-.073,.179,.247,.020,.013,.008,c.ivory),
    round(.053,.176,.247,.018,.013,.008,c.ivory),
    round(-.054,.151,.245,.010,.008,.008,c.seam),
    round(.073,.150,.245,.010,.008,.008,c.seam),
    cut(-.067,.208,.225,.009,c.hair,[[-.043,.008],[-.017,.021],[.008,.021],[.039,.004],
      [.026,.002],[.008,.008],[-.021,.009],[-.042,.002]]),
    cut(.072,.207,.225,.008,c.hair,[[-.035,.003],[-.012,.018],[.01,.022],[.033,.014],
      [.025,.008],[.012,.011],[-.008,.008],[-.032,0]]),
    cut(.021,.129,.224,.010,c.ear,[[-.005,.021],[.003,.019],[.013,-.006],[.001,-.013],[-.014,-.007]]),
    cut(.014,.092,.228,.010,c.lip,[[-.035,.014],[-.011,.001],[.012,-.005],[.029,.001],
      [.038,.008],[.035,-.001],[.021,-.011],[-.003,-.008],[-.029,.006]]),
    plate(-.003,.278,.151,.306,.042,.046,.016,c.strap,-.08),
    ...[-1,1].flatMap(side=>[
      round(side*.075,.295-side*.012,.186,.127,.092,.046,c.brass,-.17),
      round(side*.075,.298-side*.012,.217,.107,.071,.02,c.ink,-.17),
      round(side*.075,.301-side*.012,.232,.099,.061,.010,0x67a9a4,-.17),
      block(side*.075-.015,.315-side*.012,.238,.052,.009,.009,c.glass,-.17)
    ])
  ])
  const locks=[-1,1].map(side=>{
    const lock=joint(head,side===-1?'Hair.L':'Hair.R',side*.135,.183,.107)
    form(lock,flat,[
      softCut(0,0,.069,.044,c.hair,[[side*-.012,.021],[side*.036,.037],[side*.056,-.045],[side*.039,-.102],
        [side*.014,-.134],[side*-.010,-.124],[side*.006,-.061]],[4]),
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
      piece(blouse(),0,0,0,c.cream),
      softCut(0,-.067,.066,.021,c.linenShade,[[side*.017,.035],[side*.052,.025],[side*.061,-.004],[side*.044,-.041],
        [side*.011,-.046],[side*.022,-.021],[side*.030,.006]]),
      softCut(0,-.078,.076,.011,c.pearl,[[side*-.043,.021],[side*-.011,.027],[side*.013,.017],[side*.002,-.002],
        [side*-.026,-.016],[side*-.041,-.010]]),
      softCut(0,-.019,.067,.030,c.lagoon,[[side*-.056,.043],[side*.023,.057],[side*.063,.031],[side*.063,.012],
        [side*.015,.000],[side*-.033,-.035],[side*-.053,-.015]]),
      cut(0,-.041,.085,.012,c.seam,[[side*-.056,.023],[side*-.034,.009],[side*.005,.025],[side*.056,.041],
        [side*.060,.029],[side*.013,.012],[side*-.035,-.008],[side*-.056,.009]]),
      plate(0,-.117,.012,.116,.046,.112,.017,c.lapis),
      block(side*.013,-.119,.077,.070,.013,.019,c.brass,side*.07)
    ],true)
    form(elbow,fabric,[
      cuff(0,-.062,.003,.095,.066,.121,.96,c.face),
      plate(0,-.02,.016,.106,.041,.106,.013,c.cream),
      plate(0,-.101,.009,.086,.046,.090,.014,c.strap)
    ],true)
    form(wrist,fabric,[
      plate(0,-.026,.006,.087,.081,.076,.018,c.hullShadow),
      plate(0,-.03,.05,.073,.060,.023,.014,c.leather),
      cut(0,-.056,.053,.014,c.strap,[[-.041,.015],[.041,.015],[.029,-.015],[-.032,-.015]]),
      block(0,-.006,.062,.060,.011,.015,c.brass),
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
      cuff(0,-.102,.004,.143,.136,.046,1.08,c.lagoon)
    ],true)
    const brace=form(knee,hardware,[
      plate(0,-.12,.010,.146,.057,.155,.014,c.lagoon),
      piece(new T.TubeGeometry(new Coil(),23,.012,5,false),0,-.164,.080,c.silver),
      plate(-side*.052,-.172,.018,.031,.105,.106,.01,c.brass,-side*.086),
      plate(side*.052,-.172,.018,.031,.105,.106,.01,c.lagoon,side*.086),
      plate(side*.065,-.17,.077,.027,.067,.024,.008,c.bronze),
      block(.028,-.12,.099,.027,.016,.016,c.brass),block(-.028,-.12,.099,.027,.016,.016,c.brass),
      block(-side*.056,-.173,.088,.019,.047,.022,c.foam,side*.09)
    ],true)
    form(ankle,hardware,[
      plate(0,-.042,-.027,.214,.093,.258,.024,c.rubber),
      plate(0,-.011,.005,.173,.085,.153,.023,c.lagoon),
      plate(0,-.070,-.003,.225,.043,.291,.010,c.rubber),
      block(-.075,-.068,.118,.023,.027,.022,c.steel),
      block(.075,-.068,.118,.023,.027,.022,c.steel)
    ],true)
    form(toe,hardware,[
      plate(0,-.042,.062,.221,.082,.186,.024,c.rubber),
      plate(0,-.028,.092,.192,.062,.070,.018,c.lagoon),
      cut(0,-.027,.136,.022,c.brass,[[-.082,.023],[-.049,.035],[.051,.025],[.080,.007],
        [.066,-.018],[-.055,-.022],[-.082,-.012]]),
      cut(0,-.013,.149,.010,c.silver,[[-.054,.014],[.026,.017],[.048,.009],[.024,.001],[-.040,.004]]),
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
  const socketBadges=mounts.map((m,index)=>{
    const badge=new T.Mesh(m.geometry,m.material)
    badge.name='Illustrated Nara socket '+index
    badge.scale.setScalar((index===0?.45:.58)*NARA_PRESENTATION_SCALE)
    badge.visible=false
    scene.add(badge)
    return badge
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
    const v=motion.step(p,o,dt) as ReturnType<typeof motion.step>&{
      scarfRoot?:number;scarfMid?:number;scarfTip?:number;scarfYaw?:number
    }
    const wind=o.reduce?0:clamp(-p.vy*.020+v.hairLag*.76,-.42,.45)
    scarfRoot.rotation.set(0,o.reduce?.04:clamp(.04+(v.scarfYaw??v.harnessSwing*.5),-.55,.53),
      .32+(o.reduce?0:clamp(v.scarfRoot??wind,-.54,.63)))
    scarfMid.rotation.z=.19+(o.reduce?0:clamp(v.scarfMid??wind*.72,-.68,.71))
    scarfTip.rotation.z=.13+(o.reduce?0:clamp(v.scarfTip??wind*.47,-.66,.72))
    const soleRise=.45*NARA_PRESENTATION_SCALE
    root.position.set(p.x-(p.grounded?Math.sin(p.rot)*soleRise:0),
      p.y+(p.grounded?Math.cos(p.rot)*soleRise:.45),0)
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
    const illustrated=illustration.render(p,o,dt,v)
    pelvis.visible=!illustrated
    for(let i=0;i<socketBadges.length;i++){
      const badge=socketBadges[i],mount=mounts[i]
      badge.visible=illustrated&&mount.visible&&illustration.state.phase!=='sprawl'&&illustration.state.phase!=='recoil'
      if(!badge.visible)continue
      mount.getWorldPosition(badge.position)
      const side=illustration.state.face
      badge.position.x=p.x+(badge.position.x-p.x+(i===0?-.093*NARA_PRESENTATION_SCALE:0))*side
      badge.position.z=.123
      badge.quaternion.copy(root.quaternion)
      badge.material=mount.material
    }
  }
  return {root,pelvis,torso,head,legs,arms,kit,locks,lids,scarf:[scarfRoot,scarfMid,scarfTip] as const,illustration,socketBadges,extraMaterials:fittings,paint}
}
