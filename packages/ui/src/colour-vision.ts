// A computed check of a palette under colour-vision deficiency, so "they stay
// distinguishable" is a number, not a judgement by eye.
//
// Simulation: Machado, Oliveira and Fernandes, "A physiologically-based model
// for simulation of color vision deficiency", IEEE TVCG 15(6), 2009, the
// matrices for severity 1.0 (complete dichromacy), applied to linear sRGB.
// Distance: CIEDE2000 (Sharma, Wu and Dalal, Color Research & Application
// 30(1), 2005), checked against their published test pairs.

export type Vision = "normal" | "protanopia" | "deuteranopia" | "tritanopia";

export const VISIONS: readonly Vision[] = ["normal", "protanopia", "deuteranopia", "tritanopia"];

type Matrix = readonly [number, number, number, number, number, number, number, number, number];

const MACHADO_SEVERITY_1: Readonly<Record<Exclude<Vision, "normal">, Matrix>> = {
  protanopia: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  deuteranopia: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  tritanopia: [
    1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039,
  ],
};

export type Rgb = readonly [number, number, number];
export type Lab = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (m === null) throw new Error(`not a "#rrggbb" colour: ${JSON.stringify(hex)}`);
  return [1, 2, 3].map((i) => Number.parseInt(m[i] as string, 16) / 255) as unknown as Rgb;
}

function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Linear sRGB as seen with a given kind of colour vision. */
export function simulate(linear: Rgb, vision: Vision): Rgb {
  if (vision === "normal") return linear;
  const m = MACHADO_SEVERITY_1[vision];
  const [r, g, b] = linear;
  return [
    clamp01(m[0] * r + m[1] * g + m[2] * b),
    clamp01(m[3] * r + m[4] * g + m[5] * b),
    clamp01(m[6] * r + m[7] * g + m[8] * b),
  ];
}

// D65 reference white, for sRGB.
const WHITE = [0.95047, 1, 1.08883] as const;

export function linearToLab([r, g, b]: Rgb): Lab {
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / WHITE[0];
  const y = (0.2126729 * r + 0.7151522 * g + 0.072175 * b) / WHITE[1];
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / WHITE[2];
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** A "#rrggbb" colour in CIELAB, as someone with the given vision would see it. */
export function perceivedLab(hex: string, vision: Vision): Lab {
  const linear = hexToRgb(hex).map(toLinear) as unknown as Rgb;
  return linearToLab(simulate(linear, vision));
}

const deg = (rad: number) => (rad * 180) / Math.PI;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** CIEDE2000 colour difference, with kL = kC = kH = 1. */
export function deltaE2000([l1, a1, b1]: Lab, [l2, a2, b2]: Lab): number {
  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const cMean = (c1 + c2) / 2;
  const g = 0.5 * (1 - Math.sqrt(cMean ** 7 / (cMean ** 7 + 25 ** 7)));
  const ap1 = (1 + g) * a1;
  const ap2 = (1 + g) * a2;
  const cp1 = Math.hypot(ap1, b1);
  const cp2 = Math.hypot(ap2, b2);
  const hue = (b: number, a: number) => {
    if (a === 0 && b === 0) return 0;
    const h = deg(Math.atan2(b, a));
    return h < 0 ? h + 360 : h;
  };
  const hp1 = hue(b1, ap1);
  const hp2 = hue(b2, ap2);

  const dL = l2 - l1;
  const dC = cp2 - cp1;
  let dh = 0;
  if (cp1 * cp2 !== 0) {
    dh = hp2 - hp1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(cp1 * cp2) * Math.sin(rad(dh / 2));

  const lMean = (l1 + l2) / 2;
  const cpMean = (cp1 + cp2) / 2;
  let hMean = hp1 + hp2;
  if (cp1 * cp2 !== 0) {
    if (Math.abs(hp1 - hp2) <= 180) hMean = (hp1 + hp2) / 2;
    else hMean = hp1 + hp2 < 360 ? (hp1 + hp2 + 360) / 2 : (hp1 + hp2 - 360) / 2;
  }
  const t =
    1 -
    0.17 * Math.cos(rad(hMean - 30)) +
    0.24 * Math.cos(rad(2 * hMean)) +
    0.32 * Math.cos(rad(3 * hMean + 6)) -
    0.2 * Math.cos(rad(4 * hMean - 63));
  const dTheta = 30 * Math.exp(-(((hMean - 275) / 25) ** 2));
  const rc = 2 * Math.sqrt(cpMean ** 7 / (cpMean ** 7 + 25 ** 7));
  const sl = 1 + (0.015 * (lMean - 50) ** 2) / Math.sqrt(20 + (lMean - 50) ** 2);
  const sc = 1 + 0.045 * cpMean;
  const sh = 1 + 0.015 * cpMean * t;
  const rt = -Math.sin(rad(2 * dTheta)) * rc;
  return Math.sqrt((dL / sl) ** 2 + (dC / sc) ** 2 + (dH / sh) ** 2 + rt * (dC / sc) * (dH / sh));
}

export interface ClosestPair {
  readonly vision: Vision;
  readonly a: string;
  readonly b: string;
  readonly distance: number;
}

/** For each kind of vision, the two entries of `palette` that look most alike, and how far apart. */
export function closestPairs(palette: Readonly<Record<string, string>>): ClosestPair[] {
  const names = Object.keys(palette);
  return VISIONS.map((vision) => {
    const labs = names.map((n) => perceivedLab(palette[n] as string, vision));
    let best: ClosestPair = { vision, a: "", b: "", distance: Number.POSITIVE_INFINITY };
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const distance = deltaE2000(labs[i] as Lab, labs[j] as Lab);
        if (distance < best.distance) {
          best = { vision, a: names[i] as string, b: names[j] as string, distance };
        }
      }
    }
    return best;
  });
}

/** CIELAB chroma: how far from grey. */
export function chroma(hex: string): number {
  const [, a, b] = perceivedLab(hex, "normal");
  return Math.hypot(a, b);
}
