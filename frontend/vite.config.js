import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, "/");
          if (
            normalized.includes("/node_modules/jspdf") ||
            normalized.includes("/node_modules/xlsx") ||
            normalized.includes("/node_modules/html2canvas")
          ) {
            return "vendor-export";
          }
          if (
            normalized.includes("/node_modules/motion") ||
            normalized.includes("/node_modules/framer-motion") ||
            normalized.includes("/node_modules/lenis")
          ) {
            return "vendor-motion";
          }
          if (
            normalized.includes("/node_modules/react/") ||
            normalized.includes("/node_modules/react-dom/") ||
            normalized.includes("/node_modules/react-router")
          ) {
            return "vendor-react";
          }
          return undefined;
        },
      },
    },
  },
});
