import { defineConfig } from "vite";

const port = Number(process.env.PORT ?? 5273);

export default defineConfig({
  server: {
    host: "127.0.0.1",
    port,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port,
    strictPort: true,
  },
  resolve: {
    alias: {
      "three/addons": "three/examples/jsm",
    },
  },
});
