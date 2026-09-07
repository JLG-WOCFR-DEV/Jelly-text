export const PHYS = {
  gravity: 2.55,
  step: 1 / 240,
  maxSubsteps: 12,
  airDamping: 0.55,
  restitution: 0.18,
  friction: 0.48,
  floor: 0,
  maxGrabForce: 3.2,
  density: 1050,
  sleepSpeed: 0.008,
  sleepTime: 0.4,
} as const;

export const LETTER = {
  height: 0.084,
  thick: 0.026,
  round: 0.0045,
  spawnY: 0.18,
  cursorGap: 0.022,
} as const;

export const BLOB_RADIUS = 0.034;

export const SMOOTH = {
  kMin: 0.003,
  kMax: 0.03,
  mergeStart: 1.05,
  mergeLock: 0.72,
  breakDistance: 1.55,
  neckBreak: -0.0032,
  neckHoldSteps: 10,
} as const;

export const MESH = {
  cell: 0.0072,
  maxAxis: 88,
  pad: 0.034,
} as const;

export const OPTICAL = {
  attenuationDistance: 0.035,
  ior: 1.35,
  dispersion: 0.12,
  causticSize: 160,
  depthSize: 128,
} as const;

export const CAMERA = {
  minDistance: 0.18,
  maxDistance: 0.64,
  fov: 36,
} as const;
