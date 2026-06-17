/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Self-contained server bundle so the Electron desktop app can run it without
  // a separate Node install.
  output: "standalone",
  // Keep build/data/desktop artifacts OUT of the traced standalone bundle —
  // otherwise dist-electron gets copied into the bundle and compounds each build.
  outputFileTracingExcludes: {
    "*": ["dist-electron/**", "build/**", "data/**", "node_modules/electron/**", "node_modules/electron-builder/**"],
  },
};

module.exports = nextConfig;
