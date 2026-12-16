import type { NextConfig } from 'next';

const apiProxyTarget = (process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:5034').replace(/\/$/, '');

const nextConfig: NextConfig = {
  output: 'standalone',
  agentRules: false,
  async redirects() {
    return [{ source: '/about', destination: '/#how-it-works', permanent: true }];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiProxyTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
