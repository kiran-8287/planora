import React, { useMemo, useState } from 'react';
import { CircleAlert, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { scanFloor } from './planner/placement.ts';
import { outline, suggestRepair, targetKind } from './planner/review.ts';
import './LayoutReview.css';

// Workspace edits replace the affected floor. Reuse the other floors' results.
const cache = new WeakMap();
function issuesFor(floor) {
  if (!cache.has(floor)) cache.set(floor, scanFloor(floor));
  return cache.get(floor);
}

export const ProjectIssues = React.memo(function ProjectIssues({ project }) {
  const count = project.floors.reduce((sum, floor) => sum + issuesFor(floor).length, 0);
  return count ? <span className="project-issues"><CircleAlert size={14}/>{issueCount(count)}</span> : null;
});

function issueCount(count) {
  return count + (count === 1 ? ' issue' : ' issues');
}

function center(floor, issue) {
  if (issue.point) return issue.point;
  const points = outline(floor, issue.targets[0]);
  return points.reduce((sum,p) => ({x:sum.x+p.x/points.length, y:sum.y+p.y/points.length}), {x:0,y:0});
}

export function useLayoutReview(project, floor, enabled) {
  const entries = useMemo(() => project.floors.flatMap(level =>
    issuesFor(level).map(issue => ({level,issue}))), [project.floors]);
  const [chosen, setChosen] = useState(null);
  const current = enabled && chosen?.level === floor && entries.includes(chosen) ? chosen : null;
  const repair = useMemo(() => current && suggestRepair(floor,current.issue), [current,floor]);
  const local = issuesFor(floor);
  return {entries, local, current, repair, setChosen};
}

function Highlight({floor, target, proposed, strong, scale}) {
  const points = outline(floor,target);
  const Shape = points.length === 2 ? 'polyline' : 'polygon';
  const color = proposed ? '#00795b' : '#c33320';
  const width = (target.thickness || 0) + (strong ? 5 : 3)/scale;
  return <Shape points={points.map(p => p.x+','+p.y).join(' ')}
    fill={points.length === 2 ? 'none' : color} fillOpacity={strong ? .23 : .09}
    stroke={color} strokeWidth={width} strokeLinejoin="round"
    strokeDasharray={proposed ? [6/scale,3/scale].join(' ') : undefined} />;
}

export const IssueMarks = React.memo(function IssueMarks({floor, local, current, repair, scale}) {
  const targets = new Set(current ? current.issue.targets : local.flatMap(issue => issue.targets));
  return <g aria-hidden="true" pointerEvents="none" className="issue-marks">
    {[...targets].map(target => <Highlight key={target.id} {...{floor,target,scale}} strong={!!current}/>)}
    {repair?.replacement && <Highlight floor={repair.next} target={repair.replacement} scale={scale} strong proposed/>}
    {(current ? [current.issue] : local).map((issue,i) => {
      const p = center(floor, issue);
      return <g key={i} transform={`translate(${p.x} ${p.y}) scale(${1/scale})`}>
        <circle r="9" fill="#ac2e1c" stroke="white" strokeWidth="1.5"/>
        <text y="4" textAnchor="middle" fontSize="12" fontWeight="bold" fill="white">!</text>
      </g>;
    })}
  </g>;
});

export function ReviewControls({review, onNavigate, onApply, onEdit}) {
  const {entries,current,setChosen,repair} = review;
  const index = entries.indexOf(current);
  function go(i) {
    const entry = entries[(i+entries.length)%entries.length];
    setChosen(entry);
    onNavigate(entry.level,center(entry.level,entry.issue));
  }
  if (!entries.length) return null;
  if (!current) return <button className="review-trigger" onClick={() => {
    const localIndex = entries.findIndex(entry => review.local.includes(entry.issue));
    go(Math.max(0,localIndex));
  }}><CircleAlert size={16}/>Review {issueCount(entries.length)}</button>;
  const {issue,level} = current;
  return <section className="layout-review" aria-label="Layout review">
    <header>
      <CircleAlert size={16}/><strong>Issue {index+1} of {entries.length}</strong>
      {entries.length > 1 && <>
        <button aria-label="Previous issue" onClick={() => go(index-1)}><ChevronLeft size={16}/></button>
        <button aria-label="Next issue" onClick={() => go(index+1)}><ChevronRight size={16}/></button>
      </>}
      <button aria-label="Close review" onClick={() => setChosen(null)}><X size={16}/></button>
    </header>
    <div aria-live="polite">
      <small>{level.name}</small>
      <p>{issue.message}</p>
      <p>{repair ? repair.label + '.' : 'Select a highlighted element to adjust it manually.'}</p>
    </div>
    <footer>
      {repair && <button className="button compact primary" onClick={() => onApply(repair,level)}>Apply fix</button>}
      {issue.targets.map((target,i) => {
        const kind = targetKind(target);
        const repeated = issue.targets.every(t => targetKind(t) === kind) && issue.targets.length > 1;
        return <button className="button compact" key={target.id} onClick={() => {
          setChosen(null);
          onEdit({kind,id:target.id});
        }}>Edit {kind}{repeated ? ' '+(i+1) : ''}</button>;
      })}
    </footer>
  </section>;
}
