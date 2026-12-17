'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLandingArchiveData } from './LandingArchiveData';

const columns = 52;
const rows = 48;
type Selection = { column: number; row: number; claimIndex: number };

function density(x: number, y: number): number {
  const ridge = 21 + 6 * Math.sin(x * 0.19) + 3 * Math.sin(x * 0.47 + 1.8);
  const strata = Math.abs(y - ridge);
  const grain = ((x * 73 + y * 151 + x * y * 19) % 101) / 101;
  const whiteGrain = ((x * 29 + y * 47 + x * y * 7) % 101) / 101;
  if (y > ridge + 5 && y < ridge + 14 && whiteGrain < 0.63) return 4;
  if (strata < 4) return grain < 0.77 ? 3 : 1;
  if (strata < 9) return grain < 0.43 ? 2 : 1;
  if (strata < 16) return grain < 0.17 ? 2 : 1;
  return grain < 0.055 ? 2 : 1;
}

/** A selected point samples one available resolved record, without encoding a relationship. */
export function EditorialPixelMatrix() {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement>(null);
  const activeRef = useRef<number[]>([]);
  const frameRef = useRef<number | null>(null);
  const touchTimerRef = useRef<number | null>(null);
  const selectionRef = useRef<Selection | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const { archived, demo } = useLandingArchiveData();
  const selectedClaim = selection ? archived[selection.claimIndex] : null;
  const pixels = useMemo(() => Array.from({ length: columns * rows }, (_, index) => {
    const x = index % columns;
    const y = Math.floor(index / columns);
    const unit = density(x, y);
    return unit === 3
      ? <rect key={index} x={x * 10 + 2} y={y * 10 + 2} width="7" height="7" />
      : <circle key={index} cx={x * 10 + 5} cy={y * 10 + 5} r={unit === 4 ? 3 : unit === 2 ? 2.5 : 1.15} fill={unit === 4 ? '#fff' : undefined} />;
  }), []);

  function clear() {
    const nodes = svgRef.current?.children;
    if (nodes) for (const index of activeRef.current) (nodes[index] as SVGElement).style.transform = '';
    activeRef.current = [];
  }
  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    if (touchTimerRef.current !== null) clearTimeout(touchTimerRef.current);
  }, []);

  function ripple(x: number, y: number) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { clear(); return; }
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      clear();
      const nodes = svgRef.current?.children;
      if (!nodes) return;
      const col = Math.floor(x / 10);
      const row = Math.floor(y / 10);
      for (let ry = Math.max(0, row - 10); ry <= Math.min(rows - 1, row + 10); ry++) {
        for (let cx = Math.max(0, col - 10); cx <= Math.min(columns - 1, col + 10); cx++) {
          const offsetX = cx * 10 + 5 - x;
          const offsetY = ry * 10 + 5 - y;
          const distance = Math.hypot(offsetX, offsetY);
          if (distance >= 88) continue;
          const index = ry * columns + cx;
          const strength = Math.pow(1 - distance / 88, 1.4);
          const drift = 11 * strength / Math.max(distance, 1);
          (nodes[index] as SVGElement).style.transform = `translate(${(offsetX * drift).toFixed(2)}px, ${(offsetY * drift).toFixed(2)}px) scale(${(1 + 1.65 * strength).toFixed(3)})`;
          activeRef.current.push(index);
        }
      }
    });
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 520 / bounds.width;
    const y = (event.clientY - bounds.top) * 480 / bounds.height;
    return { x, y, column: Math.max(0, Math.min(columns - 1, Math.floor(x / 10))), row: Math.max(0, Math.min(rows - 1, Math.floor(y / 10))) };
  }

  function choose(column: number, row: number) {
    if (archived.length === 0) return;
    const next = { column, row, claimIndex: Math.floor(Math.random() * archived.length) };
    selectionRef.current = next;
    setSelection(next);
  }

  function openSelected() {
    if (!selectionRef.current) choose(26, 24);
    const claim = selectionRef.current && archived[selectionRef.current.claimIndex];
    if (claim) router.push(`/event/${claim.id}`);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openSelected(); }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const { x, y, column, row } = point(event);
    ripple(x, y);
    const previous = selectionRef.current;
    if (!previous) { choose(column, row); return; }
    if (previous && (previous.column !== column || previous.row !== row)) {
      const next = { ...previous, column, row };
      selectionRef.current = next;
      setSelection(next);
    }
  }

  function leave() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    clear();
    selectionRef.current = null;
    setSelection(null);
  }

  return <div
    className="editorial-matrix-field"
    data-has-records={archived.length > 0}
    role={archived.length ? 'link' : undefined}
    tabIndex={archived.length ? 0 : undefined}
    aria-label={archived.length ? selectedClaim ? `Open archive record ${selectedClaim.id}: ${selectedClaim.title}` : 'Explore a random archive record' : undefined}
    aria-describedby={selectedClaim ? 'matrix-preview' : undefined}
    onClick={openSelected}
    onKeyDown={keyDown}
    onFocus={() => { if (!selectionRef.current) choose(26, 24); }}
    onBlur={leave}
    onPointerEnter={(event) => {
      const { column, row } = point(event);
      choose(column, row);
      if (event.pointerType !== 'touch') move(event);
    }}
    onPointerMove={(event) => { if (event.pointerType !== 'touch') move(event); }}
    onPointerDown={(event) => {
      if (event.pointerType !== 'touch') return;
      const { column, row } = point(event);
      choose(column, row);
      move(event);
      if (touchTimerRef.current !== null) clearTimeout(touchTimerRef.current);
      touchTimerRef.current = window.setTimeout(clear, 700);
    }}
    onPointerLeave={leave}
  >
    <svg ref={svgRef} className="editorial-matrix-svg" viewBox="0 0 520 480" role="img" aria-label="Abstract black and white pixel strata">{pixels}</svg>
    {selectedClaim && selection && <div className={`editorial-matrix-cluster${selection.column > 30 ? ' editorial-matrix-cluster--left' : ''}`} style={{ left: `${(selection.column * 10 + 5) / 520 * 100}%`, top: `${(selection.row * 10 + 5) / 480 * 100}%` }}>
      <span className="editorial-matrix-marker editorial-matrix-marker--active" aria-hidden="true" />
      <div className="editorial-matrix-preview" id="matrix-preview" role="status"><small>{demo ? 'SIMULATED RECORD' : 'ARCHIVE RECORD'} / #{String(selectedClaim.id).padStart(4, '0')}</small><strong>{selectedClaim.title}</strong><span>RESULT {selectedClaim.result}</span></div>
    </div>}
  </div>;
}
