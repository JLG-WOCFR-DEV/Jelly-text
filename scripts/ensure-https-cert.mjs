import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", ".certs");
const key = join(dir, "key.pem");
const cert = join(dir, "cert.pem");
if (existsSync(key) && existsSync(cert)) process.exit(0);
mkdirSync(dir, { recursive: true });
execFileSync("openssl", [
  "req",
  "-x509",
  "-newkey",
  "rsa:2048",
  "-sha256",
  "-days",
  "3650",
  "-nodes",
  "-keyout",
  key,
  "-out",
  cert,
  "-subj",
  "/CN=localhost",
  "-addext",
  "subjectAltName=DNS:localhost,IP:127.0.0.1",
], { stdio: "inherit" });
