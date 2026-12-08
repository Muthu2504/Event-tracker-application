import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false, // it covered the phone navigation
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
