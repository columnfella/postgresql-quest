/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  reactStrictMode: true,
  // PGlite (PostgreSQL in WebAssembly) runs in a Web Worker in the browser. Its Node-only code paths import
  // "node:*" modules behind runtime checks; strip the scheme and stub those modules out of the browser bundle.
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:/, (r) => { r.request = r.request.replace(/^node:/, ''); }));
      config.resolve.fallback = { ...config.resolve.fallback, module: false, fs: false, 'fs/promises': false, path: false, crypto: false, url: false, zlib: false, stream: false, child_process: false, worker_threads: false, os: false, util: false };
    }
    return config;
  },
  poweredByHeader: false,
  async headers() {
    return [{
      // static emoji images never change between deploys of the same name: cache them for a week
      source: '/assets/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
    }, {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};
export default nextConfig;
