import type { Metadata } from 'next';
import './whitepaper.css';

export const metadata: Metadata = {
  title: 'Fossil — White Paper',
  description: 'The Registry of Epistemological Truth: a decentralized protocol for collective memory on Gno.land.',
};

const contents = [
  ['01', 'Philosophy & Vision'], ['02', 'The Problem'],
  ['03', 'The Solution: the Fossil Protocol'], ['04', 'Consensus Mechanism'],
  ['05', 'Technical Architecture on Gno.land'], ['06', 'Protocol Parameters'],
  ['07', 'Economic Model'], ['08', 'Game Theory'], ['09', 'Security'],
  ['10', 'Scalability and Reward Distribution'], ['11', 'User Experience'],
  ['12', 'Limits'], ['13', 'Conclusion'],
] as const;

function PaperSection({ number, title, children }: { number: string; title: string; children: React.ReactNode }) {
  return <section id={`section-${number}`} className="whitepaper-section">
    <div className="whitepaper-section-marker">{number} / 13</div>
    <div className="whitepaper-section-body"><h2>{title}</h2>{children}</div>
  </section>;
}

export default function WhitepaperPage() {
  return <div className="fossil-whitepaper fossil-document">
    <main className="whitepaper-main fossil-document-main">
      <div className="whitepaper-intro">
        <p className="whitepaper-eyebrow">WHITE PAPER / GNO V1</p>
        <div className="whitepaper-hero">
          <h1>FOSSIL</h1>
          <div className="whitepaper-intro-bottom">
            <p>The Registry of Epistemological Truth<br />Decentralized Protocol for Collective Memory on Gno.land</p>
            <p className="whitepaper-edition">Gno protocol v1<br />December 2026</p>
          </div>
        </div>
      </div>

      <nav className="whitepaper-contents" aria-label="White paper contents">
        <h2>Contents</h2>
        <ol>{contents.map(([number, title]) => <li key={number}><a href={`#section-${number}`}><span>{number}</span><span>{title}</span></a></li>)}</ol>
      </nav>

      <PaperSection number="01" title="Philosophy & Vision">
        <h3>The distinction between Reality and Truth</h3>
        <p>The foundation of Fossil rests on an essential philosophical nuance: the distinction between Reality and Truth.</p>
        <p>Reality exists independently of the observer. Truth, on the other hand, is a human construction: an interpretation of the world validated by knowledge, evidence, methods, and the consensus of a given era.</p>
        <p>Fossil does not claim to capture absolute reality. It archives what a collectivity considers true at a given moment: the Truth of the Moment. A TRUE vote is a participant’s judgment about a claim, not a proof of the claim.</p>
        <div className="whitepaper-example"><span>EXAMPLE / THE SHAPE OF THE EARTH</span><p>Imagine a community in an earlier era accepting a claim that the Earth is flat, and a later community rejecting that claim after better observations. Fossil would preserve the earlier judgment as a historical belief, not endorse it as a physical fact. The two records would show how a community’s understanding changed without rewriting the earlier moment.</p></div>
        <h3>Our vision</h3>
        <p>Fossil is a chronology of the evolution of human thought.</p>
        <p>By archiving an economic and social consensus at a moment T, the protocol protects each stage of our understanding against forgetting, alteration, or retroactive revisionism.</p>
        <p>We are building a system in which:</p>
        <ul><li>truth is verified through a visible vote, not imposed by a central authority;</li><li>economic alignment encourages participants to take a position seriously;</li><li>epistemological humility is the rule: what we consider true today may become tomorrow a historical curiosity.</li></ul>
      </PaperSection>

      <PaperSection number="02" title="The Problem">
        <h3>Centralized revisionism</h3>
        <p>Current information systems — collaborative encyclopedias, institutional databases, state archives, private platforms — are mutable. A past truth can be erased, corrected, reformulated, or replaced to fit present interests.</p>
        <h3>Crisis of trust</h3>
        <p>The absence of skin in the game in information verification allows:</p>
        <ul><li>manipulation campaigns;</li><li>artificial consensus;</li><li>the use of bots and synthetic identities;</li><li>the diffusion of narratives at no real cost for their authors.</li></ul>
        <p>When no risk is associated with taking a position, the value of collective validation collapses. A stake adds cost to participation, although it cannot establish that a wallet is a unique person or that the resulting judgment is correct.</p>
        <h3>Loss of historical context</h3>
        <p>We gradually lose the memory of our own frameworks of thought: what we believed, why we believed it, how our certainties evolved. Without this memory, we sometimes preserve the conclusions, but we lose the history of their formation.</p>
      </PaperSection>

      <PaperSection number="03" title="The Solution: the Fossil Protocol">
        <p>Fossil introduces a decentralized consensus protocol designed to archive the truth of a given moment. It relies on:</p>
        <ul><li>a commit–reveal voting mechanism;</li><li>a staking system in GNOT, represented as ugnot in the realm;</li><li>an economic redistribution model;</li><li>versioned historical records on Gno.land.</li></ul>
        <p>Each submission takes the form of a claim: a clear, contextualized, and categorized statement submitted to collective judgment. In Gno v1, the title carries the statement and the description carries its context; there is no separate context or evidence field.</p>
        <p>The result of the process does not claim to produce absolute truth. It records an archived truth — the state of a consensus among participating wallets at a given moment.</p>
      </PaperSection>

      <PaperSection number="04" title="Consensus Mechanism">
        <p>The protocol relies on a hidden-commit vote structured in four phases.</p>
        <h3>1 · Proposal</h3>
        <p>The proposer gives the claim a title, a description and a category, sets the stake and commits the first vote. The same stake and the same deadlines apply to everyone who joins.</p>
        <h3>2 · Commit</h3>
        <p>For 72 hours, each participating wallet locks its stake and records a commitment. The address is public. The choice remains hidden as long as the participant keeps a strong, random secret known as a salt.</p>
        <p>Fossil combines the TRUE or FALSE vote and its 32-byte salt with the protocol domain, network, realm, claim number and wallet address. A SHA-256 hash binds the vote to that particular moment and participant.</p>
        <h3>3 · Reveal</h3>
        <p>During the next 48 hours, the same wallet discloses its choice and salt. Both become public. If the hash matches, the realm counts the vote and replaces the commitment in the register with the choice itself.</p>
        <p>Only revealed votes count. A participant who misses this window forfeits the stake unless nobody reveals, in which case every participant may reclaim it.</p>
        <h3>4 · Resolution</h3>
        <p>Once the reveal phase is over, any direct wallet can trigger resolution. The realm determines the final result, the majority side when one exists, and the rewards claimable individually. Resolution is definitive and cannot be repeated.</p>
        <p>A simple majority of revealed votes gives TRUE or FALSE. Equal, nonzero counts give TIE. No reveals give CANCELLED. There is no quorum. A single reveal can decide a claim.</p>
        <p>The passing of time closes the vote. The claim remains open for resolution until someone calls <code>Resolve</code>.</p>
      </PaperSection>

      <PaperSection number="05" title="Technical Architecture on Gno.land">
        <p><strong>The process is temporary. The imprint is permanent.</strong></p>
        <p>Fossil V1 is live on Gno.land. Its public record begins with the publication of the realm on mainnet.</p>
        <div className="whitepaper-table-wrap"><table><tbody>
          <tr><th scope="row">Network</th><td>Gno.land mainnet · <code>gnoland-1</code></td></tr>
          <tr><th scope="row">Realm</th><td><a href="https://gno.land/r/g1xng0aea0kw87vcppm8r4dw0qydg0sxwu577ph7/fossil/v1"><code>gno.land/r/g1xng0aea0kw87vcppm8r4dw0qydg0sxwu577ph7/fossil/v1</code></a></td></tr>
          <tr><th scope="row">Publication block</th><td>2332829</td></tr>
          <tr><th scope="row">Status</th><td>LIVE</td></tr>
        </tbody></table></div>
        <h3>One register for each claim</h3>
        <p>Each claim has a single register ordered by wallet address. A self-balancing tree, known as an AVL tree, keeps the entries in order as people join. Each address occupies one place, first holding a commitment, then a single letter, T or F, when the vote is revealed.</p>
        <h3>The collective archive</h3>
        <p>The archive preserves the claim in its original words, its author, category, stake and dates, the number of commitments, both vote counts and the final outcome. A minority vote remains as legible as a majority vote. An unrevealed commitment records participation without attributing a choice.</p>
        <h3>STRATUM</h3>
        <p>Read across a single claim, the register tells us how a community judged it. Read across claims for one address, the same entries form STRATUM, the public history of that wallet’s participation. Withdrawing a reward leaves the vote in place.</p>
        <p>Each version belongs to its own realm so that earlier judgments can still be read under the rules that shaped them.</p>
      </PaperSection>

      <PaperSection number="06" title="Protocol Parameters">
        <p>The current Gno protocol defines a minimum stake of 2 GNOT, bounded title and description lengths, fixed voting durations, and a predefined set of categories.</p>
        <h3>Supported categories</h3>
        <ul><li>Science</li><li>Economics</li><li>Politics</li><li>Society</li><li>Technology</li></ul>
        <h3>Current parameters</h3>
        <div className="whitepaper-table-wrap"><table><tbody>
          <tr><th scope="row">Voting</th><td>TRUE or FALSE; no quorum; one commitment per wallet and claim</td></tr>
          <tr><th scope="row">Time</th><td>72 hours to commit, then 48 hours to reveal; resolution after 120 hours</td></tr>
          <tr><th scope="row">Claim text</th><td>Title: 1–140 UTF-8 bytes; description: 1–2,000 UTF-8 bytes</td></tr>
          <tr><th scope="row">Stake</th><td>Set by the proposer and identical for all participants on that claim. Minimum 2 GNOT.</td></tr>
          <tr><th scope="row">Discovery</th><td>At most 50 claims per listed page</td></tr>
        </tbody></table></div>
        <p>For a claim at the <strong>2 GNOT minimum</strong>, a suggested budget of <strong>3 GNOT</strong> leaves about 1 GNOT in the wallet for storage deposits and network fees across the cycle, including reveal and withdrawal. Only the stake enters the pool.</p>
        <p>The proposer also stores the claim itself. A longer description can make submission more expensive than joining an existing claim. The budget is a guide based on local measurements. Actual mainnet costs can exceed it.</p>
      </PaperSection>

      <PaperSection number="07" title="Economic Model">
        <p>A collective truth has value only if those who validate it assume real risk.</p>
        <p>Every participant puts the same amount at risk. Each revealed vote carries the same weight. <strong>The platform receives 0%.</strong></p>
        <h3>Distribution</h3>
        <p>When one side wins, the losing pool consists of the stakes on the other side and those left unrevealed. At resolution the proposer receives 3% of this pool, rounded down to the nearest ugnot, one millionth of a GNOT. This share is independent of the proposer’s own vote.</p>
        <p>Each winner recovers the original stake and an equal share of the remaining pool. Any indivisible units go one apiece to the first winning addresses in lexicographic order. Revealing or withdrawing early confers no advantage.</p>
        <div className="whitepaper-example"><span>EXAMPLE / THREE STAKES OF 2 GNOT</span><p>The proposer and a second participant reveal TRUE. A third reveals FALSE. Of the 2 GNOT lost, 0.06 GNOT goes to the proposer and 1.94 GNOT is shared equally. Each winner can withdraw 2.97 GNOT, including the original stake. The proposer receives 3.03 GNOT in all, the second participant 2.97 GNOT and the third nothing. Together they account for the full 6 GNOT.</p></div>
        <h3>Special cases</h3>
        <p><strong>Tie.</strong> When revealed TRUE and FALSE counts are equal and nonzero, every revealer is eligible. If everyone revealed, they each recover their stake. If someone did not reveal, that wallet’s stake is distributed under the same 3% and remainder rule.</p>
        <p><strong>Unanimity.</strong> When everyone reveals the same choice, there is no losing pool and every participant can recover their stake. A non-revealer still loses its stake even when all revealed votes agree.</p>
        <p><strong>No reveal.</strong> The result is CANCELLED. No stake is paid to the proposer at resolution. Every committed wallet, including the proposer, may reclaim exactly its own stake once; unclaimed stakes remain reserved.</p>
        <p>Winners and participants in a cancelled claim use <code>ClaimReward</code> to collect their own payment. Each entitlement remains reserved without expiry and can be collected only once. A stake refund does not reimburse network fees.</p>
      </PaperSection>

      <PaperSection number="08" title="Game Theory">
        <p>Fossil creates a Schelling-game-like environment in which a participant may try to anticipate the strongest revealed consensus based on the information available. The design encourages serious evaluation of claims, anticipation of collective judgment, and avoidance of impulsive voting.</p>
        <p>Commit–reveal prevents a wallet from changing its committed choice after seeing on-chain reveals. It makes following a visible majority during the commit phase impossible. It does not stop off-chain coordination, vote buying or the use of multiple wallets. Economic alignment can discipline participation, but it does not prove that the majority is factually correct or that honest voting is always the most profitable strategy.</p>
      </PaperSection>

      <PaperSection number="09" title="Security">
        <h3>Sybil resistance</h3>
        <p>One wallet can commit once per claim, and each commitment locks the same stake in ugnot. Creating extra voting wallets therefore requires extra capital. Resistance is economic, not identity-based: one person may still control many wallets.</p>
        <h3>Vote buying resistance</h3>
        <p>Commit hides the vote on-chain until reveal when the salt is unpredictable and private. Participants can still share their vote or salt off-chain. Bribery is harder to verify from the chain before reveal, not impossible.</p>
        <h3>Collusion resistance</h3>
        <p>Votes are hidden during commit, limiting information about the emerging on-chain majority. Coordination remains possible outside the protocol, including coordinated non-revelation.</p>
        <h3>Immutability and secrets</h3>
        <p>Once resolved, a claim has no provision for revision or a second vote. Before reveal, the participant alone is responsible for preserving the choice and its salt.</p>
        <p>The Fossil client encrypts both in a backup file using AES-256-GCM. A key derived from the participant’s passphrase protects the contents and allows the client to detect alterations. A strong passphrase matters because anyone with a copy can try guesses offline. Encryption cannot protect a vote on a compromised device.</p>
      </PaperSection>

      <PaperSection number="10" title="Scalability and Reward Distribution">
        <p>Each branch of the register keeps counts of TRUE, FALSE and outstanding commitments. At resolution these counts let the realm locate the last address entitled to an extra ugnot by following a single path through the tree. There is no need to visit every wallet or pay everyone in one transaction.</p>
        <p>Replacing a hash with a vote frees space. If the transaction reduces storage overall, the network may return part of the deposit to the caller. This is separate from the distribution of stakes.</p>
        <p>On a claim with at least one reveal, the wallet resolving it can clear only its own unrevealed hash. On cancellation, each refund clears the recipient’s hash. Other unrevealed hashes may remain. These changes affect current storage and leave past transactions public.</p>
        <div className="whitepaper-example"><span>LOCAL MEASUREMENT / 1,000 PARTICIPANTS</span><p>In a comparison on Gno v1.9.0, 600 wallets revealed TRUE, 300 revealed FALSE and 100 did not reveal. After withdrawals, the single register design used 1,234,947 bytes of net storage for the claim, down from 6,375,629 bytes with the earlier design. The 80.6% reduction was measured locally. Mainnet savings will depend on participation and the pattern of reveals.</p></div>
      </PaperSection>

      <PaperSection number="11" title="User Experience">
        <p>Fossil is a memory interface. Reading a claim requires no wallet. Its words, its moment in time and the distribution of votes give the final label its meaning.</p>
        <h3>Keeping a vote</h3>
        <p>Before submitting a claim or joining one, choose a passphrase, download the encrypted backup and open it again in the client to verify the copy. Keep the file and passphrase separately until the reveal is confirmed.</p>
        <p>During reveal, open the file with the passphrase, even on another device, and use the original wallet. The client checks the recovered vote against the commitment for that network, realm, claim and address.</p>
        <p><strong>The wallet alone cannot recover the vote.</strong> Losing the file or forgetting the passphrase can cost the participant the stake. Older, unencrypted backups remain readable and must be kept private.</p>
      </PaperSection>

      <PaperSection number="12" title="Limits">
        <p>Fossil does not capture Reality. It captures a situated consensus.</p>
        <ul><li>low participation may skew results;</li><li>manipulation is possible, even when participation has a cost;</li><li>the result depends on the quality and diversity of participating wallets;</li><li>a majority of revealed votes is not absolute truth;</li><li>there is no quorum, so one reveal can determine a result;</li><li>lost salts and coordinated non-revelation can change the outcome and distribution.</li></ul>
        <p>The realm is live on mainnet. The figures for storage and the suggested participation budget come from local tests. Independent security review and end-to-end validation with the Adena extension remain unconfirmed. The mainnet realm and the availability of transactions in the web client are separate matters.</p>
      </PaperSection>

      <PaperSection number="13" title="Conclusion">
        <p>Fossil is not only a technological tool. It is a philosophical infrastructure of memory.</p>
        <p>By recording not only statements but the way they are validated, Fossil becomes:</p>
        <ul><li>a defense against revisionism;</li><li>an archive of intellectual progress;</li><li>a mirror of human thought;</li><li>a foundation for future understanding.</li></ul>
        <p>We do not capture Reality.</p>
        <p>We archive the Truth of the Moment.</p>
        <p>Truth is verified, not dictated. Here, verification means a transparent record of collective judgment; it does not certify the physical world.</p>
      </PaperSection>

      <p className="whitepaper-colophon">FOSSIL / GNO V1 / MAINNET EDITION / DECEMBER 2026</p>
    </main>
  </div>;
}
