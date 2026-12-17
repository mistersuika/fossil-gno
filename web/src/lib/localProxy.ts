import { config, isLocalConfiguration, localEndpoint } from './config.ts';
import { boundedJson, readRpc } from './transport.ts';

function safeRequest({ jsonrpc, id, method, params }: Record<string, any>) {
  if (jsonrpc !== '2.0' || id !== 1 || !params) throw new Error();
  if (method === 'tx' && typeof params.hash === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(params.hash))
    return JSON.stringify({ jsonrpc, id, method, params: { hash: params.hash } });
  const { path, data } = params;
  if (method !== 'abci_query' || path !== 'vm/qeval_json' || typeof data !== 'string') throw new Error();
  const decoded = atob(data);
  const prefix = config.realm + '.';
  if (!decoded.startsWith(prefix) || btoa(decoded) !== data) throw new Error();
  const expression = decoded.slice(prefix.length);
  const allowed = /^(?:Count\(\)|(?:Get|Phase|Accounting)\([1-9]\d{0,15}\)|GetVote\([1-9]\d{0,15},"g1[a-z0-9]{38}"\)|List\((?:0|[1-9]\d{0,15}),(?:[1-9]|[1-4]\d|50)\))$/;
  if (!allowed.test(expression) || Number(expression.split('(')[1].split(/[,)]/)[0]) > Number.MAX_SAFE_INTEGER) throw new Error();
  return JSON.stringify({ jsonrpc, id, method, params: { path, data } });
}

let active = 0, start = 0, requests = 0;
export async function relay(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get('host');
  if (!isLocalConfiguration() || !host || !/^(?:127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) ||
      url.search || url.pathname !== (request.method === 'POST' ? '/rpc' : '/rpc/status') ||
      !['GET','POST'].includes(request.method)) return new Response(null, {status:404});
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if ((site && site !== 'same-origin') || ((origin || request.method === 'POST') && origin !== url.protocol + '//' + host))
    return new Response(null, {status:403});
  if (Date.now() - start >= 1000) { start = Date.now(); requests = 0; }
  if (++requests > 120 || active >= 24) return new Response(null, {status:429});
  active++;
  try {
    let body;
    if (request.method === 'POST') {
      if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return new Response(null, {status:415});
      try { body = safeRequest(await boundedJson(request,4096,AbortSignal.timeout(3000))); }
      catch { return new Response(null, {status:400}); }
    }
    const json = await readRpc(localEndpoint + (body ? '' : '/status'), body, body ? undefined : 65536);
    return Response.json(json, {headers:{'Cache-Control':'no-store'}});
  } catch { return new Response(null, {status:502}); }
  finally { active--; }
}
