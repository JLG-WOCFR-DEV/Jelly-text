import { runComparison, type BenchmarkEngine } from "../src/services/comparison.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
const environment = {
  userAgent: "comparison-test",
  viewport: { width: 1280, height: 720, dpr: 1 },
  adapter: null,
  settings: {},
};
const protocol = { warmupMs: 0, measurementMs: 1, repetitions: 1 };
const frame = { timestampMs: 1, frameMs: 1 };

// An abort never releases an engine while a non-interruptible GPU operation is still using it.
for (const stage of ["prepare", "frame", "drain", "capture"] as const) {
  const entered = Promise.withResolvers<void>(),
    finish = Promise.withResolvers<void>();
  const controller = new AbortController(),
    events: string[] = [];
  let created = 0,
    disposed = 0,
    detached = 0,
    settled = false;
  const wait = async () => {
    entered.resolve();
    await finish.promise;
    events.push("operation-finished");
  };
  const pending = runComparison({
    scene: {},
    environment,
    protocol,
    signal: controller.signal,
    createEngine() {
      created++;
      return {
        setGpuSampleListener(listener) {
          if (!listener) detached++;
        },
        async prepare() {
          if (stage === "prepare") await wait();
        },
        async nextFrame() {
          if (stage === "frame") await wait();
          return frame;
        },
        async flushGpuSamples() {
          if (stage === "drain") await wait();
        },
        async capture() {
          if (stage === "capture") await wait();
          return { mimeType: "image/png", dataURL: "data:image/png;base64,test" };
        },
        async dispose() {
          disposed++;
          events.push("disposed");
        },
      };
    },
  });
  void pending.then(() => {
    settled = true;
  });
  await entered.promise;
  controller.abort();
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert(!settled && disposed === 0, `${stage}: cancellation waits for the pending GPU operation`);
  finish.resolve();
  const result = await pending;
  assert(result.status === "cancelled" && result.runs.length === 1, `${stage}: cancellation stops the protocol`);
  assert(
    created === 1 && disposed === 1 && detached === 1,
    `${stage}: exactly one engine is created, released and detached`,
  );
  assert(events.join() === "operation-finished,disposed", `${stage}: disposal follows completion of in-flight work`);
}

// The public Promise settles only after asynchronous cleanup, even if cancellation arrives during it.
{
  const entered = Promise.withResolvers<void>(),
    finish = Promise.withResolvers<void>();
  const controller = new AbortController();
  let created = 0,
    detached = 0,
    settled = false;
  const pending = runComparison({
    scene: {},
    environment,
    protocol,
    signal: controller.signal,
    createEngine() {
      created++;
      return {
        setGpuSampleListener(listener) {
          if (!listener) detached++;
        },
        async prepare() {},
        async nextFrame() {
          return frame;
        },
        async dispose() {
          entered.resolve();
          await finish.promise;
        },
      };
    },
  });
  void pending.then(() => {
    settled = true;
  });
  await entered.promise;
  controller.abort();
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert(!settled && detached === 0, "async disposal remains active through cancellation");
  finish.resolve();
  const result = await pending;
  assert(
    result.status === "cancelled" && created === 1 && detached === 1,
    "async cleanup finishes before the protocol resolves",
  );
}

for (const stage of ["listener", "preparing", "measuring", "disposing"] as const) {
  let created = 0,
    disposed = 0,
    detached = 0;
  const result = await runComparison({
    scene: {},
    environment,
    protocol,
    onProgress(progress) {
      if (progress.state === stage) throw new Error(`observer-${stage}`);
    },
    createEngine() {
      created++;
      return {
        setGpuSampleListener(listener) {
          if (!listener) detached++;
          else if (stage === "listener") throw new Error("listener-failed");
        },
        async prepare() {},
        async nextFrame() {
          return frame;
        },
        dispose() {
          disposed++;
        },
      };
    },
  });
  assert(result.status === "error", `${stage}: callback failure is reported`);
  assert(
    created === 1 && disposed === 1 && detached === 1,
    `${stage}: callback failure cannot skip cleanup or start another engine`,
  );
  assert(
    result.error === (stage === "listener" ? "listener-failed" : `observer-${stage}`),
    `${stage}: the original error message survives`,
  );
}

// Cleanup failure takes priority over cancellation, preserving the original failure as well.
for (const cancelled of [false, true]) {
  const controller = new AbortController();
  let disposed = 0,
    detached = 0;
  const result = await runComparison({
    scene: {},
    environment,
    protocol,
    signal: controller.signal,
    onProgress(progress) {
      if (progress.state === "disposing") throw new Error("observer-failed");
    },
    createEngine: () => ({
      setGpuSampleListener(listener) {
        if (!listener) {
          detached++;
          throw new Error("detach-failed");
        }
      },
      async prepare() {
        if (cancelled) controller.abort();
        throw new Error("prepare-failed");
      },
      async nextFrame() {
        throw new Error("unreachable");
      },
      async dispose() {
        disposed++;
        throw new Error("dispose-failed");
      },
    }),
  });
  assert(
    result.status === "error" && disposed === 1 && detached === 1,
    "failed cleanup remains an error even when cancelled",
  );
  assert(
    result.error?.startsWith("Engine disposal failed: dispose-failed"),
    "cleanup failure has priority over observers and detach errors",
  );
  if (!cancelled) assert(result.error?.includes("prepare-failed"), "both work and cleanup failures are preserved");
}

// Error identity must not depend on its message or truthiness.
{
  const controller = new AbortController();
  const result = await runComparison({
    scene: {},
    environment,
    protocol,
    signal: controller.signal,
    createEngine: () => ({
      async prepare() {
        controller.abort();
        throw new Error("Engine disposal failed: ordinary preparation error");
      },
      async nextFrame() {
        return frame;
      },
      dispose() {},
    }),
  });
  assert(result.status === "cancelled", "a preparation error cannot impersonate a cleanup failure by its text");
}
for (const thrown of [undefined, null, 0, ""]) {
  let disposed = 0;
  const result = await runComparison({
    scene: {},
    environment,
    protocol,
    createEngine: () => ({
      async prepare() {
        throw thrown;
      },
      async nextFrame() {
        return frame;
      },
      dispose() {
        disposed++;
      },
    }),
  });
  assert(result.status === "error" && disposed === 1, `throwing ${String(thrown)} remains a real failure with cleanup`);
}

{
  let created = 0;
  const controller = new AbortController();
  controller.abort();
  const unreachable = (): BenchmarkEngine<object> => {
    created++;
    throw new Error("unreachable");
  };
  const result = await runComparison({
    scene: {},
    environment,
    protocol,
    signal: controller.signal,
    createEngine: unreachable,
  });
  assert(
    result.status === "cancelled" && result.runs.length === 0 && created === 0,
    "an already aborted request allocates no engine",
  );
  const failed = await runComparison({
    scene: {},
    environment,
    protocol,
    createEngine: () => {
      created++;
      throw new Error("factory-failed");
    },
  });
  assert(
    failed.status === "error" && failed.error === "factory-failed" && created === 1,
    "factory failure stops the protocol without a phantom engine",
  );
  await runComparison({
    scene: {},
    environment,
    protocol: { ...protocol, measurementMs: 0 },
    createEngine: unreachable,
  }).then(
    () => {
      throw new Error("invalid protocol unexpectedly resolved");
    },
    (error) =>
      assert(
        error instanceof Error && error.message === "Invalid comparison protocol" && created === 1,
        "invalid protocols still reject before allocating resources",
      ),
  );
}
console.log(
  `verify-comparison: ${assertions} assertions passed (in-flight cancellation, async disposal, callback failures and typed failure precedence)`,
);
