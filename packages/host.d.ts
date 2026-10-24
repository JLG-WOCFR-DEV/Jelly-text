// The only host globals the pure packages may use. Browsers, workers and Node all provide them;
// the DOM does not reach these packages (checked by `tsc -p packages`).
declare function structuredClone<T>(value: T): T;
declare function setTimeout(handler: () => void, timeout?: number): unknown;
declare function clearTimeout(id: unknown): void;
