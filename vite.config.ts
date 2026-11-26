import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import spotifyDevPlugin from "./vite-spotify-plugin";

export default defineConfig({
  plugins: [react(), spotifyDevPlugin()],
  base: "./",
  build: { outDir: "dist" },
  server: { port: 5173, strictPort: true },
});
