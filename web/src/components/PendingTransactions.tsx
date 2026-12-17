'use client';
import { useEffect, useState } from 'react';
import { pendingFor, checkPending } from '@/lib/transactions';

export function PendingTransactions({address}: {address:string}) {
  const [items,setItems] = useState<ReturnType<typeof pendingFor>>([]);
  const [message,setMessage] = useState('');
  useEffect(() => {
    function refresh() {
      try { setItems(pendingFor(address)); }
      catch { setMessage('Cannot read local transaction records. Verify node history.'); }
    }
    refresh();
    window.addEventListener('storage',refresh);
    window.addEventListener('fossil-transactions',refresh);
    return () => {
      window.removeEventListener('storage',refresh);
      window.removeEventListener('fossil-transactions',refresh);
    };
  },[address]);
  if (!items.length && !message) return null;
  return <aside className="p-4 text-xs break-all" role="status">
    {items.map(p => <p key={p.func+p.id}>{p.func} #{p.id} · Awaiting verification · {p.hash || 'Hash unavailable'}{' '}
      <button type="button" className="underline" onClick={() => {
        setMessage('Checking…');
        void checkPending(address,p).then(setMessage).catch(error => setMessage(error.message));
      }}>Check status</button></p>)}
    {message && <p>{message} <button type="button" onClick={() => setMessage('')}>Dismiss</button></p>}
  </aside>;
}
