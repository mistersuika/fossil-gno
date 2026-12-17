import { Footer } from '@/components/Footer';
import { EditorialPixelMatrix } from '@/components/EditorialPixelMatrix';
import { EditorialArchiveStrip } from '@/components/EditorialArchiveStrip';
import { LandingSearch } from '@/components/LandingSearch';
import { JoinConsensus } from '@/components/JoinConsensus';
import { LandingArchiveData } from '@/components/LandingArchiveData';
import './proposal.css';

export default function EditorialLandingProposal() {
  return <div className="editorial-proposal">
    <main className="editorial-proposal-main">
      <LandingArchiveData>
      <section className="editorial-proposal-hero" aria-labelledby="editorial-proposal-title">
        <div className="editorial-proposal-copy">
          <h1 id="editorial-proposal-title">FOSSIL</h1>
          <div className="editorial-proposal-intro"><p>A record of collective belief.</p></div>
          <LandingSearch />
          <JoinConsensus />
        </div>
        <div className="editorial-proposal-graphic"><EditorialPixelMatrix /></div>
      </section>
      <EditorialArchiveStrip />
      </LandingArchiveData>
    </main>
    <Footer />
  </div>;
}
