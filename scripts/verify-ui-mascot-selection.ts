import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
import { createDefaultDocument, createJellyApp, MockJellyRuntime } from "../src/app/index.ts";
import { mountMascotSelection } from "../src/ui/mascot-selection.ts";
installMiniDom();
let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const doc = createDefaultDocument();
doc.objects.push({ ...structuredClone(doc.objects[0]!), id: "character", mascot: true });
const app = createJellyApp(new MockJellyRuntime(doc), doc);
let entered = 0,
  busy = false;
const action = mountMascotSelection({
  onExplore: () => {
    entered++;
  },
  extraBusy: () => busy,
});
const button = action.element.querySelector("button")!;
const paint = () => action.render(app.getState(), "move");
paint();
assert(action.element.hidden && action.element.inert, "no selection has no contextual action");
await app.dispatch({ type: "select", ids: [doc.objects[0]!.id] });
paint();
assert(action.element.hidden, "ordinary jelly selection does not advertise a character");
await app.dispatch({ type: "select", ids: ["character"] });
paint();
assert(
  !action.element.hidden && !button.disabled && button.textContent === "Incarner",
  "selecting a mascot exposes a visible action",
);
assert(
  button.getAttribute("aria-label") === "Incarner cette mascotte",
  "the contextual button names the selected character action",
);
button.dispatchEvent(new MiniEvent("click") as unknown as Event);
for (let i = 0; i < 10; i++) await Promise.resolve();
assert(entered === 1, "native button action enters control mode");
action.render(app.getState(), "explore");
assert(action.element.hidden && action.element.inert, "the action leaves the way while controlling the mascot");
paint();
const transaction = app.beginTransaction("Déplacer");
paint();
assert(button.disabled, "a live manipulation cannot launch a competing transaction");
await app.cancelTransaction(transaction);
paint();
assert(!button.disabled, "the action becomes available when manipulation ends");
busy = true;
paint();
assert(button.disabled, "GPU checks block admission");
busy = false;
button.dispatchEvent(new MiniEvent("click") as unknown as Event);
await app.dispatch({ type: "select", ids: [] });
paint();
for (let i = 0; i < 10; i++) await Promise.resolve();
assert(action.element.hidden, "deselection hides the action");
action.dispose();
assert(!action.element.isConnected, "disposal removes contextual controls and isolation listeners");
console.log(`verify-ui-mascot-selection: ${assertions} assertions passed`);
