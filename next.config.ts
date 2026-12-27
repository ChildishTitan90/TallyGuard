import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Deja en .next/standalone solo lo necesario para el contenedor. Vercel no lo usa.
  output: process.env.VERCEL ? undefined : "standalone",
  // La portada y sus vistas viven en public/. Una vista nueva en React va en src/app/.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/index.html" }], afterFiles: [], fallback: [] };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
