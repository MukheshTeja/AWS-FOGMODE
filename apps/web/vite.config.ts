import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Open the API connection while the app bundle downloads.
const preconnectApi = (): Plugin => ({
  name: "preconnect-api",
  transformIndexHtml() {
    const api = process.env.VITE_API_URL;
    return api
      ? [
          {
            tag: "link",
            attrs: { rel: "preconnect", href: new URL(api).origin, crossorigin: "" },
            injectTo: "head-prepend",
          },
        ]
      : [];
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), preconnectApi()],
  server: {
    proxy: { "/api": process.env.TEST_API || "http://127.0.0.1:8014" },
  },
});
