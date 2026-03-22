import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  webpack: (config) => {
    // Web Worker support will be configured here in future phases
    return config;
  },
};

export default nextConfig;
