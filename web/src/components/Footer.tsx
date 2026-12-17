import Link from 'next/link';
import { config } from '@/lib/config';

export function Footer() {
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <div className="site-footer-identity">
        <strong>Fossil</strong>
      </div>
      <div className="site-footer-links">
        <Link href="/whitepaper" target="_blank" rel="noopener noreferrer">WHITEPAPER</Link>
        {config.profile === 'mainnet'
          ? <a href={`https://${config.realm}`} target="_blank" rel="noopener noreferrer" title="Fossil V1 · Gno.land mainnet">CONTRACT</a>
          : <span className="site-footer-unavailable" aria-disabled="true" title="Contract link unavailable for this profile">CONTRACT</span>}
        <a href="https://x.com/FossiLabs" target="_blank" rel="noopener noreferrer" aria-label="FossiLabs on X" title="FossiLabs on X"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.829L0 1.154h7.594l5.243 6.932 6.064-6.933Zm-1.293 19.49h2.039L6.486 3.24H4.298l13.31 17.403Z" /></svg></a>
      </div>
    </div>
  </footer>;
}
