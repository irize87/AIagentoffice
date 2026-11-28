import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage } from "http";

// 개발 서버 프록시 대상 Gateway (운영은 Gateway 가 dist 를 직접 제공)
const GATEWAY_URL = process.env.VITE_GATEWAY_URL ?? "http://127.0.0.1:8080";

function clientIpFromReq(req: IncomingMessage): string {
  const raw = req.socket?.remoteAddress ?? "";
  if (raw.startsWith("::ffff:")) {
    return raw.slice(7);
  }
  return raw;
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: GATEWAY_URL,
        changeOrigin: true,
        configure(proxy) {
          proxy.on("proxyReq", (proxyReq, req) => {
            const ip = clientIpFromReq(req);
            if (!ip) return;
            proxyReq.setHeader("X-Forwarded-For", ip);
            proxyReq.setHeader("X-Real-IP", ip);
          });
        },
      },
      "/ws": { target: GATEWAY_URL.replace(/^http/, "ws"), ws: true },
    },
  },
});
