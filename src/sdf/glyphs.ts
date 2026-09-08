export type Capsule = {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly r: number;
};

export type Dot = {
  readonly x: number;
  readonly y: number;
  readonly r: number;
};

export type LetterDef = {
  readonly kind: "letter";
  readonly id: string;
  readonly width: number;
  readonly capsules: readonly Capsule[];
  readonly dots: readonly Dot[];
};

export type BlobDef = {
  readonly kind: "blob";
  readonly id: "blob";
  readonly width: number;
};

export type GlyphDef = LetterDef | BlobDef;

const R = 0.064;

function cap(ax: number, ay: number, bx: number, by: number, r = R): Capsule {
  return { ax, ay, bx, by, r };
}

function dot(x: number, y: number, r = R): Dot {
  return { x, y, r };
}

function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0Deg: number,
  a1Deg: number,
  r = R,
  segs = 7,
): Capsule[] {
  const a0 = (a0Deg * Math.PI) / 180;
  const a1 = (a1Deg * Math.PI) / 180;
  const out: Capsule[] = [];
  for (let i = 0; i < segs; i++) {
    const t0 = a0 + (a1 - a0) * (i / segs);
    const t1 = a0 + (a1 - a0) * ((i + 1) / segs);
    out.push(
      cap(
        cx + Math.cos(t0) * rx,
        cy + Math.sin(t0) * ry,
        cx + Math.cos(t1) * rx,
        cy + Math.sin(t1) * ry,
        r,
      ),
    );
  }
  return out;
}

function letter(id: string, width: number, capsules: Capsule[], dots: Dot[] = []): LetterDef {
  return { kind: "letter", id, width, capsules, dots };
}

const LETTERS: Record<string, LetterDef> = {
  A: letter("A", 0.76, [
    cap(0.1, 0.08, 0.38, 0.92),
    cap(0.66, 0.08, 0.38, 0.92),
    cap(0.22, 0.38, 0.54, 0.38),
  ]),
  B: letter("B", 0.7, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.14, 0.9, 0.42, 0.9),
    cap(0.14, 0.5, 0.4, 0.5),
    cap(0.14, 0.1, 0.44, 0.1),
    ...arc(0.42, 0.7, 0.22, 0.2, -90, 90),
    ...arc(0.44, 0.3, 0.24, 0.2, -90, 90),
  ]),
  C: letter("C", 0.72, [...arc(0.4, 0.5, 0.32, 0.4, 50, 310, R, 10)]),
  D: letter("D", 0.74, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.14, 0.9, 0.34, 0.9),
    cap(0.14, 0.1, 0.34, 0.1),
    ...arc(0.34, 0.5, 0.32, 0.4, -90, 90, R, 9),
  ]),
  E: letter("E", 0.66, [
    cap(0.16, 0.1, 0.16, 0.9),
    cap(0.16, 0.9, 0.58, 0.9),
    cap(0.16, 0.5, 0.5, 0.5),
    cap(0.16, 0.1, 0.58, 0.1),
  ]),
  F: letter("F", 0.64, [
    cap(0.16, 0.1, 0.16, 0.9),
    cap(0.16, 0.9, 0.56, 0.9),
    cap(0.16, 0.5, 0.48, 0.5),
  ]),
  G: letter("G", 0.76, [
    ...arc(0.4, 0.5, 0.32, 0.4, 40, 320, R, 10),
    cap(0.52, 0.46, 0.7, 0.46),
    cap(0.7, 0.46, 0.7, 0.28),
  ]),
  H: letter("H", 0.74, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.6, 0.1, 0.6, 0.9),
    cap(0.14, 0.5, 0.6, 0.5),
  ]),
  I: letter("I", 0.36, [
    cap(0.18, 0.1, 0.18, 0.9),
    cap(0.08, 0.9, 0.28, 0.9),
    cap(0.08, 0.1, 0.28, 0.1),
  ]),
  J: letter("J", 0.6, [
    cap(0.48, 0.28, 0.48, 0.92),
    cap(0.2, 0.92, 0.54, 0.92),
    ...arc(0.3, 0.3, 0.18, 0.2, 180, 360, R, 9),
  ]),
  K: letter("K", 0.72, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.14, 0.5, 0.6, 0.9),
    cap(0.28, 0.58, 0.62, 0.1),
  ]),
  L: letter("L", 0.62, [
    cap(0.16, 0.1, 0.16, 0.9),
    cap(0.16, 0.1, 0.54, 0.1),
  ]),
  M: letter("M", 0.9, [
    cap(0.12, 0.1, 0.12, 0.9),
    cap(0.78, 0.1, 0.78, 0.9),
    cap(0.12, 0.9, 0.45, 0.28),
    cap(0.78, 0.9, 0.45, 0.28),
  ]),
  N: letter("N", 0.76, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.62, 0.1, 0.62, 0.9),
    cap(0.14, 0.9, 0.62, 0.1),
  ]),
  O: letter("O", 0.78, [...arc(0.39, 0.5, 0.3, 0.4, 0, 360, R, 14)]),
  P: letter("P", 0.68, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.14, 0.9, 0.4, 0.9),
    cap(0.14, 0.5, 0.4, 0.5),
    ...arc(0.4, 0.7, 0.22, 0.2, -90, 90),
  ]),
  Q: letter("Q", 0.8, [
    ...arc(0.38, 0.52, 0.3, 0.4, 0, 360, R, 14),
    cap(0.48, 0.28, 0.7, 0.08),
  ]),
  R: letter("R", 0.72, [
    cap(0.14, 0.1, 0.14, 0.9),
    cap(0.14, 0.9, 0.4, 0.9),
    cap(0.14, 0.5, 0.4, 0.5),
    ...arc(0.4, 0.7, 0.22, 0.2, -90, 90),
    cap(0.34, 0.5, 0.62, 0.1),
  ]),
  S: letter("S", 0.68, [
    ...arc(0.36, 0.7, 0.24, 0.2, 40, 220, R, 7),
    ...arc(0.32, 0.3, 0.26, 0.2, 220, 400, R, 7),
  ]),
  T: letter("T", 0.7, [cap(0.08, 0.9, 0.62, 0.9), cap(0.35, 0.9, 0.35, 0.1)]),
  U: letter("U", 0.74, [
    cap(0.14, 0.42, 0.14, 0.9),
    cap(0.6, 0.42, 0.6, 0.9),
    ...arc(0.37, 0.42, 0.23, 0.3, 180, 360, R, 8),
  ]),
  V: letter("V", 0.76, [cap(0.1, 0.9, 0.38, 0.1), cap(0.66, 0.9, 0.38, 0.1)]),
  W: letter("W", 0.96, [
    cap(0.08, 0.9, 0.26, 0.1),
    cap(0.26, 0.1, 0.48, 0.62),
    cap(0.48, 0.62, 0.7, 0.1),
    cap(0.7, 0.1, 0.88, 0.9),
  ]),
  X: letter("X", 0.72, [cap(0.12, 0.1, 0.6, 0.9), cap(0.6, 0.1, 0.12, 0.9)]),
  Y: letter("Y", 0.72, [
    cap(0.12, 0.9, 0.36, 0.5),
    cap(0.6, 0.9, 0.36, 0.5),
    cap(0.36, 0.5, 0.36, 0.1),
  ]),
  Z: letter("Z", 0.7, [
    cap(0.1, 0.9, 0.6, 0.9),
    cap(0.6, 0.9, 0.1, 0.1),
    cap(0.1, 0.1, 0.6, 0.1),
  ]),
  "0": letter("0", 0.7, [
    ...arc(0.35, 0.5, 0.26, 0.4, 0, 360, R, 14),
    cap(0.22, 0.28, 0.48, 0.72, 0.07),
  ]),
  "1": letter("1", 0.42, [
    cap(0.22, 0.1, 0.22, 0.9),
    cap(0.1, 0.74, 0.22, 0.9),
    cap(0.1, 0.1, 0.34, 0.1),
  ]),
  "2": letter("2", 0.68, [
    ...arc(0.34, 0.7, 0.24, 0.2, 20, 200, R, 7),
    cap(0.54, 0.62, 0.14, 0.1),
    cap(0.14, 0.1, 0.56, 0.1),
  ]),
  "3": letter("3", 0.68, [
    ...arc(0.34, 0.7, 0.24, 0.2, -40, 160, R, 7),
    ...arc(0.34, 0.28, 0.26, 0.2, 40, 220, R, 7),
  ]),
  "4": letter("4", 0.7, [
    cap(0.5, 0.1, 0.5, 0.9),
    cap(0.5, 0.9, 0.14, 0.42),
    cap(0.12, 0.42, 0.6, 0.42),
  ]),
  "5": letter("5", 0.68, [
    cap(0.52, 0.9, 0.16, 0.9),
    cap(0.16, 0.9, 0.16, 0.54),
    cap(0.16, 0.54, 0.4, 0.54),
    ...arc(0.36, 0.3, 0.26, 0.22, 40, 230, R, 8),
  ]),
  "6": letter("6", 0.7, [
    ...arc(0.38, 0.72, 0.26, 0.22, 30, 200, R, 6),
    ...arc(0.36, 0.32, 0.26, 0.24, 0, 360, R, 12),
    cap(0.14, 0.55, 0.18, 0.78),
  ]),
  "7": letter("7", 0.66, [cap(0.12, 0.9, 0.56, 0.9), cap(0.56, 0.9, 0.24, 0.1)]),
  "8": letter("8", 0.68, [
    ...arc(0.34, 0.7, 0.22, 0.2, 0, 360, R, 12),
    ...arc(0.34, 0.28, 0.24, 0.22, 0, 360, R, 12),
  ]),
  "9": letter("9", 0.7, [
    ...arc(0.36, 0.68, 0.26, 0.24, 0, 360, R, 12),
    ...arc(0.34, 0.3, 0.26, 0.22, 200, 30, R, 6),
    cap(0.56, 0.48, 0.54, 0.22),
  ]),
  "!": letter("!", 0.32, [cap(0.16, 0.38, 0.16, 0.9)], [dot(0.16, 0.14, 0.1)]),
  "?": letter(
    "?",
    0.62,
    [...arc(0.32, 0.7, 0.22, 0.2, 20, 200, R, 7), cap(0.32, 0.52, 0.32, 0.36)],
    [dot(0.32, 0.14, 0.1)],
  ),
  ".": letter(".", 0.32, [], [dot(0.16, 0.12, 0.1)]),
  ",": letter(",", 0.32, [cap(0.14, 0.04, 0.2, 0.16, 0.08)], [dot(0.18, 0.14, 0.09)]),
  "'": letter("'", 0.28, [cap(0.14, 0.78, 0.14, 0.94, 0.07)]),
  "-": letter("-", 0.48, [cap(0.08, 0.5, 0.4, 0.5)]),
};

export const BLOB_GLYPH: BlobDef = { kind: "blob", id: "blob", width: 1 };

// The supported French alphabet is explicit; arbitrary font outlines are a separate feature.
for (const [id, base, accent] of [
  ["À","A","grave"],["Â","A","circumflex"],["Ç","C","cedilla"],
  ["É","E","acute"],["È","E","grave"],["Ê","E","circumflex"],["Ë","E","diaeresis"],
  ["Î","I","circumflex"],["Ï","I","diaeresis"],["Ô","O","circumflex"],
  ["Ù","U","grave"],["Û","U","circumflex"],["Ü","U","diaeresis"],["Ÿ","Y","diaeresis"],
] as const) {
  const source=LETTERS[base]!;const x=source.width/2;
  const accents=accent==="acute"?[cap(x-.06,1.08,x+.07,1.19,.035)]
    :accent==="grave"?[cap(x+.06,1.08,x-.07,1.19,.035)]
    :accent==="circumflex"?[cap(x-.12,1.08,x,1.19,.03),cap(x,1.19,x+.12,1.08,.03)]
    :accent==="cedilla"?[cap(x,.04,x+.06,-.05,.03),cap(x+.06,-.05,x-.04,-.1,.03)]:[];
  LETTERS[id]=letter(id,source.width,[...source.capsules,...accents],[...source.dots,...(accent==="diaeresis"?[dot(x-.1,1.12,.042),dot(x+.1,1.12,.042)]:[])]);
}
for(const [id,a,b,shift] of [["Œ","O","E",.62],["Æ","A","E",.6]] as const){
  const left=LETTERS[a]!,right=LETTERS[b]!;
  LETTERS[id]=letter(id,shift+right.width,[...left.capsules,...right.capsules.map(c=>({...c,ax:c.ax+shift,bx:c.bx+shift}))]);
}
export const SUPPORTED_CHARACTERS=Object.freeze(Object.keys(LETTERS));

export function normalizeChar(raw: string): string | null {
  if (raw === "’") return "'";
  if (raw === " ") {
    return " ";
  }
  if (raw.length !== 1) {
    return null;
  }
  const upper = raw.toUpperCase();
  if (upper in LETTERS) {
    return upper;
  }
  return null;
}

export function getGlyph(id: string): GlyphDef {
  if (id === "blob") {
    return BLOB_GLYPH;
  }
  const letterDef = LETTERS[id];
  if (!letterDef) {
    throw new Error(`Unknown glyph ${id}`);
  }
  return letterDef;
}

export function glyphAdvance(id: string): number {
  return getGlyph(id).width;
}
