import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";

/*
 * cacheComponents fica desligado: toda tela depende da sessão e da rede, e um
 * cache implícito poderia entregar dados de uma rede a outra.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  logging: {
    /* Os argumentos das Server Actions contêm dados pessoais. */
    serverFunctions: false,
    browserToTerminal: false,
    /* Estas rotas têm token de uso único no endereço. */
    incomingRequests: { ignore: [/\/convite\//, /reset-password/, /redefinir-senha/] },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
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

export default withSerwist(nextConfig);
