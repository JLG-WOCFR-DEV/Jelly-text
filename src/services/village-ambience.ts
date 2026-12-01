import type { JellyCue } from "../jelly-sound.ts";
/** A tiny repeating phrase on the existing synthesizer. No audio file or second context. */
export class VillageAmbience {
  private next = 0;
  update(time: number, hour: number, volume: number, live: boolean, play: (cue: JellyCue) => void) {
    if (!live || volume <= 0) {
      this.next = time;
      return;
    }
    if (time < this.next) return;
    this.next = time + 4;
    const notes =
        hour >= 20 || hour < 6
          ? [220, 261.63, 329.63, 261.63]
          : hour >= 17
            ? [261.63, 329.63, 392, 329.63]
            : [329.63, 392, 440, 392],
      pitch = notes[Math.floor(time / 4) % notes.length]!;
    play({ from: pitch, to: pitch, seconds: 0.7, gain: volume * 0.18, wobble: 2, wobbleDepth: 0.006 });
  }
}
