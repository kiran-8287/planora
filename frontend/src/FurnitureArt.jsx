import React from 'react';
import { finish, Material } from './Finishes.jsx';

const ivory = '#fff7e7', dark = '#344343', metal = '#9fb8b6', clay = '#ce835d';
const repeat = (n, draw) => Array.from({length:n},(_,i)=><g key={i}>{draw(i)}</g>);
const box = (x,y,width,height,fill,rx=4,angle=0) =>
  <rect {...{x,y,width,height,rx,fill}} transform={angle ? 'rotate('+angle+' '+(x+width/2)+' '+(y+height/2)+')' : undefined}/>;
const dot = (cx,cy,r,fill) => <circle {...{cx,cy,r,fill}}/>;
const line = (d,stroke=dark) => <path {...{d,stroke}} fill="none"/>;

function Leaves({color}) {
  return <>
    {dot(50,50,29,clay)}{dot(50,50,24,'#594432')}
    {repeat(11,i=><g transform={'rotate('+i*137+' 50 50) translate(50 50) scale('+(1-i*.047)+')'} stroke="none">
      <path d="M0 0Q-26-25 1-48Q24-22 0 0" fill={color}/>
      <path d="M0 0Q-26-25 1-48Q24-22 0 0" fill={i%2 ? '#062c1c' : '#f2ed8e'} opacity={.1+i%4*.08}/>
      <path d="M0 0L1-41" stroke="#eaf5cc" opacity=".65"/>
    </g>)}
  </>;
}

function Art({item, paint}) {
  const t=item.type, name=(item.variant || item.name || '').toLowerCase();
  const has = re => re.test(name);
  const base = box(1,1,98,98,paint,6);
  const shade = '#33281e22', light = '#ffffff47';
  const plant = <Leaves color={paint}/>;
  const book = <g transform="rotate(-12 36 54)">{box(23,25,24,51,ivory,1)}{line('M27 35H43M27 41H39',clay)}</g>;
  const lamp = <>{dot(50,50,32,'#f7d892')}{dot(50,50,26,ivory)}{dot(50,50,7,'#f9c968')}</>;
  const knobs = <>{line('M42 48H58M42 55H58')}</>;
  if(has(/party balloon/)) return <>{repeat(9,i=>dot(10+i*10,55+Math.sin(i*2)*24,10,[paint,ivory,clay,metal][i%4]))}</>;
  if(has(/menorah/)) return <>{box(3,44,94,12,paint)}{repeat(9,i=>box(4+i*10,18,8,60,ivory))}</>;
  if(has(/tower|purifier|humidifier/) && t==='lamp') return <>{base}{repeat(5,i=>line('M12 '+(20+i*10)+'H88'))}{dot(50,80,9,metal)}</>;
  if(has(/pot rack/)) return <>{box(2,40,96,20,paint)}{repeat(3,i=><g>{box(15+31*i,8,8,40,dark)}{dot(19+31*i,56,15,metal)}</g>)}</>;
  if(has(/knife block/)) return <>{base}{repeat(4,i=>box(9+i*22,18,15,64,dark,4,-8))}</>;
  if(has(/stacked dinnerware/)) return <>{dot(50,50,48,paint)}{dot(50,50,39,ivory)}{dot(50,50,29,light)}</>;
  if(has(/microwave/)) return <>{base}{box(6,18,64,67,dark)}{dot(84,34,9,metal)}{dot(84,65,9,metal)}</>;
  if(has(/dishwasher/)) return <>{base}{box(4,73,92,24,dark)}{box(10,79,45,9,metal)}{dot(84,84,5,ivory)}</>;
  if(has(/mixer/)) return <>{dot(50,60,38,metal)}{box(31,4,38,72,paint,16)}{dot(50,57,9,ivory)}</>;
  if(has(/lounge group/)) return <>{box(5,3,90,29,paint,8)}{box(3,55,29,40,paint,8)}{box(68,55,29,40,paint,8)}{dot(50,51,16,clay)}</>;
  if(has(/lecture seats/)) return <>{repeat(6,i=>box(3+i%3*32,4+Math.floor(i/3)*48,28,41,paint,6))}</>;
  if(has(/punching bag/)) return <>{dot(50,50,49,dark)}{dot(50,50,34,paint)}{dot(50,50,22,shade)}</>;
  if(has(/spin bike/)) return <>{box(38,3,24,93,paint)}{box(7,15,86,12,dark)}{box(26,70,48,22,dark,9)}{line('M12 43H49V57H88')}</>;
  if(has(/weight bench/)) return <>{box(28,2,44,96,paint)}{box(1,18,98,6,metal)}{repeat(2,i=>box(6+i*77,6,11,30,dark))}</>;
  if(has(/fire pit/)) return <>{dot(50,50,48,paint)}{dot(50,50,38,dark)}{box(21,42,58,16,clay,3,35)}{box(21,42,58,16,'#e9b566',3,-35)}</>;
  if(has(/pumpkin/)) return <>{repeat(5,i=><ellipse cx="50" cy="50" rx="23" ry="47" fill={paint} transform={'rotate('+i*36+' 50 50)'}/>)}{dot(50,50,9,'#557643')}</>;
  if(has(/succulent trio|climbing tower/)) return <>{repeat(3,i=><g transform={'translate('+[0,50,25][i]+' '+[6,6,49][i]+') scale(.5)'}>{has(/tower/)?dot(50,50,44,paint):plant}</g>)}</>;
  if(/plant|tree/.test(t)) return plant;
  if(has(/toilet/) || t==='toilet') return <>{box(8,1,84,28,paint,6)}{box(13,24,74,74,paint,35)}{box(23,32,54,55,ivory,28)}{dot(50,14,5,metal)}</>;
  if(has(/aquarium/)) return <>{base}{box(5,8,90,84,'#89c8cc')}{repeat(3,i=><path d="M0 0Q12-12 20 0Q12 12 0 0L-5 6V-6Z" fill="#ffbd64" transform={'translate('+(16+i*25)+' '+(30+i%2*35)+')'}/>)}</>;
  if(has(/turntable|clock|rotating spice|robovac|standing air fan|vase|punching bag/)) return <>
    {has(/turntable|dock/)&&base}{dot(50,50,45,paint)}{dot(50,50,35,has(/turntable/)?dark:light)}
    {has(/clock/) ? line('M50 22V50L70 62') : repeat(8,i=><g transform={'rotate('+45*i+' 50 50)'}>{dot(50,22,has(/spice|fan/)?9:2,ivory)}</g>)}{dot(50,50,10,clay)}</>;
  if(has(/oven & hob/) || /stove|cooktop/.test(t)) return <>{base}{box(4,5,92,90,dark)}{repeat(4,i=>dot(27+i%2*46,27+Math.floor(i/2)*46,16,metal))}</>;
  if(has(/hi-fi|audio/)) return <>{base}{dot(50,33,25,dark)}{dot(50,33,17,metal)}{dot(50,77,14,dark)}</>;
  if(t==='l_sofa') return <>
    <path d="M1 1H99V45H45V99H1Z" fill={paint}/>
    {repeat(3,i=>box(5+i*30,10,29,32,light,4))}{box(5,43,36,50,light)}
    {box(9,10,17,17,ivory,3,-12)}{box(71,13,18,18,'#ffc78e',3,14)}
  </>;
  if(t==='sofa'||t==='armchair'||has(/club chair|wingback/)) {
    const count=t!=='sofa'?1:has(/two-seat|futon/)?2:3;
    return <>{base}{box(2,3,96,93,shade,7)}
      {repeat(count,i=>box(9+i*82/count,22,81/count,71,paint,5))}
      {box(5,5,90,21,paint,6)}{box(7,7,86,6,light,2)}
      {repeat(2,i=>box(1+90*i,15,8,77,paint,4))}
      {has(/chesterfield/) && repeat(10,i=>dot(14+i*8,17,1.5,dark))}
      {has(/recliner/)? box(12,69,76,29,paint,6):box(13,27,count===1?37:16,38,ivory,4,10)}
      {count>1 && box(70,26,16,37,'#ffbd81',4,-10)}
    </>;
  }
  if(/bed/.test(t)) {
    const n=t==='bed'?2:1;
    return <>{box(1,1,98,98,'#a9754b',5)}{box(3,4,94,93,ivory,5)}
      {repeat(n,i=>box(9+i*84/n,7,84/n-3,18,'#fffdf2',5,i?2:-2))}
      {box(3,28,94,69,paint,4)}{box(4,31,92,9,shade)}{box(3,27,94,10,light)}
      {box(3,77,94,16,shade,1)}{repeat(26,i=>line('M'+(6+i*3.5)+' 77v16','#ffffff66'))}
      {has(/bunk/) && repeat(5,i=>box(81,39+i*10,17,3,ivory,0))}
      {has(/canopy/) && repeat(4,i=>dot(5+i%2*90,5+Math.floor(i/2)*90,4,clay))}
    </>;
  }
  if(/chair|stool/.test(t)) return <>
    {box(4,2,92,95,paint,has(/egg/)?45:18)}
    {box(12,19,76,70,light,20)}{box(9,3,82,19,paint,9)}
    {t==='office_chair'&&<>{box(1,28,9,45,dark)}{box(90,28,9,45,dark)}</>}
  </>;
  if(/ottoman|bench/.test(t)) return <>{box(1,1,98,98,paint,has(/bench|cushion/)?9:48)}
    {box(9,9,82,82,light,has(/bench/)?6:40)}{has(/bench/)?repeat(4,i=>line('M8 '+(21+i*19)+'h84')):dot(50,50,5,paint)}</>;
  if(t==='dining_table' && has(/table for six/)) return <>
    {repeat(6,i=>box(7+i%3*32,1+Math.floor(i/3)*72,22,26,ivory,6))}
    {box(2,14,96,72,paint,8)}
    {repeat(6,i=>box(11+i%3*32,21+Math.floor(i/3)*38,14,20,ivory,10))}
    <g transform="translate(25 37) scale(.17 .26)"><Leaves color="#64895c"/></g>
  </>;
  if(t==='dining_table') return <>{repeat(4,i=>box(13+i%2*52,1+Math.floor(i/2)*72,22,26,ivory,6))}
    {box(2,14,96,72,paint,10)}{repeat(4,i=>box(15+i%2*52,22+Math.floor(i/2)*34,18,22,ivory,10))}
    <g transform="translate(39 33) scale(.22 .34)"><Leaves color="#64895c"/></g></>;
  if(t==='coffee_table') return <>{box(1,1,98,98,paint,has(/round|cafe/)?49:24)}{book}
    <g transform="translate(54 25) scale(.29 .49)"><Leaves color="#578661"/></g></>;
  if(t==='nightstand') return <>{base}{lamp}</>;
  if(/desk/.test(t)) return <>{base}{box(21,9,58,13,dark,2)}{box(28,48,42,23,ivory,3)}
    {repeat(4,i=>line('M32 '+(52+i*5)+'h34',metal))}{box(76,46,8,20,ivory,4)}{box(6,35,16,41,'#e8dfc9',2,-8)}</>;
  if(t==='counter' && item.depth>item.width*2) return <>{base}{box(13,12,74,22,metal)}{line('M4 23H39')}
    {box(7,61,86,23,dark)}{repeat(4,i=>box(14+i%2*40,64+Math.floor(i/2)*10,30,7,metal,4))}</>;
  if(t==='counter' && has(/landing counter|serving counter|laundry worktop/)) return <>{base}{box(3,7,94,86,light)}</>;
  if(t==='island' && has(/breakfast bar/)) return <>{base}
    {repeat(2,i=><g>{box(16+i*42,24,14,49,ivory,7)}{box(31+i*42,22,5,17,clay,3)}</g>)}</>;
  if(/counter|island/.test(t)) return <>{base}{box(3,7,94,86,light)}
    {has(/iron/)?box(7,27,85,46,ivory,23):<>{box(10,23,29,50,'#d6a473',6)}{box(17,37,29,5,metal,2,15)}{box(66,26,21,46,ivory,11)}</>}</>;
  if(/sink|vanity|tub|bath/.test(t)) {
    const n=has(/double/)?2:1;
    return <>{box(1,1,98,98,paint,t==='tub'?30:7)}{repeat(n,i=><g transform={'translate('+i*50+' 0) scale('+1/n+' 1)'}>
      {box(10,13,80,76,'#f9fffb',30)}{dot(50,54,6,metal)}{box(46,4,8,29,metal)}
    </g>)}</>;
  }
  if(t==='shower') return <>{base}{box(5,5,90,90,light)}{line('M50 1V24')}{dot(50,28,12,metal)}{dot(50,82,5,dark)}{line('M8 73L74 7M33 92L93 32','#ffffffaa')}</>;
  if(/rug|yoga/.test(t)){
    const radius=has(/circular|round/)?49:3;
    return <>{box(1,1,98,98,paint,radius)}{box(5,6,90,88,'#fff4d897',radius)}
      <rect x="9" y="10" width="82" height="80" rx={radius} fill="none" stroke={clay} strokeDasharray="2 2"/>
      {has(/persian|geometric/) && box(31,31,38,38,paint,2,45)}</>;
  }
  if(/lamp/.test(t)) return <>{has(/track|menorah/)?<>{box(1,43,98,14,paint)}{repeat(5,i=>dot(10+i*20,48,9,ivory))}</>:<>{dot(50,50,47,paint)}{lamp}</>}</>;
  if(/curtain/.test(t)) return <>{base}{repeat(12,i=>box(2+i*8,1,5,98,i%2?shade:light,1))}</>;
  if(has(/persian cat/)) return <>{dot(53,52,44,paint)}{dot(34,40,28,ivory)}
    <path d="M7 33L6 6L26 19M41 18L62 6L60 33" fill={ivory}/>{line('M16 39Q22 46 28 39M37 39Q43 46 49 39')}</>;
  if(t==='pet_dog') return <>{box(17,10,71,85,paint,38)}{dot(42,32,28,paint)}{dot(21,19,14,shade)}{dot(63,19,14,shade)}{dot(42,42,6,dark)}{dot(31,30,3,dark)}{dot(53,30,3,dark)}</>;
  if(has(/two people/)) return <>{repeat(2,i=><g>{box(1+50*i,22,48,53,paint,18)}{dot(25+50*i,47,19,'#795142')}</g>)}</>;
  if(t==='person_standing') return <>{box(1,25,98,48,paint,24)}{dot(50,46,30,'#694d40')}{dot(50,59,19,'#edba90')}</>;
  if(t==='stairs') return <>{base}{repeat(9,i=>line('M2 '+(10+i*10)+'H98'))}{line('M50 87V14L36 29M50 14L64 29')}</>;
  if(t==='column'||t==='shaft') return <>{base}{line('M5 5L95 95M95 5L5 95')}</>;
  if(t==='tv_console') return <>{base}{box(6,7,88,26,dark)}{line('M33 38V97M66 38V97')}</>;
  if(t==='mirror') return <>{base}{box(5,9,90,82,has(/art|canvas/)?clay:'#cde6e4')}{line('M25 65L44 21M39 78L61 22',ivory)}</>;
  if(t==='washing_machine') return <>{base}{box(4,5,92,18,ivory)}{dot(81,14,6,metal)}{dot(50,58,32,dark)}{dot(50,58,26,metal)}</>;
  if(t==='ac_unit') return <>{base}{repeat(5,i=>line('M6 '+(20+i*15)+'H94'))}</>;
  if(t==='fridge') return <>{base}{box(3,6,94,73,light)}{box(68,86,23,5,metal)}</>;
  if(t==='coffee_maker'||t==='kitchenware') return <>{base}{box(12,12,76,76,dark)}{dot(50,56,24,ivory)}{dot(50,56,18,'#916044')}{dot(78,19,5,'#ef976b')}</>;
  if(t==='fireplaces') return <>{base}{box(9,18,82,64,dark)}{repeat(4,i=>box(16+i*18,32,14,39,i%2?'#ffbe55':clay,7,15))}</>;
  if(t==='sport') return <>{base}{box(17,4,66,92,dark)}{box(7,6,86,18,metal)}{line('M24 34H76M24 80H76',ivory)}</>;
  if(t==='decor') return <>{plant}{dot(50,50,22,ivory)}</>;
  if(t==='shelf'||t==='toy_cabinet') return <>{base}{repeat(12,i=>box(4+i*7.7,11,6,78,[clay,ivory,metal,'#558170'][i%4],1))}</>;
  return <>{base}{box(4,7,92,86,light)}{line('M50 7V93')}{knobs}</>;
}

export const FurnitureArt = React.memo(function FurnitureArt({item, interactive=false, preview=false}) {
  const id = React.useId();
  const {x=0,y=0,width:w,depth:h,rotation=0,flipX}=item;
  const {color,texture}=finish('item',item);
  // Fabric and wood grain fall below pixel size on the landing-page miniatures.
  const patterned = texture !== 'plain' && !(preview && (texture === 'linen' || texture === 'oak'));
  const paint = patterned ? 'url(#'+id+')' : color;
  const attrs = interactive ? {'data-plan-kind':'item','data-plan-id':item.id} : {};
  return <g {...attrs} transform={'translate('+(x+w/2)+' '+(y+h/2)+') rotate('+rotation+') scale('+(flipX?-w:w)/100+' '+h/100+') translate(-50 -50)'}>
    {patterned && <defs><Material id={id} color={color} texture={texture} scale={100/Math.max(500,w)}/></defs>}
    {/* A small contact shadow avoids blurring a whole animated plan on every frame. */}
    {preview && !/rug|plant|tree|sofa_l|l_sofa|dining_table/.test(item.type) &&
      <rect x="3" y="5" width="97" height="97" rx={/round|lamp|stool/i.test(item.name) ? 48 : 7} fill="#452e1b24"/>}
    <g stroke="#402c2166" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">
      <Art item={item} paint={paint}/>
    </g>
  </g>;
});
