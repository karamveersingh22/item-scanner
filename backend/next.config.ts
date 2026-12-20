import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const apiUrl = process.env.RENDER_API_URL?.trim().replace(/\/$/, '');
    if (!apiUrl) return [];
    return {
      beforeFiles: [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }],
    };
  },
};

export default nextConfig;
