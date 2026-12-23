import {aislePosition,parallelBayPitch,routeForHandoff,sampleBenchWork,shuttleYaw,transportProgress} from './line-motion.js';
import * as T from 'three';
import {isPrepHandoff,makePrepRoute,prepCarrier,prepDock,prepDockSolids,prepSteps,
  prepSupportOffset,prepWingSolids,samplePrepRoute,samplePrepWork} from './prep-motion.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import geometry from '../data/reference-geometry.json';
import {Cell,gripFraction,jointOrder,parts} from './cell.js';
import {createFrameReplay} from './frame-replay.js';
import {accessMotion,carryBetween,gateLine,gloveTarget,handlingFrame,operatingLean,operatorCarryStance,operatorReach,operatorStance,releaseAt,shoulderDimensions,walkingEnvelope} from './cell-motion.js';
import {SVGObject} from 'three/addons/renderers/SVGRenderer.js';
import {makeRenderer} from './renderer.js';
import asset from '../data/asset-manifest.json';
import {operatorAccess,supplyPositions} from './supply-layout.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=t=>T.MathUtils.smoothstep(t,0,1);
const mat=(color,metalness=.15,roughness=.58)=>new T.MeshStandardMaterial({color,metalness,roughness});
const steel=mat(0x9ba9ad,.55), dark=mat(0x222b33), black=mat(0x14191e), carbon=mat(0x273038,.36);
const orange=mat(0xe27b2d), yellow=mat(0xf4bd3b), blue=mat(0x346983), rubber=mat(0x111416);
const white=mat(0xd7ded9), green=mat(0x9deb62), red=mat(0xff5544), table=mat(0x65757b,.32), glass=mat(0x48565d);

function solid(parent,geo,material,x,y,z,shadow=true) {
  const mesh=new T.Mesh(geo,material);
  mesh.position.set(x,y,z);
  mesh.castShadow=shadow;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
const box=(p,x,y,z,w,h,d,m,s)=>solid(p,new T.BoxGeometry(w,h,d),m,x,y,z,s);
const cyl=(p,x,y,z,r,h,m,n=24)=>solid(p,new T.CylinderGeometry(r,r,h,n),m,x,y,z);
function line(p,a,b,radius,m,sides=12) {
  const mesh=cyl(p,0,0,0,radius,1,m,sides);
  setLine(mesh,a,b);
  return mesh;
}
function setLine(mesh,a,b) {
  const vec=b.clone().sub(a);
  mesh.position.copy(a).addScaledVector(vec,.5);
  mesh.scale.y=Math.max(.0001,vec.length());
  mesh.quaternion.setFromUnitVectors(V(0,1,0),vec.normalize());
}

export function createView(host,onAssetStatus=()=>{}) {
  const scene=new T.Scene();
  scene.background=new T.Color(0xeeeae2);
  const {renderer,webgl}=makeRenderer(host,scene,1.25);
  Object.assign(renderer.domElement.style,{width:'100%',height:'100%',display:'block',touchAction:'none'});
  if (webgl) {
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.toneMappingExposure=1.23;
  }
  const camera=new T.OrthographicCamera(-4,4,3,-3,.1,70);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=webgl;
  controls.minZoom=.65;
  controls.maxZoom=5;
  controls.maxPolarAngle=Math.PI/2.3;
  scene.add(new T.HemisphereLight(0xe4eeff,0x5f5953,2.2));
  const sun=new T.DirectionalLight(0xfff1df,2.5);
  sun.position.set(-3,7,4);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.5,far:24});
  sun.shadow.bias=-.00035;
  scene.add(sun);

  const ground=box(scene,0,-.05,0,25,.1,25,mat(0xdbd6cb),false);
  const grid=new T.GridHelper(24,48,0x535a5c,0x505658);grid.position.y=.001;scene.add(grid);
  if (!webgl) {
    // Vector rendering sorts whole polygons, so floor layers draw before equipment.
    ground.renderOrder=-4;
    grid.renderOrder=-3;
    grid.material.color.setHex(0x666b6b);
    grid.material.vertexColors=false;
  }
  const station=new T.Group();
  const layout=new T.Group();
  const lineLayout=new T.Group();
  const lineMarkers=[];
  const sceneStations=document.getElementById('scene-stations');
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let cameraMove;
  let stationSelection=()=>{};
  let lineTime=0;
  let transit=[];
  let transferAisle=3.25;
  let lastLinePose=-1;

  const stageButtons=['Lower-frame prep','Frame assembly','Avionics','Bench test','Final inspection'].map((name,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.textContent=name;
    button.onclick=()=>stationSelection(index);
    sceneStations.append(button);
    return button;
  });
  const lineJobs=new T.Group();
  const jobMeshes=new Map();
  const frameTag=document.getElementById('tracked-frame');
  let trackedFrame=null;

  function trackFrame(id) {
    trackedFrame=id;
    frameTag.hidden=true;
    if(id!==null) frameTag.textContent='Frame '+id;
    needsRender=true;
  }
  const shuttleShell=mat(0x477474);
  const prepGlove=mat(0xc7a778);
  const jobModels=[];
  const aisle=mat(0xc6c1b7);
  const carrier=mat(0x526e77);
  const carrierEdge=mat(0x344b54);
  const changedBay=mat(0x8eaaa0);
  lineJobs.visible=false;
  scene.add(lineJobs);
  let lineInput=null;
  let lineExtent={width:35,height:11};
  let lineFocusedStage=null;
  lineLayout.visible=false;
  layout.visible=false;
  scene.add(station,layout,lineLayout);
  let needsRender=true;
  let lastRender=-Infinity;
  let motionDirty=false;
  let lastStatus;
  let lastAccess;
  let lastStop;
  let lastTime;
  let inViewport=true;
  const visibility=new IntersectionObserver(([entry])=>{
    inViewport=entry.isIntersecting;
    if(inViewport) needsRender=true;
  });
  visibility.observe(host);
  let cameraMode='top';
  let snapshot;
  let layoutColumns=1;
  let layoutRows=1;
  controls.addEventListener('change',()=>{needsRender=true;});
  const cellFloor=box(station,0,.004,0,6.7,.008,4.55,mat(0x676969),false);
  if (!webgl) cellFloor.renderOrder=-2;
  const corners=[[-3.35,-2.27],[3.35,-2.27],[3.35,2.27],[-3.35,2.27]];
  corners.forEach(([x,z],i)=>{
    const [a,b]=corners[(i+1)%4];
    const beam=box(station,(x+a)/2,.012,(z+b)/2,Math.abs(x-a)||.045,.006,Math.abs(z-b)||.045,yellow,false);
    beam.castShadow=false;
    if (!webgl) beam.renderOrder=-1;
  });
  for (let i=0;i<13;i++) {
    const stripe=box(station,-.65+i*.105,.016,2.5,.045,.002,.36,yellow,false);stripe.rotation.y=.45;
  }
  // Guarding with a separate front access opening.
  const fence=(a,b)=>{
    for(const height of [.36,1.57]) line(station,V(a[0],height,a[1]),V(b[0],height,b[1]),.019,dark);
    for(let t=0;t<=1.001;t+=.055) {
      const x=T.MathUtils.lerp(a[0],b[0],t),z=T.MathUtils.lerp(a[1],b[1],t);
      line(station,V(x,.36,z),V(x,1.57,z),.003,glass,5);
    }
    for(const [x,z] of [a,b]) box(station,x,.81,z,.067,1.62,.067,dark);
  };
  fence([-3.3,-2.2],[3.3,-2.2]);fence([-3.3,-2.2],[-3.3,2.14]);fence([3.3,-2.2],[3.3,2.14]);
  fence([-3.3,gateLine],[-.85,gateLine]);fence([.85,gateLine],[3.3,gateLine]);
  const gate=new T.Group();gate.name='access-gate';station.add(gate);gate.position.set(-.85,0,gateLine);
  for(const x of [0,1.67]) box(gate,x,.79,0,.059,1.58,.06,yellow);
  for(const y of [.35,1.53]) box(gate,.835,y,0,1.67,.035,.045,yellow);
  for(let x=.08;x<1.65;x+=.095) box(gate,x,.94,0,.008,1.17,.008,glass);

  function bench(x,z,w,d) {
    box(station,x,.82,z,w,.08,d,table);
    for (const dx of [-1,1]) for(const dz of [-1,1]) {
      box(station,x+dx*(w/2-.07),.39,z+dz*(d/2-.07),.065,.78,.065,dark);
      box(station,x+dx*(w/2-.07),.04,z+dz*(d/2-.07),.11,.04,.11,rubber);
    }
    box(station,x,.29,z,w-.1,.04,d-.1,dark);
  }
  bench(-1.63,.35,1.65,1.26);
  bench(.17,.3,1.77,1.53);
  bench(1.86,.54,1.16,1.14);
  bench(1.52,-.7,1.18,.58);
  // Actual vendor geometry remains a local input. Nominal fixture and part display meshes are proxies.
  const fx=.15,fz=.4,fy=1.09;
  box(station,fx,.877,fz,.68,.035,.57,steel);
  for(const x of [-.25,.25]) for(const z of [-.21,.21]) {
    box(station,fx+x,.983,fz+z,.035,.208,.037,steel);
    box(station,fx+x,1.078,fz+z,.056,.018,.058,dark);
  }
  box(station,fx,.99,fz,.22,.022,.23,dark);
  for (const x of [-.045,.045]) for (const z of [-.045,.045])
    cyl(station,fx+x,1.045,fz+z,.008,.09,steel);
  const clamps=[];
  for(const sign of [-1,1]){
    box(station,fx+sign*.29,.94,fz,.085,.115,.1,blue);
    const lever=box(station,fx+sign*.29,1.045,fz,.15,.022,.026,orange);
    const toe=box(station,fx+sign*.23,1.09,fz,.024,.09,.027,steel);
    clamps.push({lever,toe,sign});
  }
  const jointLocations=geometry.joints.map(j=>V(fx+j.axis_xz_mm[0]/1000,fy+.035,fz+j.axis_xz_mm[1]/1000));
  const nutMarkers=jointLocations.map(v=>cyl(station,v.x,fy-.007,v.z,.006,.012,steel,6));
  const indicators=jointLocations.map(v=>cyl(station,v.x,v.y,v.z,.004,.004,white,12));
  const workRing=solid(station,new T.RingGeometry(.88,1,32),
    new T.MeshBasicMaterial({color:0x63e1f0,depthTest:false,side:T.DoubleSide}),0,0,0,false);
  workRing.rotation.x=-Math.PI/2;
  workRing.renderOrder=8;
  workRing.receiveShadow=false;
  function plate(width,height) {
    const group=new T.Group();
    const pts=[[-.05,-.0718],[.05,-.0718],[.0718,-.05],[.0718,.05],[.05,.0718],[-.05,.0718],[-.0718,.05],[-.0718,-.05]];
    const shape=new T.Shape(pts.map(([x,z])=>new T.Vector2(x,z)));
    geometry.joints.forEach(j=>{
      const hole=new T.Path();hole.absarc(j.axis_xz_mm[0]/1000,j.axis_xz_mm[1]/1000,.0018,0,Math.PI*2,true);shape.holes.push(hole);
    });
    const mesh=solid(group,new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:5}),carbon,0,0,0);
    mesh.rotation.x=Math.PI/2;
    box(group,0,.002,-.057,width,.001,.003,white);
    return group;
  }
  const objects={};
  const inputs={
    base:V(-2.05,1.11,.18),top:V(-2.05,.899,.53),
    arm0:V(-1.8,.895,.29),arm1:V(-1.47,.895,.29),arm2:V(-1.8,.895,.68),arm3:V(-1.47,.895,.68)
  };
  const placement={base:V(fx,fy,fz),top:V(fx,fy+.032,fz)};
  const angles=[-2.356,-.785,2.356,.785];
  for(const key of ['base','top']) {
    objects[key]=plate(.032,.002);
    station.add(objects[key]);
  }
  // Keep the prepared geometry used by the detailed frame cell. Each group also
  // supplies the actual installed geometry for the lower-frame prep replay.
  function baseComponent(name) {
    const component=new T.Group();
    component.name=name;
    objects.base.add(component);
    return component;
  }
  for(const [sign,side] of [[-1,'left'],[1,'right']]) {
    const rail=baseComponent(side+'-rail');
    line(rail,V(sign*.048,-.025,-.125),V(sign*.048,-.025,.125),.005,steel);
    const gear=baseComponent(side+'-gear');
    for (const z of [-.077,.077]) {
      line(gear,V(sign*.061,-.012,z),V(sign*.129,-.215,z),.006,carbon);
      box(gear,sign*.061,-.012,z,.024,.014,.022,dark);
      box(gear,sign*.129,-.215,z,.022,.014,.022,dark);
    }
    line(gear,V(sign*.129,-.215,-.15),V(sign*.129,-.215,.15),.005,carbon);
  }
  const powerBoard=baseComponent('power-board');
  box(powerBoard,0,.006,0,.047,.007,.053,blue);
  box(powerBoard,-.011,.011,0,.014,.003,.019,black);
  for(const x of [-.015,.015]) {
    const head=cyl(powerBoard,x,.013,.014,.004,.007,steel,10);
    if(x<0) head.name='prep-board-fastener';
  }
  box(objects.base,0,-.029,.038,.10,.004,.15,carbon);
  for(let i=0;i<4;i++){
    const obj=new T.Group();station.add(obj);
    line(obj,V(0,0,0),V(.17,0,0),.008,carbon);
    box(obj,0,0,0,.044,.031,.033,dark);
    box(obj,.17,-.003,0,.043,.005,.037,carbon);
    cyl(obj,.17,.012,0,.015,.027,steel);
    cyl(obj,.17,.029,0,.005,.011,black);
    for(let s=0;s<6;s++){
      const a=s*Math.PI/3;
      cyl(obj,.17+.009*Math.cos(a),.026,.009*Math.sin(a),.0018,.002,black,6);
    }
    line(obj,V(-.045,-.008,.011),V(.01,-.009,.011),.0015,red,6);
    line(obj,V(-.045,-.008,.015),V(.01,-.009,.015),.0015,black,6);
    box(obj,-.044,-.008,.014,.01,.006,.009,yellow);
    objects['arm'+i]=obj;
    placement['arm'+i]=V(fx+Math.cos(angles[i])*.076,fy+.016,fz+Math.sin(angles[i])*.076);
  }
  // Raised nests leave the modeled 215 mm landing gear above the bench.
  for (const [x,z,height] of [[-2.05,.18,1.11],[fx+1.68,fz+.13,fy]]) {
    for (const dx of [-.035,.035]) for (const dz of [-.035,.035]) {
      box(station,x+dx,(height+.89)/2,z+dz,.014,height-.89,.014,steel);
      box(station,x+dx,height-.003,z+dz,.022,.006,.022,dark);
    }
  }
  const inputTray=V(-1.68,.868,.38);
  box(station,inputTray.x,inputTray.y,inputTray.z,1.25,.023,.9,blue);
  for(const x of [-2.29,-1.07]) box(station,x,.894,.38,.022,.06,.89,blue);
  for(const z of [-.07,.83]) box(station,-1.68,.894,z,1.22,.06,.023,blue);
  box(station,1.84,.872,.53,.92,.022,.9,blue);
  for(const x of [1.41,2.27]) box(station,x,.894,.53,.024,.062,.88,blue);
  for(const z of [.09,.97]) box(station,1.84,.894,z,.88,.062,.024,blue);
  const bin=new T.Group();bin.name='supply-bin';bin.position.fromArray(supplyPositions.rear.translation);station.add(bin);
  box(bin,0,.10,0,.59,.2,.42,blue);
  box(bin,0,.203,0,.52,.005,.35,rubber);
  onAssetStatus('Loading supply crate…');
  fetch(asset.browser.url).then(response=>{
    if (!response.ok) throw new Error('Supply crate failed to load');
    return response.json();
  }).then(mesh=>{
    if (!Array.isArray(mesh.positions)||!Array.isArray(mesh.indices)||
      mesh.positions.length!==asset.browser.vertices*3||mesh.indices.length!==asset.browser.triangles*3) {
      throw new Error('Supply crate geometry does not match the recorded asset');
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(mesh.positions,3));
    g.setIndex(mesh.indices);g.computeVertexNormals();
    const updateBin=target=>{
      target.clear();
      solid(target,g,blue,0,0,0);
    };
    updateBin(bin);
    const snapshotBin=snapshot?.getObjectByName('supply-bin');
    if (snapshotBin) updateBin(snapshotBin);
    for(const group of [layout,lineLayout]) group.traverse(object=>{
      if (object.name==='supply-bin') updateBin(object);
    });
    needsRender=true;
    onAssetStatus('Supply crate loaded · display geometry',true);
  }).catch(error=>{
    console.error(error);
    onAssetStatus('Supply crate unavailable · placeholder shown');
  });
  // Screw rack and tool dock.
  box(station,1.35,.9,-.7,.43,.075,.33,dark);
  const feeder=jointLocations.map((_,i)=>V(1.2+i%4*.092,.953,-.82+Math.floor(i/4)*.07));
  const rackScrews=feeder.map(p=>cyl(station,p.x,p.y,p.z,.005,.036,steel,10));
  box(station,1.84,.927,-.71,.24,.128,.3,blue);
  cyl(station,1.84,1.05,-.71,.045,.16,steel);
  box(station,2.83,.68,-.27,.53,1.34,.55,white);
  box(station,2.83,.86,.012,.26,.21,.015,dark);
  box(station,2.83,.9,.024,.18,.09,.012,blue);
  cyl(station,2.86,1.42,-.25,.019,.145,steel);
  const beacon=cyl(station,2.86,1.52,-.25,.038,.075,green);
  // Articulated display arm, solved as a two-link reach model.
  const base=V(.05,.39,-.94);
  cyl(station,base.x,.12,base.z,.24,.24,dark);
  cyl(station,base.x,.3,base.z,.165,.28,orange);
  const shoulder=cyl(station,base.x,.45,base.z,.14,.1,orange);
  const elbow=cyl(station,0,0,0,.104,.19,orange);
  const wrist=cyl(station,0,0,0,.073,.13,orange);
  const upper=line(station,base,base.clone().add(V(0,1,0)),.087,orange);
  const lower=line(station,base,base.clone().add(V(0,1,0)),.066,orange);
  const cable=line(station,base,base.clone().add(V(0,1,0)),.018,dark);
  const tool=new T.Group();station.add(tool);
  box(tool,0,0,0,.071,.095,.067,dark);
  const bit=cyl(tool,0,-.089,0,.009,.092,steel);
  bit.name='driver-bit';
  const heldScrew=cyl(tool,0,-.153,0,.003,.038,steel,8);
  const jaw1=box(tool,-.027,-.059,0,.019,.062,.023,steel);
  const jaw2=box(tool,.027,-.059,0,.019,.062,.023,steel);
  jaw1.name='left-jaw';jaw2.name='right-jaw';
  const home=V(.37,1.49,-.42);
  const tip=home.clone();
  const toolSpin=new T.Group();
  tool.add(toolSpin);
  toolSpin.add(bit);
  box(toolSpin,.009,-.086,0,.003,.024,.003,dark);
  box(tool,0,-.043,0,.09,.017,.083,steel);
  cyl(tool,0,-.066,0,.021,.032,dark,12);
  const rotorMark=box(wrist,.061,0,0,.015,.043,.047,dark);
  const linkInset=line(station,base,base.clone().add(V(0,1,0)),.026,dark);
  const scanLine=box(station,fx,fy+.039,fz,.22,.0018,.004,
    new T.MeshBasicMaterial({color:0x48c2ed}),false);
  scanLine.visible=false;
  const fixturePoint=V(fx,fy,fz);
  const workerApproach=V(operatorStance.x,0,operatorStance.z);

  const workerOutput=V(1.83,0,1.24);
  const grasp=V(0,.123,0);
  const toolClearance=.29;
  const bitContact=.17;
  const port=(joint,height=toolClearance)=>jointLocations[joint].clone().add(V(0,height,0));
  const feedPoint=joint=>feeder[joint].clone().add(V(0,bitContact,0));
  const partDelivery=releaseAt;
  const carryPart=carryBetween;
  const dock=V(1.84,1.17,-.71);
  const operator=new T.Group();operator.name='station-operator';station.add(operator);
  const torso=cyl(operator,0,1.25,0,.15,.37,mat(0x888f62));
  const head=solid(operator,new T.SphereGeometry(.087,14,10),mat(0xa67b60),0,1.52,0);
  const helmet=solid(operator,new T.SphereGeometry(.10,16,10,0,Math.PI*2,0,Math.PI*.52),yellow,0,1.55,0);
  const robot=new T.Group();
  robot.name='robot-motion';
  const rig={shoulder,elbow,wrist,upper,lower,linkInset,cable,tool};
  for(const [name,mesh] of Object.entries(rig)) {
    mesh.name=name;
    robot.add(mesh);
  }
  station.add(robot);
  function poseRobot(arm,point) {
    const {shoulder,elbow,wrist,upper,lower,linkInset,cable,tool}=arm;
    const delta=point.clone().sub(shoulder.position), length=delta.length();
    const mid=shoulder.position.clone().addScaledVector(delta,.5);
    const bend=V(0,1,0).addScaledVector(delta,-delta.y/(length*length)).normalize();
    mid.addScaledVector(bend,Math.sqrt(Math.max(0,1.44**2-length**2/4)));
    elbow.position.copy(mid);wrist.position.copy(point);
    shoulder.rotation.y=Math.atan2(point.x-base.x,point.z-base.z);
    setLine(upper,shoulder.position,mid);
    setLine(lower,mid,point);
    const direction=mid.clone().sub(shoulder.position);
    setLine(linkInset,shoulder.position.clone().addScaledVector(direction,.21).add(V(0,0,.083)),
      shoulder.position.clone().addScaledVector(direction,.83).add(V(0,0,.083)));
    setLine(cable,mid.clone().add(V(0,.09,0)),point.clone().add(V(0,.05,0)));
    tool.position.copy(point).add(V(0,-.035,0));
  }

  function fasteningPose(point,op,previous,f) {
    if (op.key==='dock') carryPart(point,home,dock,f,.16);
    if (op.key==='pick') {
      const from=previous?.joint===undefined?dock:port(previous.joint,bitContact);
      carryPart(point,from,feedPoint(op.joint),f,.18);
    }
    if (op.key==='move') carryPart(point,feedPoint(op.joint),port(op.joint),f,.19);
    if (op.key==='run') point.copy(port(op.joint,T.MathUtils.lerp(toolClearance,bitContact,ease(f/.8))));
    if (op.key==='tighten') point.copy(port(op.joint,bitContact));
    if (op.key==='inspect') point.copy(port(jointOrder.at(-1),T.MathUtils.lerp(bitContact,toolClearance,ease(f/.18))));
    if (op.key==='undock') {
      if(f<.65) carryPart(point,port(jointOrder.at(-1)),dock,f/.65,.17);
      else carryPart(point,dock,home,(f-.65)/.35,.12);
    }
  }

  const workerLimbs=[];
  for(const sign of [-1,1]){
    const hip=V(sign*.069,1.08,0);
    const thigh=line(operator,hip,V(sign*.069,.54,0),.055,dark);
    const shin=line(operator,V(sign*.069,.54,0),V(sign*.069,.08,0),.049,dark);
    const foot=box(operator,sign*.068,.04,.038,.115,.075,.2,rubber);
    const atShoulder=V(sign*shoulderDimensions.halfWidth,shoulderDimensions.height,0);
    const atElbow=V(sign*.17,1.17,.045);
    const atHand=V(sign*.19,1.06,.114);
    const sleeve=line(operator,atShoulder,atElbow,.046,mat(0x888f62));
    const forearm=line(operator,atElbow,atHand,.037,mat(0x99765d));
    const glove=cyl(operator,atHand.x,atHand.y,atHand.z,.043,.08,dark,10);
    workerLimbs.push({sign,atShoulder,sleeve,forearm,glove,hip,thigh,shin,foot});
  }

  function label(text,x,z,parent=station) {
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=78;
    const c=canvas.getContext('2d');
    c.fillStyle='#1c242a';c.fillRect(0,0,512,78);c.strokeStyle='#82928b';c.lineWidth=3;c.strokeRect(1,1,510,76);
    c.font='600 30px sans-serif';c.fillStyle='#e0e7dc';c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,40);
    let object;
    if (webgl) {
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
      object=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false}));
      object.scale.set(.93,.143,1);
    } else {
      const SVG='http://www.w3.org/2000/svg';
      const image=document.createElementNS(SVG,'image');
      image.setAttribute('href',canvas.toDataURL());
      image.setAttribute('width','94');
      image.setAttribute('height','14');
      image.setAttribute('x','-47');
      image.setAttribute('y','-7');
      object=new SVGObject(image);
    }
    object.position.set(x,.09,z);
    object.name='floor-label';
    parent.add(object);
  }
  label('INPUT TRAYS',-1.65,1.28);
  label('ASSEMBLY FIXTURE',.15,1.31);
  label('ACCEPTED OUTPUT',1.88,1.3);
  label('TOOL DOCK',1.54,-1.28);
  label('OPERATOR ACCESS',0,2.78);

  function fit() {
    const w=host.clientWidth,h=Math.max(1,host.clientHeight);
    if (!w) return;
    const aspect=w/h;
    const half=Math.max(3.35,3.95/aspect);
    Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
    if (cameraMode==='plan') fitPlan();
    if (cameraMode==='line') fitLine();
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    needsRender=true;
  }

  function fitPlan() {
    camera.zoom=Math.min(
      (camera.right-camera.left)/(8*layoutColumns-.4),
      (camera.top-camera.bottom)/(6*layoutRows+.65),
    );
  }

  function setCamera(next) {
    const previousMode=cameraMode;
    const oldPosition=camera.position.clone();
    const oldTarget=controls.target.clone();
    const oldZoom=camera.zoom;
    cameraMove=null;
    cameraMode=next;
    const planning=next==='plan';
    const wholeLine=next==='line';
    station.visible=!planning&&!wholeLine;
    layout.visible=planning;
    lineLayout.visible=wholeLine;
    lineJobs.visible=wholeLine;
    sceneStations.hidden=!wholeLine;
    grid.visible=!wholeLine;
    controls.enabled=!wholeLine && next!=='focus';
    renderer.domElement.style.touchAction=controls.enabled?'none':'pan-y';
    ground.scale.set(wholeLine?3:1,1,wholeLine?3:1);grid.scale.setScalar(wholeLine?3:1);
    controls.target.set(next==='focus'?fx:0,next==='focus'?fy:0,next==='focus'?fz:.12);
    scene.background.setHex(wholeLine?0xe4e9e7:0xeeeae2);
    if (wholeLine) {
      lineFocusedStage=null;
      camera.position.set(5.5,25,24);fitLine();
    } else if (planning) {
      camera.position.set(0,24,.001);
      fitPlan();
    } else {
      if(next==='iso') camera.position.set(5.3,7.2,6.5);
      else if(next==='focus') camera.position.set(1.35,3.9,2.2);
      else camera.position.set(0,10,2.38);
      camera.zoom=next==='focus'?3.3:next==='iso'?.87:1;
    }
    if(!reduceMotion.matches && (previousMode==='iso'&&next==='focus'||previousMode==='focus'&&next==='iso')) {
      cameraMove={start:performance.now(),from:oldPosition,to:camera.position.clone(),
        fromAim:oldTarget,aim:controls.target.clone(),zoom:oldZoom,destinationZoom:camera.zoom};
      camera.position.copy(oldPosition);
      controls.target.copy(oldTarget);
      camera.zoom=oldZoom;
    }
    controls.minZoom=Math.min(.65,camera.zoom);
    camera.updateProjectionMatrix();controls.update();
    needsRender=true;
  }

  const shiftIndicators=[];
  function fitLine() {
    const prepCloseup=lineFocusedStage===0&&lineInput.stages[0].count===1;
    const width=lineFocusedStage===null?lineExtent.width:prepCloseup?6.8:9.5;
    const height=lineFocusedStage===null?lineExtent.height:(lineInput.stages[lineFocusedStage].count-1)*parallelBayPitch+7;
    camera.zoom=Math.min((camera.right-camera.left)/width,(camera.top-camera.bottom)/height);
  }
  function focusLineStage(index) {
    if(!lineInput||!Number.isInteger(index)||index<0||index>=lineInput.stages.length) return;
    lineFocusedStage=index;
    const x=(index-2)*7;
    const zoom=camera.zoom;
    fitLine();
    const destinationZoom=camera.zoom;
    camera.zoom=zoom;
    const position=V(x+3.8,9,9);
    const aim=V(index===0?x-.54:x,.3,0);
    if(reduceMotion.matches) {
      camera.position.copy(position);controls.target.copy(aim);camera.zoom=destinationZoom;
      camera.updateProjectionMatrix();controls.update();
    } else {
      cameraMove={start:performance.now(),from:camera.position.clone(),to:position,
        fromAim:controls.target.clone(),aim,zoom,destinationZoom};
    }
    needsRender=true;
  }
  function cloneOperator() {
    const copy=operator.clone();
    const children=new Map(operator.children.map((child,index)=>[child,copy.children[index]]));
    const materials=new Map();
    copy.traverse(object=>{
      if(!object.material) return;
      if(!materials.has(object.material)) materials.set(object.material,object.material.clone());
      object.material=materials.get(object.material);
      object.material.transparent=true;
      object.castShadow=false;
    });
    copy.userData.lineActorMaterials=[...materials.values()];
    return {
      body:copy,
      upperBody:[torso,head,helmet].map(mesh=>children.get(mesh)),
      limbs:workerLimbs.map(({sign,atShoulder,sleeve,forearm,glove,hip,thigh,shin,foot})=>({
        sign,atShoulder,hip,sleeve:children.get(sleeve),forearm:children.get(forearm),
        glove:children.get(glove),thigh:children.get(thigh),shin:children.get(shin),foot:children.get(foot),
      })),
    };
  }

  function leanBody([body,headMesh,helmetMesh], distance) {
    body.rotation.x=distance*2.1;
    body.position.z=distance*.58;
    headMesh.position.z=helmetMesh.position.z=distance;
  }

  function setHand({atShoulder,sleeve,forearm,glove}, hand, lean=0,orientation) {
    const shoulder=atShoulder.clone().add(V(0,-.16*lean,lean));
    const ray=hand.clone().sub(shoulder);
    if(ray.lengthSq()>operatorReach**2) hand.copy(shoulder).add(ray.setLength(operatorReach));
    const direction=ray.normalize();
    const bend=V(0,-1,0).addScaledVector(direction,direction.y);
    if (bend.lengthSq()<1e-8) bend.set(1,0,0);
    const elbow=shoulder.clone().lerp(hand,.5).addScaledVector(bend.normalize(),
      Math.sqrt(Math.max(0,(operatorReach/2)**2-shoulder.distanceToSquared(hand)/4)));
    setLine(sleeve,shoulder,elbow);
    setLine(forearm,elbow,hand);
    glove.position.copy(hand);
    if(orientation) glove.quaternion.copy(orientation);
  }

  function propeller(root,angle) {
    const mesh=box(root,0,0,0,.13,.008,.022,steel);
    mesh.rotation.y=-angle+.3;
    return mesh;
  }

  function setupPrep(attendant,x,z) {
    const body=attendant.body;
    body.position.set(x-.025,0,z+.72);
    for(const limb of attendant.limbs) {
      const x=limb.sign*.069;
      setLine(limb.thigh,limb.hip,V(x,.54,0));
      setLine(limb.shin,V(x,.54,0),V(x,.08,0));
      limb.foot.position.set(x,.04,.038);
      limb.foot.rotation.set(0,0,0);
      body.remove(limb.glove);
      const glove=new T.Group();
      const leather=prepGlove;
      // Palm and fingers wrap a handle on the near side of the grasp axis.
      box(glove,0,0,.019,.055,.065,.024,leather);
      box(glove,-.029,0,0,.019,.058,.036,leather);
      box(glove,.025,-.015,-.006,.023,.042,.031,leather);
      body.add(glove);
      limb.glove=glove;
    }
    const items=prepSteps.slice(0,-1).map((name,index)=>{
      const mesh=objects.base.getObjectByName(name).clone();
      mesh.traverse(object=>{if(object.isMesh) object.visible=true;});
      const sign=index%2?1:-1;
      const seat=V(0,0,0);
      const handle=index<2?V(sign*.048,-.022,.037):
        index<4?V(sign*.061,-.015,.077):V(0,.020,.010);
      // Store components on a shallow lined tray within the operator's reach.
      const rest=index<2?V(x+sign*.56,.9375,z+.435):
        index<4?V(x+sign*.285,1.13,z+.44):V(x+.60,.905,z+.575);
      lineLayout.add(mesh);
      return {mesh,rest,seat,handle,sign:index===4?1:sign};
    });
    const driver=new T.Group();
    const grip=V(0,.061,0);
    cyl(driver,0,.059,0,.022,.09,orange,16);
    cyl(driver,0,.019,0,.014,.024,dark,12);
    const spindle=new T.Group();
    const bit=cyl(spindle,0,-.012,0,.005,.046,steel,8);
    const tip=bit.position.clone().add(V(0,-bit.geometry.parameters.height/2,0));
    box(spindle,.005,-.014,0,.005,.018,.005,black);
    driver.add(spindle);
    lineLayout.add(driver);
    const tool={mesh:driver,grip,tip,spindle,rest:V(x-.37,.9425,z+.585)};
    const head=items.at(-1).mesh.getObjectByName('prep-board-fastener');
    const fastener=head.position.clone().add(V(0,head.geometry.parameters.height/2,0));
    return {items,tool,fastener};
  }

  function posePrep(marker,progress) {
    const {items,tool}=marker.prep;
    const {body,limbs,upperBody}=marker.attendant;
    const assembly=marker.workpiece;
    const operation=items.map(({rest,seat})=>({rest,seat:seat.clone().add(assembly)}));
    // The drive target is the top of the near power-board fastener head.
    const fastener=marker.prep.fastener.clone().add(assembly);
    const pose=samplePrepWork(progress,operation,{rest:tool.rest,seat:fastener.sub(tool.tip)});
    items.forEach(({mesh},index)=>mesh.position.copy(pose.positions[index]));
    tool.mesh.position.copy(pose.tool);
    tool.spindle.rotation.y=pose.spindle??0;
    const piece=items[pose.active];
    const grasp=piece?pose.positions[pose.active].clone().add(piece.handle):pose.tool.clone().add(tool.grip);
    const sign=piece?-piece.sign:1;
    const gripOrientation=new T.Quaternion().setFromAxisAngle(V(0,1,0),piece?.sign===-1?-.28:.28);
    const lean=.23*pose.grip;
    leanBody(upperBody,lean);
    for(const limb of limbs) {
      const hand=V(limb.sign*.18,1.04,.12);
      const orientation=new T.Quaternion().setFromAxisAngle(V(1,0,0),-.45);
      if(limb.sign===sign) {
        hand.lerp(body.worldToLocal(grasp.clone()),pose.grip);
        orientation.slerp(gripOrientation,pose.grip);
      }
      setHand(limb,hand,lean,orientation);
    }
  }

  function resetPrep(marker,prepared=false) {
    const {items,tool}=marker.prep;
    for(const {mesh,rest} of items) {
      mesh.position.copy(rest);
      mesh.visible=!prepared;
    }
    tool.mesh.position.copy(tool.rest);
    tool.spindle.rotation.y=0;
    const {body,limbs,upperBody}=marker.attendant;
    leanBody(upperBody,0);
    const neutral=new T.Quaternion().setFromAxisAngle(V(1,0,0),-.45);
    for(const limb of limbs) setHand(limb,V(limb.sign*.18,1.04,.12),0,neutral);
    body.visible=true;
  }

  function benchTool(stage,x,y,z) {
    if(stage==='finish') {
      const pieces=angles.map((angle,index)=>{
        const mesh=propeller(lineLayout,angle);
        const rest=V(x-.28+index*.18,y+.006,z+.41);
        mesh.position.copy(rest);
        return {mesh,rest,offset:V(Math.cos(angle)*.25,.091,Math.sin(angle)*.25)};
      });
      return {pieces};
    }
    const tool=new T.Group();
    if(stage==='avionics') {
      box(tool,0,.012,0,.062,.024,.05,blue);
      box(tool,0,.025,0,.038,.004,.027,black);
    } else {
      cyl(tool,0,.058,0,.018,.08,stage==='test'?blue:orange,10);
      cyl(tool,0,.011,0,.004,.035,steel,8);
    }
    lineLayout.add(tool);
    const rest=V(x+.41,y,z+.30);
    tool.position.copy(rest);
    return {mesh:tool,rest};
  }

  function poseBench(marker,progress) {
    const assembly=marker.workpiece;
    const {tool}=marker;
    let reach,mesh;
    if(tool.pieces) {
      const step=progress*tool.pieces.length;
      const selected=Math.min(tool.pieces.length-1,Math.floor(step));
      for(const [index,piece] of tool.pieces.entries()) {
        const target=V(0,0,0).copy(assembly).add(piece.offset);
        const grip=sampleBenchWork(piece.mesh.position,piece.rest,target,clamp(step-index,0,1),{installs:true});
        if(index===selected) {reach=grip;mesh=piece.mesh;}
      }
    } else {
      const installs=marker.stage==='avionics';
      const height=installs?.077:marker.stage==='prepare'?.009:.0405;
      const contact=V(assembly.x+(installs?0:.045),assembly.y+height,assembly.z+(installs?0:.055));
      mesh=tool.mesh;
      reach=sampleBenchWork(mesh.position,tool.rest,contact,progress,{installs});
    }
    const {body,limbs}=marker.attendant;
    const opacity=ease(progress/.06)*(1-ease((progress-.94)/.06));
    for(const material of body.userData.lineActorMaterials) {
      material.opacity=opacity;
      material.depthWrite=opacity>.98;
    }
    const wrist=V(body.position.x-mesh.position.x,mesh.position.y+.047,body.position.z-mesh.position.z);
    const lean=(tool.pieces?.34:.26)*reach;
    leanBody(marker.attendant.upperBody,lean);
    for(const limb of limbs) {
      const hand=V(limb.sign*.14,1.03,.12);
      if(limb.sign===1) hand.lerp(wrist,reach);
      setHand(limb,hand,lean);
    }
  }

  const dockRise=.072;
  function forkDock(x,y,z) {
    for(const sign of [-1,1]) box(lineLayout,x+sign*.136,y+dockRise/2,z,.062,dockRise,.40,carrierEdge,false);
  }

  function makePrepShuttle() {
    const group=new T.Group();
    const {width,length,wheelRadius,wheelTrack,liftWidth}=prepCarrier;
    box(group,0,.137,0,width,.104,length,shuttleShell);
    box(group,0,.177,-.19,width+.018,.027,.042,carrierEdge);
    box(group,0,.177,.19,width+.018,.027,.042,carrierEdge);
    for(const z of [-.214,.214]) box(group,0,.192,z,.13,.018,.014,orange);
    const wheels=[];
    for(const side of [-1,1]) for(const z of [-.143,.143]) {
      const axle=new T.Group();
      axle.position.set(side*wheelTrack/2,wheelRadius,z);
      const tire=cyl(axle,0,0,0,wheelRadius,.045,rubber,16);
      tire.rotation.z=Math.PI/2;
      box(axle,side*.023,0,.038,.004,.013,.017,steel);
      wheels.push({side,axle});
      group.add(axle);
    }
    const column=box(group,0,0,0,liftWidth,1,liftWidth,steel);
    const saddle=cyl(group,0,0,0,.115,.027,carrierEdge,18);
    box(group,0,.30,0,.208,.25,.208,shuttleShell);
    group.userData={wheels,column,saddle};
    return group;
  }

  function showPrepShuttle(job,{y,yaw,left=0,right=0}) {
    const cart=job.userData.prepShuttle??=makePrepShuttle();
    if(!cart.parent) job.add(cart);
    cart.visible=true;
    cart.position.y=-job.position.y;
    cart.rotation.y=yaw;
    const {saddle,column,wheels}=cart.userData;
    const lift=y-.014;
    saddle.position.y=lift;
    column.position.y=(lift+.19)/2;
    column.scale.y=lift-.19;
    for(const {side,axle} of wheels) axle.rotation.x=(side===-1?left:right)/prepCarrier.wheelRadius;
  }

  function addPrepDock(input,location) {
    const dock=prepDock(input,location,parallelBayPitch);
    for(const {center,size} of prepDockSolids(dock)) {
      box(lineLayout,center.x,center.y,center.z,size.x,size.y,size.z,size.y>.1?dark:steel);
    }
  }

  function makeShuttle() {
    const group=new T.Group();
    box(group,0,.17,-.82,.57,.15,.48,shuttleShell);
    for(const x of [-.22,.22]) for(const z of [-1.01,-.63]) {
      const wheel=cyl(group,x,.069,z,.069,.050,rubber,12);
      wheel.rotation.z=Math.PI/2;
    }
    const lift=box(group,0,.44,-.68,.15,1,.15,steel);
    const deck=new T.Group();group.add(deck);
    box(deck,0,0,-.65,.26,.03,.12,shuttleShell);
    for(const x of [-.062,.062]) box(deck,x,0,-.28,.041,.021,.79,shuttleShell);
    group.userData.lift=lift;
    group.userData.deck=deck;
    return group;
  }

  function rackSlot(stage,index) {
    const {waitingX,queuePitch,queueLength}=lineMarkers[stage];
    return V(waitingX,.71+dockRise,-queueLength/2+.31+index*queuePitch);
  }

  function partAnchor(location,model) {
    if(location.kind==='source') return prepDock(lineInput,location,parallelBayPitch).point;
    if(location.kind==='shipping') return V(19.8,.57,transferAisle);
    if(location.kind==='rack') return rackSlot(location.stage,location.slot);
    if(location.kind==='output') return V(17.04+.72*(location.slot%2),.615+dockRise,-1.44+.72*Math.floor(location.slot/2));
    const marker=lineMarkers[location.stage].markers[location.slot];
    if(marker.frameBay) {
      const origin=marker.frameBay.group.position;
      return (location.kind==='dispatch'?V(fx+1.68,fy-jobModels[model].userData.supportOffset,fz+.13)
        :V(-2.05,1.11-jobModels[model].userData.supportOffset,.18)).add(origin);
    }
    return V(marker.x,marker.y,marker.z);
  }

  function setLineLayout(input, previousCounts=[]) {
    lineInput=input;
    transit=[];
    const maxCount=Math.max(...input.stages.map(stage=>stage.count));
    const aisleZ=aislePosition(input);
    transferAisle=aisleZ;
    lineExtent={width:43,height:Math.max((maxCount-1)*parallelBayPitch+12,(input.buffer+maxCount)*.66+5)};
    const shared = new Set();
    station.traverse(object => { if (object.geometry) shared.add(object.geometry); });
    lineLayout.traverse(object => {
      if (object.geometry && !shared.has(object.geometry)) object.geometry.dispose();
      if (object.userData.lineIndicator) object.material.dispose();
      for(const material of object.userData.lineActorMaterials??[]) material.dispose();
    });
    lineLayout.clear();lineMarkers.length=0;
    for(const job of jobMeshes.values()) disposeShuttle(job);
    lineJobs.clear();jobMeshes.clear();
    box(lineLayout,0,.001,aisleZ,42,.002,.90,aisle,false);
    for(let x=-18;x<18;x+=1.2) box(lineLayout,x,.003,aisleZ,.54,.002,.025,carrierEdge,false);
    for(const [x,z,w,d] of [[17.4,-1.44+.36*(Math.min(10,input.outputCapacity)/2-1),2.1,Math.min(10,input.outputCapacity)*.36+.6]]) {
      box(lineLayout,x,.56,z,w,.11,d,steel);
      for(const dx of [-1,1]) for(const dz of [-1,1]) box(lineLayout,x+dx*(w/2-.12),.26,z+dz*(d/2-.12),.06,.52,.06,dark);
    }
    addPrepDock(input,{kind:'source'});
    for(let slot=0;slot<Math.min(10,input.outputCapacity);slot++) forkDock(17.04+.72*(slot%2),.615,-1.44+.72*Math.floor(slot/2));
    lineInput.stages.forEach((stage,index)=>{
      const x=(index-2)*7, markers=[];
      const waitingX=x-(stage.id==='frame'?3.9:2.2);
      const queuePitch=.66;
      const queueLength=Math.max(1.2,(input.buffer+(input.timedTransfers?stage.count:0))*queuePitch+.16);
      if((input.buffer>0||input.timedTransfers)&&index<2) {
        for(let slot=0;slot<input.buffer+stage.count;slot++) addPrepDock(input,{kind:'rack',stage:index,slot});
      } else if(input.buffer>0||input.timedTransfers) {
        box(lineLayout,waitingX,.67,0,1.04,.08,queueLength,carrierEdge);
        for(let i=0;i<input.buffer+stage.count;i++) forkDock(waitingX,.71,-queueLength/2+.31+i*queuePitch);
        for(const side of [-1,1]) {
          box(lineLayout,waitingX+side*.52,.76,0,.035,.12,queueLength,steel);
          for(const z of [-queueLength/2+.12,queueLength/2-.12]) box(lineLayout,waitingX+side*.42,.33,z,.06,.66,.06,dark);
        }
      }
      box(lineLayout,x,.001,aisleZ/2,.52,.002,aisleZ,aisle,false);
      for(let unit=0;unit<stage.count;unit++) {
        const z=(unit-(stage.count-1)/2)*parallelBayPitch;
        if(unit >= (previousCounts[index] ?? Infinity)) box(lineLayout,x,.032,z,stage.id==='frame'?6.6:3.45,.014,5.6,changedBay,false);
        let attendant, tester, frameBay, tool, prep;
        if(stage.id==='frame' && snapshot) {
          frameBay=createFrameBay(input.auto,x,z);
          lineLayout.add(frameBay.group);
        } else {
          box(lineLayout,x,.001,z,3.2,.002,3.7,aisle,false);
          if(stage.id==='prepare') {
            // Open through the center for the lift vehicle. Wing tables hold the
            // kitted parts and tools outside its swept area.
            for(const {center,size} of prepWingSolids(x,z)) {
              box(lineLayout,center.x,center.y,center.z,size.x,size.y,size.z,size.y>.1?steel:table);
            }
          } else {
            box(lineLayout,x,.85,z,1.8,.08,1.15,table);
            for(const dx of [-.75,.75]) for(const dz of [-.43,.43]) box(lineLayout,x+dx,.42,z+dz,.07,.84,.07,steel);
          }
          attendant=cloneOperator();
          attendant.body.position.set(x+.094,0,z+.672);
          attendant.body.rotation.set(0,Math.PI,0);
          attendant.body.visible=false;
          lineLayout.add(attendant.body);
          if(stage.id==='test') {
            box(lineLayout,x-.54,.99,z-.32,.54,.20,.32,blue);
            box(lineLayout,x-.54,1.26,z-.38,.52,.34,.08,dark);
            box(lineLayout,x-.54,1.26,z-.334,.44,.26,.012,carrier);
            tester=box(lineLayout,x-.73,1.23,z-.323,.025,.024,.004,green);
          }
          if(stage.id==='avionics') {
            box(lineLayout,x,.904,z,.95,.025,.69,carrier);
            box(lineLayout,x+.66,.97,z-.31,.29,.15,.27,blue);
            box(lineLayout,x-.67,.92,z-.30,.18,.04,.34,dark);
          }
          if(stage.id==='finish') {
            box(lineLayout,x,.914,z,.89,.04,.62,carrier);
            box(lineLayout,x+.62,.97,z-.33,.31,.15,.28,blue);
          }
        }
        const indicator=cyl(lineLayout,x+(stage.id==='frame'?2.8:.85),stage.id==='frame'?1.58:1.02,z,.11,.07,mat(0x79807d),12);
        indicator.userData.lineIndicator=true;
        const frameFixture=stage.id==='frame';
        const deckHeight=stage.id==='finish'?.934:stage.id==='avionics'?.917:.89;
        const support=deckHeight+(frameBay?0:dockRise);
        if(stage.id==='prepare') {
          addPrepDock(input,{kind:'bench',stage:0,slot:unit});
          prep=setupPrep(attendant,x,z);
        } else if(attendant) {
          forkDock(x,deckHeight,z);
          tool=benchTool(stage.id,x,deckHeight,z);
        }
        markers.push({indicator,attendant,tester,frameBay,tool,prep,stage:stage.id,x:frameFixture?x+fx:x,y:frameFixture?fy:support,z:frameFixture?z+fz:z,frameFixture});
      }
      lineMarkers.push({markers,waitingX,queuePitch,queueLength});
    });
    if(cameraMode==='line') {fitLine();camera.updateProjectionMatrix();}
    needsRender=true;
  }

  function disposeShuttle(job) {
    for(const cart of [job.userData.shuttle,job.userData.prepShuttle]) cart?.traverse(object=>object.geometry?.dispose());
  }

  function setLineState(snapshot) {
    if(!lineInput) return;
    lineTime=snapshot.time;
    const visible=new Set();
    transit=[];
    function placeJob(id,model,anchor) {
      visible.add(id);
      let job=jobMeshes.get(id);
      if(!job) {
        job=new T.Group();
        const models=jobModels.map(model=>model.clone());
        const shuttle=makeShuttle();
        shuttle.visible=false;
        job.add(...models,shuttle);
        job.userData={models,shuttle};
        lineJobs.add(job);
        jobMeshes.set(id,job);
      }
      job.userData.models.forEach((mesh,index)=>mesh.visible=index===model);
      job.userData.shuttle.visible=false;
      if(job.userData.prepShuttle) job.userData.prepShuttle.visible=false;
      job.position.set(anchor.x,anchor.y+jobModels[model].userData.supportOffset,anchor.z);
      return job;
    }
    snapshot.stations.forEach((stage,index)=>{
      const layout=lineMarkers[index];
      stage.queue.forEach((id,i)=>{
        const slot=stage.queueSlots[i];
        const anchor=rackSlot(index,slot);
        const job=placeJob(id,index,anchor);
        if(index===0) showPrepShuttle(job,{y:anchor.y,yaw:-Math.PI/2});
      });
      stage.units.forEach((unit,i)=>{
        const marker=layout.markers[i];
        const fault=['repair','repair-wait','blocked','scrap-handling'].includes(unit.state);
        const wait=['staff-wait','planned-stop','rework'].includes(unit.state);
        marker.indicator.material.color.setHex(fault?0xb64334:wait?0xd39a32:unit.state==='idle'?0x79807d:0x397755);
        if(marker.frameBay) {
          marker.phase=unit.frame;
          marker.job=unit.state==='transfer'||unit.state==='loading'?null:unit.job;
          marker.transfer=undefined;
        }
        if(marker.attendant) {
          const busy=unit.job!==null&&unit.resource==='operator'&&unit.state==='working';
          const holds=unit.heldProgress!=null&&(!marker.prep||unit.heldProgress<1-1e-8);
          marker.attendant.body.visible=busy||holds;
          marker.task=busy?unit:holds?{progress:unit.heldProgress,duration:1,remaining:0}:null;
          if(marker.prep) {
            if(!marker.task) resetPrep(marker);
            else for(const {mesh} of marker.prep.items) mesh.visible=true;
          }
          const objects=marker.tool?(marker.tool.pieces??[marker.tool]):[];
          for(const {mesh,rest} of objects) {
            if(!marker.task) mesh.position.copy(rest);
            mesh.visible=Boolean(marker.task)||!['avionics','finish'].includes(marker.stage)||unit.job===null;
          }
        }
        if(marker.tester) marker.tester.visible=unit.state==='working'&&unit.resource==='machine';
        if(unit.job!==null&&!marker.frameBay&&!['transfer','loading'].includes(unit.state)) {
          const prepComplete=marker.prep&&(unit.heldProgress>=1-1e-8||
            (unit.state==='working'&&unit.resource==='machine'&&lineInput.stages[0].touch>0));
          const model=prepComplete||['blocked','rework','scrap-handling'].includes(unit.state)?index+1:index;
          const job=placeJob(unit.job,model,V(marker.x,marker.y,marker.z));
          marker.workpiece=job.position;
          if(marker.prep) {
            showPrepShuttle(job,{y:marker.y,yaw:Math.PI/2});
            if(!marker.task&&model>0) resetPrep(marker,true);
          }
        }
      });
      const working=stage.units.some(unit=>unit.state==='working');
      const stopped=stage.units.some(unit=>['blocked','repair','repair-wait','staff-wait'].includes(unit.state));
      stageButtons[index].dataset.state=stopped?'stopped':working?'working':'idle';
      stageButtons[index].textContent=stageButtons[index].textContent.split(' · ')[0]+
        (lineInput.buffer?' · '+stage.queued+'/'+lineInput.buffer:'');
    });
    const pickup=Math.floor(snapshot.time/lineInput.pickupInterval)*lineInput.pickupInterval;
    snapshot.output.filter(item=>item.time>=pickup&&(item.slot??0)<10).slice(-10).forEach(({id,slot},i)=>{
      placeJob(id,5,partAnchor({kind:'output',slot:slot??i},5));
    });
    for(const transfer of snapshot.transfers) {
      const {from,to}=transfer;
      const model=from.kind==='dispatch'?from.stage+1:to.stage??5;
      const start=partAnchor(from,model),end=partAnchor(to,model);
      const existing=jobMeshes.get(transfer.job)?.userData.route;
      const route=existing?.start===transfer.start?existing: {
        start:transfer.start,
        prep:isPrepHandoff(from,to)?makePrepRoute(lineInput,from,to,transferAisle,parallelBayPitch):null,
        path:routeForHandoff(lineInput,from,to,start,end),
      };
      const job=placeJob(transfer.job,model,start);
      job.userData.route=route;
      transit.push({...transfer,job,model,path:route.path,prep:route.prep});
      const frame=[from,to].find(location=>location.stage===1&&['bench','dispatch'].includes(location.kind));
      if(frame) lineMarkers[1].markers[frame.slot].transfer=transfer;
    }
    for(const [id,job] of jobMeshes) if(!visible.has(id)) {
      lineJobs.remove(job);
      disposeShuttle(job);
      jobMeshes.delete(id);
    }
    needsRender=true;
  }

  function poseLine(simulatedTime) {
    const elapsed=Math.max(0,simulatedTime-lineTime);
    for(const {markers} of lineMarkers) for(const marker of markers) {
      if(marker.task) {
        const {progress,remaining,duration}=marker.task;
        const f=clamp(progress+Math.min(elapsed,remaining)/duration,0,1);
        if(marker.prep) posePrep(marker,f);
        else poseBench(marker,f);
      }
      if(marker.frameBay) {
        const phase=marker.phase;
        const time=phase?phase.time+phase.rate*Math.min(elapsed,phase.remaining):0;
        const doors=marker.transfer;
        marker.frameBay.draw(marker.job,time,doors?transportProgress(simulatedTime,doors.start,doors.end).gate:0);
      }
    }
    for(const move of transit) {
      const {job,model,path,start,end}=move;
      if(move.prep) {
        const pose=samplePrepRoute(move.prep,(simulatedTime-start)/(end-start));
        job.position.set(pose.x,pose.y+jobModels[model].userData.supportOffset,pose.z);
        showPrepShuttle(job,pose);
        continue;
      }
      const sample=transportProgress(simulatedTime,start,end);
      const position=path.getPoint(sample.position,job.position);
      const platform=position.y;
      job.position.y+=jobModels[model].userData.supportOffset;
      const {shuttle}=job.userData;
      shuttle.visible=true;
      const leavingDock=move.from.kind!=='source'&&move.from.kind!=='output';
      shuttle.rotation.y=shuttleYaw(path,sample.position,leavingDock);
      shuttle.position.y=-job.position.y;
      const frameDeparture=move.from.kind==='dispatch'&&move.from.stage===1;
      const frameArrival=move.to.kind==='bench'&&move.to.stage===1;
      const forkOffset=frameDeparture?.158*(1-ease(sample.position/.18))
        :frameArrival?.158*ease((sample.position-.82)/.18):0;
      shuttle.userData.deck.position.y=platform+forkOffset-.0105;
      const height=Math.max(.10,platform+forkOffset-.32);
      shuttle.userData.lift.position.y=.30+height/2;
      shuttle.userData.lift.scale.y=height;
    }
  }

  function createFrameBay(auto,x,z) {
    const group=new T.Group(), pairs=[];
    group.position.set(x,0,z);
    const moving=new Set([robot,operator,gate,beacon,scanLine,...Object.values(objects),...nutMarkers,...indicators,...rackScrews,
      ...clamps.flatMap(({lever,toe})=>[lever,toe])]);
    function bind(source,target) {
      pairs.push([source,target]);
      source.children.forEach((child,index)=>bind(child,target.children[index]));
    }
    for(const object of station.children) {
      if(object===workRing||object===accessGuide||object.name==='floor-label'||guides.includes(object)) continue;
      const copy=object.clone();
      group.add(copy);
      if(moving.has(object)) bind(object,copy);
    }
    const idle=new Cell({auto});
    let previousJob=null, previousTime=-1, previousGate=-1, replay=createFrameReplay(auto);
    return {
      group,
      draw(job,time,transferGate=0) {
        if(job===previousJob&&time===previousTime&&previousGate===transferGate) return;
        if(job!==previousJob&&job!==null) replay=createFrameReplay(auto);
        previousJob=job;
        previousTime=time;
        previousGate=transferGate;
        paintFrame(job===null?idle:replay.seek(time),job!==null);
        if(transferGate>0) {
          gate.rotation.y=-Math.PI/2*transferGate;
          operator.position.x+=.84*transferGate;
        }
        for(const [source,target] of pairs) {
          target.position.copy(source.position);
          target.quaternion.copy(source.quaternion);
          target.scale.copy(source.scale);
          target.material=source.material;
          target.visible=source.visible;
        }
      },
    };
  }

  function setLayout({cells,operators,bays}) {
    if (!snapshot) return;
    layout.clear();
    shiftIndicators.length=0;
    layoutColumns=Math.min(cells,2);
    layoutRows=Math.ceil(cells/layoutColumns);
    for (let index=0;index<cells;index++) {
      const bay=snapshot.clone();
      const x=(index%layoutColumns-(layoutColumns-1)/2)*8;
      const z=(Math.floor(index/layoutColumns)-(layoutRows-1)/2)*6;
      bay.position.set(x,0,z);
      layout.add(bay);
      const status=cyl(layout,x,1.9,z,.17,.08,green.clone(),16);
      shiftIndicators.push(status);
      label(`CELL ${index+1} · SHIFT TOTAL ${bays[index].good}`,x,z-2.56,layout);
    }
    // Show the shared staff once, in the access aisle.
    for (let index=0;index<operators;index++) {
      const worker=operator.clone();
      worker.position.set((index-(operators-1)/2)*.75,0,(layoutRows-1)*3+2.72);
      layout.add(worker);
    }
    if (cameraMode==='plan') setCamera('plan');
  }

  function setShiftState(states) {
    states.forEach((state,index)=>{
      const indicator=shiftIndicators[index];
      if (!indicator) return;
      const waiting=['starved','blocked','staff-wait'].includes(state.status);
      const color=waiting?0xff725b:state.resource==='operator'?0xf4bd3b:state.status==='idle'?0x52616b:0x9deb62;
      if (indicator.material.color.getHex()!==color) {
        indicator.material.color.setHex(color);
        needsRender=true;
      }
    });
  }

  const accessBounds=new T.Box3(V(...operatorAccess.min),V(...operatorAccess.max));
  const accessGuide=new T.Box3Helper(accessBounds,0x70c9e9);
  accessGuide.visible=false;
  station.add(accessGuide);

  function setSupplyPlacement(position,result,visible) {
    bin.position.fromArray(position);
    snapshot?.getObjectByName('supply-bin')?.position.fromArray(position);
    layout.traverse(object=>{
      if (object.name==='supply-bin') object.position.fromArray(position);
    });
    accessGuide.visible=visible;
    accessGuide.material.color.setHex(result.status==='clear'?0x70c9e9:0xff725b);
    needsRender=true;
  }

  const guides=Array.from({length:4},()=>{
    const guide=new T.Box3Helper(new T.Box3(),0xc4ec8b);
    guide.visible=false;
    guide.material.depthTest=false;
    guide.renderOrder=10;
    station.add(guide);
    return guide;
  });
  let selectedPart=null;
  function highlight(part) {
    selectedPart=part;
    needsRender=true;
  }

  function updateGuides() {
    for (const guide of guides) guide.visible=false;
    const keys={lower:['base'],upper:['top'],arms:['arm0','arm1','arm2','arm3']}[selectedPart];
    if (keys) {
      keys.forEach((key,index)=>{
        guides[index].box.setFromObject(objects[key]).expandByScalar(.025);
        guides[index].visible=true;
      });
      return;
    }
    const zone={
      screws:[V(1.35,.98,-.70),V(.45,.17,.34)],
      nuts:[V(fx,1.055,fz),V(.23,.10,.23)],
      output:[V(1.84,.93,.53),V(.96,.16,.94)],
    }[selectedPart];
    if (zone) {
      guides[0].box.setFromCenterAndSize(...zone);
      guides[0].visible=true;
    }
  }
  new ResizeObserver(fit).observe(host);fit();setCamera('top');

  function render(now,changed) {
    controls.update();
    motionDirty ||= changed;
    if(cameraMove) {
      const f=clamp((now-cameraMove.start)/650,0,1);
      camera.position.lerpVectors(cameraMove.from,cameraMove.to,ease(f));
      controls.target.lerpVectors(cameraMove.fromAim,cameraMove.aim,ease(f));
      camera.zoom=T.MathUtils.lerp(cameraMove.zoom,cameraMove.destinationZoom,ease(f));
      camera.updateProjectionMatrix();controls.update();
      if(f===1) cameraMove=null;
      motionDirty=true;
    }
    if (!needsRender && !motionDirty) return;
    if (!webgl && now-lastRender<33) return;
    renderer.render(scene,camera);
    const margin=84/Math.max(1,host.clientWidth)*100;
    if(cameraMode==='line') stageButtons.forEach((button,index)=>{
      const point=V((index-2)*7,1,1.5).project(camera);
      button.hidden=(lineFocusedStage!==null&&lineFocusedStage!==index)||Math.abs(point.x)>.91||Math.abs(point.y)>.86;
      button.style.left=clamp(50+point.x*50,margin,100-margin)+'%';
      button.style.top=(50-point.y*50)+'%';
    });
    const tracked=cameraMode==='line'&&jobMeshes.get(trackedFrame);
    const tagPosition=tracked&&tracked.position.clone().add(V(0,.47,0)).project(camera);
    frameTag.hidden=!tagPosition||Math.abs(tagPosition.x)>.94||Math.abs(tagPosition.y)>.94;
    if(!frameTag.hidden) {
      frameTag.style.left=clamp((tagPosition.x+1)*50,7,93)+'%';
      frameTag.style.top=(1-tagPosition.y)*50+'%';
    }
    lastRender=now;
    needsRender=false;
    motionDirty=false;
  }

  function animate(cell,now=performance.now(),simulatedTime=lineTime) {
    // Build the initial scene snapshot before pausing off-screen draws.
    if(snapshot && (!inViewport || document.hidden)) return;
    if (cameraMode==='plan'||cameraMode==='line') {
      const moving=cameraMode==='line' && !reduceMotion.matches && simulatedTime!==lastLinePose;
      if(cameraMode==='line'&&(moving||needsRender)) poseLine(reduceMotion.matches?lineTime:simulatedTime);
      lastLinePose=simulatedTime;
      render(now,moving);
      return;
    }
    const statusChanged=lastStatus!==cell.status || lastAccess!==cell.accessOpen || lastStop!==cell.stopLatched;
    const changed=statusChanged || lastTime!==cell.time;
    lastStatus=cell.status;
    lastAccess=cell.accessOpen;
    lastStop=cell.stopLatched;
    lastTime=cell.time;
    if (!changed && !needsRender && snapshot) {
      render(now,false);
      return;
    }
    paintFrame(cell,true);
    if (!snapshot) captureLayout();
    if (selectedPart) updateGuides();
    else for (const guide of guides) guide.visible=false;
    render(now,changed);
  }

  function paintFrame(cell,hasKit) {
    operator.visible=true;
    const op=cell.op;
    const executing=cell.inFlight;
    const gripAt=op?.resource==='operator'&&parts.includes(op.key)? .29:gripFraction;
    const f=op?clamp(cell.elapsed/op.duration,0,1):0;
    const delivery=partDelivery;
    const handling=handlingFrame(f,gripAt,delivery);
    const carry=handling.travel;
    const outputOffset=V(1.68,0,.13);
    const transfer=V(0,0,0);
    if (cell.parts.top==='output') transfer.copy(outputOffset);
    else if (op?.key==='unload' && executing) {
      carryPart(transfer,fixturePoint,fixturePoint.clone().add(outputOffset),carry,.26).sub(fixturePoint);
    }
    for(const key of parts){
      const obj=objects[key], placed=cell.parts[key]!=='tray', pos=placement[key];
      obj.visible=hasKit||key!=='base';
      obj.position.copy(placed?pos:inputs[key]);
      const ai=key.startsWith('arm')?Number(key.at(-1)):-1;
      obj.rotation.y=ai<0?0:placed?-angles[ai]:0;
      if(executing && op.key===key && !placed) {
        carryPart(obj.position,inputs[key],pos,carry,.18);
        if(ai>=0) obj.rotation.y=-angles[ai]*ease((carry-.2)/.58);
      }
      if (placed) obj.position.add(transfer);
    }
    for(let i=0;i<16;i++){
      const nut=nutMarkers[i];
      nut.visible=cell.nuts[i]==='fixture'||cell.nuts[i]==='joint'||executing&&op.key==='prepare'&&(i+1)/16<=f;
      nut.position.set(jointLocations[i].x,fy-.007,jointLocations[i].z).add(transfer);
      const head=indicators[i];head.visible=cell.parts.top!=='tray';
      head.material=cell.held?.joint===i?red:cell.accepted.has(i)?green:white;
      head.position.copy(jointLocations[i]).add(transfer);
      rackScrews[i].visible=cell.screw!==i && !cell.accepted.has(i);
    }
    const clampAmount=cell.clamped?1:executing&&op.key==='clamp'?ease(f):0;
    clamps.forEach(({lever,toe,sign})=>{
      lever.rotation.y=sign*Math.PI/2*(1-clampAmount);
      toe.position.x=fx+sign*(.29-.06*clampAmount);
      toe.rotation.z=sign*(1-clampAmount)*.9;
    });
    beacon.material=cell.stopLatched||cell.status==='held'?red:
      ['waiting','paused'].includes(cell.status)?yellow:green;
    const previous=cell.cycle[cell.index-1];
    const exitStart=previous?.key==='unload'?workerOutput:workerApproach;
    const access=accessMotion(executing?op.key:null,f,cell.accessOpen,exitStart);
    gate.rotation.y=-Math.PI/2*access.gate;
    scanLine.visible=executing&&op.key==='inspect';
    scanLine.position.z=fz-.10+.20*ease(f);
    tip.copy(home);
    if (executing) {
      if (op.resource==='robot' && (parts.includes(op.key)||op.key==='unload')) {
        const unloading=op.key==='unload';
        const piece=unloading?'top':op.key;
        const pickup=(unloading?placement.top:inputs[piece]).clone().add(grasp);
        const gripPoint=objects[piece].position.clone().add(grasp);
        if(f<gripFraction) carryPart(tip,home,pickup,f/gripFraction,.12);
        else if(handling.attached) tip.copy(gripPoint);
        else carryPart(tip,gripPoint,home,(f-partDelivery)/(1-partDelivery),.10);
      }
      fasteningPose(tip,op,previous,f);
    }
    const operatorTask=op?.resource==='operator' && !['enter','exit'].includes(op.key);
    const operatorWorking=executing&&operatorTask;
    const workPoint=V(fx,fy+.045,fz);
    if (operatorWorking) {
      if (op.key==='unload') workPoint.copy(objects.top.position);
      else if (parts.includes(op.key)) workPoint.copy(objects[op.key].position);
      else if (op.key==='prepare'||op.key==='wire') {
        const targets=op.key==='prepare'?jointLocations:parts.slice(1,5).map(key=>placement[key]);
        const sample=Math.min(f*targets.length,targets.length-1);
        workPoint.lerpVectors(targets[Math.floor(sample)],targets[Math.ceil(sample)],ease(sample%1));
      }
    }
    operator.position.set(access.x,0,access.z);
    let stride=access.stride;
    if(operatorWorking && parts.includes(op.key)) {
      const pickup=V(inputs[op.key].x,0,1.14);
      const approach=ease(f/gripAt);
      const carried=ease((carry-.20)/.60);
      operatorCarryStance(operator.position,workerApproach,pickup,f,handling,gripAt);
      stride=workerApproach.distanceTo(pickup)*(approach+carried);
    } else if(operatorWorking&&op.key==='unload') {
      const travel=ease((carry-.20)/.60);
      operator.position.lerpVectors(workerApproach,workerOutput,travel);
      stride=workerApproach.distanceTo(workerOutput)*travel;
    }
    operator.rotation.y=access.facing;
    const workingLean=operatorWorking?operatingLean*handling.reach:0;
    leanBody([torso,head,helmet],workingLean);
    for (const {sign,atShoulder,sleeve,forearm,glove,hip,thigh,shin,foot} of workerLimbs) {
      // During travel the feet alternate. Each stride starts and ends at the neutral stance.
      const phase=stride*Math.PI*4+(sign===1?Math.PI:0);
      const walking=operatorWorking&&([...parts,'unload'].includes(op.key))||executing&&['enter','exit'].includes(op.key);
      const walk=walking?walkingEnvelope(op.key,f,carry,gripAt,previous?.key==='unload'):0;
      const swing=Math.sin(phase)*.15*walk, lift=Math.max(0,Math.cos(phase))*.075*walk;
      const ankle=V(sign*.069,.08+lift,swing), knee=V(sign*.069,.55+lift/2,swing/2+.07*walk);
      setLine(thigh,hip,knee);
      setLine(shin,knee,ankle);
      foot.position.set(ankle.x,ankle.y-.04,ankle.z+.038);
      const reaching=op?.key==='prepare'?ease(f/.16)*(1-ease((f-.86)/.14)):op?.key==='wire'?ease(Math.sin(Math.PI*f)*3):
        handling.reach;
      const reach=operatorWorking?reaching:0;
      const atHand=V(sign*.16,1.05,.12-swing*.38);
      if (operatorWorking) atHand.lerp(gloveTarget(V(0,0,0),operator.position,workPoint,sign),reach);
      setHand({atShoulder,sleeve,forearm,glove},atHand,workingLean);
    }
    workRing.visible=executing;
    if (executing) {
      workRing.position.copy(op.joint!==undefined?jointLocations[op.joint]:operatorWorking?workPoint:V(fx,fy+.04,fz));
      workRing.position.y+=.012;
      const radius=op.joint!==undefined?.018:.082;
      workRing.scale.setScalar(radius);
    }
    poseRobot(rig,tip);
    rotorMark.rotation.y=shoulder.rotation.y;
    toolSpin.rotation.y=executing&&['run','tighten'].includes(op.key)?f*Math.PI*16:0;
    bit.visible=cell.driver;jaw1.visible=jaw2.visible=!cell.driver;
    heldScrew.visible=cell.screw!==null;
    const rotatingPart=executing&&op.resource==='robot'&&parts.includes(op.key);
    tool.rotation.y=rotatingPart?objects[op.key].rotation.y*(1-ease((f-delivery)/(1-delivery))):0;
    const jawGap=executing&&op.resource==='robot'&&(parts.includes(op.key)||op.key==='unload')
      ? .043-.018*ease(f/gripFraction)+.018*ease((f-partDelivery)/(1-partDelivery)) : .033;
    jaw1.position.x=-jawGap;jaw2.position.x=jawGap;
  }

  function captureLayout() {
    // Reuse the existing frame meshes for recognizable workpieces at line scale.
    for(let stage=0;stage<=5;stage++) {
      const model=new T.Group();
      for(const key of parts) {
        if(key!=='base' && stage<2) continue;
        const mesh=objects[key].clone();
        mesh.visible=true;
        mesh.position.copy(placement[key]).sub(V(fx,fy,fz));
        if(key.startsWith('arm')) mesh.rotation.y=-angles[Number(key.at(-1))];
        model.add(mesh);
        if(key==='base'&&stage===0) {
          for(const name of prepSteps.slice(0,-1)) mesh.remove(mesh.getObjectByName(name));
        }
      }
      if(stage>=3) box(model,0,.094,0,.052,.026,.042,blue);
      if(stage===5) {
        for(const angle of angles) {
          const prop=box(model,Math.cos(angle)*.25,.091,Math.sin(angle)*.25,.13,.008,.022,steel);
          prop.rotation.y=-angle+.3;
        }
      }
      if(stage<=1) {
        const {palletWidth,palletDepth,palletThickness}=prepCarrier;
        box(model,0,-prepSupportOffset+palletThickness/2,0,palletWidth,palletThickness,palletDepth,blue);
        box(model,0,-prepSupportOffset+.145,0,.038,.22,.046,carrierEdge);
      }
      model.userData.supportOffset=-new T.Box3().setFromObject(model).min.y;
      jobModels.push(model);
    }
    snapshot=new T.Group();
    for (const object of station.children) {
      if (object!==workRing && object!==scanLine && object!==accessGuide && object.name!=='station-operator' && object.name!=='floor-label' && !guides.includes(object)) {
        const copy=object.clone();
        snapshot.add(copy);
      }
    }
  }
  return {animate,setCamera,setLayout,highlight,setSupplyPlacement,setShiftState,setLineLayout,setLineState,focusLineStage,trackFrame,setStationSelection(handle){stationSelection=handle;}};
}
