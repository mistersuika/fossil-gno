import { NextResponse, type NextRequest } from 'next/server';
import { config as network } from './lib/config';

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith('/preview') && (process.env.NODE_ENV !== 'development' || network.profile !== 'preview'))
    return new NextResponse('Not Found', { status: 404 });
  if (process.env.NODE_ENV === 'development') return NextResponse.next();
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const endpoint = network.rpc.startsWith('https://') ? ' ' + network.rpc : '';
  const csp = [
    "default-src 'self'", "script-src 'nonce-" + nonce + "' 'strict-dynamic'",
    "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:",
    "connect-src 'self'" + endpoint, "object-src 'none'", "base-uri 'none'",
    "frame-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({request:{headers}});
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = { matcher: '/((?!_next/static/|_next/image/|fonts/|identity/).*)' };
