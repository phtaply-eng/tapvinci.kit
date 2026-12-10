/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: '**.supabase.in' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'tapvinci.vercel.app' },
    ],
  },
  async redirects() {
    return [
      {
        source: '/student-card',
        destination: '/card',
        permanent: true,
      },
    ]
  },
}
module.exports = nextConfig