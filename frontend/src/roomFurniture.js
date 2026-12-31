import * as T from 'three';
import { finish } from './Finishes.jsx';

// Local x/z dimensions are fractions of the item's editable footprint.
// Each piece is assembled at a natural height, then scaled to the inspector value.
export function buildFurniture(root,item,{box,mesh,mat,ceilingHeight=2.7}) {
  const g=new T.Group();
  const w=item.width/1000,d=item.depth/1000;
  g.position.set(item.x/1000+w/2,(item.elevation??0)/1000,item.y/1000+d/2);
  g.rotation.y=-item.rotation*Math.PI/180;
  if(item.flipX) g.scale.x=-1;
  root.add(g);
  const t=item.type, name=(item.variant||item.name).toLowerCase();
  const {color,texture}=finish('item',item);
  const paint=mat(color,texture), wood=mat('#b77b4e','oak'), cream='#fff4db', ink='#344846', steel='#98afaf';
  const trim=mat('#'+new T.Color(color).multiplyScalar(.58).getHexString());
  const b=(x,z,y,width,depth,h,m=paint,r=0)=>box(g,w*width,h,d*depth,w*x,y+h/2,d*z,m,r);
  function round(x,z,y,width,depth,h,m,top=1) {
    const part=mesh(g,new T.CylinderGeometry(.5*top,.5,h,24),m,w*x,y+h/2,d*z);
    part.scale.set(width*w,1,depth*d);
    return part;
  }
  function legs(h,spread=.39) {
    for(const x of [-spread,spread]) for(const z of [-spread,spread])
      b(x,z,0,.065,.065,h,wood);
  }
  function plant(x,z,y,size) {
    round(x,z,y,size/w,size/d,size*.75,'#b9714d',1.22);
    round(x,z,y+size*.75,size/w,size/d,.012,'#594338');
    for(let i=0;i<13;i++) {
      const a=i*2.4;
      const height=size*(.78+i%4*.17);
      const leaf=mesh(g,new T.SphereGeometry(1,10,8),[paint,'#397357','#89a855'][i%3],
        w*x+Math.sin(a)*size*.57,y+size*.72+height*.62,d*z+Math.cos(a)*size*.57);
      leaf.scale.set(.26*size,height*.78,.095*size);
      leaf.rotation.order='YXZ'; leaf.rotation.y=a; leaf.rotation.x=.28+(i%5)*.19;
    }
  }
  if(/rug|mat/.test(t)) {
    const rug=/round|circular/.test(name)?round:b;
    rug(0,0,.002,1,1,.014,paint);
    rug(0,0,.016,.95,.95,.002,cream);
    rug(0,0,.018,.92,.92,.002,paint);
  } else if(/sofa|armchair/.test(t)) {
    const l=t==='l_sofa', depth=l?.46:1, back=-.5+depth/2;
    const count=t==='armchair'?1:w<2?2:3;
    legs(.13);
    b(0,back,.1,1,depth,.24,trim,.058);
    b(0,-.5+depth*.12,.27,.97,depth*.24,.57,paint,.085);
    for(let i=0;i<count;i++){
      const x=-.4+(i+.5)*.8/count;
      b(x,back+depth*.1,.32,.8/count-.009,depth*.75,.16,paint,.052);
      b(x,-.5+depth*.23,.46,.8/count-.013,depth*.2,.42,paint,.075).rotation.x=-.14;
    }
    for(const side of [-1,1]){
      b(side*.449,back,.27,.102,depth*.96,.39,paint,.05);
      if(count>1 || side===-1) {
        const pillow=b(side*.30,back,.48,Math.min(.38/w,.34),.16*depth,.35,side===1?'#f3ac72':cream,.07);
        pillow.rotation.set(-.23,side*-.35,side*.16);
      }
    }
    if(l) {
      b(-.29,.23,.1,.42,.54,.23,trim,.045);
      b(-.29,.23,.33,.42,.54,.15,paint,.04);
    }
  } else if(/bed/.test(t)) {
    b(0,0,0,1,1,.26,wood,.035);
    b(0,-.47,0,1,.06,.91,wood,.035);
    b(0,.015,.26,.98,.95,.21,cream,.06);
    b(0,.14,.42,1,.72,.14,paint,.046);
    b(0,-.19,.53,.99,.09,.06,cream,.02);
    b(0,.35,.55,1,.17,.026,trim,.01);
    for(const x of w>1.15?[-.24,.24]:[0]) b(x,-.33,.47,w>1.15?.42:.7,.17,.13,'#fffdf4',.06);
  } else if(/plant/.test(t)) {
    plant(0,0,0,Math.min(w,d)*.46);
  } else if(/toilet/.test(name)||t==='toilet') {
    round(0,.08,0,.64,.56,.39,paint,1.3);
    round(0,.08,.39,.91,.72,.06,cream);
    round(0,.08,.45,.61,.53,.01,steel);
    b(0,-.35,0,.94,.29,.79,paint,.05);
  } else if(/chair|stool|bench/.test(t)) {
    const seat = t==='stool' && /counter/i.test(name) ? .57 : .4;
    legs(seat);
    if(seat > .4) b(0,.39,.19,.8,.07,.03,wood);
    b(0,0,seat,1,.93,.09,paint,.04);
    if(t!=='stool') b(0,-.44,.45,.95,.12,.47,paint,.03);
  } else if(/table|desk/.test(t)) {
    const short=t==='coffee_table', dining=t==='dining_table', height=short?.39:.73;
    if(/round|cafe/.test(name)) {
      round(0,0,0,.28,.28,height,trim);
      round(0,0,height,1,1,.065,paint);
    } else {
      legs(height,dining?.26:.39);
      b(0,0,height,1,dining?.68:1,.075,paint,.024);
    }
    if(dining) {
      for(const x of (/table for six/.test(name) ? [-.32,0,.32] : [-.28,.28])) for(const side of [-1,1]) {
        b(x,side*.36,0,.16,.14,.4,wood);
        b(x,side*.36,.4,.21,.25,.075,cream,.03);
        b(x,side*.47,.42,.21,.06,.42,wood,.02);
        round(x,side*.18,height+.075,.145,.22,.02,cream);
      }
    }
    if(short) {
      b(-.18,0,height+.075,.24,.45,.032,cream).rotation.y=.19;
      round(.22,0,height+.075,.12,.22,.13,'#ba7947');
      round(.22,0,height+.205,.16,.27,.1,'#58835e');
    } else if(!dining) {
      b(0,-.24,.8,.07,.07,.34,ink);
      b(0,-.25,1,.58,.065,.38,ink,.02);
      b(0,.14,.81,.35,.24,.03,cream);
    }
  } else if(/nightstand/.test(t)) {
    b(0,0,0,1,1,.48,paint,.025);
    b(0,.5,.25,.25,.04,.03,ink);
    round(0,0,.48,.09,.09,.29,wood);
    round(0,0,.68,.61,.61,.23,'#ffe4a3',.69);
  } else if(/lamp/.test(t) && !/chandelier|track lights|wall sconce|air purifier tower|vapor humidifier|standing air fan/.test(name)) {
    round(0,0,0,.72,.72,.06,ink);
    round(0,0,.06,.06,.06,1.34,ink);
    round(0,0,1.34,1,1,.37,paint,.7);
  } else if(t==='ceiling_light'||/chandelier/.test(name)) {
    b(0,0,ceilingHeight-.12,.3,.3,.035,steel);
    b(0,0,ceilingHeight-.43,.045,.045,.31,ink);
    round(0,0,ceilingHeight-.27,.6,.6,.18,paint,.35);
  } else if(t==='track_light'||/track lights/.test(name)) {
    b(0,0,ceilingHeight-.09,1,.11,.035,steel);
    for(const x of [-.32,0,.32]) {
      b(x,0,ceilingHeight-.34,.13,.13,.23,ink);
      round(x,0,ceilingHeight-.24,.19,.19,.12,paint,.42);
    }
  } else if(t==='wall_sconce'||/wall sconce/.test(name)) {
    b(0,0,1.4,.64,.12,.22,steel,.025);
    b(0,0,1.62,.49,.18,.13,paint,.04);
  } else if(t==='wall_ac'||/ac split unit/.test(name)) {
    b(0,0,1.72,.98,.3,.27,paint,.035);
    b(0,.48,1.76,.72,.025,.12,steel);
  } else if(t==='radiator'||/radiator/.test(name)) {
    b(0,0,.12,.98,.2,.66,paint,.025);
    for(let x=-.38;x<=.38;x+=.19) b(x,0,.16,.035,.24,.58,steel);
  } else if(t==='air_purifier'||/air purifier tower/.test(name)) {
    b(0,0,0,.7,.7,.78,paint,.08);
    b(0,.49,.12,.48,.025,.46,steel);
  } else if(t==='humidifier'||/vapor humidifier/.test(name)) {
    round(0,0,0,.74,.74,.48,paint,.75);
    round(0,0,.48,.12,.12,.08,steel);
  } else if(t==='floor_fan'||/standing air fan/.test(name)) {
    round(0,0,0,.68,.68,.06,ink);
    round(0,0,.06,.055,.055,1.05,steel);
    round(0,0,1.05,.78,.78,.12,ink);
    for(let i=0;i<3;i++) {
      const blade=round(0,0,1.11,.2,.68,.025,paint);
      blade.rotation.y=i*Math.PI/3;
    }
  } else if(/shower/.test(t)) {
    b(0,0,0,1,1,.1,paint);
    const glass=mat('#add9d9');
    glass.transparent=true; glass.opacity=.34; glass.depthWrite=false;
    for(const x of [-.48,.48]) b(x,0,.1,.02,1,1.9,glass).castShadow=false;
    b(0,-.49,.1,1,.02,1.9,glass).castShadow=false;
    for(const x of [-.48,.48]) for(const z of [-.48,.48]) b(x,z,0,.025,.025,2,steel);
    b(0,-.43,.1,.04,.04,1.81,steel);
    round(0,-.32,1.89,.24,.26,.05,ink);
  } else if(t==='tub') {
    b(0,0,0,1,1,.5,paint,.19);
    b(0,0,.49,.86,.79,.04,'#96c9cd',.018);
  } else if(t==='shelf') {
    // An open back lets daylight through the studio divider.
    const columns = Math.max(1, Math.round(w/.65));
    const rows = /divider/.test(name) ? 4 : 5;
    for(let i=0;i<=columns;i++) b((i/columns-.5)*.98,0,0,.026/w,1,rows*.36,paint);
    for(let i=0;i<=rows;i++) b(0,0,i*.36,1,1,.026,paint);
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
      if((row+col)%3===1) continue;
      for(let i=0;i<4;i++) {
        const x = (col+.14+i*.115)/columns-.5;
        b(x,0,.026+row*.36,.105/columns,.65,.21+.036*((row+i)%3),
          [cream,'#618579','#cc7758',ink][(col+i)%4]);
      }
    }
  } else if(t==='island' && /prep island|breakfast bar/.test(name)) {
    const overhang = Math.min(.4/d,.8);
    b(0,-overhang/2,0,.97,1-overhang,.85,paint);
    b(0,0,.85,1,1,.055,paint,.015);
    if(/breakfast bar/.test(name)) {
      for(const x of [-.48,.48]) b(x,0,0,.035,1,.85,paint);
      for(const x of [-.21,.21]) round(x,0,.905,.14,.46,.02,cream);
    } else {
      b(-.22,0,.905,.24,.35,.026,wood,.01);
      round(.26,0,.905,.16,.35,.09,cream,1.28);
    }
  } else if(t==='stove'||/oven.*hob|hob.*oven/.test(name)) {
    b(0,0,0,.98,.97,.86,steel);
    b(0,.49,.16,.82,.025,.53,ink);
    b(0,.52,.63,.68,.04,.04,steel);
    b(0,0,.86,1,1,.045,ink);
    for(const x of [-.23,.23]) for(const z of [-.23,.23]) {
      round(x,z,.905,.35,.35,.012,steel);
      round(x,z,.917,.29,.29,.006,ink);
    }
  } else if(t==='dishwasher'||/dishwasher/.test(name)) {
    b(0,0,0,.98,.95,.86,steel,.025);
    b(0,.49,.08,.84,.02,.72,paint,.018);
    b(0,.49,.74,.72,.026,.035,ink);
  } else if(/sink|counter|island/.test(t)) {
    b(0,0,0,.96,.96,.83,paint);
    b(0,0,.83,1,1,.072,cream,.015);
    if(t==='sink'||d>w*2) {
      const z=t==='sink'?0:-.29;
      b(0,z,.9,.76,t==='sink'?.66:.2,.016,steel);
      b(-.33,z,.9,.052,.025,.22,ink);
      b(-.19,z,1.1,.32,.025,.035,ink);
    }
    if(d>w*2) {
      b(0,.22,.903,.88,.21,.024,ink);
      for(const x of [-.2,.2]) for(const z of [.17,.27]) round(x,z,.927,.29,.059,.012,steel);
    }
  } else if(/ottoman|pet/.test(t)) {
    round(0,0,0,1,1,.34,paint);
    round(0,0,.34,.96,.96,.05,trim);
  } else if(t==='stairs') {
    for(let i=0;i<12;i++) b(0,(i+.5)/12-.5,0,1,1/12,(12-i)*.18,paint);
  } else if(/curtain|column|shaft|mirror/.test(t)) {
    b(0,0,0,1,1,t==='mirror'?1.55:2.7,paint);
  } else if(t==='person_standing') {
    round(0,0,0,.72,.74,1.42,paint);
    round(0,0,1.42,.5,.55,.28,'#916947');
  } else {
    const tall=/wardrobe|fridge/.test(t), h=tall?1.96:t==='tv_console'?.49:.83;
    b(0,0,0,1,1,h,paint,.017);
    const n=tall?4:2;
    for(let i=1;i<n;i++) b(0,.499,h*i/n,.95,.012,.014,trim);
    if(t==='tv_console') b(0,-.09,h,.85,.13,.76,ink,.015);
    else if(t==='washing_machine') {
      const drum=round(0,.5,.32,.65,.58,.04,ink);
      drum.rotation.x=Math.PI/2;
    } else b(0,.51,h*.77,.24,.033,.026,ink);
  }
  if(item.verticalHeight>0) {
    const bounds=new T.Box3().setFromObject(g);
    g.scale.y=item.verticalHeight/1000/(bounds.max.y-bounds.min.y);
  }
}
