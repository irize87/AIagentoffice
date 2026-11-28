import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const demoRoot = path.dirname(fileURLToPath(import.meta.url));
const chatUiRoot = path.resolve(demoRoot, "../migration/chat-ui");
const samplesDir = path.resolve(demoRoot, "public/samples");

function resolveChatUiDeps(): Plugin {
  const marker = path.normalize(chatUiRoot).toLowerCase();
  const fromDemo = path.join(demoRoot, "src/main.tsx");
  return {
    name: "resolve-chat-ui-deps",
    enforce: "pre",
    async resolveId(id, importer) {
      if (!importer) return null;
      if (id.startsWith(".") || id.startsWith("/") || id.startsWith("\0") || path.isAbsolute(id)) return null;
      if (!path.normalize(importer).toLowerCase().startsWith(marker)) return null;
      return this.resolve(id, fromDemo, { skipSelf: true });
    },
  };
}

function demoSamples(): Plugin {
  const serve = (url: string | undefined, res: import("node:http").ServerResponse, next: () => void) => {
    const pathOnly = url?.split("?")[0] ?? "";
    const marker = "/samples/";
    const markerAt = pathOnly.indexOf(marker);
    if (markerAt < 0) {
      next();
      return;
    }
    const name = decodeURIComponent(pathOnly.slice(markerAt + marker.length));
    const file = path.resolve(samplesDir, name);
    if (!file.startsWith(samplesDir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      next();
      return;
    }
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    fs.createReadStream(file).pipe(res);
  };

  return {
    name: "demo-samples",
    configureServer(server) {
      server.middlewares.use((req, res, next) => serve(req.url, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => serve(req.url, res, next));
    },
    writeBundle(options) {
      const outDir = options.dir;
      if (!outDir || !fs.existsSync(samplesDir)) return;
      const dest = path.join(outDir, "samples");
      fs.mkdirSync(dest, { recursive: true });
      for (const name of fs.readdirSync(samplesDir)) {
        const from = path.join(samplesDir, name);
        if (fs.statSync(from).isFile()) fs.copyFileSync(from, path.join(dest, name));
      }
    },
  };
}

const base = process.env.VITE_BASE?.trim() || "/";

export default defineConfig({
  base,
  plugins: [resolveChatUiDeps(), react(), demoSamples()],
  publicDir: path.join(chatUiRoot, "public"),
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      react: path.resolve(demoRoot, "node_modules/react"),
      "react-dom": path.resolve(demoRoot, "node_modules/react-dom"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    fs: { allow: [demoRoot, chatUiRoot] },
  },
  preview: {
    host: "127.0.0.1",
    port: 4174,
  },
});
