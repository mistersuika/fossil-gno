'use client';

import { useEffect, useRef, useState } from 'react';
import { makeReviewReport, parseReviewState, reviewMarkdown, type Review } from './reviewReport';
import { DEMO_WALLET, EMPTY_WALLET, FOURTH_WALLET } from './fixtures';

type PageKey = 'landing' | 'active' | 'reveal' | 'archive' | 'detail' | 'submit' | 'profile' | 'publicProfile' | 'whitepaper';
const PAGES: { key: PageKey; label: string; path: string }[] = [
  { key: 'landing', label: 'Landing', path: '/' },
  { key: 'active', label: 'Active statements', path: '/active' },
  { key: 'reveal', label: 'Reveal', path: '/reveal' },
  { key: 'archive', label: 'Archive', path: '/archive' },
  { key: 'detail', label: 'Statement detail', path: '/event/2' },
  { key: 'submit', label: 'Submit', path: '/submit' },
  { key: 'profile', label: 'Profile', path: '/profile' },
  { key: 'publicProfile', label: 'Public STRATUM', path: `/profile/${DEMO_WALLET}` },
  { key: 'whitepaper', label: 'Whitepaper', path: '/whitepaper' },
];
const SCENARIOS = [
  ['new', 'New statement', 1], ['active', 'Active voting', 2],
  ['reveal', 'Waiting to reveal', 3], ['revealed', 'Vote revealed', 4],
  ['true', 'TRUE result', 5], ['false', 'FALSE result', 6],
  ['tie', 'TIE result', 7], ['cancelled', 'CANCELLED result', 8],
  ['claimable', 'Claimable reward', 9], ['claimed', 'Claimed reward', 10],
  ['profile', 'Wallet history', 9], ['empty', 'Empty archive', 0],
  ['public-empty', 'STRATUM · no activity', 0], ['public-one', 'STRATUM · one participation', 5],
  ['public-many', 'STRATUM · many participations', 9],
  ['no-actions', 'Wallet · no actions', 1], ['multiple-reveals', 'Wallet · multiple reveals', 3],
  ['failed-reveal', 'Wallet · failed reveal', 3], ['account-switch', 'Wallet · account switch', 3],
  ['error', 'Simulated error', 2], ['loading', 'Simulated loading', 2],
] as const;
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;
const KEY = 'fossil-design-review-v1';

function pageForPath(pathname: string): PageKey | null {
  if (pathname === '/') return 'landing';
  if (pathname.startsWith('/event/')) return 'detail';
  if (pathname.startsWith('/profile/')) return 'publicProfile';
  return PAGES.find((item) => item.path === pathname)?.key || null;
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function DesignLab() {
  const [page, setPage] = useState<PageKey>('landing');
  const [scenario, setScenario] = useState<string>('active');
  const [viewport, setViewport] = useState<keyof typeof VIEWPORTS>('desktop');
  const [walletMode, setWalletMode] = useState<'disconnected' | 'connected'>('disconnected');
  const [expanded, setExpanded] = useState(false);
  const [reviews, setReviews] = useState<Partial<Record<PageKey, Review>>>({});
  const [ready, setReady] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [navigationPath, setNavigationPath] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(1440);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved) setReviews(parseReviewState(saved, PAGES));
    } catch { /* Review remains available for this session. */ }
    if (window.innerWidth < 600) setViewport('mobile');
    else if (window.innerWidth < 900) setViewport('tablet');
    setReady(true);
  }, []);
  useEffect(() => { if (ready) try { window.localStorage.setItem(KEY, JSON.stringify(reviews)); } catch { /* Storage is optional. */ } }, [reviews, ready]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => setCanvasWidth(canvas.clientWidth));
    observer.observe(canvas);
    setCanvasWidth(canvas.clientWidth);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    function onNavigation(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (data?.type === 'fossil-preview-join') {
        setWalletMode('connected');
        setNavigationPath(null);
        setPage('active');
        setRefresh((count) => count + 1);
        return;
      }
      if (data?.type !== 'fossil-preview-location' || typeof data.pathname !== 'string') return;
      const nextPage = pageForPath(data.pathname);
      if (!nextPage) return;
      const params = new URLSearchParams(typeof data.search === 'string' ? data.search : '');
      if (params.get('previewWallet') === 'connected') setWalletMode('connected');
      for (const name of ['fossilDemo', 'scenario', 'previewWallet', 'previewTheme', 'revision']) params.delete(name);
      const query = params.toString();
      setNavigationPath(data.pathname + (query ? `?${query}` : ''));
      setPage(nextPage);
    }
    window.addEventListener('message', onNavigation);
    return () => window.removeEventListener('message', onNavigation);
  }, []);

  const current = reviews[page] || { status: 'NOT REVIEWED' as const, comment: '' };
  const selectedPage = PAGES.find((item) => item.key === page)!;
  const selectedScenario = SCENARIOS.find(([key]) => key === scenario) || SCENARIOS[1];
  const path = navigationPath || (page === 'detail' ? `/event/${selectedScenario[2] || 2}` : page === 'publicProfile' ? `/profile/${scenario === 'public-empty' ? EMPTY_WALLET : scenario === 'public-one' ? FOURTH_WALLET : DEMO_WALLET}` : selectedPage.path);
  const [pathname, search = ''] = path.split('?');
  const previewParams = new URLSearchParams(search);
  previewParams.set('fossilDemo', '1');
  previewParams.set('scenario', scenario);
  previewParams.set('previewWallet', walletMode);
  previewParams.set('revision', String(refresh));
  const previewSrc = `${pathname}?${previewParams.toString()}`;
  const dimension = VIEWPORTS[viewport];
  const scale = Math.min(1, Math.max(0.3, (canvasWidth - 48) / dimension.width));

  function update(patch: Partial<Review>) {
    setReviews((existing) => ({ ...existing, [page]: { ...current, ...patch } }));
  }
  function choosePage(value: PageKey) {
    setNavigationPath(null);
    if (['profile', 'active', 'submit', 'reveal'].includes(value)) setWalletMode('connected');
    if (value === 'publicProfile') setWalletMode('disconnected');
    setPage(value);
    setRefresh((count) => count + 1);
  }
  function chooseScenario(value: string) {
    setNavigationPath(null);
    setScenario(value);
    setRefresh((count) => count + 1);
  }
  function report() {
    return makeReviewReport(PAGES, reviews, new Date().toISOString());
  }
  function exportMarkdown() {
    download('fossil-design-review.md', reviewMarkdown(report()), 'text/markdown');
  }

  return <div className={`lab-shell${expanded ? ' lab-expanded' : ''}`}>
    <header className="lab-header"><div><span className="lab-kicker">FOSSIL / LOCAL ONLY</span><h1>Design Lab</h1><p>Review the real pages with fictional protocol data. Nothing here signs or moves GNOT.</p></div><span className="lab-marker">DEVELOPMENT PREVIEW</span></header>
    <div className="lab-workspace">
      <aside className="lab-sidebar">
        <label className="lab-label" htmlFor="lab-page">Page</label>
        <select id="lab-page" value={page} onChange={(event) => choosePage(event.target.value as PageKey)}>{PAGES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
        <nav className="lab-page-list" aria-label="Pages to review">{PAGES.map((item) => <button key={item.key} type="button" aria-current={page === item.key ? 'page' : undefined} onClick={() => choosePage(item.key)}><span>{item.label}</span><small>{reviews[item.key]?.status || 'NOT REVIEWED'}</small></button>)}</nav>

        <label className="lab-label" htmlFor="lab-scenario">Demo scenario</label>
        <select id="lab-scenario" value={scenario} onChange={(event) => chooseScenario(event.target.value)}>{SCENARIOS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        <p className="lab-help">Choose Statement detail to inspect the selected scenario. Actions in the preview update local fictional state.</p>

        <div className="lab-label">Review / {selectedPage.label}</div>
        <div className="lab-review-options">{(['NOT REVIEWED', 'KEEP', 'NEEDS CHANGES'] as const).map((status) => <button key={status} type="button" aria-pressed={current.status === status} onClick={() => update({ status })}>{status}</button>)}</div>
        <label className="lab-label" htmlFor="lab-feedback">Feedback</label>
        <textarea id="lab-feedback" maxLength={2000} rows={5} value={current.comment} onChange={(event) => update({ comment: event.target.value })} placeholder="What should stay or change on this page?" />
        <div className="lab-export"><button type="button" onClick={exportMarkdown}>Export Markdown ↓</button><button type="button" onClick={() => download('fossil-design-review.json', JSON.stringify(report(), null, 2) + '\n', 'application/json')}>Export JSON ↓</button></div>
      </aside>

      <section className="lab-stage" aria-label="Interactive page preview">
        <div className="lab-stage-toolbar">
          <label className="lab-toolbar-page" htmlFor="lab-toolbar-page">Page <select id="lab-toolbar-page" value={page} onChange={(event) => choosePage(event.target.value as PageKey)}>{PAGES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <label className="lab-toolbar-page" htmlFor="lab-toolbar-scenario">Scenario <select id="lab-toolbar-scenario" value={scenario} onChange={(event) => chooseScenario(event.target.value)}>{SCENARIOS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <div className="lab-segment" aria-label="Preview wallet">{(['disconnected', 'connected'] as const).map((value) => <button type="button" key={value} aria-pressed={walletMode === value} onClick={() => setWalletMode(value)}>{value}</button>)}</div>
          <div className="lab-segment" aria-label="Viewport">{(Object.keys(VIEWPORTS) as (keyof typeof VIEWPORTS)[]).map((value) => <button type="button" key={value} aria-pressed={viewport === value} onClick={() => setViewport(value)}>{value}</button>)}</div>
          <button className="lab-expand" type="button" aria-pressed={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? 'Close full view' : 'Expand preview'}</button>
          {!expanded && <a className="lab-review-link" href="#lab-feedback">Review this page ↓</a>}
          <span className="lab-stage-size">{dimension.width} × {dimension.height}</span>
        </div>
        <div className="lab-canvas" ref={canvasRef}><div className="lab-frame-wrap" style={{ width: dimension.width * scale, height: dimension.height * scale }}><div className="lab-frame" style={{ width: dimension.width, height: dimension.height, transform: `scale(${scale})` }}><iframe ref={iframeRef} key={`${scenario}-${walletMode}-${refresh}`} data-fossil-demo="true" title={`${selectedPage.label}, ${walletMode}, in simulated Fossil`} src={previewSrc} sandbox="allow-same-origin allow-scripts allow-forms allow-downloads" /></div></div></div>
      </section>
    </div>
  </div>;
}
