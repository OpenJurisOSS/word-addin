import react from "@vitejs/plugin-react";
import devCerts from "office-addin-dev-certs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig(async () => ({
  plugins: [react()],
  server: {
    host: "localhost",
    port: 3010,
    strictPort: true,
    https: await devCerts.getHttpsServerOptions(),
    proxy: {
      "/api": "http://127.0.0.1:3011"
    }
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        taskpane: resolve(process.cwd(), "taskpane.html"),
        commands: resolve(process.cwd(), "commands.html")
      }
    }
  }
}));
