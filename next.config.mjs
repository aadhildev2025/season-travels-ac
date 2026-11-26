/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  swcMinify: true,
  poweredByHeader: false,
  onDemandEntries: {
    // Keep all compiled pages in memory so navigation is instant
    maxInactiveAge: 24 * 60 * 60 * 1000,
    pagesBufferLength: 50,
  },
};

export default nextConfig;
