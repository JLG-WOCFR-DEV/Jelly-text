// Development-only native WebGPU qualification; no production entry point.
import { createRenderer } from "../src/graphics/renderer.ts";
import { verifyGpuField } from "../src/diagnostics/gpu-checks.ts";
const output = document.querySelector<HTMLElement>("#result")!;
try {
  const handle = await createRenderer(document.querySelector<HTMLElement>("#stage")!, (error) => {
    output.textContent = error.message;
    output.dataset.status = "failed";
  });
  try {
    const report = await verifyGpuField(handle.renderer);
    output.textContent = JSON.stringify(report, null, 2);
    output.dataset.status = report.passed ? "passed" : "failed";
  } finally {
    handle.dispose();
  }
} catch (error) {
  output.textContent = error instanceof Error ? error.message : String(error);
  output.dataset.status = "failed";
}
