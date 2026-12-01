import { execFileSync } from "node:child_process";
import { loadavg } from "node:os";

export const GPU_BUSY_EXIT = 75;
export const GPU_LIMIT = 30;

/** ioreg exposes several accelerators on some Macs; keep the busiest counter. */
export function parseGpuUsage(output) {
  const counters = [...output.matchAll(/"((?:Device|Renderer|Tiler) Utilization %)"\s*=\s*(\d+(?:\.\d+)?)/g)].map(
    ([, name, value]) => ({ name, percent: Number(value) }),
  );
  if (!counters.length) throw new Error("Aucun compteur GPU dans la sortie IOAccelerator.");
  return { percent: Math.max(...counters.map((counter) => counter.percent)), counters };
}

export function checkGpu({
  platform = process.platform,
  read = () =>
    execFileSync("ioreg", ["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"], { encoding: "utf8", timeout: 10000 }),
} = {}) {
  const checkedAt = new Date().toISOString(),
    load = loadavg();
  if (platform !== "darwin")
    return { status: "unavailable", checkedAt, load, reason: "IOAccelerator disponible uniquement sous macOS" };
  const usage = parseGpuUsage(read());
  return { status: usage.percent >= GPU_LIMIT ? "busy" : "ready", checkedAt, load, limit: GPU_LIMIT, ...usage };
}

export function requireFreeGpu(options) {
  const gpu = checkGpu(options);
  if (gpu.status === "busy") {
    const error = new Error(
      `GPU occupé (${gpu.percent} %, seuil ${GPU_LIMIT} %). Cadence non mesurée ; attendre puis relancer. Aucun autre projet n'a été arrêté.`,
    );
    error.exitCode = GPU_BUSY_EXIT;
    error.gpu = gpu;
    throw error;
  }
  console.log(
    gpu.status === "ready"
      ? `GPU avant recette : ${gpu.percent} % (seuil ${GPU_LIMIT} %).`
      : `GPU non mesuré : ${gpu.reason}.`,
  );
  return gpu;
}
