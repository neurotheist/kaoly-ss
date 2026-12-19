import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Merged Brévane data (data/*.json) is read with fs at runtime by the API routes.
  outputFileTracingIncludes: { "/api/**": ["./data/**/*.json"] },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
