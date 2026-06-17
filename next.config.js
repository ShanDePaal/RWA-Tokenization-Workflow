/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Self-contained server bundle so the Electron desktop app can run it without
  // a separate Node install. `next start` and the Control Panel still work too.
  output: "standalone",
};

module.exports = nextConfig;
