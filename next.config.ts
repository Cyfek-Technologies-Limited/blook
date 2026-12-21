import type { NextConfig } from 'next';
const apiOrigin = 'https://blook-server.vercel.app';

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: '/api/backend/:path*', destination: `${apiOrigin}/api/:path*` },
      { source: '/api/auth/:path*', destination: `${apiOrigin}/api/auth/:path*` },
    ];
  },
};
export default nextConfig;
