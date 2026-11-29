import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@langfuse/otel",
    "@langfuse/tracing",
    "@langfuse/vercel-ai-sdk",
    "@langfuse/core",
    "@opentelemetry/sdk-node",
    // Kept: with-agent-turn-trace.ts imports the OTel API directly. Externalizing it keeps a single API instance.
    "@opentelemetry/api",
  ],
};

export default nextConfig;
