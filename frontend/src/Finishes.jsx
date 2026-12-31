import React from 'react';

const materials = {
  oak: ['Wood', '#efd3aa'], parquet: ['Parquet', '#c88d59'], tile: ['Tile', '#afd2ce'],
  check: ['Check', '#789792'], linen: ['Linen', '#8eb4a3'], stone: ['Stone', '#c1bdb5'],
  plain: ['Solid', '#e5d9bd'], brick: ['Brick', '#ac624c'], stripe: ['Stripes', '#708fa6'],
};
const choices = {
  room: ['oak','parquet','tile','check','stone','linen','plain'],
  wall: ['plain','brick','stone','oak'],
  item: ['plain','linen','stripe','oak','stone','check'],
};

export function finish(kind, entity) {
  let texture = 'plain', color = '#293f3b';
  if (kind === 'room') {
    texture = /bath|toilet|kitchen|laundry/i.test(entity.name) ? 'tile' : 'oak';
    color = materials[texture][1];
  }
  if (kind === 'item') {
    const type = entity.type;
    if (/pumpkin/i.test(entity.variant || entity.name)) color = '#d77c36';
    else if (/wreath/i.test(entity.variant || entity.name)) color = '#50865a';
    else if (/bed|sofa|chair|ottoman|curtain|bench|rug|mat/.test(type)) {
      texture = 'linen';
      color = /bed/.test(type) ? '#79a1b5' : /rug/.test(type) ? '#e3ad78' : '#73ac97';
    } else if (/plant|decor/.test(type)) color = '#548558';
    else if (/lamp/.test(type)) color = '#f3c261';
    else if (/sink|tub|shower|washing|fridge|mirror|counter|ac_unit|kitchenware/.test(type) || /toilet/i.test(entity.variant || entity.name)) color = '#d9e8e4';
    else { texture = 'oak'; color = '#c78e5d'; }
  }
  // Older catalogue items used a shared placeholder palette.
  const placeholder = kind === 'item' && !entity.texture && /^#(bfdbfe|f1f5f9|dcfce7)$/i.test(entity.color);
  return { texture: entity.texture || texture, color: !placeholder && entity.color || color };
}

export function Material({ id, texture, color, scale = 1 }) {
  const [w,h] = ({oak:[1600,440],parquet:[960,960],tile:[350,350],check:[650,650],
    brick:[500,240],linen:[78,78],stripe:[220,220],stone:[360,360]})[texture] || [300,300];
  return <pattern id={id} patternUnits="userSpaceOnUse" width={w*scale} height={h*scale}
    viewBox={'0 0 '+w+' '+h}>
    <rect width={w} height={h} fill={color}/>
    {texture === 'oak' && <>
      <path d="M0 0H1600V220H0Z" fill="#fff5d8" opacity=".19"/>
      <path d="M0 0H1600M0 220H1600M310 0V220M1170 220V440" stroke="#663b1c" opacity=".25" strokeWidth="11" fill="none"/>
      <path d="M410 67q190 20 470 0t400 0M180 360h650M1210 277h308M29 137h188" stroke="#fffbed" opacity=".33" strokeWidth="12" fill="none"/>
      <path d="M60 309q300 -18 620 0M720 145h540" stroke="#663b1c" opacity=".13" strokeWidth="9" fill="none"/>
    </>}
    {texture === 'parquet' && [0,1,2,3].map(i=><g key={i} transform={'rotate('+i*90+' 480 480)'}>
      {[0,1,2].map(j=><rect key={j} x="0" y={j*160} width="480" height="160" fill="#fff4c6" fillOpacity={(i+j)%3*.12} stroke="#623719" strokeOpacity=".25" strokeWidth="8"/>)}
    </g>)}
    {texture === 'tile' && <rect width="350" height="350" fill="none" stroke="white" strokeWidth="22" opacity=".8"/>}
    {texture === 'check' && <path d="M0 0H325V325H0ZM325 325H650V650H325Z" fill="#fff9e9" opacity=".84"/>}
    {texture === 'linen' && <path d="M0 10H78M0 49H78M12 0V78M53 0V78" stroke="white" opacity=".19" strokeWidth="8"/>}
    {texture === 'stripe' && <path d="M0 0H82V220H0Z" fill="white" opacity=".35"/>}
    {texture === 'brick' && <path d="M0 0H500M0 120H500M125 0V120M375 120V240" stroke="#fff3da" opacity=".68" strokeWidth="15"/>}
    {texture === 'stone' && <g opacity=".38"><path d="M27 65l57 -23 -8 44ZM180 256l42 -16 9 46ZM244 119l48 30 -30 16Z" fill="#fff"/>
      <path d="M96 180l27 9 -30 24ZM273 317l42 -14 -11 29ZM139 73l26 -37 12 18Z" fill="#54534f"/></g>}
  </pattern>;
}

export function FinishPicker({kind, entity, patch}) {
  const current = finish(kind,entity);
  const prefix = React.useId();
  const palette = kind === 'wall' ? ['#293f3b','#232327','#805846','#b36551','#a59982','#e7e2d5'] :
    ['#73ac97','#79a1b5','#d98d70','#f1c562','#efd3aa','#915e42','#fff7e5','#41484c'];
  return <fieldset className="finish-picker">
    <legend>{{item:'Furniture finish',room:'Flooring',wall:'Wall finish'}[kind]}</legend>
    <div className="finish-options">
      {choices[kind].map(key => {
        const [title, sample] = materials[key];
        const active = current.texture === key;
        const color = active ? current.color : kind === 'item' || key === 'plain' ? current.color : sample;
        return <button type="button" key={key} aria-pressed={active}
          onClick={()=>patch({texture:key, color},'Change texture')}>
          <svg viewBox="0 0 100 44" aria-hidden="true">
            <Material id={prefix+key} texture={key} color={color} scale={key === 'oak' ? .055 : .084}/>
            <rect width="100" height="44" fill={'url(#'+prefix+key+')'}/>
          </svg>{title}
        </button>;
      })}
    </div>
    <div className="finish-colors">
      {palette.map(color=><button key={color} type="button" style={{background:color}} aria-label={'Set fill color '+color}
        aria-pressed={color===current.color.toLowerCase()} onClick={()=>patch({...current,color},'Change finish color')}/>)}
      <input type="color" aria-label="Custom fill color" value={current.color} onChange={e=>patch({...current,color:e.target.value},'Change finish color')}/>
    </div>
  </fieldset>;
}
