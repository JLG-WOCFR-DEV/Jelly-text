import * as THREE from "three/webgpu";
import { createRenderer } from "./graphics/renderer.ts";
import { isWelcomeDocument } from "./app/floor-seating.ts";
import { createEnvironment } from "./graphics/environment.ts";
import { createTable } from "./graphics/table.ts";
import { nextWaveMode } from "./physics/wave-machine.ts";
import { Basin } from "./graphics/basin.ts";
import { deferredFloorTextures } from "./graphics/floor-textures.ts";
import { FLOOR_TEXTURE_URLS } from "./graphics/floor-assets.ts";
import { DeferredSalon } from "./graphics/salon.ts";
import { hasBasin, hasCandy, hasSalon, hasTown, salonShiftZ } from "./app/floor.ts";
import { SalonContactShadows } from "./graphics/contact-shadows.ts";
import salonUrl from "./assets/salon.glb?url";
import candyUrl from "./assets/candy.glb?url";
import candyLightmapUrl from "./assets/candy-lightmap.webp?url";
import candyNightLightmapUrl from "./assets/candy-lightmap-night.webp?url";
import { CandyLand } from "./graphics/candy-land.ts";
import townUrl from "./assets/town.glb?url";
import townDetailsUrl from "./assets/town-details.glb?url";
import townLightmapUrl from "./assets/town-lightmap.webp?url";
import townNightLightmapUrl from "./assets/town-lightmap-night.webp?url";
import { TownLand } from "./graphics/town-land.ts";
import { sightLine } from "./graphics/sight-line.ts";
import { worldBend } from "./graphics/world-bend.ts";
import { groundHeight, townIsland } from "#world/island.ts";
import { bodyHalfHeight } from "./sdf/field.ts";
import { GAME_CAMERA, gameCameraRange, tilesAcross, tilesAhead } from "./runtime/game-camera.ts";
import { TOWN_SCALE } from "./physics/town-layout.ts";
import { createJellyMaterial } from "./graphics/jelly-material.ts";
import { createComposite } from "./graphics/composite.ts";
import { CausticField } from "./graphics/caustics.ts";
import { SceneLighting } from "./graphics/lighting.ts";
import { daylight } from "./graphics/daylight.ts";
import { createVillageDocument } from "./app/scene.ts";
import { villageHour } from "#sim/clock.ts";
import { openVillageStore } from "./services/village.ts";
import { villageAuthoringPositions } from "./runtime/village-driver.ts";
import { frameAll as frameCamera } from "./runtime/frame-all.ts";
import { createCompanionCues } from "./runtime/companion-cues.ts";
import { installEditorGestures } from "./runtime/editor-gestures.ts";
import { createVillageGraphics, createVillageSession, withSavedFurniture } from "./runtime/village-session.ts";
import { EngineHost, type EngineCheckpoint } from "./engines/host.ts";
import { PlayInput } from "./input.ts";
import { facadeErrorText } from "./gestures.ts";
import { vibrateExplore } from "./ui/explore-pad.ts";
import type { MountRuntimeUi, RuntimeUi } from "./ui/runtime-ui.ts";
import {
  createJellyApp,
  captureRecordedCommand,
  RecordingTimeline,
  PARAMETERS,
  type AppCommand,
  type CommandResult,
  type EngineMode,
  type JellyRuntimeAdapter,
  type SceneDocument,
} from "./app/index.ts";
import { glassMode } from "./services/glass-mode.ts";
import {
  AdaptiveQualityController,
  detectHardwareQualityHints,
  resolvedQuality,
  type HardwareAdapterHints,
  type RenderQuality,
} from "./services/quality.ts";
import {
  DiagnosticsCollector,
  diagnosticsEnabled,
  measureCPU,
  type FrameMeasurement,
  type StageDurations,
} from "./diagnostics/metrics.ts";
import type { BenchmarkGpuSampleListener } from "./services/comparison.ts";
import { GestureRecorder, ReplayClock, type RecordedClip, type RecordedIntent } from "./services/recording.ts";
import { seedLaboratory } from "./lab/seed.ts";
import { createComparisonClip } from "./services/app-scenarios.ts";
import { verifyGpuField } from "./diagnostics/gpu-checks.ts";
import { CAMERA } from "./constants.ts";
import { onGrid } from "./physics/interactive-clock.ts";
import type { Bounds } from "./sdf/bricks.ts";
import { GamepadInput } from "./services/gamepad.ts";
import { MascotFaces } from "./graphics/mascot.ts";
import { MascotBubbles } from "./graphics/bubbles.ts";
import { FreeBubbles } from "./graphics/free-bubbles.ts";
import { InclusionField } from "./graphics/inclusions.ts";
import { EatenLetters } from "./graphics/eaten-letters.ts";
import { presentMascotGraphics } from "./mascot-present.ts";
import { breathingSamples } from "./graphics/mascot-breath.ts";
import { groundLight } from "./graphics/ground-light.ts";
import { PropMeshes } from "./graphics/props.ts";
import { createRuntimeReplay, nextAnimationFrame } from "./runtime/replay.ts";
import { runMobileMeasurements } from "./runtime/mobile-measurements.ts";
import { createCanvasDiagnostics, canvasEnvironment, beginDiagnosticGpuFrame } from "./runtime/canvas-diagnostics.ts";
import { createExplorerSession } from "./runtime/explorer-session.ts";
import { exploreMascotId } from "./explore-session.ts";
import { createCompanionSession } from "./runtime/companion-session.ts";
import { createChimeraSync } from "./runtime/chimera-sync.ts";
import { surfaceTouch, type SurfaceTouch } from "./gel-touch.ts";
import { JellyVoice, jellyCue, soundEnabled, type JellyCueKind } from "./jelly-sound.ts";
import { MoodTracker, type Bath } from "./graphics/mascot-mood.ts";
import { readingLean } from "./services/scene-reading.ts";

const BASE_COMMANDS = [
  "setEngine",
  "setLabProfile",
  "setColor",
  "applyRecipe",
  "setLight",
  "setFloor",
  "setCamera",
  "setQuality",
  "setPaused",
  "frameAll",
  "reset",
  "loadScene",
  "exportImage",
  "compare",
  "cancelOperation",
  "startRecording",
  "stopRecording",
  "playRecording",
  "stopPlayback",
  "rewindRecording",
  "exportAnimation",
] as const;
const HYBRID_COMMANDS = [
  ...BASE_COMMANDS,
  "setWaveMachine",
  "addText",
  "applyText",
  "addBlob",
  "setMascotShape",
  "deleteSelection",
  "swallowLetter",
  "duplicateSelection",
  "setParameter",
  "setFusionMode",
  "moveObjects",
  "syncGrafts",
  "alignSelection",
  "recenter",
] as const;
const success = (data?: unknown): CommandResult => ({ ok: true, data });
const fail = (message: string): CommandResult => ({ ok: false, code: "recoverable-error", message });

type Checkpoint = {
  engine: EngineCheckpoint;
  paused: boolean;
  time: number;
  moods: ReturnType<MoodTracker["snapshot"]>;
};
/** `game` (apps/game) plays the village without the editor's tools; `studio` is the full editor. */
export type StartOptions = {
  profile?: "studio" | "game";
  /** The interface around the scene. Each app passes its own; without one, the Studio's is loaded on demand. */
  mountUi?: MountRuntimeUi;
};
export async function startGame(
  viewport: HTMLElement,
  chromeRoot: HTMLElement,
  onStage: (message: string) => void,
  onFatal: (error: Error, document?: SceneDocument) => void,
  initialDocument: SceneDocument = createVillageDocument(),
  options: StartOptions = {},
): Promise<() => void> {
  // The save opens (IndexedDB) while the renderer starts; the village reads it below.
  const villageOpening = openVillageStore();
  const game = options.profile === "game";
  let running = true,
    disposed = false,
    paused = false,
    simTime = 0,
    manual = false,
    hidden = document.hidden,
    renderDirty = true,
    loopStarted = false;
  const markRenderDirty = (): void => {
    renderDirty = true;
  };
  let villageQualityWarmUntil = 0;
  let simulationError: string | null = null;
  let fatalHandler = (error: Error) => onFatal(error);
  onStage("Préparation des textures du décor…");
  const floorTextures = deferredFloorTextures(FLOOR_TEXTURE_URLS);
  onStage("Installation du salon…");
  const salon = new DeferredSalon(salonUrl);
  const ensureDecor = async (floor: SceneDocument["floor"]) => {
    if (hasSalon(floor) || hasBasin(floor) || floor === "wood") await floorTextures.ensure("parquet");
    else if (floor === "plain") await floorTextures.ensure("travertine");
    if (hasSalon(floor)) await salon.ensure();
  };
  onStage("Initialisation WebGPU…");
  const quality = new AdaptiveQualityController(initialDocument.quality, detectHardwareQualityHints());
  const initialEco = resolvedQuality(initialDocument.quality, quality.getSettings()) === "eco";
  const rendererHandle = await createRenderer(viewport, (error) => fatalHandler(error), {
    antialias: !initialEco,
    shadows: !initialEco,
    onResize: markRenderDirty,
  }).catch((error) => {
    salon.dispose();
    floorTextures.dispose();
    throw error;
  });
  const { renderer, camera } = rendererHandle;
  const adapterInfo = (
    renderer.backend as unknown as {
      device?: { adapterInfo?: HardwareAdapterHints };
    }
  ).device?.adapterInfo;
  quality.applyHardwareHints(detectHardwareQualityHints(adapterInfo));
  const bootEco = resolvedQuality(initialDocument.quality, quality.getSettings()) === "eco";
  const scene = new THREE.Scene(),
    env = createEnvironment(renderer, scene),
    caustics = new CausticField(),
    table = createTable(caustics, floorTextures),
    lighting = new SceneLighting(scene, caustics, { eco: bootEco });
  const contactShadows = new SalonContactShadows();
  const basin = new Basin(caustics);
  const candy = new CandyLand(
    candyUrl,
    () => {
      lighting.invalidateShadow();
      markRenderDirty();
    },
    {
      day: candyLightmapUrl,
      night: candyNightLightmapUrl,
    },
  );
  const town = new TownLand(
    townUrl,
    {
      lightmap: townLightmapUrl,
      nightLightmap: townNightLightmapUrl,
      details: townDetailsUrl,
      probes: () => import("./assets/town-probes.json").then((m) => m.default),
    },
    () => {
      lighting.invalidateShadow();
      villageQualityWarmUntil = performance.now() + 3000;
      markRenderDirty();
    },
  );
  const keyLight = new THREE.Vector3();
  const villageGraphics = createVillageGraphics(scene);
  scene.add(table.mesh, salon.group, contactShadows.mesh, basin.group, candy.group, town.group);
  const material = createJellyMaterial(),
    composite = createComposite(renderer, scene, camera, { bloom: !bootEco });
  const mascotFaces = new MascotFaces();
  scene.add(mascotFaces.group);
  const mascotBubbles = new MascotBubbles();
  scene.add(mascotBubbles.group);
  const freeBubbles = new FreeBubbles(mascotBubbles.renderResources);
  scene.add(freeBubbles.mesh);
  const inclusions = new InclusionField();
  scene.add(inclusions.group);
  const eatenLetters = new EatenLetters();
  scene.add(eatenLetters.group);
  const props = new PropMeshes();
  scene.add(props.group);
  sightLine.watch(town.group, salon.group, candy.group, props.group);
  let sightTick = 0;
  const villageGround = (x: number, z: number) => groundHeight(townIsland(), x, z);
  // `contactOff` lets a recette picture the same view without contact shadows (plan 020, B4).
  let contactShown = true;
  let bendClock = performance.now(),
    bendTick = 0;
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const host = new EngineHost(renderer, scene, material, () => reducedQuery.matches);
  const input = new PlayInput(camera, renderer.domElement);
  input.controls.enableDamping = !reducedQuery.matches;
  input.controls.maxDistance = Math.max(CAMERA.maxDistance * 1.75, 1.22);
  // A pointer ray is cast against the true world: it is moved to where the bend shows things.
  input.bend = (ray, pick) => worldBend.cast(ray, pick);
  const voice = new JellyVoice();
  const aimPoint = new THREE.Vector3();
  let liveTouch: SurfaceTouch | null = null;
  let hoverMark: { x: number; y: number } | null = null;
  const clearStroke = () => {
    hoverMark = null;
  };
  // Clips, exports and hidden tabs stay silent; a live gesture or impact is heard.
  const ring = (id: number, kind: JellyCueKind, speed?: number) => {
    if (hidden || operation || playing || !soundEnabled()) return;
    const body = host.hybrid?.world.bodies.find((body) => body.id === id);
    // Letters dropping into a new scene would clatter; only mascots voice impacts.
    if (kind === "impact" && !body?.mascot) return;
    voice.play(
      jellyCue(kind, { softness: body?.config.softness ?? 0.45, size: body?.config.size, mascot: body?.mascot, speed }),
    );
  };
  // Taps and petting, per physical id, on the simulation clock the face uses.
  const pokes = new Map<number, number[]>();
  let lastPurr = -1;
  // Private memory is consulted only in live mode, outside deterministic clips.
  const moods = new MoodTracker();
  let moodTime = 0;
  /** Margin around the view, in metres, so shadows and reflections near the edge keep their resident. */
  const VIEW_MARGIN = 0.15,
    viewFrustum = new THREE.Frustum(),
    viewMatrix = new THREE.Matrix4(),
    viewBox = new THREE.Box3();
  let videoCapturing = false;
  const liveCompanion = () => !operation && !playing && !recording && !videoCapturing;
  const cues = createCompanionCues({
    host,
    camera,
    canvas: renderer.domElement,
    document: () => liveDocument,
    live: liveCompanion,
    moods,
  });
  // The world keeps a swallowed letter hidden until the document removes it.
  // A refused command after retries gives the letter back instead of losing it.
  const swallow = async (mascot: number, letter: number) => {
    const mascotId = host.objectId(mascot),
      letterId = host.objectId(letter);
    if (mascotId && letterId)
      for (let attempt = 0; attempt < 3 && !disposed; attempt++) {
        const result = await app.dispatch({ type: "swallowLetter", mascotId, letterId });
        if (result.ok) return;
        await app.whenIdle();
      }
    const body = host.hybrid?.world.bodies.find((item) => item.id === letter);
    if (body) {
      body.swallowedBy = 0;
      body.swallow = 0;
      body.slurp = 0;
      body.asleep = false;
    }
  };
  const currentTouch = (): SurfaceTouch | null => {
    if (!host.hybrid || input.mode === "explore" || input.grab || playing) {
      clearStroke();
      return null;
    }
    const world = host.hybrid.world;
    camera.updateMatrixWorld();
    const basis = camera.matrixWorld.elements;
    const right: [number, number, number] = [basis[0]!, basis[1]!, basis[2]!];
    const up: [number, number, number] = [basis[4]!, basis[5]!, basis[6]!];
    const bodies = world.samples().map((sample) => {
      aimPoint.set(sample.px, sample.py, sample.pz).project(camera);
      return {
        sample,
        screenX: aimPoint.x,
        screenY: aimPoint.y,
        behind: aimPoint.z > 1,
        softness: world.bodies.find((body) => body.id === sample.id)?.config.softness ?? 0.45,
      };
    });
    const held = input.pressedBody();
    const hover = input.hoverNdc;
    const stroke = hover && hoverMark ? { x: hover.x - hoverMark.x, y: hover.y - hoverMark.y } : null;
    hoverMark = hover ? { x: hover.x, y: hover.y } : null;
    return surfaceTouch({
      bodies,
      hover,
      press: held ? { bodyId: held.id, x: held.x, y: held.y, z: held.z } : null,
      right,
      up,
      reduced: reducedQuery.matches,
      imprint: true,
      stroke,
    });
  };
  let liveDocument: Readonly<SceneDocument> = initialDocument;
  const villageStore = await villageOpening;
  void villageStore.flush();
  initialDocument = withSavedFurniture(villageStore, initialDocument);
  liveDocument = initialDocument;
  /** The game always plays as the player mascot: whatever leaves Incarner (furnishing, the pad, Escape) hands it back once idle. */
  /** The game's camera, tilted like Animal Crossing's and looking north; zoom only, the view never swings round. */
  let gameFrame = "";
  const frameGameCamera = () => {
    const controls = input.controls,
      target = controls.target,
      range = gameCameraRange(camera.fov, camera.aspect);
    camera.position.set(
      target.x,
      target.y + Math.sin(GAME_CAMERA.pitch) * range.distance,
      target.z + Math.cos(GAME_CAMERA.pitch) * range.distance,
    );
    controls.enableRotate = false;
    controls.minDistance = range.min;
    controls.maxDistance = range.max;
    controls.update();
    gameFrame = `${camera.fov}:${camera.aspect}`;
  };
  const ensureExplore = () => {
    if (!game) return;
    void (async () => {
      for (let n = 0; n < 60 && app.getState().presentation.transaction; n++) {
        await app.whenIdle();
        await new Promise<void>((r) => setTimeout(r, 16));
      }
      const player = liveDocument.objects.find((o) => o.mascot && !o.villager);
      if (
        disposed ||
        !player ||
        village.furnishing() ||
        input.mode === "explore" ||
        !liveCompanion() ||
        app.getState().presentation.transaction
      )
        return;
      if (!app.getState().presentation.selection.includes(player.id))
        await app.dispatch({ type: "select", ids: [player.id] });
      if (paused && !simulationError) unpauseSim();
      explorer.changeMode("explore");
      ui?.setToolMode("explore");
      frameGameCamera();
    })().catch((error) => ui?.setProgress(facadeErrorText(error)));
  };
  let projectedDocument: Readonly<SceneDocument> | null = null;
  const syncVillagePresence = () => {
    if (!host.hybrid || !village.inVillage() || !liveCompanion()) return;
    const next = village.projection(liveDocument),
      actual = host.hybrid.world.bodies
        .map((b) => host.objectId(b.id))
        .sort()
        .join(),
      wanted = next.objects
        .filter((o) => !o.prop)
        .map((o) => o.id)
        .sort()
        .join();
    if (actual !== wanted) {
      host.hybrid.applyDocument(next, projectedDocument ?? next);
      projectedDocument = next;
    }
  };
  let realLightStamp = "";
  let operation: AbortController | null = null,
    recording: GestureRecorder<SceneDocument> | null = null,
    clip: RecordedClip<SceneDocument> | null = null;
  let recordingTimeline = new RecordingTimeline();
  let playing = false,
    framePending = false;
  const explorer = createExplorerSession({
    host,
    input,
    camera,
    canvas: renderer.domElement,
    app: () => app,
    ui: () => ui,
    document: () => liveDocument,
    reduced: () => reducedQuery.matches,
    recording: () => !!recording,
    record: (intent) => record(intent),
    entered: () => {
      companion.entered();
      paused = false;
      simulationError = null;
      app.reportSimulation({ paused: false, status: "running", error: null });
    },
  });
  const chimera = createChimeraSync({
    host: {
      get hybrid() {
        const h = host.hybrid;
        return h
          ? {
              positions: () =>
                villageAuthoringPositions(liveDocument, h.positions(), explorer.objectId() ?? gestures.held()),
              grafts: () => h.grafts(),
            }
          : null;
      },
    },
    app: () => app,
    live: liveCompanion,
    exploring: () => input.mode === "explore",
    gesturing: () => !!gestures.gesture(),
    progress: (text) => ui?.setProgress(text),
  });
  const companion = createCompanionSession({
    host,
    ui: () => ui,
    document: () =>
      village.inVillage() && liveCompanion()
        ? {
            ...liveDocument,
            light: {
              ...liveDocument.light,
              hour: villageHour(liveDocument.light.hour, village.snapshot().realTime, true, new Date()),
            },
          }
        : liveDocument,
    live: liveCompanion,
    playing: () => playing,
    operating: () => !!operation,
    exploring: () => input.mode === "explore",
    reduced: () => reducedQuery.matches,
    mascotBody: explorer.mascotBody,
    transaction: () => app.getState().presentation.transaction?.id ?? "",
    moods,
    ring,
    swallow,
    pokes,
    time: () => simTime,
    recordChimera: (kind) => {
      void chimera.record(kind);
    },
    vibrate: vibrateExplore,
  });
  const onBodyEvent = companion.onBodyEvent;
  const village = createVillageSession({
    store: villageStore,
    initial: initialDocument,
    graphics: villageGraphics,
    host,
    input,
    explorer,
    camera,
    canvas: renderer.domElement,
    town,
    props,
    moods,
    app: () => app,
    ui: () => ui,
    document: () => liveDocument,
    live: liveCompanion,
    paused: () => paused,
    hidden: () => hidden,
    time: () => simTime,
    reduced: () => reducedQuery.matches,
    eco: () => resolvedQuality(liveDocument.quality, quality.getSettings()) === "eco",
    ring,
    // Sounds asked for by the village (its ambience phrase, the residents' babble): silent when sound is off or the page hidden, like the gel's own.
    play: (cue) => !hidden && soundEnabled() && voice.play(cue),
    welcome: cues.welcome,
    ensureExplore,
  });
  const exploreKeys = explorer.keys,
    gamepad = new GamepadInput();
  input.explore = exploreKeys;
  renderer.domElement.tabIndex = -1;
  const applyQualityProfile = (
    mode: SceneDocument["quality"],
    settings: RenderQuality,
    options: { allowResize?: boolean } = {},
  ): void => {
    const resolved = resolvedQuality(mode, settings);
    const eco = resolved === "eco";
    if (options.allowResize) rendererHandle.suspendResize(false);
    rendererHandle.setPixelBudget(settings.pixelBudget);
    if (options.allowResize) rendererHandle.suspendResize(true);
    caustics.setSize(settings.causticSize);
    composite.setBloom(!eco);
    rendererHandle.setShadows(!eco);
    lighting.setEco(eco);
    town.setEco(eco);
    const glass = glassMode(resolved);
    if (document.documentElement.dataset.glass !== glass) {
      if (glass) document.documentElement.dataset.glass = glass;
      else delete document.documentElement.dataset.glass;
    }
    markRenderDirty();
  };
  applyQualityProfile(initialDocument.quality, quality.getSettings());
  const reportEnvironment = () => canvasEnvironment(renderer, liveDocument);
  let collector = new DiagnosticsCollector(reportEnvironment());
  const diagnosticUrl = diagnosticsEnabled();
  let wasCollectingDiagnostics = false;
  let measuredTimestamp = 0;
  let benchmarkGpuListener: BenchmarkGpuSampleListener | null = null;
  let ui: RuntimeUi | null = null;
  let last = 0,
    lastPublish = 0,
    ignoreDt = true,
    loopOrigin = 0;
  const applyPresentation = (doc: Readonly<SceneDocument>, previous?: Readonly<SceneDocument>): void => {
    realLightStamp = "";
    if (!previous || JSON.stringify(previous.light) !== JSON.stringify(doc.light)) {
      lighting.apply(doc.light);
      env.setPresetEnvironment(SceneLighting.environmentLevel(doc.light));
      const day = daylight(doc.light.hour);
      env.setDaylight(day);
      town.setDaylight(day);
      candy.setDaylight(day);
    }
    if (!previous || previous.floor !== doc.floor) {
      const room = hasSalon(doc.floor),
        water = hasBasin(doc.floor),
        village = hasTown(doc.floor),
        sweets = hasCandy(doc.floor) || village;
      table.setKind(sweets ? "plain" : doc.floor);
      salon.setActive(room);
      salon.group.position.z = salonShiftZ(doc.floor);
      env.setSalon(room);
      candy.setActive(hasCandy(doc.floor));
      town.setActive(village);
      table.mesh.visible = !sweets;
      basin.setActive(water);
      env.setBasin(water);
      rendererHandle.setBasinView(water);
      lighting.setExtent(village ? TOWN_SCALE * 1.25 : 1, doc.light); // before setCandy, which owns the decor's IBL level
      // The larger town: the view reaches past its fog, and the orbit may back off to see it whole.
      camera.far = village ? 16 : 8;
      camera.updateProjectionMatrix();
      input.controls.maxDistance = CAMERA.maxDistance * (village ? TOWN_SCALE : 1);
      env.setCandy(sweets, village ? TOWN_SCALE : 1); // after the basin: its fog reset must not haze the diorama
      lighting.setShadowStrength(village ? 0.9 : sweets ? 0.55 : room ? 0.28 : 0.14, doc.light);
      lighting.invalidateShadow();
      renderer.domElement.setAttribute(
        "aria-label",
        `${village ? "Mini-ville en sucre : une rivière rose, deux ponts, une fontaine et sa statue lumineuse." : sweets ? "Rivière de bonbons : une eau rose coule sous un pont en réglisse." : water ? `${room ? "Salon avec bassin d’eau" : "Bassin d’eau"} : les personnages flottent et créent des ondulations.` : `${room ? "Salon" : "Plateau"} de gelée.`} Glisse une forme pour l’attraper et la lancer, ou utilise les flèches pour jouer avec la mascotte.`,
      );
    }
    if (input.mode !== "explore" && (!previous || JSON.stringify(previous.camera) !== JSON.stringify(doc.camera))) {
      camera.position.fromArray(doc.camera.position);
      input.controls.target.fromArray(doc.camera.target);
      camera.lookAt(input.controls.target);
      input.controls.update();
    }
    if (!previous || previous.quality !== doc.quality) {
      const q = quality.setMode(doc.quality);
      applyQualityProfile(doc.quality, q);
    }
    if (host.hybrid) {
      props.update(doc);
      if (
        previous &&
        JSON.stringify(previous.objects.map((o) => [o.id, o.prop, o.position, o.geometry])) !==
          JSON.stringify(doc.objects.map((o) => [o.id, o.prop, o.position, o.geometry]))
      )
        host.hybrid.world.previewSolidContacts();
    }
    caustics.invalidate();
    markRenderDirty();
  };
  const prepare = async (doc: Readonly<SceneDocument>): Promise<void> => {
    await ensureDecor(doc.floor);
    const projected = village.projection(doc);
    await host.prepare(projected);
    projectedDocument = projected;
    simulationError = null;
    liveDocument = doc;
    simTime = 0;
    pokes.clear();
    moods.clear();
    companion.resetWaterSound();
    moodTime = 0;
    replay.reset();
    applyPresentation(doc);
    caustics.updateBounds(host.bounds());
    canvasDiagnostics.reset();
  };
  const beginGpuFrame = (timestamp: number): void => {
    measuredTimestamp = timestamp;
    beginDiagnosticGpuFrame(host, measuredTimestamp, collector, benchmarkGpuListener);
  };
  const render = (cpu: StageDurations = {}): void => {
    const reduced = reducedQuery.matches;
    const inVillage = village.inVillage();
    // In play the village rolls away from the camera (graphics/world-bend.ts); `bendOff` lets a recette picture the same view flat.
    const bendNow = performance.now();
    // The weather falls round what the camera looks at, and with the season it colours the village's sky (plan 020, B5).
    villageGraphics.villageEvents.follow(input.controls.target.x, input.controls.target.z);
    // Only in play: the Studio's view of the village keeps its own sky and fog, which a step back would otherwise fill (Astra's review of B5).
    env.setSky(
      game && inVillage && input.mode === "explore" && town.isLoaded()
        ? { season: town.currentSeason, weather: villageGraphics.villageEvents.weather }
        : null,
    );
    renderer.domElement.dataset.weather = inVillage ? villageGraphics.villageEvents.weather : "";
    renderer.domElement.dataset.sky =
      scene.background instanceof THREE.Color
        ? `#${scene.background.getHexString()}${scene.backgroundNode ? "+" : ""}`
        : "";
    worldBend.update(
      input.controls.target.z,
      game && inVillage && input.mode === "explore" && !renderer.domElement.dataset.bendOff,
      (bendNow - bendClock) / 1000,
    );
    bendClock = bendNow;
    village.frame();

    const hour = village.hour();
    const lightStamp = JSON.stringify([liveDocument.light, hour]);
    if (lightStamp !== realLightStamp) {
      realLightStamp = lightStamp;
      const light = { ...liveDocument.light, hour };
      lighting.apply(light);
      const day = daylight(hour);
      env.setDaylight(day);
      town.setDaylight(day);
      candy.setDaylight(day);
    }
    village.show(hour, reduced);
    if (host.hybrid && host.hybrid.world.onBodyEvent !== onBodyEvent) host.hybrid.world.onBodyEvent = onBodyEvent;
    const raw = host.samples();
    cues.visit(raw);
    const caressing =
      liveTouch?.caress && raw.some((body) => body.id === liveTouch!.bodyId && body.mascot) ? liveTouch.bodyId : null;
    const world = host.hybrid?.world;
    const bathOf = (id: number): Bath | null => {
      const body = world?.bodies.find((item) => item.id === id);
      if (!world || !body || !world.swimming(body)) return null;
      const waves = world.waveMachine.state.effective;
      return waves === "storm" ? "storm" : waves === "swell" ? "swell" : "calm";
    };
    moods.step(
      raw.filter((body) => body.mascot).map((body) => body.id),
      Math.min(0.1, Math.max(0, simTime - moodTime)),
      caressing,
      bathOf,
      liveCompanion() && cues.evening(),
    );
    moodTime = simTime;
    const breath = (id: number) => {
      const style = moods.breath(id),
        body = raw.find((body) => body.id === id);
      return style && body ? { ...style, lean: readingLean(cues.readingAttention(id), body) } : style;
    };
    // On the island the sun's shadow map follows what the camera looks at; elsewhere it stays on the decor.
    if (inVillage) lighting.follow(input.controls.target.x, input.controls.target.z);
    else lighting.follow(0, 0);
    // In the village, residents beyond the camera's view (with a margin for shadows and reflections) are not skinned.
    let view: ((bounds: Bounds) => boolean) | undefined;
    if (inVillage) {
      camera.updateMatrixWorld();
      viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      viewFrustum.setFromProjectionMatrix(viewMatrix, camera.coordinateSystem);
      // The bend draws far residents lower than they stand: the box reaches down to where they are seen.
      view = (b) => {
        viewBox.min.set(
          b.min[0] - VIEW_MARGIN,
          b.min[1] - VIEW_MARGIN - Math.max(worldBend.drop(b.min[2]), worldBend.drop(b.max[2])),
          b.min[2] - VIEW_MARGIN,
        );
        viewBox.max.set(b.max[0] + VIEW_MARGIN, b.max[1] + VIEW_MARGIN, b.max[2] + VIEW_MARGIN);
        return viewFrustum.intersectsBox(viewBox);
      };
    }
    host.hybrid?.surface.setPresentation(simTime, reduced, { breath, tint: (id) => moods.look(id)?.tint, view });
    const changed = measureCPU(cpu, "meshing", () => host.refresh());
    const isolated = host.hybrid?.surface.isolatedMascots;
    const samples = breathingSamples(host.samples(), simTime, reduced, (id) => !!isolated?.has(id), breath);
    const resolved = resolvedQuality(liveDocument.quality, quality.getSettings());
    const nightEffects = town.nightEffects();
    renderer.domElement.dataset.nightPointLights = String(nightEffects.pointLights);
    renderer.domElement.dataset.nightLampPools = String(nightEffects.lampPools);
    candy.update(simTime, reduced);
    const candyMaps = candy.lightmapState();
    renderer.domElement.dataset.candyBaked = String(Number(candyMaps.baked));
    renderer.domElement.dataset.candyNightMap = String(Number(candyMaps.nightMap));
    renderer.domElement.dataset.candyNightGlobes = String(candyMaps.globes);
    town.update(simTime, reduced, keyLight.copy(lighting.light.position).sub(lighting.light.target.position));
    if (
      basin.update(samples, simTime, reduced, resolved, host.hybrid?.world.water, host.hybrid?.world.waveMachine.state)
    )
      lighting.invalidateShadow();
    if (caressing !== null && !paused && performance.now() - lastPurr > 900) {
      lastPurr = performance.now();
      ring(caressing, "purr");
    }
    presentMascotGraphics(
      { faces: mascotFaces, bubbles: mascotBubbles },
      liveDocument,
      samples,
      (id) => host.physicalId(id),
      simTime,
      reducedQuery.matches,
      {
        camera,
        hover: input.hoverNdc,
        dt: liveCompanion() ? cues.dt() : paused ? 0 : undefined,
        caressing,
        pokes,
        moodOf: (id) => moods.mood(id),
        companionOf: cues.companionCue,
      },
      quality.getSettings(),
      (id) => moods.rise(id),
    );
    freeBubbles.update(host.hybrid?.world.freeBubbles.states ?? [], reduced, resolved === "eco");
    inclusions.update(liveDocument, samples, (id) => host.physicalId(id));
    eatenLetters.update(liveDocument, samples, (id) => host.physicalId(id));
    if (host.hybrid) props.update(liveDocument);
    const lightOf = (body: import("./sdf/field.ts").BodySample) =>
      groundLight(body, simTime, reduced, breath(body.id), moods.look(body.id)?.tint, !!isolated?.has(body.id));
    // In the village each shadow lies on the island's ground under its body, not on the salon's floor hidden below it (plan 020, B4).
    {
      const shown = !renderer.domElement.dataset.contactOff;
      if (shown !== contactShown) {
        contactShown = shown;
        const decor = scene.getObjectByName("island-contact-shadows");
        if (decor) decor.visible = shown;
      }
    }
    contactShadows.update(
      host.hybrid ? samples : [],
      hasSalon(liveDocument.floor),
      props.solids(liveDocument),
      lightOf,
      salonShiftZ(liveDocument.floor),
      inVillage && !renderer.domElement.dataset.contactOff ? villageGround : null,
    );
    caustics.updateGround(host.hybrid ? samples : [], lightOf, hasBasin(liveDocument.floor));
    if (changed) {
      caustics.updateBounds(host.bounds());
      lighting.invalidateShadow();
    }
    // The caustics are drawn from the light, in the true world: three hands the gel's displaced vertices to that pass too, so the bend is put down for it.
    if (host.mesh)
      measureCPU(cpu, "caustics", () => worldBend.flat(() => caustics.render(renderer, scene, host.mesh!)));
    // The game camera sees its player through the decor (graphics/sight-line.ts); the probe runs only when a recette asks.
    const followedBody = game && input.mode === "explore" ? explorer.mascotBody() : null;
    const followed = followedBody
      ? {
          px: followedBody.px,
          py: followedBody.py,
          pz: followedBody.pz,
          radius: followedBody.radius,
          foot: bodyHalfHeight(followedBody.toSample()),
        }
      : null;
    // A turned phone or a resized window changes the lens: the framing is set again for it.
    if (followed && gameFrame !== `${camera.fov}:${camera.aspect}`) frameGameCamera();
    // `sightOff` lets a measure compare the same view with and without the cut.
    sightLine.update(camera, renderer.domElement.dataset.sightOff ? null : followed);
    if (sightLine.warming) composite.warmNextFrame();
    // After the sight line has handed out its twins: every material about to be drawn is bent, and what the bend brings into view is not culled.
    worldBend.dress(scene, camera);
    if (renderer.domElement.dataset.bendAudit && ++bendTick % 12 === 0)
      renderer.domElement.dataset.bend = JSON.stringify(worldBend.audit(scene));
    if (followed && renderer.domElement.dataset.sightProbe && ++sightTick % 12 === 0) {
      const p = sightLine.probe(camera, followed.radius);
      renderer.domElement.dataset.sight = `${p.seen.toFixed(2)},${p.raw.toFixed(2)},${p.ms.toFixed(1)},${sightTick},${p.solids},${sightLine.worn}`;
      renderer.domElement.dataset.sightWhy = p.why;
      renderer.domElement.dataset.sightWorn = sightLine.wearing.join("|");
      const reach = camera.position.distanceTo(input.controls.target);
      renderer.domElement.dataset.gameCamera = `${THREE.MathUtils.radToDeg(Math.asin((camera.position.y - input.controls.target.y) / reach)).toFixed(2)},${reach.toFixed(3)},${tilesAhead(reach, camera.fov).toFixed(2)},${tilesAcross(reach, camera.fov, camera.aspect).toFixed(2)},${followed.foot.toFixed(4)},${followed.radius.toFixed(4)}`;
    }
    if (followed && renderer.domElement.dataset.sightAt) {
      const places = renderer.domElement.dataset.sightAt
        .split(";")
        .map((t) => t.split(",").map(Number))
        .map(([px, py, pz]) => ({ px: px!, py: py!, pz: pz! }));
      delete renderer.domElement.dataset.sightAt;
      renderer.domElement.dataset.sightSwept = sightLine
        .sweep(camera, camera.position.clone().sub(input.controls.target), followed, places)
        .map((p) => `${p.seen.toFixed(2)},${p.raw.toFixed(2)},${p.why},${p.worn.join("|")}`)
        .join(";");
    }
    measureCPU(cpu, "composition", () => composite.render());
  };
  const canvasDiagnostics = createCanvasDiagnostics({
    dataset: renderer.domElement.dataset,
    host,
    input,
    salon,
    contactShadows,
    mascotFaces,
    mascotBubbles,
    freeBubbles,
    inclusions,
    eatenLetters,
    quality,
    pokes,
    mascotBody: explorer.mascotBody,
    readingAttention: cues.readingAttention,
    welcomeCue: cues.welcomeCue,
    memory: () => renderer.info.memory,
    state: () => ({ document: liveDocument, time: simTime, paused, touch: liveTouch }),
    ui: () => ui,
  });
  const currentCheckpoint = (): Checkpoint => ({
    engine: host.capture(),
    paused,
    time: simTime,
    moods: moods.snapshot(),
  });
  const restore = async (checkpoint: Checkpoint, document: Readonly<SceneDocument>): Promise<void> => {
    input.grab = null;
    input.controls.enabled = true;
    replay.reset();
    await host.restore(checkpoint.engine, document);
    simulationError = null;
    liveDocument = document;
    paused = checkpoint.paused;
    simTime = checkpoint.time;
    moods.restore(checkpoint.moods);
    moodTime = simTime;
    cues.restored([...checkpoint.moods].map(([id]) => id));
    applyPresentation(document);
    caustics.updateBounds(host.bounds());
    last = performance.now();
  };
  const runExclusive = async <T>(
    label: string,
    fn: (signal: AbortSignal) => Promise<T>,
    retainEngine = false,
  ): Promise<T> => {
    if (operation) throw new Error("Une opération est déjà en cours.");
    const checkpoint = currentCheckpoint(),
      document = structuredClone(liveDocument),
      controller = new AbortController();
    operation = controller;
    manual = true;
    playing = false;
    input.controls.enabled = false;
    rendererHandle.suspendResize(true);
    ui?.setProgress(label);
    app.reportSimulation({ status: "busy" });
    try {
      return await fn(controller.signal);
    } finally {
      try {
        if (!disposed) {
          if (retainEngine) {
            liveDocument = document;
            paused = checkpoint.paused;
            simTime = checkpoint.time;
            rendererHandle.resize();
            caustics.invalidate();
          } else await restore(checkpoint, document);
        }
      } finally {
        operation = null;
        manual = false;
        playing = false;
        if (!disposed) {
          input.controls.enabled = true;
          rendererHandle.suspendResize(false);
        }
        last = performance.now();
        if (!disposed) app.reportSimulation({ paused, status: paused ? "paused" : "running" });
        ui?.setProgress("");
      }
    }
  };
  const frameAll = () => {
    const framedCamera = frameCamera(
      camera,
      input.controls,
      host.bounds(),
      liveDocument.floor,
      props.solids(liveDocument),
    );
    markRenderDirty();
    if (recording) record({ type: "command", command: { type: "setCamera", ...framedCamera }, selection: [] });
    return { camera: framedCamera };
  };
  const capabilities = (engine: EngineMode) => ({
    availableEngines: ["hybrid", "volumetric"] as const,
    maxObjects: engine === "hybrid" ? 32 : 3,
    commands: engine === "hybrid" ? HYBRID_COMMANDS : BASE_COMMANDS,
    parameterIds: engine === "hybrid" ? PARAMETERS.map((p) => p.id) : [],
    history: engine === "hybrid",
    physicalCheckpoints: engine === "hybrid",
  });
  const record = (intent: RecordedIntent): void => {
    if (!recording) return;
    try {
      recording.record(intent, recordingTimeline.elapsedMs);
    } catch (error) {
      const interrupted = recording;
      recording = null;
      try {
        clip = interrupted.finish(recordingTimeline.elapsedMs);
      } catch {
        clip = null;
      }
      ui?.setProgress(
        `Enregistrement arrêté : ${error instanceof Error ? error.message : String(error)}. ${clip ? "Le clip jusqu’à cet arrêt est conservé." : "Aucun clip complet n’est disponible."} La dernière édition reste appliquée.`,
      );
    }
  };
  const replay = createRuntimeReplay({
    host,
    capabilities,
    document: () => liveDocument,
    applyDocument: async (c, n, p) => {
      await host.apply(c, n, p);
      applyPresentation(n, p);
      liveDocument = n;
    },
    advanceTime: (seconds) => {
      simTime += seconds;
    },
    prepare,
    paused: () => paused,
    setPaused: (value) => {
      paused = value;
    },
    setPlaying: (value) => {
      playing = value;
    },
    nextFrame: nextAnimationFrame,
    presentPlayback: (time, duration) => {
      render();
      canvasDiagnostics.paint();
      app.reportSimulation({ time, paused, status: "busy" });
      ui?.setProgress(`Lecture · ${time.toFixed(1)} / ${duration.toFixed(1)} s`);
    },
    capture: async (width, height, signal) =>
      (await import("./graphics/capture.ts")).capturePng(renderer, camera, () => render(), width, height, signal),
    aspect: () => camera.aspect,
    progress: (text) => ui?.setProgress(text),
  });
  const adapter: JellyRuntimeAdapter = {
    getCapabilities: capabilities,
    captureCheckpoint: currentCheckpoint,
    restoreCheckpoint: async (c, d) => {
      const furniture = liveCompanion() ? village.planFurniture(d) : null;
      if (recording) {
        explorer.flushRecordedWalk();
        clip = recording.finish(recordingTimeline.elapsedMs);
        recording = null;
        ui?.setProgress("Enregistrement conservé et arrêté avant la restauration de l’historique.");
      }
      const before = manual;
      manual = true;
      try {
        await restore(c as Checkpoint, d);
        furniture?.();
      } finally {
        manual = before;
        last = performance.now();
      }
    },
    applyDocument: async (command, next, previous) => {
      if (manual) return { ok: false, code: "busy", message: "Une mesure ou une capture est en cours." };
      const adoptFurniture = command.type === "loadScene" || command.type === "reset",
        furniture =
          liveCompanion() && !adoptFurniture
            ? village.planFurniture(next, command.type === "addBlob" && !!command.decorItem)
            : null;
      const recordedCommand = recording
        ? captureRecordedCommand(command, {
            document: previous,
            selection: app.getState().presentation.selection,
            nextDocument: next,
          })
        : null;
      if (["loadScene", "reset", "setEngine", "deleteSelection"].includes(command.type)) cues.save();
      manual = true;
      try {
        await ensureDecor(next.floor);
        // A fresh welcome layout must not carry transient letter contacts from the previous decor.
        if (command.type === "setFloor" && isWelcomeDocument(next)) await host.prepare(village.projection(next));
        else {
          const projected = village.projection(next);
          await host.apply(command, projected, projectedDocument ?? village.projection(previous));
          projectedDocument = projected;
        }
        if (["addText", "addBlob", "applyText"].includes(command.type)) {
          host.refresh();
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          host.refresh();
        }
        applyPresentation(next, previous);
        liveDocument = next;
        if (command.type === "loadScene" || command.type === "reset") cues.clearReading();
        if (command.type === "addText" || command.type === "applyText") cues.readLetters(command.text, previous, next);
        const frameDecor = command.type === "setFloor" && !isWelcomeDocument(next);
        if (frameDecor && next.floor === "salon" && previous.floor !== "salon") {
          camera.position.copy(input.controls.target).add(new THREE.Vector3(0.38, 0.265, 0.84));
          input.controls.update();
        }
        if (frameDecor && next.floor === "salon-pool" && previous.floor !== "salon-pool") {
          // High enough to read the water, low enough to keep the sofa behind it.
          camera.position.copy(input.controls.target).add(new THREE.Vector3(0.3, 0.36, 0.8));
          input.controls.update();
        }
        if (frameDecor && next.floor === "town" && previous.floor !== "town") {
          camera.position
            .copy(input.controls.target)
            .add(new THREE.Vector3(0.62, 0.72, 1.05).multiplyScalar(TOWN_SCALE * 0.85));
          input.controls.update();
        }
        if (frameDecor && next.floor === "candy" && previous.floor !== "candy") {
          // A three-quarter view over the canal, like the reference diorama.
          camera.position.copy(input.controls.target).add(new THREE.Vector3(0.42, 0.46, 0.78));
          input.controls.update();
        }
        if (frameDecor && next.floor === "pool" && previous.floor !== "pool") {
          camera.position.copy(input.controls.target).add(new THREE.Vector3(0.1, 0.43, 0.66));
          input.controls.update();
        }
      } finally {
        manual = false;
        last = performance.now();
      }
      replay.clearTransport();
      collector = new DiagnosticsCollector(reportEnvironment());
      if (
        ["applyText", "loadScene", "setEngine", "setLabProfile"].includes(command.type) ||
        (command.type === "setParameter" && command.restart)
      ) {
        paused = true;
        simTime = 0;
        simulationError = null;
      }
      if (command.type === "loadScene")
        companion.cue({ type: "scene", hasMascot: next.objects.some((object) => object.mascot) });
      if (command.type === "reset") {
        simTime = 0;
        simulationError = null;
      }
      if (command.type === "applyRecipe" && next.engine === "volumetric") simulationError = null;
      if (recordedCommand) record(recordedCommand);
      if (adoptFurniture) village.adoptFurniture(next);
      else furniture?.();
    },
    perform: async (command) => {
      try {
        if (command.type === "cancelOperation") {
          operation?.abort();
          return success();
        }
        if (command.type === "setPaused") {
          if (!command.paused && host.metrics()?.error) return fail(host.metrics()!.error!);
          paused = command.paused;
          markRenderDirty();
          if (paused) exploreKeys.clear();
          if (!paused) {
            simulationError = null;
            ignoreDt = true;
            last = performance.now();
          }
          return success();
        }
        if (command.type === "frameAll") {
          host.refresh();
          return success(frameAll());
        }
        if (command.type === "exportImage")
          return success(
            await runExclusive(
              "Export de l’image…",
              async (signal) => {
                const { capturePng, exportDimensions } = await import("./graphics/capture.ts");
                const { width, height } = exportDimensions(command.size, command.ratio);
                return {
                  blob: await capturePng(renderer, camera, () => render(), width, height, signal),
                  filename: `jelly-${command.size}.png`,
                };
              },
              true,
            ),
          );
        if (command.type === "startRecording") {
          if (recording || playing) return fail("Arrête la lecture ou l’enregistrement en cours.");
          village.suspend(true);
          manual = true;
          try {
            await prepare(liveDocument);
          } finally {
            village.suspend(false);
            manual = false;
            last = performance.now();
          }
          recording = new GestureRecorder(structuredClone(liveDocument));
          recordingTimeline = new RecordingTimeline();
          explorer.resetRecording();
          paused = false;
          ui?.setProgress("Enregistrement · 0 s");
          return success();
        }
        if (command.type === "stopRecording") {
          if (!recording) return fail("Aucun enregistrement en cours.");
          explorer.flushRecordedWalk();
          clip = recording.finish(recordingTimeline.elapsedMs);
          recording = null;
          ui?.setProgress("");
          return success({ clip });
        }
        if (command.type === "stopPlayback") {
          if (playing) operation?.abort();
          playing = false;
          return success();
        }
        if (command.type === "rewindRecording") {
          if (!clip) return fail("Aucun enregistrement disponible.");
          if (JSON.stringify(clip.scene) !== JSON.stringify(liveDocument))
            return fail(
              "La composition a changé depuis l’enregistrement. Utilise Lire pour revoir le clip sans remplacer cette composition.",
            );
          manual = true;
          try {
            await prepare(liveDocument);
          } finally {
            manual = false;
            last = performance.now();
          }
          paused = true;
          return success();
        }
        if (command.type === "playRecording") {
          if (!clip) return fail("Enregistre une séquence avant de la lire.");
          const source = clip;
          return success(await runExclusive("Lecture de l’enregistrement…", (signal) => replay.play(source, signal)));
        }
        if (command.type === "exportAnimation") {
          if (!clip) return fail("Enregistre une séquence avant de l’exporter.");
          const source = clip;
          return success(
            await runExclusive("Préparation de la séquence PNG…", (signal) =>
              replay.exportFrames(source, command.size, command.fps, signal),
            ),
          );
        }
        if (command.type === "compare") {
          if (liveDocument.objects.length > 3)
            return { ok: false, code: "limit-reached", message: "La comparaison accepte trois objets au maximum." };
          const document = structuredClone(liveDocument),
            scenario = createComparisonClip(document, command.scenario);
          seedLaboratory(document, document.labProfile);
          return success(
            await runExclusive("Préparation de la comparaison…", async (signal) => {
              const { runComparison } = await import("./services/comparison.ts");
              const { capturePng, pngUrl } = await import("./graphics/capture.ts");
              const result = await runComparison({
                scene: document,
                environment: reportEnvironment(),
                signal,
                createEngine: (mode) => {
                  let previous = 0,
                    clock: ReplayClock | null = null;
                  return {
                    setGpuSampleListener: (listener) => {
                      benchmarkGpuListener = listener;
                    },
                    flushGpuSamples: async () => {
                      await host.hybrid?.surface.flushTimings();
                      await host.laboratory?.flushTimings();
                    },
                    prepare: async (context) => {
                      await prepare({ ...context.scene, engine: mode });
                      renderer.setPixelRatio(1);
                      renderer.setSize(context.viewport.width, context.viewport.height, false);
                      camera.aspect = context.viewport.width / context.viewport.height;
                      camera.updateProjectionMatrix();
                      caustics.setSize(context.quality.causticSize);
                      await renderer.compileAsync(scene, camera);
                      render();
                      await (renderer.backend as unknown as { device: GPUDevice }).device.queue.onSubmittedWorkDone();
                      previous = performance.now();
                      clock = replay.clock(scenario);
                    },
                    nextFrame: async (context) => {
                      if (documentHidden())
                        throw new Error("La comparaison a été interrompue car l’onglet est masqué.");
                      const now = await nextAnimationFrame(context.signal),
                        frameMs = now - previous;
                      previous = now;
                      const cpu: StageDurations = {};
                      if (frameMs > 500) {
                        const m = host.metrics();
                        return {
                          timestampMs: now,
                          frameMs,
                          phase: context.phase,
                          allocatedBufferBytes: m?.allocatedBufferBytes,
                          vertices: m?.vertices ?? undefined,
                          bricks: m?.bricks,
                          particles: m?.particles,
                          haltError: `Comparaison interrompue : une image dure ${frameMs.toFixed(1)} ms (limite 500 ms). Le rapport conserve cette interruption et le profil demandé.`,
                        };
                      }
                      beginGpuFrame(now);
                      if (context.phase === "preparation")
                        measureCPU(cpu, "physics", () => {
                          host.step(frameMs / 1000, null);
                          simTime += frameMs / 1000;
                        });
                      else {
                        const start = performance.now();
                        await clock!.advanceTo(
                          Math.min(scenario.durationMs, context.elapsedMs + frameMs),
                          context.signal,
                        );
                        cpu.physics = performance.now() - start;
                      }
                      measuredTimestamp = now;
                      render(cpu);
                      await (renderer.backend as unknown as { device: GPUDevice }).device.queue.onSubmittedWorkDone();
                      if (host.laboratory) await host.laboratory.readDiagnostics();
                      host.sampleDiagnostics(now);
                      const m = host.metrics();
                      if (m?.error) throw new Error(m.error);
                      return {
                        timestampMs: now,
                        frameMs,
                        phase: context.phase,
                        cpuMs: cpu,
                        allocatedBufferBytes: m?.allocatedBufferBytes,
                        vertices: m?.vertices ?? undefined,
                        bricks: m?.bricks,
                        particles: m?.particles,
                      };
                    },
                    capture: async (s) => ({
                      mimeType: "image/png" as const,
                      dataURL: await pngUrl(await capturePng(renderer, camera, () => render(), 1280, 720, s)),
                    }),
                    dispose: () => host.dispose(),
                  };
                },
                onProgress: (p) =>
                  ui?.setProgress(
                    `${p.mode === "hybrid" ? "Hybride" : "Volumétrique"} · ${p.state} · ${p.run}/${p.totalRuns} · ${Math.round(p.progress * 100)} %`,
                  ),
              });
              return { ...result, scenarioId: command.scenario, scenario };
            }),
          );
        }
        return { ok: false, code: "unavailable", message: "Cette opération n’est pas disponible." };
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return success({ cancelled: true });
        return fail(error instanceof Error ? error.message : String(error));
      }
    },
  };
  try {
    onStage("Préparation de la surface GPU…");
    await prepare(initialDocument);
  } catch (error) {
    village.dispose();
    host.dispose();
    input.dispose();
    voice.dispose();
    table.dispose();
    salon.dispose();
    candy.dispose();
    town.dispose();
    basin.dispose();
    contactShadows.dispose();
    caustics.dispose();
    lighting.dispose();
    material.dispose();
    mascotFaces.dispose();
    freeBubbles.dispose();
    mascotBubbles.dispose();
    inclusions.dispose();
    eatenLetters.dispose();
    props.dispose();
    composite.dispose();
    env.dispose();
    rendererHandle.dispose();
    throw error;
  }
  const app = createJellyApp(adapter, initialDocument);
  // Local facade edits (name, frame-all) also belong to the document. A temporary
  // replay owns its own document until the interactive checkpoint is restored.
  const unsubscribeDocument = app.subscribe((state) => {
    if (manual) return;
    if (state.document !== liveDocument) markRenderDirty();
    liveDocument = state.document;
    village.saveFurniture(state.document);
  });
  const unpauseSim = (): void => {
    paused = false;
    simulationError = null;
    ignoreDt = true;
    last = performance.now();
    markRenderDirty();
    app.reportSimulation({ paused: false, status: "running", error: null });
  };
  const mountUi = options.mountUi ?? (await import("./ui/chrome.ts")).mountChrome;
  ui = mountUi(chromeRoot, app, {
    onVillageAction: () => {
      markRenderDirty();
      village.action();
    },
    onVideoReady: companion.videoReady,
    onVideoRecordingChange: (active) => {
      videoCapturing = active;
      realLightStamp = "";
      markRenderDirty();
      if (active)
        for (const o of liveDocument.objects.filter((o) => o.villager)) {
          const b = host.hybrid?.world.bodies.find((b) => b.id === host.physicalId(o.id));
          if (b) {
            b.control = { x: 0, z: 0, running: false, jump: false };
            b.vx = 0;
            b.vz = 0;
          }
        }
    },
    videoCanvas: () => renderer.domElement,
    onSceneTextInput: cues.typing,
    profile: options.profile,
    onModeChange: (mode) => {
      explorer.changeMode(mode);
      if (mode !== "explore") ensureExplore();
    },
    onBounce: () => {
      void gestures.bounce();
    },
    onStick: (x, y) => {
      exploreKeys.setStick(
        ...(!paused && !manual && !playing && input.mode === "explore" ? ([x, y] as const) : ([0, 0] as const)),
      );
    },
    onExploreControl: (action, pressed) => {
      const admitted = pressed && !paused && !manual && !playing && input.mode === "explore";
      exploreKeys.control(action, admitted);
      if (action === "jump" && admitted) companion.jump();
    },
    onExploreReturn: explorer.returnToStart,
    // Layout changes resize the viewport; only an explicit action reframes the scene.
    reportOcclusion: () => {
      if (!disposed) rendererHandle.resize();
    },
    onGpuCheck: () =>
      runExclusive("Validation CPU / GPU…", async () => {
        const { verifyLaboratoryGPU } = await import("./lab/verify-gpu.ts");
        host.dispose();
        return {
          field: await verifyGpuField(renderer),
          laboratoryGelContact: await verifyLaboratoryGPU(renderer, {
            profile: "light",
            material: "gel",
            seconds: 0.5,
          }),
          laboratoryViscousContact: await verifyLaboratoryGPU(renderer, {
            profile: "light",
            material: "viscous",
            seconds: 0.5,
          }),
          laboratoryGelSettled: await verifyLaboratoryGPU(renderer, { profile: "light", material: "gel", seconds: 1 }),
        };
      }),
    onDiagnosticExport: () => collector.snapshot(),
    onMobileMeasure: async (mode, progress, signal) => {
      if (recording || playing || input.mode === "explore")
        throw new Error("Termine l’enregistrement, la lecture ou le mode Incarner avant la mesure.");
      ui?.closeHelp();
      await app.dispatch({ type: "openPanel", panel: null });
      try {
        await nextAnimationFrame(signal);
        rendererHandle.resize();
        return await runExclusive("Mesures sur cet appareil…", (operationSignal) =>
          runMobileMeasurements(
            {
              host,
              prepare: async (doc) => {
                await prepare(doc);
                paused = false;
                await renderer.compileAsync(scene, camera);
              },
              render,
              advanceTime: (seconds) => {
                simTime += seconds;
              },
              nextFrame: nextAnimationFrame,
              environment: reportEnvironment,
              quality,
              applyQuality: (settings) => applyQualityProfile(liveDocument.quality, settings, { allowResize: true }),
              reduced: () => reducedQuery.matches,
            },
            mode,
            (state) => {
              progress(state);
              ui?.setProgress(
                `${state.phase === "warmup" ? "Préparation" : "Mesure"} · ${state.count} pers. · ${Math.floor(state.elapsedMs / 1000)} / ${state.durationMs / 1000} s`,
              );
            },
            AbortSignal.any([signal, operationSignal]),
            liveDocument.floor === "town" ? { floor: "town", hour: liveDocument.light.hour } : undefined,
          ),
        );
      } finally {
        if (!disposed) await app.dispatch({ type: "openPanel", panel: "measurements" });
      }
    },
  });
  village.mount(chromeRoot);
  input.setFieldSource(
    () => host.samples(),
    () => host.tethers(),
    () => props.solids(liveDocument),
  );
  const dispatch = (command: AppCommand) => {
    void app.dispatch(command).then((result) => {
      if (!result.ok) ui?.setProgress(result.message);
    });
  };
  const gestures = installEditorGestures({
    host,
    input,
    props,
    app: () => app,
    ui: () => ui,
    document: () => liveDocument,
    companion,
    explorer,
    game,
    manual: () => manual,
    playing: () => playing,
    operating: () => !!operation,
    recording: () => !!recording,
    furnishing: village.furnishing,
    paused: () => paused,
    setPaused: (value) => {
      paused = value;
    },
    unpause: unpauseSim,
    record,
    syncChimera: () => {
      void chimera.sync();
    },
    dispatch,
  });
  input.setMode("move");
  // Backspace deletes the selection in the editor; in the game the selection is the player.
  input.slurp = game ? null : () => dispatch({ type: "deleteSelection" });
  input.undo = () => dispatch({ type: "undo" });
  input.redo = () => dispatch({ type: "redo" });
  input.onEscape = () => {
    if (village.closePanel()) return;
    if (ui?.closeHelp()) return;
    if (ui?.closeDecor()) return;
    // In the game, Escape only closes panels: the player stays embodied.
    if (input.mode === "explore") {
      if (game) return;
      explorer.leave();
      ui?.setToolMode("move");
      input.setMode("move");
      return;
    }
    const transaction = app.getState().presentation.transaction;
    if (transaction) void app.cancelTransaction(transaction.id);
    else dispatch({ type: "openPanel", panel: null });
  };
  input.onBounce = () => {
    void gestures.bounce();
  };
  // A direction key outside Incarner takes control of the selected (or first) mascot at once.
  input.onExploreKey = () => {
    if (village.furnishing() || village.panelOpen()) return false;
    if (
      manual ||
      playing ||
      operation ||
      recording ||
      !host.hybrid ||
      input.ownsPointer() ||
      gestures.gesture() ||
      app.getState().presentation.transaction
    )
      return false;
    if (!exploreMascotId(liveDocument.objects, app.getState().presentation.selection)) return false;
    if (paused && !simulationError) unpauseSim();
    explorer.changeMode("explore");
    ui?.setToolMode("explore");
    return input.mode === "explore";
  };
  input.onExploreTouch = () => {
    if (game) return;
    explorer.leave();
    ui?.setToolMode("move");
    input.setMode("move");
  };
  input.pickDecoration = (raycaster) =>
    hasBasin(liveDocument.floor) && basin.machine.hit(raycaster) ? "wave-machine" : null;
  input.onDecorationTap = () => {
    if (!manual && !playing && !operation)
      dispatch({
        type: "setWaveMachine",
        mode: nextWaveMode(liveDocument.waveMachine?.mode ?? "off", reducedQuery.matches),
      });
  };
  const onCameraEnd = () => {
    if (
      !manual &&
      !playing &&
      input.mode !== "explore" &&
      !input.ownsPointer() &&
      !gestures.gesture() &&
      !app.getState().presentation.transaction
    )
      dispatch({ type: "setCamera", position: camera.position.toArray(), target: input.controls.target.toArray() });
  };
  input.controls.addEventListener("change", markRenderDirty);
  input.controls.addEventListener("end", onCameraEnd);
  const onVisibility = () => {
    hidden = document.hidden;
    last = performance.now();
    quality.resetMeasurements();
    if (hidden) {
      if (loopStarted) renderer.setAnimationLoop(null);
      cues.save();
      exploreKeys.clear();
      input.escape();
    } else if (loopStarted && running && !disposed) {
      markRenderDirty();
      renderer.setAnimationLoop(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", cues.save);
  const saveVillage = () => village.flush();
  window.addEventListener("pagehide", saveVillage);
  const onReduced = () => {
    if (input.mode !== "explore") input.controls.enableDamping = !reducedQuery.matches;
    markRenderDirty();
  };
  reducedQuery.addEventListener("change", onReduced);
  function documentHidden() {
    return document.hidden;
  }
  const stop = () => {
    if (disposed) return;
    cues.save();
    window.removeEventListener("pagehide", cues.save);
    window.removeEventListener("pagehide", saveVillage);
    village.dispose();
    disposed = true;
    running = false;
    operation?.abort();
    renderer.setAnimationLoop(null);
    document.removeEventListener("visibilitychange", onVisibility);
    reducedQuery.removeEventListener("change", onReduced);
    unsubscribeDocument();
    input.controls.removeEventListener("change", markRenderDirty);
    input.controls.removeEventListener("end", onCameraEnd);
    input.dispose();
    voice.dispose();
    ui?.dispose();
    host.dispose();
    table.dispose();
    salon.dispose();
    candy.dispose();
    town.dispose();
    basin.dispose();
    contactShadows.dispose();
    lighting.dispose();
    caustics.dispose();
    mascotFaces.dispose();
    freeBubbles.dispose();
    mascotBubbles.dispose();
    inclusions.dispose();
    eatenLetters.dispose();
    props.dispose();
    composite.dispose();
    env.dispose();
    material.dispose();
    rendererHandle.dispose();
  };
  fatalHandler = (error) => {
    running = false;
    renderer.setAnimationLoop(null);
    paused = true;
    app.reportSimulation({ paused: true, status: "error", error: error.message });
    onFatal(error, structuredClone(liveDocument));
  };
  let warmedFor = "";
  const frame = async (now: number) => {
    if (!running || framePending) return;
    if (ignoreDt || last === 0) {
      ignoreDt = false;
      last = now;
      loopOrigin = now;
    }
    const frameMs = now - last;
    last = now;
    if (hidden || manual || operation) return;
    framePending = true;
    try {
      const dt = Math.max(0, frameMs / 1000),
        cpu: StageDurations = {};
      let simulation: FrameMeasurement["simulation"];
      const collectDiagnostics = diagnosticUrl || app.getState().presentation.panel === "diagnostics";
      if (collectDiagnostics && !wasCollectingDiagnostics) collector = new DiagnosticsCollector(reportEnvironment());
      wasCollectingDiagnostics = collectDiagnostics;
      const bootHitch = loopOrigin !== 0 && now - loopOrigin < 1500;
      // A long frame (occluded window, shader compile, GC) is dropped rather than pausing the toy:
      // the engine already discards excess real time.
      const stalled = dt > 0.5 && !bootHitch;
      // Once a floor is set up (the town's decor loaded, the village's props placed), draw one frame without culling:
      // what lies off-screen compiles then, not when the walk reaches it.
      const warmKey = `${liveDocument.floor}:${town.isLoaded()}`;
      if (loopOrigin !== 0 && !bootHitch && warmKey !== warmedFor) {
        warmedFor = warmKey;
        composite.warmNextFrame();
        markRenderDirty();
      }
      gamepad.poll({
        stick: (x, y) => exploreKeys.setStick(x, y),
        control: (action, pressed) => exploreKeys.control(action, pressed),
        panelOpen: village.panelOpen,
        key: (key) =>
          document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
      });
      if (paused && !playing) {
        input.update();
        const idlePaused =
          !videoCapturing &&
          !renderDirty &&
          !input.grab &&
          !input.ownsPointer() &&
          !renderer.domElement.dataset.sightAt;
        if (idlePaused) {
          liveTouch = null;
          clearStroke();
          if (now - lastPublish > 500) {
            lastPublish = now;
            const metrics = host.metrics();
            app.reportSimulation({
              time: simTime,
              paused,
              status: simulationError ? "error" : "paused",
              error: simulationError,
            });
            if (collectDiagnostics) canvasDiagnostics.report(collector.snapshot(), metrics);
            if (simulationError) ui?.setProgress(simulationError);
          }
          return;
        }
      }
      if (collectDiagnostics) beginGpuFrame(now);
      syncVillagePresence();
      if (playing && replay.hasTransport() && clip) {
        liveTouch = null;
        clearStroke();
        if (await replay.advanceTransport(dt, clip)) {
          playing = false;
          paused = true;
        }
      } else if (!paused && !stalled)
        measureCPU(cpu, "physics", () => {
          const grab = input.mode === "explore" ? null : input.grab;
          liveTouch = currentTouch();
          // The logic runs every four substeps, at its own simulated instant, however long the frame was (plan 020, A6).
          if (host.hybrid)
            simulation = host.hybrid.stepInteractive(
              dt,
              grab,
              (seconds, ran) => {
                village.drive(seconds, onGrid(simTime, ran));
                if (input.mode === "explore") {
                  if (village.panelOpen()) {
                    exploreKeys.clear();
                    const b = explorer.mascotBody();
                    if (b) b.control = { x: 0, z: 0, jump: false, running: false };
                  } else explorer.applyIntent();
                }
              },
              liveTouch,
            );
          else {
            liveTouch = null;
            clearStroke();
            host.step(dt, grab);
          }
          // Simulated time counts the substeps run, on their grid: it is the same, to the bit, however frames cut real time.
          const acceptedDt = simulation?.simulatedSeconds ?? dt;
          simTime = simulation ? onGrid(simTime, simulation.substeps) : simTime + acceptedDt;
          if (recording) recordingTimeline.advance(acceptedDt);
          if (input.mode === "explore") {
            explorer.recoverAndFollow();
            companion.stepExplore(now, simTime, acceptedDt);
          }
        });
      else {
        liveTouch = null;
        clearStroke();
      }
      {
        const held = gestures.held();
        if (recording && held && input.grab)
          record({
            type: "grab-move",
            objectId: held,
            target: [input.grab.targetX, input.grab.targetY, input.grab.targetZ],
          });
      }
      if (recording && recordingTimeline.complete) {
        explorer.flushRecordedWalk();
        clip = recording.finish(120000);
        recording = null;
        ui?.setProgress("Enregistrement arrêté à 120 s.");
      }
      cues.advance(dt);
      measuredTimestamp = now;
      if (!paused || playing) input.update();
      renderDirty = false;
      render(cpu);
      const queuedMetrics = host.metrics();
      const measurement: FrameMeasurement = {
        timestampMs: now,
        frameMs,
        cpuMs: cpu,
        simulation,
        phase: paused ? "paused" : "steady",
        allocatedBufferBytes: queuedMetrics?.allocatedBufferBytes,
        vertices: queuedMetrics?.vertices ?? undefined,
        bricks: queuedMetrics?.bricks,
        particles: queuedMetrics?.particles,
      };
      // Record before awaiting GPU completion so delayed timestamp queries can attach to this frame.
      if (collectDiagnostics) collector.recordFrame(measurement);
      host.sampleDiagnostics(now);
      const metrics = host.metrics();
      if (metrics?.error) {
        paused = true;
        simulationError = metrics.error;
        markRenderDirty();
      }
      const settings = quality.observe(frameMs, now, {
        hidden: hidden || paused,
        preparation: village.inVillage() && (bootHitch || !town.isLoaded() || now < villageQualityWarmUntil),
      });
      if (settings) applyQualityProfile(liveDocument.quality, settings);
      canvasDiagnostics.paint();
      canvasDiagnostics.frame(frameMs, bootHitch, app.getState().presentation.transaction);
      if (now - lastPublish > 500) {
        lastPublish = now;
        app.reportSimulation({
          time: simTime,
          paused,
          status: simulationError ? "error" : paused ? "paused" : "running",
          error: simulationError,
        });
        if (collectDiagnostics) canvasDiagnostics.report(collector.snapshot(), metrics);
        if (simulationError) ui?.setProgress(simulationError);
        else if (recording) ui?.setProgress(`Enregistrement · ${(recordingTimeline.elapsedMs / 1000).toFixed(1)} s`);
        else if (metrics?.nearBoundary) ui?.setProgress("La matière approche de la limite du laboratoire.");
      }
    } catch (error) {
      paused = true;
      simulationError = error instanceof Error ? error.message : String(error);
      markRenderDirty();
      ui?.setProgress(simulationError);
      app.reportSimulation({ paused: true, status: "error", error: simulationError });
    } finally {
      framePending = false;
    }
  };
  onStage("Compilation du matériau…");
  // Through the composite's pass: its target is the one the scene is drawn into, so these pipelines are the ones used.
  // Bent before the first pipelines are compiled, so nothing is built twice.
  worldBend.dress(scene, camera);
  try {
    await composite.warm();
    renderDirty = false;
    render();
    await (renderer.backend as unknown as { device: GPUDevice }).device.queue.onSubmittedWorkDone();
  } catch (error) {
    stop();
    throw error;
  }
  ignoreDt = true;
  last = 0;
  loopOrigin = 0;
  onStage("");
  loopStarted = true;
  if (!hidden) renderer.setAnimationLoop(frame);
  // In the town the composition's own camera is the view (close on the square); elsewhere frame the jelly.
  requestAnimationFrame(() => {
    if (!disposed) {
      host.refresh();
      if (!hasTown(liveDocument.floor)) frameAll();
      markRenderDirty();
      companion.cue({ type: "scene", hasMascot: liveDocument.objects.some((object) => object.mascot) });
      ensureExplore();
    }
  });
  return stop;
}
