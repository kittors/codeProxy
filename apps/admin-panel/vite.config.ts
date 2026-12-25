import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { bootAssetsPlugin } from "../../tooling/vite-plugins/bootAssets";
import { panelMetadataPlugin } from "../../tooling/vite-plugins/panelMetadata";
import { stableChunkNamesPlugin } from "../../tooling/vite-plugins/stableChunkNames";

const packagesDir = path.resolve(__dirname, "..", "..", "packages");

export default defineConfig({
  base: "/manage/",
  plugins: [
    react(),
    tailwindcss(),
    panelMetadataPlugin(),
    bootAssetsPlugin(),
    stableChunkNamesPlugin(path.resolve(__dirname, "..", "..")),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(
      process.env.VITE_APP_VERSION ??
        process.env.APP_VERSION ??
        process.env.npm_package_version ??
        "dev",
    ),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    include: [
      "src/**/*.test.{ts,tsx}",
      "../../pages/**/*.test.{ts,tsx}",
      "../../features/**/*.test.{ts,tsx}",
      "../../packages/**/*.test.{ts,tsx}",
    ],
    exclude: ["e2e/**", "node_modules/**", "dist/**"],
    restoreMocks: true,
    clearMocks: true,
    mockReset: true,
    testTimeout: 10_000,
  },
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      { find: /^@app\/(.+)$/, replacement: path.resolve(__dirname, "src", "app") + "/$1" },
      { find: /^@pages\/(.+)$/, replacement: path.resolve(__dirname, "..", "..", "pages") + "/$1" },
      {
        find: /^@features\/(.+)$/,
        replacement: path.resolve(__dirname, "..", "..", "features") + "/$1",
      },
      {
        find: /^@code-proxy\/(ui|api-client|domain|assets|i18n)$/,
        replacement: packagesDir + "/$1/src/index.ts",
      },
      {
        find: /^@code-proxy\/(ui|api-client|domain)\/(.+)$/,
        replacement: packagesDir + "/$1/src/$2",
      },
      {
        find: /^@code-proxy\/assets\/(.+)$/,
        replacement: packagesDir + "/assets/src/$1",
      },
    ],
  },
  server: {
    proxy: {
      "/v0": "http://localhost:8317",
      "/v1": "http://localhost:8317",
      "/v1beta": "http://localhost:8317",
    },
    port: 5173,
  },
  build: {
    outDir: path.resolve(__dirname, "..", "..", "dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, "index.html"),
        manage: path.resolve(__dirname, "manage.html"),
      },
      output: {
        // Function form so Rollup keeps its helper modules (e.g. the preload helper)
        // in the entry chunk. The object form pinned the helper into vendor-markdown,
        // which forced every page load to eagerly download the ~780 KB markdown bundle
        // even though all markdown consumers are lazy-loaded.
        manualChunks: (id: string) => {
          // Pin Vite's preload helper next to the always-preloaded react vendor
          // chunk; left to auto-placement it can land in a heavy lazy chunk and
          // drag it into every page's modulepreload list.
          if (id.includes("vite/preload-helper")) return "vendor-react";
          if (id.includes("/vendor/satin-ui/")) {
            if (
              id.includes("/src/charts.js") ||
              id.includes("/src/data/charts.js") ||
              id.includes("/react/charts.js")
            ) {
              return "vendor-satin-charts";
            }
            if (
              id.includes("/src/grid.js") ||
              id.includes("/src/data/grid.js") ||
              id.includes("/src/canvas-grid.js") ||
              id.includes("/src/data/canvas-grid.js") ||
              id.includes("/react/grid.js")
            ) {
              return "vendor-satin-grid";
            }
            if (id.includes("/src/data/table.js") || id.includes("/react/table.js")) {
              return "vendor-satin-table";
            }
            if (
              id.includes("/src/media/lightbox.js") ||
              id.includes("/src/media/media.js") ||
              id.includes("/src/media/carousel.js")
            ) {
              return "vendor-satin-media";
            }
            if (
              id.includes("/src/markdown.js") ||
              id.includes("/src/data/markdown.js") ||
              id.includes("/react/markdown.js") ||
              id.includes("/css/md.css") ||
              id.includes("/css/data/md.css")
            ) {
              return "vendor-satin-markdown";
            }
            // CSS 文件不得被强行归入同步预加载的 vendor-satin chunk，否则 Vite 会将其
            // 提到入口 index.css 之前注入，颠倒 @layer base 与 @layer satin 的级联顺序。
            if (id.endsWith(".css")) return undefined;
            return "vendor-satin";
          }
          if (!id.includes("node_modules")) return undefined;
          const match = (...packages: string[]) =>
            packages.some((name) => id.includes(`/node_modules/${name}/`));
          if (match("react", "react-dom", "scheduler", "react-router", "react-router-dom")) {
            return "vendor-react";
          }
          if (match("i18next", "react-i18next")) return "vendor-i18n";
          if (match("echarts", "zrender")) return "vendor-echarts";
          return undefined;
        },
      },
    },
  },
});
