import type { NextConfig } from 'next';

import { config, isLocalConfiguration, localEndpoint } from './src/lib/config';

if (process.env.FOSSIL_RPC_TARGET !== undefined &&
    (!isLocalConfiguration() || process.env.FOSSIL_RPC_TARGET !== localEndpoint)) {
  throw new Error('RPC proxy requires the pinned local profile and endpoint.');
}
const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(config.profile === 'preview' ? { devIndicators: false as const } : {}),
  pageExtensions: process.env.NODE_ENV === 'development' && config.profile === 'preview'
    ? ['dev.tsx','tsx','ts','jsx','js'] : ['tsx','ts','jsx','js'],
  distDir: process.env.FOSSIL_NEXT_DIST_DIR || '.next',
  allowedDevOrigins: ['127.0.0.1', '[::1]'],
  async headers() {
    if (process.env.NODE_ENV === 'development') return [];
    return [{ source: '/:path*', headers: [
      ...(['onyx','mainnet'].includes(config.profile) ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] }];
  },
};
export default nextConfig;
