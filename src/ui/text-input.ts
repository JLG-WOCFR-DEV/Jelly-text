/** Single insertion owner for the dedicated scene typing capture.
 * Native `input` owns keyboard insertion, paste, drop and composition commits.
 * compositionend flushes engines which omit a final input event; clearing value
 * means an empty trailing input cannot insert the same commit a second time.
 */
export function consumeTextInput(capture: HTMLInputElement, callback: (text: string) => void): () => void {
  let composing = false;
  const previous = capture.dataset.jellyTextCapture;
  capture.dataset.jellyTextCapture = "true";
  const flush = (): void => {
    const text = capture.value;
    if (!text) return;
    capture.value = "";
    callback(text);
  };
  const input = (event: Event): void => {
    if (composing || (event as InputEvent).isComposing) return;
    flush();
  };
  const start = (): void => {
    composing = true;
  };
  const end = (): void => {
    composing = false;
    flush();
  };
  capture.addEventListener("input", input);
  capture.addEventListener("compositionstart", start);
  capture.addEventListener("compositionend", end);
  return () => {
    capture.removeEventListener("input", input);
    capture.removeEventListener("compositionstart", start);
    capture.removeEventListener("compositionend", end);
    if (previous === undefined) delete capture.dataset.jellyTextCapture;
    else capture.dataset.jellyTextCapture = previous;
  };
}
