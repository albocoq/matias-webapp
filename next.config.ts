import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import path from "path";
import { buildConfigurationIssues } from "./src/lib/config-validation.ts";
import { logConfigurationIssues } from "./src/lib/config-diagnostics.ts";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {
    root: path.join(__dirname),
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
