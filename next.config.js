/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'image.tmdb.org' },
      { protocol: 'https', hostname: 'is*.mzstatic.com' },
      { protocol: 'https', hostname: 'static.tvmaze.com' },
    ],
  },
};

export default nextConfig;
