import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { starterFloor } from './planner/templates.ts';
import { DrawingScene } from './DrawingScene.jsx';
import { FurnitureArt } from './FurnitureArt.jsx';
import './Landing.css';
import { Resident, spots } from './Resident.jsx';

const Isometric = React.lazy(() => import('./Isometric.jsx'));

function Interior({ floor }) {
  return <>
    <defs>
      <pattern id="oak" width="166" height="44" patternUnits="userSpaceOnUse">
        <rect width="166" height="44" fill="#f4dfbd"/>
        <path d="M0 0H166V22H0Z" fill="#efd5af"/>
        <path d="M0 0H166M0 22H166M32 0V22M126 22V44" stroke="#d3b78f" fill="none"/>
        <path d="M46 6h72M8 30h80M102 15h53" stroke="#ffeacc" strokeWidth="2"/>
      </pattern>
      <pattern id="tiles" width="35" height="35" patternUnits="userSpaceOnUse">
        <rect width="35" height="35" fill="#b4d4cf" stroke="#f7fffd" strokeWidth="2"/>
      </pattern>
    </defs>
    <g className="surfaces">
    <rect width="840" height="620" fill="url(#oak)"/>
    <rect x="620" y="365" width="220" height="255" fill="url(#tiles)"/>
    <path d="M105 0H275L400 245H230ZM840 78V238L604 324V164Z" fill="#fffce1" opacity=".48"/>
    </g>
    <g className="furnish">
      <g className="solid">
        {floor.items.map(item => <g key={item.id} transform="scale(.1)"><FurnitureArt preview item={item}/></g>)}
      </g>
    </g>
  </>;
}

export default function ApartmentPreview({ onOpen }) {
  const floor = useMemo(() => starterFloor('apartment'), []);
  const [mode, setMode] = useState('Furnished');
  const [spot, setSpot] = useState(0);
  function visit(index) {
    setMode('Furnished');
    setSpot(index);
  }
  function chooseSpot(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x < .1 || x > .94 || y < .11 || y > .93) return;
    const distance = i => Math.hypot(x - spots[i][1], y - spots[i][2]);
    visit([1,2,3,4].reduce((best, i) => distance(i) < distance(best) ? i : best));
  }
  const [take, setTake] = useState(0);
  const iso = mode === 'Isometric';
  return <div className="apartment-demo">
    <div className="plan-sheet">
    {iso ? <React.Suspense fallback={<div style={{aspectRatio:'100/76'}}/>}>
      <Isometric key={take} floor={floor} compact/>
    </React.Suspense> : <>
    <svg onClick={mode === "Furnished" ? chooseSpot : undefined} className="apartment" viewBox="-100 -85 1000 760" role="img" aria-label="One-bedroom apartment, 8.4 by 6.2 metres">
      <g className="projection">
        <rect x="-7" y="-7" width="854" height="634" fill="#fffef8" className="slab"/>
        <g key={take}>
          <g className={mode === 'Plan' ? 'finish bare' : 'finish'}><Interior floor={floor}/></g>
          <g className="ink" transform="scale(.1)">
            <DrawingScene furnished={false} floor={floor} showLabels={false} showDimensions={false} showFurniture={mode === 'Plan'} interactive/>
          </g>
          <g className="trace" fill="none" stroke="#146756" strokeWidth="7">
            <path d="M0 0H840V620H0Z" pathLength="1"/>
            <path d="M450 0V620M450 365H840M620 365V620" pathLength="1"/>
          </g>
        </g>
      </g>
      {!iso && <g className="dimensions" textAnchor="middle">
        <path d="M0 -20V-65M840 -20V-65M0 -45H354M486 -45H840M-20 0H-65M-20 620H-65M-45 0V248M-45 372V620M-7 -38l14 -14M833 -38l14 -14M-52 7l14 -14M-52 627l14 -14" fill="none" stroke="currentColor" strokeWidth="2"/>
        <text x="420" y="-36">8.40 m</text><text transform="translate(-36 310) rotate(-90)">6.20 m</text>
      </g>}
    </svg>
      <Resident spot={spot} onMove={visit}/>
    </>}
    </div>
    <div className="demo-actions">
      {['Plan','Furnished','Isometric'].map(name => <button key={name} aria-pressed={name === mode} onClick={() => { setMode(name); if (name !== "Furnished") setSpot(0); }}>{name}</button>)}
      <button aria-label="Replay drawing" title="Replay drawing" onClick={() => setTake(take + 1)}>
        <svg key={take} className="compass" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M7 14A16 16 0 1 1 5 25M6 6L6 15L14 13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
          <g stroke="#614826" fill="#efb356" strokeLinejoin="round" strokeWidth="1.4">
            <path d="M19 12L12 31L17 26L22 13Z"/>
            <path className="hinge" d="M18 13L24 27L29 31L22 12Z"/>
            <circle cx="20" cy="12" r="3.5"/>
          </g>
        </svg></button>
      <button onClick={onOpen}>Edit plan <ArrowUpRight size={16}/></button>
    </div>
    {spot > 0 && <p className="cat-hint">Tap the plan to show me around!</p>}
  </div>;
}
