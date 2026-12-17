export async function boundedJson(message: Request | Response, limit: number, signal: AbortSignal) {
  const size = message.headers.get('content-length');
  if (!message.body || (size !== null && (!/^\d+$/.test(size) || Number(size) > limit))) {
    void message.body?.cancel().catch(() => {});
    throw new Error('Invalid RPC size.');
  }
  const reader = message.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    let text = '';
    const decoder = new TextDecoder('utf-8', { fatal: true });
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      limit -= value.byteLength;
      if (limit < 0) throw new Error();
      text += decoder.decode(value, { stream: true });
    }
    const json = JSON.parse(text + decoder.decode());
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error();
    return json;
  } catch {
    cancel();
    throw new Error('Invalid or oversized RPC response.');
  } finally { signal.removeEventListener('abort', cancel); }
}

export async function readRpc(url: string, body?: string, limit = 1024 * 1024) {
  try {
    const signal = AbortSignal.timeout(10_000);
    const response = await fetch(url, {
      signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
    });
    if (!response.ok) { void response.body?.cancel().catch(() => {}); throw new Error(); }
    const json = await boundedJson(response, limit, signal);
    if (json.jsonrpc !== '2.0' || (body && json.id !== 1) || json.error != null ||
        !json.result || typeof json.result !== 'object' || Array.isArray(json.result)) throw new Error();
    return json;
  } catch { throw new Error('RPC unavailable or invalid response.'); }
}
