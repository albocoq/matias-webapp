import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import path from "path";
import { buildConfigurationIssues } from "./src/lib/config-validation.ts";
import { bundledImages } from "./src/lib/bundled-images.ts";
import { logConfigurationIssues } from "./src/lib/config-diagnostics.ts";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {
    root: path.join(__dirname),
  },
  async redirects() {
    return bundledImages.map(({ legacyUrl, fullUrl }) => ({
      source: legacyUrl,
      destination: fullUrl,
      permanent: false,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:path(images|icons)/:asset*",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
      ...bundledImages.flatMap(({ photos, thumbnails }) => [...photos, ...thumbnails].map(({ url }) => ({
        source: url,
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      }))),
      {
        source: "/api/auth/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    const issues = buildConfigurationIssues();
    if (issues.length) {
      logConfigurationIssues("build", issues);
      throw new Error("CONFIG_INVALID: Production configuration is invalid. " +
        issues.map(issue => `${issue.variable} [${issue.code}]: ${issue.reason}`).join("; "));
    }
  }
  return nextConfig;
}
