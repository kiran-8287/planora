import React, { useLayoutEffect, useRef, useState } from 'react';
import './Resident.css';

export const spots = [
  ['wall', .8, .115], ['sofa', .375, .326], ['rug', .257, .48],
  ['dining table', .363, .77], ['bed', .782, .375],
];

export function Cat({ pose }) {
  const sleeping = pose === 'sleep';
  const peek = pose === 'peek';
  const running = pose === 'jump';
  return <svg viewBox="0 0 120 100" aria-hidden="true" className="cat-art">
    <defs>
      <g id="planora-paw">
        <ellipse rx="12" ry="9" fill="#252525"/>
        <path d="M-4 5V1M3 5V1" stroke="#e3dbc6" strokeWidth="1.6" strokeLinecap="round"/>
      </g>
      <g id="planora-face">
        <path d="M-36 4Q-39-6-36-15L-39-41Q-39-46-34-43L-17-30Q0-35 17-30L35-44Q40-46 39-40L36-14Q44 24 0 24Q-30 24-36 4Z"/>
        <path d="M-32-34L-30-21L-23-26M33-34L30-21L24-26" fill="#665452"/>
        <path d="M-30 4L-49 0M-30 10L-51 13M30 4L49 0M30 10L51 13" stroke="#1c1d20" strokeWidth="2.5" strokeLinecap="round"/>
        {sleeping ? <path d="M-22-3q7 9 14 0M8-3q7 9 14 0" fill="none" stroke="#fff6de" strokeWidth="3"/> :
          [-14,14].map(x => <g key={x} transform={'translate('+x+' -5)'}>
            <ellipse rx="9" ry="11" fill="#fffbeb"/>
            <g className="cat-gaze"><ellipse rx="4.8" ry="8"/><circle cx="-1" cy="-3" r="1.6" fill="white"/></g>
          </g>)}
        <path d="M-5 7Q0 5 5 7L0 12Z" fill="#ffa884"/>
      </g>
    </defs>
    {/* Reuse the live pose for the contrast halo on the dark workbench. */}
    <g className="cat-halo" stroke="#fff5c1" strokeLinejoin="round">
      <use href="#planora-pose" strokeWidth="7" opacity=".23"/>
      <use href="#planora-pose" strokeWidth="3.5" opacity=".68"/>
    </g>
    <g id="planora-pose" fill="#1d1e20">
      {!peek && <>
        <ellipse cx="60" cy="94" rx={running ? 22 : 46} ry="5" opacity=".16"/>
        <path className="cat-tail" d={sleeping ? 'M91 77Q116 89 76 90H48' : 'M83 79Q119 86 105 51Q96 30 112 26'} fill="none" stroke="#191a1c" strokeWidth="12" strokeLinecap="round"/>
        <ellipse cx={sleeping ? 69 : 59} cy={sleeping ? 67 : 61} rx={sleeping || running ? 44 : 34} ry={running ? 19 : 29}/>
        <path d="M72 48Q92 52 93 66" fill="none" stroke="#414145" strokeWidth="4" strokeLinecap="round"/>
      </>}
      <use href="#planora-face" transform={peek ? 'translate(60 66) scale(1.24)' : sleeping ? 'translate(35 75) rotate(-12) scale(.68)' : running ? 'translate(31 45) rotate(-10) scale(.73)' : 'translate(52 42) rotate(-6) scale(.87)'}/>
      <use href="#planora-paw" x={peek ? 27 : running ? 14 : 38} y={running ? 79 : 90}/>
      <use href="#planora-paw" x={peek ? 93 : running ? 103 : 67} y={running ? 71 : 90}/>
    </g>
  </svg>;
}

// Positions are relative to the measured drawing. Page stops use live layout
// bounds so saved projects, text wrapping and viewport changes move them too.
export function Resident({ spot, onMove }) {
  const cat = useRef(null);
  const [pose, setPose] = useState('peek');
  const [away, setAway] = useState(false);
  const [pets, pet] = useState(0);
  const current = useRef(null);
  const flight = useRef(null);
  useLayoutEffect(() => {
    const el = cat.current;
    const page = el.closest('main');
    const sheet = el.closest('.plan-sheet');
    const bar = document.querySelector('.home-bar');
    const perches = [...page.querySelectorAll('[data-perch]')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame, layout;
    // Cache document coordinates so a scroll frame only needs the scroll offset.
    function measure(offset) {
      const rect = sheet.getBoundingClientRect();
      const stops = perches.map(node => {
        const { left, bottom, width } = node.getBoundingClientRect();
        return { name:node.dataset.perch, left, bottom:bottom+offset, width };
      });
      return { rect, sheetY:rect.top+offset, stops, top:bar.getBoundingClientRect().height,
        maxScroll:document.documentElement.scrollHeight-innerHeight };
    }
    function place() {
      frame = 0;
      const offset = window.scrollY;
      layout ??= measure(offset);
      const { rect, sheetY, stops, top, maxScroll } = layout;
      const [,sx,sy] = spots[spot];
      let x = rect.left + rect.width*sx;
      let y = sheetY - offset + rect.height*sy;
      let size = spot ? Math.max(36,rect.width*.105) : rect.width*.16;
      let name = spots[spot][0];
      let rest = spot ? (spot === 1 || spot === 4 ? 'sleep' : 'sit') : 'peek';
      const following = !reduced.matches && offset > 0 && y < top + size*.78;
      if (following) {
        let stop;
        for (const perch of stops) {
          const bottom = perch.bottom-offset;
          if (bottom <= top+perch.width*.79 || bottom >= innerHeight-8) continue;
          stop = perch;
          if (maxScroll-offset >= 5) break;
        }
        if (stop) {
          name = stop.name;
          size = stop.width;
          x = stop.left + size/2;
          y = stop.bottom-offset;
          rest = name === 'footer' ? 'sleep' : name === 'projects' ? 'sit' : 'peek';
        } else {
          name = 'edge';
          size = Math.min(54,innerWidth*.085);
          x = innerWidth - size*.52 - 6;
          y = innerHeight*.6;
          rest = 'sit';
        }
      }
      const last = current.current;
      const jumped = last && last.name !== name;
      const left = Math.round(x-size/2), upper = Math.round(y-size*5/6);
      const before = jumped && el.getBoundingClientRect();
      if (last?.size !== size) el.style.width = size+'px';
      if (last?.left !== left || last?.upper !== upper) {
        el.style.transform = 'translate('+left+'px,'+upper+'px)';
      }
      if (last?.name !== name) el.dataset.stop = name;
      if (last?.following !== following) setAway(following);
      if (jumped || !last || reduced.matches) {
        flight.current?.cancel();
        if (jumped && !reduced.matches && before.bottom > 0 && before.top < innerHeight) {
          const dx = before.left-left, dy = before.top-upper;
          const lift = Math.min(70, Math.max(0, Math.min(upper,before.top)-top));
          const arc = el.animate([
            {translate:dx+'px '+dy+'px'},
            {translate:dx*.48+'px '+(dy*.48-lift)+'px', offset:.48},
            {translate:'0px 0px'}
          ], {duration:490, easing:'cubic-bezier(.26,.65,.32,1)'});
          flight.current = arc;
          setPose('jump');
          el.classList.add('leaping');
          arc.onfinish = () => { setPose(rest); el.classList.remove('leaping'); };
        } else {
          setPose(rest);
          el.classList.remove('leaping');
        }
      }
      current.current = {name, size, left, upper, following};
    }
    function queue() { if (!frame) frame = requestAnimationFrame(place); }
    function look(event) {
      if (reduced.matches || event.pointerType === 'touch') return;
      const b = el.getBoundingClientRect();
      const angle = Math.atan2(event.clientY-b.top-b.height/2, event.clientX-b.left-b.width/2);
      el.style.setProperty('--look-x', Math.cos(angle)*3+'px');
      el.style.setProperty('--look-y', Math.sin(angle)*2+'px');
    }
    function invalidate() { layout = null; queue(); }
    const observer = new ResizeObserver(invalidate);
    for (const node of [page,sheet,bar,...perches,...page.querySelectorAll('.home-section,.board-frame')]) {
      observer.observe(node);
    }
    place();
    window.addEventListener('scroll', queue, {passive:true});
    window.addEventListener('resize', invalidate);
    window.addEventListener('pointermove', look);
    reduced.addEventListener('change', queue);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('pointermove', look);
      reduced.removeEventListener('change', queue);
    };
  }, [spot]);

  const next = (spot + 1) % spots.length;
  return <button ref={cat} className="resident" data-mascot={pose}
    aria-label={away ? 'Pet the cat' : (!spot ? 'Move me in! ' : '') + 'Move the cat to the '+spots[next][0]}
    onClick={() => away ? pet(n => n + 1) : onMove(next)}>
    {!away && !spot && <span>Move me in!</span>}
    <Cat pose={pose}/>
    {away && pets > 0 && <b key={pets} aria-hidden="true" onAnimationEnd={() => pet(0)}>♥</b>}
  </button>;
}
