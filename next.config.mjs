/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      // Finish the Line moved under /game/finish-the-line when /game became the games hub.
      { source: '/game/leaderboard', destination: '/game/finish-the-line/leaderboard', permanent: false },
    ];
  },
};

export default nextConfig;
