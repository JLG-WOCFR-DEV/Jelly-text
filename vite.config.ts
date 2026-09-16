import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";

const port = Number(process.env.PORT ?? 5273);

function httpsOptions(): { key: Buffer; cert: Buffer } | undefined {
  if (process.env.JELLY_HTTPS !== "1") return undefined;
  const dir = path.resolve(".certs");
  const key = path.join(dir, "key.pem");
  const cert = path.join(dir, "cert.pem");
  if (!fs.existsSync(key) || !fs.existsSync(cert)) {
    throw new Error("Certificats HTTPS absents. Lance `node scripts/ensure-https-cert.mjs`.");
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

export default defineConfig(({ command }) => {
  const https = httpsOptions();
  return {
    base: command === "build" ? "./" : "/",
    server: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      https,
    },
    preview: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      https,
    },
    resolve: {
      alias: {
        "three/addons": "three/examples/jsm",
      },
    },
  };
});
