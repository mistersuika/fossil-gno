'use client';
import { useRouter } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { SubmitForm } from '@/components/SubmitForm';
import { Footer } from '@/components/Footer';
import { VisitorGate } from '@/components/VisitorGate';

export default function SubmitPage() {
  const router = useRouter();
  return <VisitorGate><div className="min-h-screen bg-[var(--background)] flex flex-col fossil-document fossil-submit">
    <SiteHeader />
    <main className="flex-1 max-w-2xl w-full mx-auto px-6 lg:px-8 py-16 fossil-document-main">
      <div className="mb-12 fossil-page-hero">
        <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)] mb-5">New Entry</div>
        <h1 className="text-[42px] md:text-[64px] font-medium tracking-[-0.07em] text-[var(--foreground)] mb-6 leading-[1.02]">Submit a Claim</h1>
        <p className="text-[14px] text-[var(--muted)] leading-relaxed max-w-lg">You set the stake and cast the first vote.</p>
      </div>
      <div className="mb-10 border-l-2 border-[var(--border)] pl-5">
        <p className="text-xs leading-relaxed text-[var(--muted)]">72 h to commit · 48 h to reveal</p>
        <p className="mt-3 text-xs leading-relaxed">Keep your encrypted backup and passphrase separately until reveal.</p>
      </div>
      <SubmitForm onSuccess={(id) => router.push(`/event/${id}`)} />
    </main>
    <Footer />
  </div></VisitorGate>;
}
