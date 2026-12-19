const withBundleAnalyzer = require("@next/bundle-analyzer")({
  enabled: process.env.ANALYZE === "true",
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Without this, navigating between pages can show stale numbers for up to
  // 30s because Next caches the page on the client even though the server
  // data already changed. Setting this to 0 means every navigation always
  // fetches fresh data.
  experimental: {
    staleTimes: {
      dynamic: 0,
    },
    // Default is 1MB — too small for the item/material images uploaded via
    // the admin panel (src/app/actions/upload.ts).
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
};

module.exports = withBundleAnalyzer(nextConfig);
