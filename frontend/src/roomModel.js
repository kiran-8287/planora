import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finish } from './Finishes.jsx';
import { pointInPolygon, wallLength } from './planner/model.ts';
import { buildFurniture } from './roomFurniture.js';

// Scene units are metres. Plan (x, y) becomes (x, z), leaving y for elevation.
function swatch(texture, color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0,0,512,512);
  let seed = 71;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function plank(x,y,w,h) {
    ctx.fillStyle = noise() > .5 ? '#fff8d527' : '#76380b0d';
    ctx.fillRect(x,y,w,h);
    ctx.strokeStyle = '#592d0f47';
    ctx.strokeRect(x,y,w,h);
    for(let i=0;i<10;i++) {
      ctx.fillStyle = i%2 ? '#fffbe739' : '#54280517';
      ctx.fillRect(x+noise()*w*.6,y+noise()*h,w*.35,1.3);
    }
  }
  if (texture === 'oak') {
    for(let i=0;i<8;i++) {
      const offset = i%2 ? -160 : 0;
      plank(offset,64*i,352,64);
      plank(offset+352,64*i,160,64);
      if(offset) plank(352,64*i,160,64);
    }
  } else if(texture==='parquet') {
    for(let i=0;i<4;i++) {
      for(let j=0;j<4;j++) plank(0,j*64,256,64);
      ctx.translate(512,0); ctx.rotate(Math.PI/2);
    }
  } else if(texture==='tile'||texture==='check'||texture==='brick') {
    const h=texture==='brick'?32:128;
    ctx.lineWidth=texture==='brick'?3:5;
    for(let i=0;i<512/h;i++) for(let j=-1;j<4;j++) {
      const x=j*128+(h===32 && i%2?64:0);
      ctx.fillStyle=texture==='check' && (i+j)%2 ? '#fff9ed' : noise()>.5?'#ffffff0a':'#25130209';
      ctx.fillRect(x,i*h,128,h);
      ctx.strokeStyle=texture==='check'?'transparent':'#fff6e8aa';
      ctx.strokeRect(x,i*h,128,h);
    }
  } else if(texture==='stripe') {
    ctx.fillStyle='#ffffff60';
    for(let i=0;i<512;i+=64) ctx.fillRect(i,0,24,512);
  } else if(texture==='linen') {
    ctx.fillStyle='#fff5df27';
    for(let i=0;i<512;i+=6) { ctx.fillRect(i,0,2,512); ctx.fillRect(0,i,512,2); }
  } else if(texture==='stone') {
    for(let i=0;i<1600;i++) {
      ctx.fillStyle=i%2?'#ffffff52':'#30272035';
      ctx.fillRect(noise()*512,noise()*512,noise()*7,noise()*6);
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

export function buildRoom(floor) {
  const root=new T.Group();
  const walls=[];
  const materials=new Map();
  const geometries=new Set();
  function mat(color, texture='plain') {
    if(typeof color!=='string') return color;
    const key = color+texture;
    if(!materials.has(key)) {
      const map=texture==='plain'? null:swatch(texture,color);
      materials.set(key,new T.MeshStandardMaterial({color:map?'white':color,map,roughness:.84}));
    }
    return materials.get(key);
  }
  function mesh(parent,geometry,paint,x,y,z) {
    geometries.add(geometry);
    const object=new T.Mesh(geometry,mat(paint));
    object.position.set(x,y,z);
    object.castShadow=object.receiveShadow=true;
    parent.add(object);
    return object;
  }
  function box(parent,w,h,d,x,y,z,paint,r=0) {
    const geo=r ? new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)) : new T.BoxGeometry(w,h,d);
    if(paint.map) {
      const {uv,position,normal}=geo.attributes;
      for(let i=0;i<uv.count;i++) {
        const side = Math.abs(normal.getX(i))>.7;
        const top = Math.abs(normal.getY(i))>.7;
        uv.setXY(i,(side?position.getZ(i):position.getX(i))/1.6,(top?position.getZ(i):position.getY(i))/1.6);
      }
    }
    return mesh(parent,geo,paint,x,y,z);
  }
  for(const room of floor.rooms) {
    if(room.closed===false) continue;
    const {texture,color}=finish('room',room);
    const shape = new T.Shape(room.points.map(p=>new T.Vector2(p.x/1000,-p.y/1000)));
    const slab = new T.ExtrudeGeometry(shape,{depth:.14,bevelEnabled:false});
    const uv = slab.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/1.6,uv.getY(i)/1.6);
    mesh(root,slab,[mat(color,texture),mat('#ab8561')],0,-.14,0).rotation.x=-Math.PI/2;
  }
  for(const wall of floor.walls) {
    const length=wallLength(wall)/1000, thick=wall.thickness/1000;
    const angle=Math.atan2(wall.y2-wall.y1,wall.x2-wall.x1);
    const group=new T.Group();
    group.position.set(wall.x1/1000,0,wall.y1/1000);
    group.rotation.y=-angle;
    root.add(group);
    const full=new T.Group(), low=new T.Group();
    group.add(full,low);
    const style=finish('wall',wall);
    const paint=mat(wall.color || '#f7efde',style.texture);
    const cap=mat(style.color);
    const H=(wall.height ?? 2700)/1000;
    const cut=Math.min(.22,H);
    const openingScale=Math.min(1,H/2.4);
    function span(a,b,bottom,top,target=full) {
      if(b-a<.0001 || top<=bottom) return;
      const height=top-bottom;
      box(target,b-a,height,thick,(a+b)/2,bottom+height/2,0,paint);
      if(top===H || target===low) box(target,b-a,.026,thick+.008,(a+b)/2,top+.013,0,cap);
      if(!bottom) box(target,b-a,.085,thick+.022,(a+b)/2,.043,0,'#bda98f');
    }
    const railing = H===1.1 && floor.rooms.some(room=>room.name==='Balcony' &&
      pointInPolygon({x:(wall.x1+wall.x2)/2,y:(wall.y1+wall.y2)/2},room.points));
    function solid(a,b) {
      span(a,b,0,cut,low);
      if (!railing) return span(a,b,0,H);
      span(a,b,0,cut);
      const n = Math.ceil((b-a)/.115);
      for (let i=0;i<=n;i++) {
        box(full,.022,H-cut,.025,a+(b-a)*i/n,(H+cut)/2,0,paint);
      }
      box(full,b-a,.055,.075,(a+b)/2,H-.0275,0,cap);
    }
    let cursor=-thick/2;
    const holes=floor.openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.offset-b.offset);
    for(const hole of holes) {
      const x=hole.offset/1000, w=hole.width/1000, a=x-w/2,b=x+w/2;
      solid(cursor,a);
      if(hole.type==='window') {
        const sill=hole.sillHeight!=null?hole.sillHeight/1000:.84*openingScale;
        const windowHeight=hole.height!=null?hole.height/1000:1.44*openingScale;
        const head=sill+windowHeight;
        span(a,b,0,sill); span(a,b,0,cut,low);
        span(a,b,head,H);
        const frame=new T.Group();
        full.add(frame);
        const glass=mat('#a0d5de');
        glass.transparent=true; glass.opacity=.38; glass.depthWrite=false;
        box(frame,w,windowHeight,.018,x,sill+windowHeight/2,0,glass).castShadow=false;
        for(const pos of [a+.025,x,b-.025]) box(frame,.05,windowHeight,.08,pos,sill+windowHeight/2,0,'#527676');
        for(const y of [sill+.01,head-.01]) box(frame,w,.06,thick+.1,x,y,0,'#fff9ed');
      } else if(hole.type==='door') {
        const doorHeight=hole.height!=null?hole.height/1000:2.12*openingScale;
        span(a,b,doorHeight,H);
        const frame=new T.Group();
        full.add(frame);
        for(const pos of [a,b]) box(frame,.055,doorHeight,thick+.024,pos,doorHeight/2,0,'#bc9269');
        const hinge=new T.Group();
        const left=hole.hinge!=='right';
        hinge.position.x=left?a:b;
        hinge.rotation.y=(hole.swing==='outward'?1:-1)*(left?1:-1)*1.2;
        frame.add(hinge);
        const sign=left?1:-1;
        const leafHeight=Math.max(.035,doorHeight-.085);
        box(hinge,w,leafHeight,.044,sign*w/2,doorHeight/2-.015,0,mat('#cf9e6d','oak'));
        box(hinge,.095,.042,.15,sign*w*.87,doorHeight*.47,0,'#473a2f');
      }
      cursor=b;
    }
    solid(cursor,length+thick/2);
    const nx=-Math.sin(angle), nz=Math.cos(angle);
    const inside=sign=>floor.rooms.some(room=>room.closed!==false && pointInPolygon({
      x:(wall.x1+wall.x2)/2+sign*nx*10, y:(wall.y1+wall.y2)/2+sign*nz*10
    },room.points));
    const front=inside(1),back=inside(-1);
    const side=Number(back)-Number(front);
    walls.push({full,low,standalone:railing || (!front && !back),nx:nx*side,nz:nz*side});
  }
  const ceilingHeight=floor.walls.reduce((height,wall)=>Math.max(height,(wall.height??2700)/1000),
    floor.walls.length?0:2.7);
  for(const item of floor.items) {
    if(!item.hidden) buildFurniture(root,item,{box,mesh,mat,ceilingHeight});
  }
  return {root, walls, dispose(){
    for(const g of geometries) g.dispose();
    for(const material of materials.values()) { material.map?.dispose(); material.dispose(); }
  }};
}
