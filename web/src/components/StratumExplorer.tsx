'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { publicPosition, stratumPosition } from '@/lib/stratum';
import { WalletIdentityField } from './WalletIdentityField';
import type { PersonalEntry } from '@/lib/personalActivity';

type Props = { address: string; chainId: string; entries: PersonalEntry[]; onOpen: (id: number | null) => void;
  selection?: { id: number | null; select: (id: number | null) => void; numbered: boolean };
};

const columns = 52;
const rows = 52;

/** The artwork is address-derived; each archive ID has a stable location independent of scan order. */
export function StratumExplorer({ address, chainId, entries, onOpen, selection }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const active = useRef<number[]>([]);
  const frame = useRef<number | null>(null);
  const [internalId, setInternalId] = useState<number | null>(null);
  const id = selection ? selection.id : internalId;
  const setId = selection?.select ?? setInternalId;
  const study = !!selection;
  const points = useMemo(() => {
    const placed = entries.map(entry => ({ ...stratumPosition(entry.claim.id), entry }));
    if (!study || placed.length > 50) return placed;
    // Keep nearby labels and finger targets distinct without moving the underlying field.
    for (let i = 1; i < placed.length; i++) {
      const point = placed[i];
      const {x,y} = point;
      for (let n = 0; n < 24; n++) {
        const radius = n === 0 ? 0 : 13 * Math.ceil(n / 8);
        const angle = n * Math.PI / 4;
        const left = x + radius * Math.cos(angle), top = y + radius * Math.sin(angle);
        if (left < 9 || left > 87 || top < 12 || top > 91) continue;
        if (placed.slice(0,i).some(other => Math.hypot(left-other.x, top-other.y) < 14)) continue;
        point.x = left; point.y = top; break;
      }
    }
    return placed;
  }, [entries, study]);
  const index = Math.max(0, points.findIndex(point => point.entry.claim.id === id));
  const current = points[index]?.entry;
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);

  function clear() {
    const nodes = svg.current?.children;
    if (nodes) for (const index of active.current) (nodes[index] as SVGElement).style.transform = '';
    active.current = [];
  }
  function ripple(x: number, y: number) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { clear(); return; }
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      clear();
      const nodes = svg.current?.children;
      if (!nodes) return;
      const column = Math.floor(x / 10);
      const row = Math.floor(y / 10);
      for (let ry = Math.max(0, row - 9); ry <= Math.min(rows - 1, row + 9); ry++) {
        for (let cx = Math.max(0, column - 9); cx <= Math.min(columns - 1, column + 9); cx++) {
          const dx = cx * 10 + 5 - x;
          const dy = ry * 10 + 5 - y;
          const distance = Math.hypot(dx, dy);
          if (distance >= 82) continue;
          const index = ry * columns + cx;
          const strength = Math.pow(1 - distance / 82, 1.4);
          const drift = 10 * strength / Math.max(distance, 1);
          (nodes[index] as SVGElement).style.transform = `translate(${(dx * drift).toFixed(2)}px, ${(dy * drift).toFixed(2)}px) scale(${(1 + 1.6 * strength).toFixed(3)})`;
          active.current.push(index);
        }
      }
    });
  }
  function nearest(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) * 100 / box.width;
    const y = (event.clientY - box.top) * 100 / box.height;
    let distance = Infinity;
    let nearestId: number | null = null;
    for (const point of points) {
      const d = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (d < distance) { distance = d; nearestId = point.entry.claim.id; }
    }
    return { x, y, nearestId };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') return;
    const { x, y, nearestId } = nearest(event);
    ripple(x * 5.2, y * 5.2);
    setId(nearestId);
  }
  function leave() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    clear();
  }
  function step(delta: number) {
    if (points.length) setId(points[(index + delta + points.length) % points.length].entry.claim.id);
  }
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!current) return;
    switch (event.key) {
      case 'Enter': case ' ': onOpen(current.claim.id); break;
      case 'ArrowLeft': case 'ArrowUp': step(-1); break;
      case 'ArrowRight': case 'ArrowDown': step(1); break;
      default: return;
    }
    event.preventDefault();
  }
  return <>
    <div className="stratum-field" role={current ? 'button' : 'img'} tabIndex={current ? 0 : undefined}
      aria-label={current ? 'Explore archived votes. Use arrow keys to browse and Enter to open.' : 'Wallet composition without archived votes'}
      aria-describedby={current ? 'stratum-caption' : undefined}
      onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave}
      onClick={event => {
        if (!current) return;
        const chosen = event.detail ? nearest(event).nearestId : current.claim.id;
        setId(chosen); onOpen(chosen);
      }} onKeyDown={keyDown}>
      <WalletIdentityField address={address} chainId={chainId} svgRef={svg} />
      {points.map(({ x, y, entry }, i) => <span key={entry.claim.id} aria-hidden="true"
        className="trace-point" data-number={selection?.numbered ? String(i+1).padStart(2,'0') : undefined} data-current={i === index} style={{left:x+'%',top:y+'%'}} />)}
    </div>
    {!selection && current && <div className="trace-caption">
      <div id="stratum-caption" aria-live="polite" aria-atomic="true">
        <small>#{String(current.claim.id).padStart(4,'0')} · Result {current.claim.result} · {current.vote?.revealed ? 'Vote ' : ''}{publicPosition(current)}</small>
        <button type="button" onClick={()=>onOpen(current.claim.id)}>{current.claim.title} ↗</button>
      </div>
      {points.length > 1 && <div className="trace-steps">
        <button type="button" aria-label="Previous record" onClick={()=>step(-1)}>←</button>
        <button type="button" aria-label="Next record" onClick={()=>step(1)}>→</button>
      </div>}
    </div>}
  </>;
}
