import * as THREE from "three/webgpu";
import { CAMERA } from "../constants.ts";
import { renderPixelRatio } from "../services/quality.ts";

export interface RendererOptions {
  antialias?: boolean;
  shadows?: boolean;
  onResize?: () => void;
}

export async function createRenderer(
  host: HTMLElement,
  onFatal: (error: Error) => void,
  options: RendererOptions = {},
): Promise<{
  renderer: THREE.WebGPURenderer;
  camera: THREE.PerspectiveCamera;
  resize: () => void;
  setPixelBudget: (pixels: number) => void;
  setShadows: (enabled: boolean) => void;
  setBasinView: (active: boolean) => void;
  suspendResize: (suspended: boolean) => void;
  dispose: () => void;
}> {
  if (!window.isSecureContext) {
    throw new Error("WebGPU exige un contexte sécurisé (localhost ou HTTPS).");
  }
  if (!navigator.gpu) {
    throw new Error("WebGPU est requis. Ouvre cette page dans Chrome ou Edge récents.");
  }

  const renderer = new THREE.WebGPURenderer({
    antialias: options.antialias ?? true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.shadowMap.enabled = options.shadows ?? true;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.onDeviceLost = (info) => {
    onFatal(
      new Error(
        `Le périphérique WebGPU a été perdu : ${info.message || info.reason}. Relance la scène pour le restaurer.`,
      ),
    );
  };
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
    "Plateau de gelée. Utilise Ajouter pour créer du texte ou une mascotte, puis Déplacer ou Malaxer pour jouer.",
  );
  host.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.02, 8);
  camera.position.set(0.03, 0.145, 0.4);
  camera.lookAt(0, 0.03, 0);
  camera.layers.enable(0);
  camera.layers.enable(1);

  let pixelBudget = 2_000_000;
  let basinView = false;
  let resizeSuspended = false;
  const resize = (): void => {
    if (resizeSuspended) return;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const dpr = renderPixelRatio(width, height, window.devicePixelRatio || 1, pixelBudget);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const tall = height / width > 1.2;
    camera.fov = basinView && width / height < 0.8 ? 58 : tall ? CAMERA.fov + 6 : CAMERA.fov;
    camera.updateProjectionMatrix();
    options.onResize?.();
  };

  resize();
  const observer = new ResizeObserver(() => {
    resize();
  });
  observer.observe(host);

  return {
    renderer,
    camera,
    resize,
    suspendResize: (suspended) => {
      resizeSuspended = suspended;
      if (!suspended) resize();
    },
    setPixelBudget: (pixels) => {
      pixelBudget = pixels;
      resize();
    },
    setShadows: (enabled) => {
      renderer.shadowMap.enabled = enabled;
    },
    setBasinView: (active) => {
      basinView = active;
      resize();
    },
    dispose: () => {
      observer.disconnect();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
