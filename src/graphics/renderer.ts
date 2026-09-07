import * as THREE from "three/webgpu";
import { CAMERA } from "../constants.ts";

export async function createRenderer(
  host: HTMLElement,
  onFatal: (error: Error) => void,
): Promise<{
  renderer: THREE.WebGPURenderer;
  camera: THREE.PerspectiveCamera;
  resize: () => void;
  dispose: () => void;
}> {
  if (!window.isSecureContext) {
    throw new Error("WebGPU exige un contexte sécurisé (localhost ou HTTPS).");
  }
  if (!navigator.gpu) {
    throw new Error("WebGPU est requis. Ouvre cette page dans Chrome ou Edge récents.");
  }

  const renderer = new THREE.WebGPURenderer({
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  await renderer.init();

  const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean };
  if (!backend.isWebGPUBackend) {
    renderer.dispose();
    throw new Error("WebGPU indisponible : pas de repli WebGL.");
  }

  renderer.domElement.setAttribute("data-testid", "jelly-canvas");
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute(
    "aria-label",
    "Plateau de lettres en jello. Tape au clavier, attrape et fusionne les lettres.",
  );
  host.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.02, 8);
  camera.position.set(0.03, 0.145, 0.4);
  camera.lookAt(0, 0.03, 0);
  camera.layers.enable(0);
  camera.layers.enable(1);

  const resize = (): void => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const pixelCap = 4_000_000;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.7, Math.sqrt(pixelCap / (width * height)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const tall = height / width > 1.2;
    camera.fov = tall ? CAMERA.fov + 6 : CAMERA.fov;
    camera.updateProjectionMatrix();
  };

  resize();
  const observer = new ResizeObserver(() => {
    resize();
  });
  observer.observe(host);

  renderer.domElement.addEventListener("webgpucontextlost", () => {
    onFatal(new Error("Le périphérique WebGPU a été perdu."));
  });

  return {
    renderer,
    camera,
    resize,
    dispose: () => {
      observer.disconnect();
      renderer.dispose();
    },
  };
}
