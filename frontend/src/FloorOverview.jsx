import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Cat } from './Resident.jsx';
import { formatArea, roomArea } from './planner/model.ts';

const tips = [
  'Choose a piece in the library, then tap the plan to place it.',
  'Use Measure to check a gap. Use Dimension to keep the measurement on your plan.',
  'Choose Door or Window, then tap a wall to add the opening.',
  'Lost your bearings? Fit brings the whole plan back into view.',
  'Use the heart on a library item to find it again in Favorites.',
];

export default function FloorOverview({ floor, units, selectRoom }) {
  const [tip, setTip] = useState(0);
  const rooms = floor.rooms.filter(room => room.closed !== false)
    .map(room => ({ ...room, area: roomArea(room, floor) }));
  const total = rooms.reduce((sum, room) => sum + room.area, 0);
  return <>
    {total > 0 && <section className="room-index" aria-label="Room areas">
      <div className="area-total"><span>Total room area</span><strong>{formatArea(total, units)}</strong></div>
      <div className="area-strip" aria-hidden="true">
        {rooms.map(room => <i key={room.id} style={{ flexGrow: room.area }}/>)}
      </div>
      {rooms.map(room => <button key={room.id} onClick={() => selectRoom({ kind:'room', id:room.id })}
        aria-label={'Edit '+room.name+' properties'}>
        <i/><span>{room.name}</span><small>{formatArea(room.area, units)}</small>
      </button>)}
    </section>}
    <button className="desk-tip" onClick={() => setTip((tip+1)%tips.length)}>
      <span className="tip-title"><Cat pose="peek"/>Planner tips <ArrowRight size={16}/></span>
      <span key={tip} aria-live="polite">{tips[tip]}</span>
    </button>
  </>;
}
