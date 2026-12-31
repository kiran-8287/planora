import React, { useState, useRef, useEffect } from 'react';
import { ArrowRight, PencilRuler, DoorOpen, Sofa, Files } from 'lucide-react';
import './Workshop.css';

export function Reveal({ children, ...props }) {
  const section = useRef(null);
  useEffect(() => {
    const el = section.current;
    if (!window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        el.classList.add('arrived');
        observer.disconnect();
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <section ref={section} {...props}>{children}</section>;
}

const stages = [
  [PencilRuler, 'Draw to scale', 'Connect walls and see the floor area update as you adjust the room.'],
  [DoorOpen, 'Fit doors and windows', 'Snap openings to walls and check which way each door swings.'],
  [Sofa, 'Arrange furniture', 'Move and rotate pieces from the catalog to check the space around them.'],
  [Files, 'Share your plan', 'Print a scale PDF, export an SVG or PNG, or save an editable Planora file.'],
];

function Blueprint({ step }) {
  return <svg className={'blueprint stage-' + step} viewBox="0 0 480 370" fill="none" stroke="#e1f6df" strokeWidth="2" aria-hidden="true">
    <g className="print-sheet">
      <rect x="14" y="8" width="452" height="354" stroke="#ffd395" fill="#244f44"/>
      <path d="M14 324H466M349 324V362" stroke="#ffd395"/>
      <text x="34" y="349">Living room</text><text x="382" y="349">1:50</text>
    </g>
    <path className="outline" d="M72 292V68H408V292Z" pathLength="1" strokeWidth="8"/>
    <g className="measures">
      <path d="M72 51V27M408 51V27M72 39H198M282 39H408M430 68H454M430 292H454M442 68V135M442 225V292" strokeWidth="1"/>
      <text x="240" y="45" textAnchor="middle">5.40 m</text>
      <text transform="translate(448 180) rotate(-90)" textAnchor="middle">3.60 m</text>
    </g>
    {step < 2 && <text x="240" y="188" textAnchor="middle" style={{fontSize:24}}>19.44 m²</text>}
    {step > 0 && <g stroke="#ffd395">
      <path d="M162 68H315M99 292H164" stroke="#224e43" strokeWidth="10"/>
      <path d="M162 63H315V73H162ZM162 68H315M238 63V73" />
      <path className="door-leaf" d="M99 292V227"/>
      <path d="M99 227A65 65 0 0 1 164 292" strokeDasharray="4 4"/>
    </g>}
    {step >= 2 && <g className="lounge">
      <rect x="175" y="105" width="166" height="150" rx="3" strokeDasharray="5 4" fill="#35675b"/>
      <g className="couch" stroke="#123f35" fill="#98d4ae">
        <rect x="294" y="92" width="86" height="176" rx="10"/>
        {[109,157,205].map(y => <rect key={y} x="294" y={y} width="64" height="47" rx="6"/>)}
        <path d="M357 110H372V250H357Z"/>
        <rect x="303" y="109" width="34" height="34" rx="5" transform="rotate(-14 320 126)" fill="#ffe2ac"/>
      </g>
      <rect x="108" y="92" width="46" height="112" rx="4" fill="#be825e"/>
      <path d="M108 129H154M108 167H154"/>
      <circle cx="229" cy="180" r="36" fill="#d99c74"/>
      <path d="M218 166H237V193H218Z" fill="#ffdfaa" transform="rotate(12 229 180)"/>
      <g transform="translate(204 249)" fill="#85c89e" stroke="#103c32">
        {[0,60,120,180,240,300].map(a => <ellipse key={a} transform={'rotate('+a+')'} cy="-13" rx="8" ry="16"/>)}
      </g>
    </g>}
  </svg>;
}

export function CapabilitiesSection({ onNew }) {
  const [step, setStep] = useState(0);
  return <Reveal className="home-section" id="capabilities" aria-labelledby="capabilities-heading">
    <div className="studio">
      <h2 id="capabilities-heading">How it works.</h2>
      <div className="board-frame"><i data-perch="board"/><div className="draft-board"><Blueprint step={step}/></div></div>
      <div className="tool-list">
        {stages.map(([Icon, title, description], i) =>
          <button key={title} aria-label={title} aria-pressed={step === i} aria-describedby={step === i ? "stage-"+i : undefined} onClick={() => setStep(i)}>
            <Icon/><span>{title}<small id={"stage-"+i} aria-hidden={step !== i}><span>{description}</span></small></span><ArrowRight/>
          </button>)}
        <button className="try-room" onClick={() => onNew('living')}>Try the living room <ArrowRight size={18}/></button>
      </div>
    </div>
  </Reveal>;
}
