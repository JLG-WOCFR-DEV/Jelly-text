import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { isIP } from "node:net";
import { X509Certificate } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", ".certs");
const key = join(dir, "key.pem");
const cert = join(dir, "cert.pem");
const addresses = [
  ...new Set([
    "127.0.0.1",
    ...Object.values(networkInterfaces())
      .flat()
      .filter((item) => item && !item.internal && item.family === "IPv4")
      .map((item) => item.address),
  ]),
];
const requested = process.env.JELLY_HTTPS_HOST;
if (requested && !isIP(requested) && !/^[-a-zA-Z0-9.]+$/.test(requested))
  throw new Error("JELLY_HTTPS_HOST doit être une adresse IP ou un nom d’hôte.");
if (requested && isIP(requested) && !addresses.includes(requested)) addresses.push(requested);
const hosts = ["localhost", ...(requested && !isIP(requested) ? [requested] : [])];
let reusable = false;
if (existsSync(key) && existsSync(cert))
  try {
    const current = new X509Certificate(readFileSync(cert));
    reusable =
      Date.parse(current.validTo) > Date.now() + 86400000 &&
      addresses.every((ip) => !!current.checkIP(ip)) &&
      hosts.every((host) => !!current.checkHost(host)) &&
      current.ca;
  } catch {}
mkdirSync(dir, { recursive: true });
if (!reusable)
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-sha256",
      "-days",
      "365",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-subj",
      "/CN=localhost",
      "-addext",
      `subjectAltName=${[...hosts.map((host) => `DNS:${host}`), ...addresses.map((ip) => `IP:${ip}`)].join(",")}`,
      "-addext",
      "basicConstraints=critical,CA:TRUE",
      "-addext",
      "keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign",
      "-addext",
      "extendedKeyUsage=serverAuth",
    ],
    { stdio: "inherit" },
  );
execFileSync("openssl", ["x509", "-in", cert, "-outform", "DER", "-out", join(dir, "jelly-text.cer")]);
console.log(
  `Certificat local prêt pour ${[...hosts, ...addresses].join(", ")}. Certificat public à transférer : .certs/jelly-text.cer`,
);
