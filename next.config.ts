import type { NextConfig } from 'next';
const apiOrigin = (process.env.BLOOK_API_ORIGIN || 'https://blook-server.vercel.app').replace(/\/$/, '');

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: '/api/backend/:path*', destination: `${apiOrigin}/api/:path*` },
      { source: '/api/auth/:path*', destination: `${apiOrigin}/api/auth/:path*` },
    ];
  },
};
export default nextConfig;
