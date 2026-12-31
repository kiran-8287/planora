import React, { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Maximize, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { buildRoom } from './roomModel.js';
import './Isometric.css';

function preview(canvas, floor, report, compact) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene();
  const model=buildRoom(floor);
  scene.add(model.root);
  const bounds=new T.Box3().setFromObject(model.root);
  const center=bounds.getCenter(new T.Vector3());
  const size=bounds.getSize(new T.Vector3());
  const radius=Math.max(1,size.length());
  center.y=bounds.min.y+size.y*.39;
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,radius*10);
  const controls=new OrbitControls(camera,canvas);
  controls.minPolarAngle=.12;
  controls.maxPolarAngle=Math.PI*.47;
  controls.minZoom=.25;
  controls.maxZoom=9;
  controls.zoomToCursor=true;
  controls.rotateSpeed=.65;
  controls.enableZoom=true;
  controls.enablePan=!compact;
  // Leave page scrolling available over the landing-page example.
  function keepPageScroll(e) { if(compact) e.stopImmediatePropagation(); }
  canvas.addEventListener('wheel',keepPageScroll,true);
  const sun=new T.DirectionalLight('#fff4e3',2.25);
  sun.position.copy(center).add(new T.Vector3(-.55,1,.48).multiplyScalar(radius));
  sun.target.position.copy(center);
  sun.castShadow=true;
  const edge=radius*.73;
  Object.assign(sun.shadow.camera,{left:-edge,right:edge,top:edge,bottom:-edge,near:.01,far:radius*3});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(compact?1024:2048);
  sun.shadow.bias=-.00018;
  sun.shadow.normalBias=.009;
  scene.add(sun,sun.target,new T.HemisphereLight('#fffdf5','#e7dacb',1.88));
  const ground=new T.Mesh(new T.PlaneGeometry(radius*4,radius*4),new T.ShadowMaterial({opacity:.15}));
  ground.rotation.x=-Math.PI/2;
  ground.position.set(center.x,bounds.min.y-.006,center.z);
  ground.receiveShadow=true;
  scene.add(ground);

  let mode='Cutaway', frame=0, spin=0;
  function draw() {
    frame=0;
    const direction=camera.position.clone().sub(controls.target).normalize();
    for(const wall of model.walls) {
      const high=mode==='Full' || (mode==='Cutaway' && (wall.standalone || wall.nx*direction.x+wall.nz*direction.z<-.025));
      if(high!==wall.full.visible || wall.low.visible===high) renderer.shadowMap.needsUpdate=true;
      wall.full.visible=high;
      wall.low.visible=!high;
    }
    renderer.render(scene,camera);
    report(Math.round(camera.zoom*100));
  }
  function schedule() { if(!frame) frame=requestAnimationFrame(draw); }
  function fit() {
    cancelAnimationFrame(spin);
    camera.zoom=1;
    controls.target.copy(center);
    camera.position.copy(center).add(new T.Vector3(.56,.92,1).normalize().multiplyScalar(radius*2));
    camera.updateProjectionMatrix();
    controls.update();
    schedule();
  }
  function resize() {
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height) return;
    renderer.setSize(width,height,false);
    const diagonal=Math.hypot(size.x,size.z);
    const half=Math.max(.3,diagonal*height/width,diagonal*.67+size.y*.8)*.55;
    camera.top=half; camera.bottom=-half;
    camera.right=half*width/height; camera.left=-camera.right;
    camera.updateProjectionMatrix();
    schedule();
  }
  const stop=()=>cancelAnimationFrame(spin);
  function rotate(sign) {
    stop();
    const offset=camera.position.clone().sub(controls.target);
    const start=performance.now();
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:320;
    function tick(now) {
      const p=duration ? Math.min(1,(now-start)/duration) : 1;
      const angle=sign*Math.PI/4*p*p*(3-2*p);
      camera.position.copy(offset).applyAxisAngle(new T.Vector3(0,1,0),angle).add(controls.target);
      controls.update();
      if(p<1) spin=requestAnimationFrame(tick);
    }
    spin=requestAnimationFrame(tick);
  }
  function zoom(direction) {
    camera.zoom=T.MathUtils.clamp(camera.zoom*1.25**direction,controls.minZoom,controls.maxZoom);
    camera.updateProjectionMatrix();
    controls.update();
    schedule();
  }
  controls.addEventListener('change',schedule);
  controls.addEventListener('start',stop);
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  renderer.shadowMap.needsUpdate=true;
  fit(); resize();
  return {fit,rotate,zoom,walls(value){mode=value;schedule();},dispose(){
    canvas.removeEventListener('wheel',keepPageScroll,true);
    observer.disconnect(); controls.dispose(); stop(); cancelAnimationFrame(frame);
    model.dispose(); sun.shadow.dispose(); ground.geometry.dispose(); ground.material.dispose();
    renderer.dispose();
  }};
}

export async function renderIsometricJpeg(floor, width = 1800, height = 1100) {
  const canvas = window.document.createElement('canvas');
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('The isometric export size is invalid.');
  }
  if (!floor.walls.length && !floor.rooms.some(room => room.closed !== false) &&
      !floor.items.some(item => !item.hidden)) {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Isometric export is unavailable in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#62665e';
    context.font = '600 28px Inter, Arial, sans-serif';
    context.textAlign = 'center';
    context.fillText('No walls or furniture to show on this floor.', width / 2, height / 2);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(value => value
        ? resolve(value)
        : reject(new Error('The isometric view could not be encoded.')), 'image/jpeg', .92);
    });
    return { data: new Uint8Array(await blob.arrayBuffer()), width, height };
  }
  let renderer;
  let model;
  let sun;
  let ground;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;

    const scene = new T.Scene();
    scene.background = new T.Color('#ffffff');
    model = buildRoom(floor);
    scene.add(model.root);
    const bounds = new T.Box3().setFromObject(model.root);
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const radius = Math.max(1, size.length());
    center.y = bounds.min.y + size.y * .39;

    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .01, radius * 10);
    camera.position.copy(center).add(new T.Vector3(.56, .92, 1).normalize().multiplyScalar(radius * 2));
    camera.lookAt(center);
    const diagonal = Math.hypot(size.x, size.z);
    const half = Math.max(.3, diagonal * height / width, diagonal * .67 + size.y * .8) * .55;
    camera.top = half;
    camera.bottom = -half;
    camera.right = half * width / height;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();

    const sunLight = new T.DirectionalLight('#fff4e3', 2.25);
    sunLight.position.copy(center).add(new T.Vector3(-.55, 1, .48).multiplyScalar(radius));
    sunLight.target.position.copy(center);
    sunLight.castShadow = true;
    const edge = radius * .73;
    Object.assign(sunLight.shadow.camera, { left: -edge, right: edge, top: edge, bottom: -edge, near: .01, far: radius * 3 });
    sunLight.shadow.camera.updateProjectionMatrix();
    sunLight.shadow.mapSize.setScalar(2048);
    sunLight.shadow.bias = -.00018;
    sunLight.shadow.normalBias = .009;
    sun = sunLight;
    scene.add(sunLight, sunLight.target, new T.HemisphereLight('#fffdf5', '#e7dacb', 1.88));

    ground = new T.Mesh(new T.PlaneGeometry(radius * 4, radius * 4), new T.ShadowMaterial({ opacity: .15 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(center.x, bounds.min.y - .006, center.z);
    ground.receiveShadow = true;
    scene.add(ground);

    const direction = camera.position.clone().sub(center).normalize();
    for (const wall of model.walls) {
      const high = wall.standalone || wall.nx * direction.x + wall.nz * direction.z < -.025;
      wall.full.visible = high;
      wall.low.visible = !high;
    }
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(value => value
        ? resolve(value)
        : reject(new Error('The isometric view could not be encoded.')), 'image/jpeg', .92);
    });
    return { data: new Uint8Array(await blob.arrayBuffer()), width, height };
  } catch (error) {
    if (error instanceof Error && /webgl/i.test(error.message)) {
      throw new Error('Isometric export requires WebGL 2, which is unavailable in this browser.');
    }
    throw error;
  } finally {
    model?.dispose();
    sun?.shadow.dispose();
    ground?.geometry.dispose();
    ground?.material.dispose();
    renderer?.dispose();
  }
}

export default function Isometric({floor,compact=false,action}) {
  const canvas=useRef(null);
  const api=useRef(null);
  const [mode,setMode]=useState('Cutaway');
  const [zoom,setZoom]=useState(100);
  const [error,setError]=useState(false);
  const empty=!floor.walls.length&&!floor.rooms.some(r=>r.closed!==false)&&!floor.items.some(item=>!item.hidden);
  useEffect(()=>{
    if(empty) return;
    const node=canvas.current;
    try {
      api.current=preview(node,floor,setZoom,compact);
      setMode('Cutaway');
      setError(false);
    } catch(e) {
      console.error(e);
      setError(true);
    }
    return ()=>{api.current?.dispose();api.current=null;};
  },[floor,compact,empty]);
  useEffect(()=>{if(action?.type==='fit') api.current?.fit();},[action]);
  function keys(event) {
    const fn={ArrowLeft:()=>api.current.rotate(-1),ArrowRight:()=>api.current.rotate(1),
      '+':()=>api.current.zoom(1),'=':()=>api.current.zoom(1),'-':()=>api.current.zoom(-1),Home:()=>api.current.fit()}[event.key];
    if(fn && api.current) {event.preventDefault();fn();}
  }
  return <div className={'model-stage'+(compact?' model-compact':'')}>
    {!empty && <canvas ref={canvas} tabIndex="0" onKeyDown={keys} aria-label={floor.name+' 3D view. Drag to orbit, left and right arrows to rotate, plus and minus to zoom.'}/>}
    {empty||error ? <p className="model-message">{empty?'Add a room, wall or furniture in 2D to preview this floor.':'3D preview requires WebGL 2. Enable hardware acceleration or return to the 2D plan.'}</p> :
      <div className="model-controls">
        {!compact && <div className="wall-modes" role="group" aria-label="Wall visibility">
          <strong>Walls</strong>
          {['Cutaway','Full','Low'].map(label=><button key={label} aria-pressed={label===mode}
            onClick={()=>{setMode(label);api.current?.walls(label);}}>{label}</button>)}
        </div>}
        <div className="orbit-tools">
          <button aria-label="Rotate left" onClick={()=>api.current?.rotate(-1)}><RotateCcw/></button>
          <button aria-label="Rotate right" onClick={()=>api.current?.rotate(1)}><RotateCw/></button>
          <button aria-label="Zoom out" disabled={zoom<=25} onClick={()=>api.current?.zoom(-1)}><Minus/></button>
          <output>{zoom}%</output>
          <button aria-label="Zoom in" disabled={zoom>=900} onClick={()=>api.current?.zoom(1)}><Plus/></button>
          <button aria-label="Fit room" title="Reset camera" onClick={()=>api.current?.fit()}><Maximize/></button>
        </div>
      </div>}
  </div>;
}
