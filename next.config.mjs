/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Lint is run separately (npm run lint); don't fail production builds on lint nits.
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Keep real type-checking on during build — the analytics module must stay sound.
  typescript: {
    ignoreBuildErrors: false,
  },
};

export default nextConfig;
