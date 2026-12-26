import * as THREE from 'three';
import { GeoBuilder, Lod, Ring, Skin, V3 } from '../core/GeoBuilder';
import { Nation } from '../../game/types';
import { FOOT_KIT, FootKind, FootUniform, footUniform } from './uniforms';

export type { FootKind } from './uniforms';

/*
 * Napoleonic foot soldiers, built joint by joint so the animation can bend them. Every
 * part is authored about its own joint: a body from the hips up, a head on its neck, arm
 * and leg segments hanging from shoulder, elbow, hip and knee, and weapons lying along +Z
 * from the hand. Figures face +Z with their feet on y = 0; a man is about half a unit
 * tall, so his left is +X and his right -X. Colours come from ./uniforms.
 */

export const SKIN = '#d9a988';
export const BLACK = '#26241f';
export const LEATHER = '#4a3422';
export const WALNUT = '#6d4526';
export const IRON = '#6a6c72';
export const STEEL = '#aeb4bc';
export const BRASS = '#d2a947';
export const WHITE = '#efece4';
export const GOLD = '#dfb84a';

/** Joint positions of a standing man. */
export const MAN = {
  hip: 0.209,
  legX: 0.0245,
  thigh: 0.097,
  shin: 0.112,
  shoulder: new THREE.Vector3(0.0585, 0.3405, 0),
  upper: 0.076,
  fore: 0.084,
  neck: new THREE.Vector3(0, 0.369, 0.001),
} as const;

/** Distances along a musket (from the hand at the wrist of the stock). */
export const MUSKET = { butt: -0.105, muzzle: 0.325, pan: 0.03, tip: 0.43 } as const;

// ---------------------------------------------------------------------------
// The human figure

/** Cross-sections of a coated torso; `dy` lifts it onto a horse. */
export const torsoRings = (coat: string, trousers: string, dy = 0): Ring[] => [
  { c: [0, 0.2 + dy, -0.003], a: 0.034, b: 0.024, color: trousers },
  { c: [0, 0.21 + dy, -0.002], a: 0.047, b: 0.0325 },
  { c: [0, 0.225 + dy, -0.0015], a: 0.0495, b: 0.0355, n: 2.2 },
  { c: [0, 0.2385 + dy, 0], a: 0.0475, b: 0.0365, n: 2.2, color: coat, fine: true },
  { c: [0, 0.255 + dy, 0], a: 0.0455, b: 0.036, n: 2.2 },
  { c: [0, 0.279 + dy, 0.002], a: 0.0495, b: 0.0385, n: 2.3 },
  { c: [0, 0.305 + dy, 0.0035], a: 0.0545, b: 0.0415, n: 2.35 },
  { c: [0, 0.328 + dy, 0.003], a: 0.0565, b: 0.0405, n: 2.4 },
  { c: [0, 0.345 + dy, 0.001], a: 0.052, b: 0.035, n: 2.3 },
  { c: [0, 0.356 + dy, 0], a: 0.038, b: 0.028, n: 2.1, fine: true },
  { c: [0, 0.364 + dy, 0], a: 0.024, b: 0.0225 },
  { c: [0, 0.369 + dy, 0], a: 0.0205, b: 0.0205, fine: true },
];
export const TORSO_SEG = 14;

export const drawTorso = (b: GeoBuilder, rings: Ring[]): Skin => {
  b.surf('wool').loft(rings, TORSO_SEG, '#ffffff', { caps: 'start' });
  return b.skin(rings, TORSO_SEG);
};

/** A stand-up collar, open at the throat to show the black stock. */
const collar = (b: GeoBuilder, color: string, dy = 0, piping?: string) => {
  b.surf('wool').sheet((u, v) => {
    const t = (0.06 + u * 0.88) * Math.PI * 2, r = 0.0238 - v * 0.0012;
    return [Math.sin(t) * r, 0.3585 + dy + v * 0.0225, Math.cos(t) * r * 0.98 + 0.0005];
  }, 14, 1, color, '#3a332c');
  if (piping) collarPiping(b, piping, dy);
};

/** An edging round the top of the collar. */
export const collarPiping = (b: GeoBuilder, color: string, dy = 0) => {
  if (b.lod > 1) return;
  b.surf('wool').sheet((u, v) => {
    const t = (0.055 + u * 0.89) * Math.PI * 2, r = 0.0233;
    return [Math.sin(t) * r, 0.3776 + dy + v * 0.0042, Math.cos(t) * r * 0.98 + 0.0005];
  }, 14, 1, color);
};

const buttons = (b: GeoBuilder, skin: Skin, u: number, y0: number, y1: number, n: number, color = BRASS) => {
  if (b.lod > 0) return;
  b.surf('brass');
  for (let i = 0; i < n; i++) {
    const s = skin(u, y0 + ((y1 - y0) * i) / Math.max(1, n - 1));
    b.ball(0.0026, color, { p: [s.p.x + s.n.x * 0.0028, s.p.y, s.p.z + s.n.z * 0.0028] }, 0);
  }
};

/** Short coat tails cut away at the hips, with their coloured turnbacks. */
const coatTails = (b: GeoBuilder, coat: string, turnbacks: string, len = 0.082, dy = 0) => {
  b.surf('wool');
  for (const s of [-1, 1]) {
    const at = (u: number, v: number, out: number): V3 => {
      // u from the side seam round to the centre of the back; v down the tail.
      const t = (0.27 + u * (0.225 - v * 0.004) + v * 0.055 * (1 - u)) * Math.PI * 2;
      return [s * Math.sin(t) * (0.0505 + v * 0.004 + out), 0.247 + dy - v * len, Math.cos(t) * (0.0385 + v * 0.011 + out)];
    };
    b.sheet((u, v) => at(u, v, 0.001), 5, 4, coat);
    b.sheet((u, v) => at(1 - u * (0.16 + v * 0.26), 0.08 + v * 0.9, 0.0025), 2, 3, turnbacks);
  }
};

/** The skirts of a long coat, falling in folds to the knee and parting in front. */
const coatSkirts = (b: GeoBuilder, coat: string) => {
  b.surf('wool').sheet((u, v) => {
    const t = (0.97 - u * 0.94) * Math.PI * 2, out = v * (0.0165 + Math.sin(u * 46) * 0.0022);
    return [Math.sin(t) * (0.0505 + out), 0.25 - v * 0.113, Math.cos(t) * (0.039 + out * 1.25)];
  }, b.lod === 0 ? 24 : 14, 4, coat, '#5a564e');
};

/** The closed front of a double-breasted coat: its overlapping edge and two rows of buttons spreading to the chest. */
export const closedCoat = (b: GeoBuilder, skin: Skin, coat: string, button: string, dy = 0) => {
  if (b.lod < 2) b.surf('wool').strap(skin, [[0.058, 0.246 + dy], [0.082, 0.3 + dy], [0.094, 0.348 + dy]], 0.004, 0.0026, coat, 7);
  if (b.lod > 0) return;
  b.surf('brass');
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
    const c = skin(side * (0.04 + i * 0.0045), 0.254 + i * 0.0145 + dy);
    b.ball(0.003, button, { p: [c.p.x + c.n.x * 0.003, c.p.y, c.p.z + c.n.z * 0.003] }, 0);
  }
};

/** Cloth straps from the collar out over the points of the shoulders. */
export const shoulderStraps = (b: GeoBuilder, color: string, dy = 0) => {
  const line: [number, number][] = [[0.023, 0.3656], [0.036, 0.3588], [0.05, 0.3562], [0.064, 0.3562], [0.0745, 0.3512]];
  for (const s of [-1, 1]) b.surf('wool').sheet((u, v) => {
    const k = Math.min(3.999, v * 4), i = Math.floor(k), f = k - i;
    return [s * (line[i][0] + (line[i + 1][0] - line[i][0]) * f), line[i][1] + (line[i + 1][1] - line[i][1]) * f + dy, (u - 0.5) * (0.0135 + v * 0.004) * s];
  }, 1, 4, color);
};

/** The greatcoat rolled lengthwise, worn over the left shoulder and tied at the right hip. */
const coatRoll = (b: GeoBuilder, skin: Skin, color: string) => {
  const path: [number, number][] = [[-0.15, 0.222], [-0.055, 0.267], [0.045, 0.312], [0.145, 0.346], [0.25, 0.356], [0.35, 0.346], [0.455, 0.312], [0.55, 0.267], [0.64, 0.222]];
  const n = b.lod === 0 ? 18 : b.lod === 1 ? 10 : 7;
  const at = (t: number, out: number): V3 => {
    const k = Math.min(path.length - 1.0001, t * (path.length - 1)), i = Math.floor(k), f = k - i;
    const c = skin(path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f);
    return [c.p.x + c.n.x * out, c.p.y + c.n.y * out, c.p.z + c.n.z * out];
  };
  const ring = (t: number, r: number): Ring => ({ c: at(t, 0.0088), a: r, b: r });
  b.surf('wool').loft([ring(0, 0.008), ...Array.from({ length: n - 1 }, (_, i) => ring((i + 1) / n, 0.0122)), ring(1, 0.008)], 8, color, { ref: [0.82, -0.57, 0], caps: true });
  if (b.lod > 0) return;
  // Straps that keep it rolled.
  b.surf('leather');
  for (const t of [0.13, 0.3, 0.72, 0.88]) {
    const a = at(t - 0.006, 0.0088), c = at(t + 0.006, 0.0088);
    b.loft([{ c: a, a: 0.0129, b: 0.0129 }, { c, a: 0.0129, b: 0.0129 }], 8, BLACK, { ref: [0.82, -0.57, 0], caps: true });
  }
};

const lapels = (b: GeoBuilder, skin: Skin, color: string, piping: string) => {
  // A plastron wide at the chest, narrowing to the waist.
  const shape = (u: number, v: number): [number, number] => [0.5 + (u - 0.5) * (0.62 + 0.38 * v), v];
  b.surf('wool').patch(skin, -0.115, 0.115, 0.25, 0.348, 0.0022, 8, 7, color, shape);
  if (b.lod === 0) {
    b.strap(skin, [[0, 0.25], [0, 0.348]], 0.0022, 0.0034, piping, 6);
    for (const s of [-1, 1]) {
      b.strap(skin, [[s * 0.072, 0.25], [s * 0.117, 0.347]], 0.0026, 0.003, piping, 6);
      buttons(b, skin, s * 0.066, 0.262, 0.336, 6);
    }
  }
};

/** Square-ended loops of regimental lace either side of the buttons. */
const chestLace = (b: GeoBuilder, skin: Skin, color: string, y0 = 0.252, y1 = 0.344, half = 0.075) => {
  const n = b.lod === 0 ? 8 : b.lod === 1 ? 5 : 0;
  b.surf('linen');
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * i) / (n - 1);
    b.strap(skin, [[-half, y], [half, y]], b.lod === 0 ? 0.0042 : 0.0065, 0.0016, color, 6);
  }
  buttons(b, skin, 0, y0, y1, 8);
};

/** A belt from the front of one hip over the opposite shoulder and down the back. */
export const crossbelt = (b: GeoBuilder, skin: Skin, side: 1 | -1, color: string, width = 0.0125, dy = 0, lift = 0.0032) => {
  // side +1: worn over the left shoulder, hanging at the right hip.
  const s = side;
  b.surf('leather').strap(skin, [
    [-s * 0.13, 0.226 + dy], [-s * 0.045, 0.27 + dy], [s * 0.055, 0.315 + dy], [s * 0.155, 0.35 + dy], [s * 0.25, 0.3575 + dy],
    [s * 0.345, 0.35 + dy], [s * 0.45, 0.315 + dy], [s * 0.545, 0.27 + dy], [s * 0.62, 0.226 + dy],
  ], width, lift, color, 22);
};

const beltPlate = (b: GeoBuilder, skin: Skin, y: number) => {
  const s = skin(0, y);
  b.surf('brass').box(0.013, 0.016, 0.003, BRASS, { p: [0, y, s.p.z + 0.0055], r: [-0.05, 0, 0] });
};

/** Hairy or painted knapsack with straps, a rolled greatcoat or blanket, and a mess tin. */
const knapsack = (b: GeoBuilder, skin: Skin, pack: NonNullable<FootUniform['pack']>, n: Nation) => {
  const z = -0.0605;
  const rounded = (w: number, h: number, d: number, c: V3, color: string) =>
    b.loft([
      { c: [c[0], c[1] - h / 2, c[2]], a: w * 0.44, b: d * 0.4, n: 5 },
      { c: [c[0], c[1] - h * 0.42, c[2]], a: w / 2, b: d / 2, n: 5, fine: true },
      { c: [c[0], c[1] + h * 0.42, c[2]], a: w / 2, b: d / 2, n: 5, fine: true },
      { c: [c[0], c[1] + h / 2, c[2]], a: w * 0.44, b: d * 0.4, n: 5 },
    ], 12, color, { caps: true });
  b.surf(FOOT_KIT[n].pack.surf);
  rounded(0.094, 0.082, 0.04, [0, 0.3, z], pack.body);
  if (pack.roll) b.surf('wool', 'x').loft([
    { c: [-0.054, 0.3525, z + 0.002], a: 0.012, b: 0.012 }, { c: [-0.05, 0.3525, z + 0.002], a: 0.0165, b: 0.0165 },
    { c: [0.05, 0.3525, z + 0.002], a: 0.0165, b: 0.0165 }, { c: [0.054, 0.3525, z + 0.002], a: 0.012, b: 0.012 },
  ], 10, pack.roll, { ref: [0, 0, 1], caps: true });
  if (b.lod > 1) return;
  b.surf('leather');
  const strap = FOOT_KIT[n].pack.strap;
  for (const x of [-0.028, 0.028]) {
    b.box(0.0055, 0.086, 0.0435, strap, { p: [x, 0.3, z] });
    if (pack.roll) b.add(new THREE.TorusGeometry(0.0172, 0.0016, 4, 10), strap, { p: [x, 0.3525, z + 0.002], r: [0, Math.PI / 2, 0] });
    // Straps over the shoulders and back under the arms.
    const u = x > 0 ? 1 : -1;
    b.strap(skin, [[u * 0.4, 0.335], [u * 0.3, 0.352], [u * 0.2, 0.349], [u * 0.17, 0.33], [u * 0.2, 0.3], [u * 0.31, 0.283], [u * 0.4, 0.28]], 0.0075, 0.0028, strap, 12);
  }
  if (n === 'british') {
    // The D-shaped mess tin in its black cover, and the regiment's number on the pack.
    b.surf('iron').box(0.046, 0.03, 0.017, '#7d8086', { p: [0, 0.3, z - 0.0285] });
    b.surf('linen').ball(0.0075, WHITE, { p: [0, 0.327, z - 0.021], s: [1, 1, 0.12] }, 1);
  } else if (n === 'prussian') {
    // The iron cooking pot, buckled to the pack.
    b.surf('iron').cyl(0.0205, 0.0185, 0.018, b.seg(12), '#6c6f75', { p: [0, 0.302, z - 0.0285], r: [Math.PI / 2, 0, 0] });
  } else if (n === 'russian') {
    // The tin flask strapped on behind, and the strap joining the braces across the chest.
    b.surf('steel').loft([
      { c: [0, 0.278, z - 0.0275], a: 0.014, b: 0.008, n: 2.6 }, { c: [0, 0.31, z - 0.0275], a: 0.0155, b: 0.009, n: 2.6 }, { c: [0, 0.317, z - 0.0275], a: 0.0085, b: 0.006 }, { c: [0, 0.326, z - 0.0275], a: 0.0085, b: 0.006 },
    ], 10, '#b9bdc2', { caps: true });
    b.surf('leather').strap(skin, [[-0.165, 0.321], [-0.08, 0.3185], [0, 0.318], [0.08, 0.3185], [0.165, 0.321]], 0.0072, 0.0056, strap, 10);
  }
};

const accoutrements = (b: GeoBuilder, kind: FootKind, u: FootUniform, n: Nation) => {
  // Cartridge box behind the right hip.
  b.surf('leather').box(0.036, 0.03, 0.021, BLACK, { p: [-0.036, 0.209, -0.044], r: [0.05, 0.55, 0] });
  if (b.lod < 2) {
    b.box(0.038, 0.019, 0.0225, BLACK, { p: [-0.0364, 0.218, -0.0446], r: [0.05, 0.55, 0] });
    b.surf('brass').ball(0.0055, BRASS, { p: [-0.0433, 0.214, -0.0548], s: [1, 1, 0.3], r: [0, 0.55, 0] }, 0);
    // Bayonet (and the French infantryman's sabre-briquet) at the left hip.
    b.surf('leather').limb([0.05, 0.222, -0.014], [0.058, 0.115, -0.05], 0.0075, 0.005, BLACK);
    b.surf('brass').box(0.0085, 0.009, 0.0065, BRASS, { p: [0.0585, 0.113, -0.051] });
  }
  if (b.lod > 1) return;
  if (u.swordKnot) {
    // A short sabre with a brass hilt, a white knot looped round it and a coloured tassel.
    b.surf('leather').limb([0.056, 0.222, -0.001], [0.07, 0.108, -0.026], 0.0085, 0.005, BLACK);
    b.surf('brass').limb([0.0545, 0.24, 0.003], [0.056, 0.222, -0.001], 0.0062, 0.0062, BRASS).limb([0.0555, 0.2245, -0.011], [0.0565, 0.2215, 0.009], 0.0042, 0.0042, BRASS);
    if (b.lod === 0) {
      b.limb([0.0555, 0.223, 0.009], [0.0545, 0.24, 0.0105], 0.0026, 0.0026, BRASS).box(0.0075, 0.01, 0.0065, BRASS, { p: [0.0702, 0.107, -0.0263] });
      b.surf('linen').limb([0.0575, 0.234, 0.0085], [0.0605, 0.207, 0.0095], 0.0032, 0.0022, WHITE);
    }
    b.surf('fur').ball(1, u.swordKnot, { p: [0.0615, 0.2005, 0.0098], s: [0.0044, 0.0078, 0.0044] }, 1);
  }
  if (n === 'british') {
    // White haversack and the blue wooden canteen.
    b.surf('linen').loft([
      { c: [0.05, 0.176, -0.03], a: 0.011, b: 0.018, n: 3 }, { c: [0.052, 0.19, -0.03], a: 0.013, b: 0.023, n: 3 },
      { c: [0.051, 0.212, -0.028], a: 0.009, b: 0.021, n: 3 }, { c: [0.049, 0.222, -0.027], a: 0.004, b: 0.018, n: 3 },
    ], 10, '#ddd5bf', { caps: true });
    b.surf('paint').cyl(0.0175, 0.0175, 0.013, b.seg(14), '#5f83a8', { p: [0.066, 0.205, -0.036], r: [0, 0.1, Math.PI / 2 + 0.12] });
    if (b.lod === 0) b.surf('iron').add(new THREE.TorusGeometry(0.0175, 0.0014, 4, 14), IRON, { p: [0.066, 0.205, -0.036], r: [0, Math.PI / 2 + 0.1, 0.12] });
  } else if (kind === 'line' || kind === 'grenadier' || kind === 'youngGuard' || kind === 'landwehr') {
    b.surf('linen').loft([
      { c: [0.049, 0.18, -0.032], a: 0.01, b: 0.016, n: 3 }, { c: [0.051, 0.196, -0.032], a: 0.012, b: 0.02, n: 3 }, { c: [0.048, 0.219, -0.028], a: 0.004, b: 0.017, n: 3 },
    ], 9, '#cbbd9c', { caps: true });
  }
  void u;
};

/** Guards' lace: two short bars at each side of the collar's opening. */
const collarBars = (b: GeoBuilder, color: string) => {
  if (b.lod > 1) return;
  b.surf('linen');
  for (const s of [-1, 1]) for (const y of [0.3648, 0.3722]) b.sheet((u, v) => {
    const t = s * (0.078 + (s > 0 ? u : 1 - u) * 0.1) * Math.PI * 2, r = 0.0246;
    return [Math.sin(t) * r, y + v * 0.0042, Math.cos(t) * r * 0.98 + 0.0005];
  }, 4, 1, color);
};

/** A silk sash, knotted at the left hip: British crimson, or silver shot with the national colours. */
const waistSash = (b: GeoBuilder, skin: Skin, { color, stripe }: { color: string; stripe: string | null }) => {
  b.surf('wool').strap(skin, [[0, 0.24], [0.25, 0.24], [0.5, 0.24], [0.75, 0.24], [1, 0.24]], 0.019, 0.0034, color, 20);
  b.limb([0.046, 0.236, 0.022], [0.052, 0.172, 0.026], 0.01, 0.006, color);
  b.limb([0.043, 0.236, 0.026], [0.043, 0.182, 0.032], 0.008, 0.005, color);
  if (stripe && b.lod < 2) for (const y of [0.2358, 0.2442]) b.strap(skin, [[0, y], [0.25, y], [0.5, y], [0.75, y], [1, y]], 0.0034, 0.0044, stripe, 20);
};

const scabbard = (b: GeoBuilder) => {
  b.surf('steel').limb([0.052, 0.228, -0.004], [0.064, 0.05, -0.055], 0.0085, 0.0055, STEEL);
  if (b.lod < 2) b.surf('brass').limb([0.0515, 0.232, -0.003], [0.053, 0.214, -0.008], 0.0095, 0.0068, BRASS);
};

/** The standard bearer's broad cloth belt over the left shoulder, laced along both edges. */
const colourBelt = (b: GeoBuilder, skin: Skin, { cloth, lace }: { cloth: string; lace: string }) => {
  const path = (d: number): [number, number][] => ([
    [-0.13, 0.226], [-0.045, 0.27], [0.055, 0.315], [0.155, 0.35], [0.25, 0.3575], [0.345, 0.35], [0.45, 0.315], [0.545, 0.27], [0.62, 0.226],
  ] as [number, number][]).map(([u, v]) => [u, Math.min(0.3635, Math.max(0.227, v + d))]);
  b.surf('wool').strap(skin, path(0), 0.0225, 0.0046, cloth, 22);
  if (b.lod < 2) for (const d of [-0.0108, 0.0108]) b.surf('linen').strap(skin, path(d), 0.0046, 0.0056, lace, 22);
};

const isOfficer = (kind: FootKind) => kind === 'officer' || kind === 'lightOfficer' || kind === 'grenadierOfficer' || kind === 'marineOfficer' || kind === 'landwehrOfficer';

/** Trims a regiment's coat: collar, facings, lace, tails and belts. */
export const buildFootBody = (kind: FootKind, n: Nation, lod: Lod = 0) => {
  const u = footUniform(n, kind), kit = FOOT_KIT[n];
  const b = new GeoBuilder(lod);
  const skin = drawTorso(b, torsoRings(u.coat, u.trousers));
  if (u.longCoat) coatSkirts(b, u.coat);
  else coatTails(b, u.coat, u.turnbacks);
  collar(b, u.collar ?? u.facing, 0, u.piping);
  if (u.litzen) collarBars(b, u.litzen);
  if (u.lapels) lapels(b, skin, u.lapels, u.lapels === u.coat ? WHITE : u.facing);
  if (u.lace) {
    if (kind === 'light' || kind === 'lightOfficer') {
      // Rifles: three rows of white-metal buttons on a plain green jacket.
      b.surf('steel');
      if (lod === 0) for (const x of [-0.055, 0, 0.055]) for (let i = 0; i < 7; i++) {
        const s = skin(x * (0.7 + i * 0.07), 0.256 + i * 0.0135);
        b.ball(0.0026, STEEL, { p: [s.p.x + s.n.x * 0.002, s.p.y, s.p.z + s.n.z * 0.002] }, 0);
      }
    } else if (kind === 'drummer') chestLace(b, skin, u.lace, 0.25, 0.346, 0.11);
    else chestLace(b, skin, u.lace);
  } else if (u.buttons) closedCoat(b, skin, u.coat, u.buttons);
  if (u.straps) shoulderStraps(b, u.straps);
  switch (kind) {
    case 'line':
    case 'grenadier':
    case 'youngGuard':
    case 'marine':
      crossbelt(b, skin, 1, u.belts);
      crossbelt(b, skin, -1, u.belts, 0.0115, 0, 0.0042);
      if (lod < 2) beltPlate(b, skin, 0.291);
      accoutrements(b, kind, u, n);
      if (u.pack) knapsack(b, skin, u.pack, n);
      if (u.greatcoat) coatRoll(b, skin, u.greatcoat);
      break;
    case 'landwehr':
      crossbelt(b, skin, 1, u.belts);
      accoutrements(b, kind, u, n);
      if (u.greatcoat) coatRoll(b, skin, u.greatcoat);
      break;
    case 'light':
    case 'volunteerJaeger':
      crossbelt(b, skin, 1, u.belts, 0.011);
      if (lod < 2) b.surf('leather').strap(skin, [[0, 0.233], [0.25, 0.233], [0.5, 0.233], [0.75, 0.233], [1, 0.233]], 0.012, 0.003, u.belts, 18);
      accoutrements(b, kind, u, n);
      if (kit.rifles && lod < 2) {
        // The rifleman's powder horn on its green cord.
        b.surf('leather').loft([
          { c: [-0.056, 0.258, 0.012], a: 0.0045, b: 0.0045 }, { c: [-0.06, 0.245, 0.008], a: 0.0085, b: 0.0085 }, { c: [-0.06, 0.228, -0.006], a: 0.009, b: 0.009 }, { c: [-0.056, 0.216, -0.018], a: 0.003, b: 0.003 },
        ], 7, '#b9a27a', { caps: true });
        b.strap(skin, [[-0.17, 0.25], [-0.02, 0.29], [0.12, 0.34], [0.25, 0.3575]], 0.0035, 0.0045, '#3f6a48', 8);
      }
      if (u.greatcoat) coatRoll(b, skin, u.greatcoat);
      if (kind === 'volunteerJaeger') {
        // A sportsman's game bag of brown leather at the left hip.
        b.surf('leather').loft([
          { c: [0.052, 0.166, -0.022], a: 0.011, b: 0.022, n: 3 }, { c: [0.0545, 0.184, -0.022], a: 0.0135, b: 0.0265, n: 3 }, { c: [0.052, 0.21, -0.021], a: 0.0095, b: 0.0235, n: 3 }, { c: [0.0495, 0.22, -0.02], a: 0.004, b: 0.02, n: 3 },
        ], 10, '#7d5230', { caps: true });
        if (lod < 2) b.sheet((q, v) => [0.0585 + Math.sin(v * Math.PI) * 0.0085 - v * 0.001, 0.2185 - v * 0.03, -0.044 + q * 0.046], 2, 3, '#8f6138', '#5e3d22').surf('brass').ball(0.0028, BRASS, { p: [0.0672, 0.1925, -0.021] }, 0);
      }
      break;
    case 'gunner':
    case 'rocketeer':
      crossbelt(b, skin, 1, u.belts);
      accoutrements(b, kind, { ...u, belts: WHITE }, 'french');
      break;
    case 'officer':
    case 'lightOfficer':
    case 'grenadierOfficer':
    case 'marineOfficer':
    case 'landwehrOfficer':
      if (kit.sash) waistSash(b, skin, kit.sash);
      else {
        b.surf('brass').patch(skin, -0.062, 0.062, 0.334, 0.352, 0.005, 5, 2, GOLD, (x, y) => [x, y * (1 - Math.pow(Math.abs(x - 0.5) * 2, 2) * 0.1) + (1 - y) * Math.pow(Math.abs(x - 0.5) * 2, 2) * 0.7]); // gorget
        crossbelt(b, skin, -1, WHITE, 0.01);
      }
      scabbard(b);
      break;
    case 'drummer': {
      crossbelt(b, skin, -1, u.belts);
      // A side drum slung at the left thigh: brass or painted shell, hoops and cords.
      const at = b.mark();
      b.surf(kit.drum.surf).lathe([[0.041, -0.027], [0.041, 0.027]], 18, kit.drum.color, { caps: false });
      b.surf('paint').lathe([[0.043, 0.022], [0.0435, 0.024], [0.0435, 0.031], [0.0425, 0.032]], 18, u.facing, { caps: false });
      b.lathe([[0.0425, -0.032], [0.0435, -0.031], [0.0435, -0.024], [0.043, -0.022]], 18, u.facing, { caps: false });
      b.surf('canvas').cyl(0.0418, 0.0418, 0.001, b.seg(18), '#ede3c8', { p: [0, 0.029, 0] });
      b.cyl(0.0418, 0.0418, 0.001, b.seg(18), '#c9bd9c', { p: [0, -0.029, 0] });
      if (lod < 2) for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, c = ((i + 0.5) / 10) * Math.PI * 2, d = ((i + 1) / 10) * Math.PI * 2;
        const pt = (t: number, y: number): V3 => [Math.sin(t) * 0.0422, y, Math.cos(t) * 0.0422];
        b.surf('linen').limb(pt(a, 0.024), pt(c, -0.024), 0.0018, 0.0018, WHITE).limb(pt(c, -0.024), pt(d, 0.024), 0.0018, 0.0018, WHITE);
      }
      b.place(at, { p: [0.03, 0.218, 0.077], r: [0.34, 0, -0.16] });
      break;
    }
    case 'bearer':
    case 'grenadierBearer':
    case 'marineBearer':
    case 'landwehrBearer':
      if (u.sash && kit.sash) waistSash(b, skin, kit.sash);
      else crossbelt(b, skin, -1, u.belts, 0.01);
      if (u.colourBelt) colourBelt(b, skin, u.colourBelt);
      // The leather bucket that takes the butt of the staff, hung before the right thigh and shod with brass.
      b.surf('leather').rod([-0.0149, 0.155, 0.0442], [-0.0143, 0.19, 0.0488], 0.0094, LEATHER, b.seg(10), 0.0108);
      if (lod < 2) {
        for (const x of [-0.011, 0.011]) b.limb([-0.0143 + x * 0.8, 0.186, 0.0482], [-0.0143 + x * 1.3, 0.239, 0.0475], 0.0052, 0.0024, LEATHER);
        b.surf('brass').rod([-0.0143, 0.187, 0.0484], [-0.0142, 0.1915, 0.049], 0.0118, BRASS, b.seg(10)).rod([-0.0149, 0.1535, 0.044], [-0.0148, 0.159, 0.0447], 0.0102, BRASS, b.seg(10));
      }
      scabbard(b);
      break;
  }
  b.stain('#7a6746', (_x, y) => Math.max(0, 0.19 - y) * 1.6);
  b.shade((x, y, z, _nx, ny) => {
    // Soft occlusion: under the arms, between belt and coat skirts, below the collar.
    const armpit = Math.max(0, 1 - Math.hypot((Math.abs(x) - 0.058) / 0.02, (y - 0.3) / 0.045)) * 0.3;
    const low = Math.max(0, 0.215 - y) * 3;
    return (1 - armpit) * (1 - Math.min(0.4, low)) * (0.88 + 0.12 * ny) * (z < -0.03 && y > 0.25 && Math.abs(x) < 0.04 ? 0.92 : 1);
  });
  return b.build();
};

/** A head on its neck, dressed with hair, whiskers and the regiment's headgear. Origin at the base of the neck. */
export const headRings = (): Ring[] => [
  { c: [0, -0.008, -0.001], a: 0.0165, b: 0.0165, color: '#1f1c1a', surf: 'wool' },
  { c: [0, 0.007, 0.0], a: 0.0165, b: 0.017, color: SKIN, surf: 'skin' },
  { c: [0, 0.0115, 0.004], a: 0.0175, b: 0.0205, fine: true },
  { c: [0, 0.018, 0.0055], a: 0.0215, b: 0.026 },
  { c: [0, 0.027, 0.0035], a: 0.0258, b: 0.0302, fine: true },
  { c: [0, 0.038, 0.001], a: 0.0282, b: 0.0332 },
  { c: [0, 0.05, 0], a: 0.0292, b: 0.0342 },
  { c: [0, 0.062, -0.001], a: 0.0275, b: 0.0325 },
  { c: [0, 0.0725, -0.002], a: 0.0205, b: 0.0245 },
  { c: [0, 0.079, -0.002], a: 0.008, b: 0.01, fine: true },
];

/** A plain face with hair behind it: the men are seen from afar, so features would only be noise. */
export const drawHead = (b: GeoBuilder) => {
  const rings = headRings();
  b.loft(rings, 14, SKIN, { caps: 'end' });
  const skin = b.skin(rings, 14);
  // Hair at the back and sides, coming down in front of the ears.
  b.surf('hair').patch(skin, 0.2, 0.8, 0.021, 0.068, 0.0026, 14, 4, '#ffffff', (u, v) => [u, Math.max(v, 0.42 * Math.pow(1 - Math.sin(u * Math.PI), 1.5) * (1 - v))]);
  return skin;
};

/** Where a hat sits on the head. */
const BROW = 0.0535;

const hatPeak = (b: GeoBuilder, r = 0.036, reach = 0.02, y = BROW) => {
  b.surf('leather').sheet((u, v) => {
    const t = (u - 0.5) * Math.PI * 0.86;
    const out = r + v * reach * Math.cos(t * 0.92);
    return [Math.sin(t) * (r * 0.96 + v * reach * 0.32), y + 0.002 - v * 0.0085 * Math.cos(t), Math.cos(t) * out];
  }, 10, 2, BLACK, '#2f3a34');
};

export const plume = (b: GeoBuilder, at: V3, h: number, color: string, base: string, lean = 0, fat = 1) => {
  b.surf('fur').loft([
    { c: at, a: 0.0032, b: 0.0032, color: base },
    { c: [at[0], at[1] + h * 0.25, at[2]], a: 0.0062 * fat, b: 0.0062 * fat, color: base },
    { c: [at[0] + lean * 0.3, at[1] + h * 0.42, at[2]], a: 0.0074 * fat, b: 0.0074 * fat, color },
    { c: [at[0] + lean * 0.7, at[1] + h * 0.78, at[2]], a: 0.0068 * fat, b: 0.0068 * fat },
    { c: [at[0] + lean, at[1] + h, at[2]], a: 0.002, b: 0.002 },
  ], 7, color, { caps: true });
};

/** Chinscales hanging from the temples to the point of the chin. */
const chinscales = (b: GeoBuilder, skin: Skin) => {
  if (b.lod > 1) return;
  b.surf('brass').strap(skin, [[-0.24, 0.053], [-0.2, 0.034], [-0.12, 0.0165], [0, 0.0125], [0.12, 0.0165], [0.2, 0.034], [0.24, 0.053]], 0.0045, 0.002, BRASS, 12);
};

/** French shako: leather crown wider at the top, lozenge plate, tricolour cockade, cords. */
export const frenchShako = (b: GeoBuilder, plumeColor: string, tall: boolean, o: { cords?: string; body?: string } = {}) => {
  const y = BROW, body = o.body ?? BLACK;
  b.surf('wool').lathe([
    [0.0345, y - 0.001], [0.0348, y + 0.006, body, 'leather'], [0.0352, y + 0.0062, body, 'wool'], [0.0382, y + 0.04], [0.0418, y + 0.066],
    [0.0422, y + 0.0665, BLACK, 'leather'], [0.0424, y + 0.0755], [0.0405, y + 0.0772], [0.001, y + 0.0745],
  ], 18, body, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b);
  if (b.lod < 2) {
    b.surf('brass').box(0.0215, 0.0215, 0.0028, BRASS, { p: [0, y + 0.027, 0.0372], r: [-0.12, 0, Math.PI / 4] });
    b.surf('paint').ball(0.0066, '#24408f', { p: [0, y + 0.056, 0.0392], s: [1, 1, 0.35], r: [-0.12, 0, 0] }, 1);
    b.ball(0.0044, WHITE, { p: [0, y + 0.056, 0.0404], s: [1, 1, 0.35], r: [-0.12, 0, 0] }, 1);
    b.ball(0.0023, '#c0272d', { p: [0, y + 0.056, 0.0417], s: [1, 1, 0.35], r: [-0.12, 0, 0] }, 1);
  }
  if (o.cords && b.lod === 0) {
    // White cords looped across the front, with raquettes at the right side.
    b.surf('linen');
    for (let i = 0; i < 10; i++) {
      const pt = (k: number): V3 => { const t = (k / 10 - 0.5) * Math.PI; return [Math.sin(t) * 0.0408, y + 0.054 - 0.021 * Math.cos(t), Math.cos(t) * 0.0402 - 0.0015]; };
      b.rod(pt(i), pt(i + 1), 0.0019, o.cords, 4);
    }
    b.rod([-0.0415, y + 0.054, 0.002], [-0.0435, y + 0.018, 0.004], 0.002, o.cords, 4).ball(0.0046, o.cords, { p: [-0.0438, y + 0.014, 0.004], s: [0.7, 1.2, 1] }, 1);
  }
  const top = y + 0.0755;
  if (tall) plume(b, [0, top - 0.004, 0.035], 0.062, plumeColor, '#c0272d', 0);
  else b.surf('fur').ball(0.0105, plumeColor, { p: [0, top + 0.0065, 0.034] }, 1);
};

/** British 1812 "Belgic" shako: tall false front, brass plate, white cords, plume on the left. */
const belgicShako = (b: GeoBuilder, plumeColor: string, cords = WHITE) => {
  const y = BROW;
  b.surf('wool').lathe([[0.0348, y - 0.001], [0.0352, y + 0.007, BLACK, 'leather'], [0.0354, y + 0.0072, BLACK, 'wool'], [0.0352, y + 0.0625], [0.034, y + 0.0645], [0.001, y + 0.0645]], 18, BLACK, { p: [0, 0, -0.0015], caps: false });
  // The false front stands well above the crown, rounded at the corners.
  b.surf('wool').sheet((u, v) => {
    const t = (u - 0.5) * Math.PI * 0.94, k = Math.abs(u - 0.5) * 2;
    const h = 0.103 - Math.pow(k, 5) * 0.03;
    return [Math.sin(t) * (0.0365 + v * 0.0005), y + 0.001 + v * h, Math.cos(t) * 0.0372 - 0.001];
  }, 12, 3, BLACK, '#33302b');
  hatPeak(b, 0.0366);
  if (b.lod < 2) {
    b.surf('brass').loft([
      { c: [0, y + 0.03, 0.0372], a: 0.006, b: 0.0022, n: 3 }, { c: [0, y + 0.036, 0.0374], a: 0.0118, b: 0.0026, n: 3 },
      { c: [0, y + 0.054, 0.0374], a: 0.0125, b: 0.0026, n: 3 }, { c: [0, y + 0.0645, 0.0372], a: 0.0075, b: 0.0022, n: 3 },
    ], 8, BRASS, { caps: true });
    b.surf('linen');
    const n = b.lod === 0 ? 10 : 5;
    for (let i = 0; i < n; i++) {
      const pt = (k: number): V3 => { const t = (k / n - 0.5) * Math.PI * 0.9; return [Math.sin(t) * 0.0385, y + 0.036 - 0.018 * Math.cos(t), Math.cos(t) * 0.0392 - 0.001]; };
      b.rod(pt(i), pt(i + 1), b.lod === 0 ? 0.0019 : 0.0026, cords, 4);
    }
    b.ball(0.0048, cords, { p: [-0.0402, y + 0.018, 0.004], s: [0.7, 1.4, 1] }, 1);
    b.surf('leather').ball(0.0068, BLACK, { p: [0.0345, y + 0.079, 0.0165], s: [0.6, 1, 0.8] }, 1); // cockade
  }
  plume(b, [0.0358, y + 0.084, 0.0165], 0.05, plumeColor, '#b3261e', 0.002);
};

/** The rifles' stovepipe shako with its green tuft and silver bugle horn. */
const stovepipe = (b: GeoBuilder, plumeColor: string) => {
  const y = BROW;
  b.surf('wool').lathe([[0.0348, y - 0.001], [0.0352, y + 0.007, BLACK, 'leather'], [0.0355, y + 0.0072, BLACK, 'wool'], [0.0362, y + 0.086], [0.035, y + 0.088], [0.001, y + 0.087]], 18, BLACK, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b);
  if (b.lod < 2) {
    b.surf('steel').add(new THREE.TorusGeometry(0.0068, 0.0017, 4, 10, Math.PI * 1.35), STEEL, { p: [0, y + 0.042, 0.0358], r: [0, 0, 0.8] });
    b.surf('linen').rod([-0.0365, y + 0.075, 0.004], [-0.038, y + 0.034, 0.006], 0.0018, '#3f7a4c', 4);
  }
  b.surf('fur').ball(1, plumeColor, { p: [0, y + 0.097, 0.0325], s: [0.0085, 0.0155, 0.0085] }, 1);
};

/** Cords looped across the front of a shako of this radius, hanging in a tassel at the right. */
const shakoCords = (b: GeoBuilder, color: string, r: number, y: number, drop = 0.021, hang = 0.04) => {
  if (b.lod > 1) return;
  const n = b.lod === 0 ? 10 : 5;
  b.surf('linen');
  for (let i = 0; i < n; i++) {
    const pt = (k: number): V3 => { const t = (k / n - 0.5) * Math.PI; return [Math.sin(t) * r, y - drop * Math.cos(t), Math.cos(t) * r - 0.0015]; };
    b.rod(pt(i), pt(i + 1), b.lod === 0 ? 0.002 : 0.0027, color, 4);
  }
  b.rod([-r, y, 0.002], [-r - 0.0025, y - hang, 0.004], 0.0021, color, 4).ball(0.0048, color, { p: [-r - 0.0028, y - hang - 0.004, 0.004], s: [0.7, 1.5, 1] }, 1);
};

/** Prussian shako under its black oilskin cover, showing only the white and black pompon. */
export const oilskinShako = (b: GeoBuilder) => {
  const y = BROW, skin = '#232326';
  b.surf('leather').lathe([
    [0.0348, y - 0.001], [0.0355, y + 0.006], [0.0364, y + 0.026], [0.0398, y + 0.049], [0.0434, y + 0.0585], [0.0438, y + 0.0635], [0.041, y + 0.0665], [0.001, y + 0.0655],
  ], 18, skin, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b);
  if (b.lod === 0) for (const t of [-1.1, 1.1, Math.PI]) b.limb([Math.sin(t) * 0.036, y + 0.008, Math.cos(t) * 0.036 - 0.0015], [Math.sin(t) * 0.0412, y + 0.054, Math.cos(t) * 0.0412 - 0.0015], 0.0022, 0.0022, '#34343a'); // seams
  if (b.lod < 2) {
    // The drawn-in rim, the plate showing through at the front, and the tapes that close the cover behind.
    b.surf('leather').lathe([[0.0431, y + 0.0555], [0.0446, y + 0.0575], [0.0444, y + 0.0605], [0.0436, y + 0.0615]], 18, '#2d2d32', { p: [0, 0, -0.0015], caps: false });
    b.ball(1, '#252528', { p: [0, y + 0.03, 0.0344], s: [0.0165, 0.0175, 0.0032], r: [-0.13, 0, 0] }, 2);
  }
  if (b.lod === 0) {
    b.surf('linen');
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.limb([s * 0.0055, y + 0.011 + i * 0.0115, -0.0375 - i * 0.001], [-s * 0.0055, y + 0.0195 + i * 0.0115, -0.0384 - i * 0.0011], 0.0017, 0.0017, '#6d6a62');
    for (const s of [-1, 1]) b.limb([0, y + 0.0095, -0.0378], [s * 0.0078, y + 0.0005, -0.0385], 0.0021, 0.0017, '#6d6a62');
  }
  b.surf('fur').ball(1, WHITE, { p: [0, y + 0.0695, 0.0355], s: [0.0084, 0.0072, 0.0072] }, 1);
  if (b.lod < 2) b.ball(1, BLACK, { p: [0, y + 0.0785, 0.0355], s: [0.0068, 0.0062, 0.006] }, 1);
};

/** The hussars' tall felt shako with a silver skull over crossed bones. */
export const skullShako = (b: GeoBuilder, plumeColor: string, cords: string) => {
  const y = BROW;
  b.surf('wool').lathe([
    [0.0346, y - 0.001], [0.035, y + 0.006, BLACK, 'leather'], [0.0353, y + 0.0062, BLACK, 'wool'], [0.0368, y + 0.04], [0.0396, y + 0.07],
    [0.04, y + 0.0705, BLACK, 'leather'], [0.0402, y + 0.078], [0.0384, y + 0.08], [0.001, y + 0.077],
  ], 18, BLACK, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b);
  if (b.lod < 2) {
    const z = 0.0362, bone = '#eceef0';
    b.surf('steel').rod([-0.0135, y + 0.0165, z - 0.003], [0.0135, y + 0.0265, z - 0.003], 0.002, bone, 5).rod([0.0135, y + 0.0165, z - 0.003], [-0.0135, y + 0.0265, z - 0.003], 0.002, bone, 5);
    b.ball(1, bone, { p: [0, y + 0.0365, z], s: [0.0092, 0.0088, 0.0042] }, 1).box(0.0095, 0.0068, 0.0052, bone, { p: [0, y + 0.0282, z + 0.0005] });
    if (b.lod === 0) b.surf('plain').ball(1, BLACK, { p: [-0.0035, y + 0.0355, z + 0.0036], s: [0.0022, 0.0024, 0.0012] }, 0).ball(1, BLACK, { p: [0.0035, y + 0.0355, z + 0.0036], s: [0.0022, 0.0024, 0.0012] }, 0);
  }
  shakoCords(b, cords, 0.0408, y + 0.066, 0.016, 0.05);
  plume(b, [0, y + 0.0745, 0.0345], 0.075, plumeColor, BLACK, 0);
};

/** Russian kiwer of 1812: flaring to a wide crown that dips front and back between high sides. */
export const kiwer = (b: GeoBuilder, o: { plume: string; tall: boolean; cords: string }) => {
  const y = BROW;
  const top = (t: number) => y + 0.0595 + 0.0165 * Math.sin(t) ** 2;
  const wide = (v: number) => 0.0349 + 0.0106 * Math.pow(v, 1.5);
  const wall = (v0: number, v1: number, out: number) => (u: number, v: number): V3 => {
    const t = u * Math.PI * 2, k = v0 + (v1 - v0) * v, r = wide(k) + out;
    return [Math.sin(t) * r, y - 0.001 + (top(t) - y + 0.001) * k, Math.cos(t) * r - 0.0015];
  };
  b.surf('wool').sheet(wall(0, 1, 0), 20, 4, BLACK);
  b.surf('leather').sheet(wall(0, 0.1, 0.0007), 20, 1, BLACK).sheet(wall(0.88, 1.02, 0.0007), 20, 1, BLACK);
  // The crown, sunk between the sides.
  b.sheet((u, v) => { const t = u * Math.PI * 2, r = wide(1) * (1 - v); return [Math.sin(t) * r, top(t) - 0.0015 - (top(t) - y - 0.0535) * Math.sin(v * Math.PI / 2), Math.cos(t) * r - 0.0015]; }, 20, 2, '#33302b');
  hatPeak(b);
  if (b.lod < 2) {
    // A brass grenade with its flame, and the black and orange cockade.
    b.surf('brass').ball(1, BRASS, { p: [0, y + 0.0205, 0.0362], s: [0.0072, 0.0072, 0.0034] }, 1).cone(0.0062, 0.015, 6, BRASS, { p: [0, y + 0.0325, 0.0374], s: [1, 1, 0.45], r: [0.12, 0, 0] });
    b.surf('paint').ball(1, '#c27a2c', { p: [0, y + 0.0505, 0.0421], s: [0.0066, 0.0066, 0.0024], r: [-0.15, 0, 0] }, 1).ball(1, BLACK, { p: [0, y + 0.0505, 0.0433], s: [0.004, 0.004, 0.0024], r: [-0.15, 0, 0] }, 1);
  }
  shakoCords(b, o.cords, 0.0442, y + 0.056, 0.02, 0.052);
  if (o.tall) plume(b, [0, y + 0.0565, 0.0415], 0.092, o.plume, o.plume === BLACK ? BLACK : WHITE, 0);
  else b.surf('fur').ball(1, o.plume, { p: [0, y + 0.067, 0.0405], s: [0.0088, 0.0112, 0.0085] }, 1);
};

/** A guardsman's bearskin: shaggy fur over a stamped plate, looped cords and a plume at the left. */
const bearskin = (b: GeoBuilder, o: { plume: string; cords: string; plate: string; patch: string | null }) => {
  const y = BROW, fur = '#211d1b';
  const rings: [number, number][] = [[-0.003, 0.0362], [0.016, 0.0406], [0.044, 0.0442], [0.074, 0.0446], [0.096, 0.039], [0.1085, 0.0246], [0.1135, 0.003]];
  b.surf('fur').loft(rings.map(([h, r]) => ({ c: [0, y + h, -0.0015 + h * 0.03] as V3, a: r, b: r * 1.03 })), 16, fur, { caps: true });
  if (b.lod === 0) {
    // Tufts that break up the outline.
    for (let i = 0; i < 64; i++) {
      const a = i * 2.39996, h = 0.006 + ((i * 0.7549) % 1) * 0.094;
      if (h < 0.056 && Math.cos(a) > 0.7) continue; // clear of the plate
      const k = rings.findIndex(q => q[0] >= h), [h0, r0] = rings[k - 1], [h1, r1] = rings[k], r = r0 + (r1 - r0) * ((h - h0) / (h1 - h0));
      b.cone(0.0052, 0.017, 4, i % 3 ? fur : '#312a27', { p: [Math.sin(a) * r, y + h - 0.004, -0.0015 + h * 0.03 + Math.cos(a) * r * 1.03], s: [1, 1, 0.55], r: [Math.PI + 0.14, a, 0] });
    }
  }
  if (b.lod < 2) {
    // The plate: an arched sheet of metal, with a raised eagle or crown.
    b.surf('brass').sheet((u, v) => {
      const t = (u - 0.5) * 1.5, k = Math.abs(u - 0.5) * 2, h = 0.047 * (1 - Math.pow(k, 2.4) * 0.72);
      const r = 0.0392 + v * 0.0062;
      return [Math.sin(t) * r, y + 0.001 + v * h, Math.cos(t) * r * 1.03 + 0.0018];
    }, 8, 3, o.plate);
    b.ball(1, GOLD, { p: [0, y + 0.0215, 0.0452], s: [0.0058, 0.0092, 0.0024], r: [-0.12, 0, 0] }, 1);
    for (const s of [-1, 1]) b.limb([s * 0.003, y + 0.0235, 0.0455], [s * 0.0135, y + 0.029, 0.0432], 0.0052, 0.0022, GOLD);
    if (o.patch) {
      // The cloth crown patch behind, with its cross of lace.
      b.surf('wool').ball(1, o.patch, { p: [0, y + 0.0885, -0.0402], s: [0.0165, 0.0165, 0.0058], r: [0.46, 0, 0] }, 1);
      b.surf('linen').box(0.027, 0.0036, 0.003, o.cords, { p: [0, y + 0.0905, -0.0456], r: [0.46, 0, 0] }).box(0.0036, 0.027, 0.003, o.cords, { p: [0, y + 0.0905, -0.0456], r: [0.46, 0, 0] });
    }
  }
  shakoCords(b, o.cords, 0.0478, y + 0.081, 0.015, 0.052);
  plume(b, [0.0438, y + 0.054, 0.009], 0.086, o.plume, o.plume, 0.004, 1.15);
};

/** The Prussian shako uncovered: the Guard's star and tall black bush, or a sergeant's cockade and black and white plume. */
const guardShako = (b: GeoBuilder, o: { plume: string; tall: boolean; cords: string }) => {
  const y = BROW;
  b.surf('wool').lathe([
    [0.0346, y - 0.001], [0.0352, y + 0.006, BLACK, 'leather'], [0.0355, y + 0.0062, BLACK, 'wool'], [0.0364, y + 0.026], [0.0396, y + 0.049], [0.0428, y + 0.058],
    [0.043, y + 0.0585, o.cords, 'linen'], [0.0434, y + 0.0655], [0.0428, y + 0.066, BLACK, 'leather'], [0.0405, y + 0.0685], [0.001, y + 0.0665],
  ], 18, BLACK, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b);
  if (b.lod < 2) {
    const z = 0.0368, c = y + 0.0315;
    if (o.tall) {
      b.surf('brass');
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, h = i % 2 ? 0.0105 : 0.0145; b.cone(0.0046, h, 4, BRASS, { p: [Math.sin(a) * h * 0.52, c + Math.cos(a) * h * 0.52, z + Math.cos(a) * 0.0011], r: [0, 0, -a], s: [1, 1, 0.42] }); }
      b.ball(1, WHITE, { p: [0, c, z + 0.0012], s: [0.0052, 0.0052, 0.0026] }, 1).surf('iron').ball(1, BLACK, { p: [0, c, z + 0.0028], s: [0.003, 0.0036, 0.0018] }, 1);
    } else b.surf('paint').ball(1, BLACK, { p: [0, c, z], s: [0.0102, 0.0102, 0.003], r: [-0.12, 0, 0] }, 1).ball(1, WHITE, { p: [0, c, z + 0.0014], s: [0.0068, 0.0068, 0.0028], r: [-0.12, 0, 0] }, 1).ball(1, BLACK, { p: [0, c, z + 0.003], s: [0.0034, 0.0034, 0.0022], r: [-0.12, 0, 0] }, 1);
  }
  if (o.tall) shakoCords(b, o.cords, 0.0418, y + 0.052, 0.012, 0.05);
  b.surf('fur').ball(1, WHITE, { p: [0, y + 0.0695, 0.0355], s: [0.0078, 0.0072, 0.007] }, 1);
  if (o.tall) plume(b, [0, y + 0.068, 0.0355], 0.098, o.plume, o.plume, 0, 1.45);
  else plume(b, [0, y + 0.068, 0.0355], 0.07, WHITE, BLACK, 0);
};

/** The Pavlovsky Grenadiers' mitre: a tall brass front before a red cloth bag, on a white band. */
const mitre = (b: GeoBuilder, pompon: string) => {
  const y = BROW, red = '#b22f26';
  b.surf('wool').lathe([
    [0.0352, y - 0.003, WHITE], [0.0362, y + 0.0125, WHITE], [0.0356, y + 0.013, red], [0.0342, y + 0.034], [0.0282, y + 0.056], [0.0185, y + 0.0755], [0.0062, y + 0.0905], [0.001, y + 0.0915],
  ], 18, red, { p: [0, 0, -0.0015], caps: false });
  if (b.lod < 2) {
    b.surf('linen');
    for (const a of [Math.PI, Math.PI * 0.62, -Math.PI * 0.62]) {
      const at = (r: number, h: number): V3 => [Math.sin(a) * r, y + h, Math.cos(a) * r - 0.0015];
      b.limb(at(0.0358, 0.014), at(0.0348, 0.034), 0.0026, 0.0022, WHITE).limb(at(0.0348, 0.034), at(0.0288, 0.056), 0.0026, 0.0022, WHITE).limb(at(0.0288, 0.056), at(0.0068, 0.0905), 0.0026, 0.0022, WHITE);
    }
    b.surf('brass'); // flaming grenades round the band
    for (const a of [Math.PI, Math.PI * 0.6, -Math.PI * 0.6]) b.ball(1, BRASS, { p: [Math.sin(a) * 0.0366, y + 0.004, Math.cos(a) * 0.0366 - 0.0015], s: [0.0038, 0.0038, 0.0038] }, 0).ball(1, BRASS, { p: [Math.sin(a) * 0.037, y + 0.0092, Math.cos(a) * 0.037 - 0.0015], s: [0.0024, 0.0042, 0.0024] }, 0);
  }
  // The front plate, arched to a blunt point and leaning back a little.
  const face = (u: number, v: number, out: number): V3 => {
    const t = (u - 0.5) * Math.PI * 1.02, k = Math.abs(u - 0.5) * 2, h = 0.108 * Math.pow(1 - Math.pow(k, 1.75), 0.8) + 0.012;
    const g = v * h, r = 0.0374 + out - Math.pow(g / 0.12, 2) * 0.005;
    return [Math.sin(t) * r, y - 0.002 + g, Math.cos(t) * r + 0.0002 - Math.pow(g / 0.12, 2) * 0.008];
  };
  b.surf('brass').sheet((u, v) => face(u, v, 0), 18, 6, BRASS, '#6d5a34');
  if (b.lod < 2) {
    // Stamped rim and the double-headed eagle.
    const rim = Array.from({ length: 15 }, (_, i) => face(0.04 + (i / 14) * 0.92, 0.965, 0.0006));
    for (let i = 0; i < 14; i++) b.limb(rim[i], rim[i + 1], 0.0034, 0.003, GOLD);
    const at = (x: number, h: number): V3 => face(0.5 + x / 0.118, h / 0.12, 0.0016), dark = '#7d5a22';
    b.ball(1, dark, { p: at(0, 0.046), s: [0.0072, 0.0145, 0.0024], r: [-0.05, 0, 0] }, 1);
    for (const s of [-1, 1]) {
      for (const [x, h] of [[0.021, 0.07], [0.0235, 0.059], [0.0215, 0.048]]) b.limb(at(s * 0.004, 0.052), at(s * x, h), 0.0066, 0.0026, dark);
      b.limb(at(s * 0.0015, 0.057), at(s * 0.0068, 0.0725), 0.005, 0.003, dark).limb(at(s * 0.003, 0.035), at(s * 0.0095, 0.024), 0.0042, 0.0024, dark);
    }
    b.ball(1, dark, { p: at(0, 0.0845), s: [0.0056, 0.0046, 0.0026] }, 1);
  }
  b.surf('fur').ball(1, pompon, { p: [0, y + 0.113, 0.0225], s: [0.0092, 0.0105, 0.0088] }, 1);
  if (b.lod < 2) b.ball(1, red, { p: [0, y + 0.1205, 0.0225], s: [0.0056, 0.0062, 0.0054] }, 1);
};

/** A peaked field cap: soft cloth crown over a coloured band. The Landwehr's bears a cross of white metal. */
const fieldCap = (b: GeoBuilder, crown: string, band: string, cross = false) => {
  const y = BROW;
  b.surf('wool').lathe([
    [0.0346, y - 0.003], [0.0354, y - 0.0025, band], [0.0358, y + 0.0135], [0.0362, y + 0.0138, crown], [0.0425, y + 0.0245], [0.0432, y + 0.0285, band], [0.0428, y + 0.0305, crown], [0.036, y + 0.034], [0.001, y + 0.0345],
  ], 18, band, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b, 0.0362, 0.017, y - 0.001);
  if (cross) {
    b.surf('steel');
    for (const [w, h] of [[0.0165, 0.0052], [0.0052, 0.0165]]) b.box(w, h, 0.0034, '#f2f3f5', { p: [0, y + 0.0212, 0.0392], r: [0.16, 0, 0] });
  }
  if (b.lod < 2) b.surf('paint').ball(1, BLACK, { p: [0, y + 0.0055, 0.0344], s: [0.0052, 0.0052, 0.002] }, 1).ball(1, WHITE, { p: [0, y + 0.0055, 0.0356], s: [0.0026, 0.0026, 0.0014] }, 1);
};

/** The marines' round hat: black lacquer, a white band and a brim turned up at the sides, with a plume at the left. */
const roundHat = (b: GeoBuilder, plumeColor: string) => {
  const y = BROW - 0.0015;
  b.surf('leather').lathe([[0.0352, y], [0.0362, y + 0.0035], [0.0352, y + 0.03], [0.0362, y + 0.053], [0.0345, y + 0.0562], [0.001, y + 0.0572]], 20, BLACK, { p: [0, 0, -0.0015], caps: false });
  b.surf('leather').sheet((u, v) => {
    const t = u * Math.PI * 2, r = 0.0348 + v * 0.0215, side = Math.pow(Math.abs(Math.sin(t)), 2);
    return [Math.sin(t) * r, y + 0.0015 + v * v * (0.0125 * side - 0.0035), Math.cos(t) * r - 0.0015];
  }, 22, 3, BLACK, '#2c2a26');
  if (b.lod < 2) {
    b.surf('linen').lathe([[0.0364, y + 0.0045], [0.0361, y + 0.0125]], 20, WHITE, { p: [0, 0, -0.0015], caps: false });
    b.surf('paint').ball(0.0062, '#141311', { p: [0.0368, y + 0.032, 0.004], s: [0.35, 1, 1] }, 1);
  }
  plume(b, [0.0382, y + 0.03, 0.004], 0.062, plumeColor, '#b3261e', 0.004);
};

/** The horse artillery's Tarleton helmet: a leather skull, a wound turban and a bearskin crest from front to back. */
const tarleton = (b: GeoBuilder, plumeColor: string) => {
  const y = BROW;
  b.surf('leather').lathe([[0.0352, y - 0.004], [0.0366, y + 0.006], [0.0355, y + 0.022], [0.0295, y + 0.0365], [0.0165, y + 0.0455], [0.001, y + 0.0475]], 18, BLACK, { p: [0, 0, -0.0015], caps: false });
  hatPeak(b, 0.0362, 0.022);
  if (b.lod < 2) {
    b.surf('wool').lathe([[0.0368, y + 0.0015], [0.0398, y + 0.0065], [0.0392, y + 0.0125], [0.0362, y + 0.0165]], 18, '#27365e', { p: [0, 0, -0.0015], caps: false });
    b.surf('brass').box(0.03, 0.0052, 0.002, BRASS, { p: [0, y + 0.021, 0.0342], r: [-0.25, 0, 0] });
  }
  // The crest arches from the brow to the nape.
  const crest = Array.from({ length: 9 }, (_, i) => {
    const t = -0.62 + (i / 8) * 1.35 * Math.PI * 0.62, end = Math.min(i, 8 - i) / 2.2;
    return { c: [0, y + 0.012 + Math.cos(t) * 0.0445, -Math.sin(t) * 0.0475 - 0.0015] as V3, a: 0.0072 + 0.0042 * Math.min(1, end), b: 0.0072 + 0.0062 * Math.min(1, end) };
  });
  b.surf('fur').loft(crest, 8, '#2b2622', { ref: [1, 0, 0], caps: true });
  plume(b, [0.0385, y + 0.012, 0.004], 0.07, plumeColor, '#b3261e', 0.003);
};

/** Officer's cocked hat, worn fore-and-aft by the British and athwart by the French. */
const bicorne = (b: GeoBuilder, n: Nation) => {
  const at = b.mark(), y = BROW + 0.004;
  const edge = (u: number) => { const k = Math.abs(u - 0.5) * 2; return 0.052 * (1 - Math.pow(k, 2.6)) + 0.006; };
  for (const s of [-1, 1]) {
    b.surf('wool').sheet((u, v) => {
      const k = (u - 0.5) * 2, h = edge(u);
      const bulge = 0.0345 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(k), 2.4))) * (1 - v * 0.8) + 0.0025;
      return [k * 0.066, y - 0.004 * (1 - Math.abs(k)) - Math.pow(Math.abs(k), 2) * 0.006 + v * h, s * bulge];
    }, 14, 4, BLACK);
    if (b.lod === 0) {
      b.surf('brass');
      for (let i = 0; i < 12; i++) {
        const pt = (j: number): V3 => { const u = j / 12, k = (u - 0.5) * 2; return [k * 0.066, y - Math.pow(Math.abs(k), 2) * 0.006 + edge(u), s * 0.0085]; };
        b.rod(pt(i), pt(i + 1), 0.0014, GOLD, 4);
      }
    }
  }
  b.surf('paint').ball(0.0085, n === 'british' ? BLACK : '#c0272d', { p: [0.02, y + 0.034, 0.0145], s: [1, 1, 0.3] }, 1);
  if (n === 'french' && b.lod < 2) b.ball(0.0055, WHITE, { p: [0.02, y + 0.034, 0.0163], s: [1, 1, 0.3] }, 1).ball(0.0032, '#24408f', { p: [0.02, y + 0.034, 0.0175], s: [1, 1, 0.3] }, 1);
  if (b.lod < 2) b.surf('brass').limb([0.02, y + 0.034, 0.0165], [0.0125, y + 0.004, 0.034], 0.0035, 0.002, GOLD);
  plume(b, [0.02, y + 0.04, 0.0125], 0.055, n === 'british' ? WHITE : '#c0272d', n === 'british' ? '#b3261e' : '#24408f', 0.004);
  if (n === 'british') b.place(at, { r: [0, -Math.PI / 2 + 0.12, 0] });
};

const hatShade = (b: GeoBuilder, from: number) => { void from; b.shade((_x, y, z, _nx, ny) => (y < 0.05 && y > 0.036 && z > 0 ? 0.82 : 1) * (y < 0.014 ? 0.8 : 1) * (0.9 + 0.1 * ny)); };

export const buildFootHead = (kind: FootKind, n: Nation, lod: Lod = 0) => {
  const u = footUniform(n, kind);
  const b = new GeoBuilder(lod);
  const skin = drawHead(b);
  if (u.headgear === 'bicorne') bicorne(b, n);
  else if (u.headgear === 'belgic') { belgicShako(b, u.plume, u.cords); chinscales(b, skin); }
  else if (u.headgear === 'bearskin') { bearskin(b, { plume: u.plume, cords: u.cords ?? WHITE, plate: n === 'french' ? '#b9783f' : BRASS, patch: n === 'french' ? '#b3261e' : null }); chinscales(b, skin); }
  else if (u.headgear === 'guardshako') { guardShako(b, { plume: u.plume, tall: !!u.tallPlume, cords: u.cords ?? WHITE }); chinscales(b, skin); }
  else if (u.headgear === 'mitre') { mitre(b, u.plume); chinscales(b, skin); }
  else if (u.headgear === 'stovepipe') stovepipe(b, u.plume);
  else if (u.headgear === 'oilskin') { oilskinShako(b); chinscales(b, skin); }
  else if (u.headgear === 'kiwer') { kiwer(b, { plume: u.plume, tall: !!u.tallPlume, cords: u.cords ?? WHITE }); chinscales(b, skin); }
  else if (u.headgear === 'fieldcap') fieldCap(b, u.coat, u.facing);
  else if (u.headgear === 'landwehrcap') fieldCap(b, u.coat, u.collar ?? u.facing, true);
  else if (u.headgear === 'roundhat') roundHat(b, u.plume);
  else if (u.headgear === 'tarleton') { tarleton(b, u.plume); chinscales(b, skin); }
  else { frenchShako(b, u.plume, u.tallPlume || kind === 'light' || kind === 'gunner', { cords: u.cords ? u.cords : kind === 'light' ? '#7f9a4a' : kind === 'gunner' ? '#b3261e' : WHITE }); chinscales(b, skin); }
  hatShade(b, 0);
  return b.build();
};

// ---------------------------------------------------------------------------
// Limbs. Each hangs down -Y from its joint.

export const buildUpperArm = (coat: string, shoulders: FootUniform['shoulders'], lod: Lod = 0, chevrons?: string) => {
  const b = new GeoBuilder(lod);
  b.surf('wool').loft([
    { c: [0, 0.0145, 0], a: 0.006, b: 0.0065 }, { c: [0, 0.0095, 0], a: 0.0145, b: 0.0155, fine: true }, { c: [0, 0, 0], a: 0.0188, b: 0.0198 },
    { c: [0, -0.02, 0], a: 0.018, b: 0.0192 }, { c: [0, -0.05, 0], a: 0.0155, b: 0.0165 }, { c: [0, -0.0765, 0], a: 0.0145, b: 0.0152 }, { c: [0, -0.0845, 0], a: 0.0085, b: 0.009, fine: true },
  ], 10, coat, { caps: true });
  if (shoulders.kind === 'epaulette') {
    b.surf('brass');
    if (shoulders.color !== GOLD) b.surf('wool');
    b.ball(1, shoulders.color, { p: [0.0, 0.0155, 0], s: [0.0205, 0.0052, 0.0205] }, 1);
    // Worsted or bullion fringe hanging off the shoulder.
    b.lathe([[0.0215, -0.009], [0.0208, 0.006], [0.0185, 0.0135]], 12, shoulders.color, { caps: false });
  } else if (shoulders.kind === 'tuft') {
    b.surf('fur').ball(1, shoulders.color, { p: [0, 0.008, 0], s: [0.0198, 0.0072, 0.0205] }, 1);
  } else if (shoulders.kind === 'nest') {
    // A drummer's wing, barred and edged with white lace.
    b.surf('wool').lathe([[0.0222, -0.0165], [0.0218, 0.002], [0.0188, 0.0125], [0.006, 0.0172]], 14, shoulders.color, { caps: false });
    if (lod < 2) {
      b.surf('linen').lathe([[0.0229, -0.0172], [0.0229, -0.0132]], 14, WHITE, { caps: false });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); b.limb([x * 0.0224, -0.014, z * 0.0224], [x * 0.0212, 0.0075, z * 0.0212], 0.0034, 0.0034, WHITE); }
    }
  }
  if (chevrons && lod < 2) {
    // Long-service stripes, points upward, on the outside of the arm.
    b.surf('linen');
    for (const y of [-0.036, -0.0465]) for (const s of [-1, 1]) b.limb([0.0172, y, 0], [0.0128, y - 0.0095, s * 0.0122], 0.0034, 0.0032, chevrons);
  }
  b.shade((_x, y, _z, _nx, ny) => (y < -0.066 ? 0.88 : 1) * (0.94 + ny * 0.06));
  return b.build();
};

/** Forearm, laced cuff and a hand closed on whatever it holds; the grip is at -MAN.fore. */
export const buildForearm = (coat: string, cuff: string, lace: string | null, lod: Lod = 0, glove: string | null = null, extra?: (b: GeoBuilder) => void, flap?: string) => {
  const b = new GeoBuilder(lod);
  b.surf('wool').loft([
    { c: [0, 0.0075, 0], a: 0.0095, b: 0.01, fine: true }, { c: [0, 0, 0], a: 0.0148, b: 0.0155 }, { c: [0, -0.024, 0], a: 0.0142, b: 0.0148 },
    { c: [0, -0.044, 0], a: 0.0125, b: 0.013 }, { c: [0, -0.0445, 0], a: 0.0145, b: 0.015, color: cuff }, { c: [0, -0.066, 0], a: 0.0152, b: 0.0158 }, { c: [0, -0.0665, 0], a: 0.0098, b: 0.0102 },
  ], 10, coat, { caps: true });
  if (lace && lod === 0) {
    b.surf('linen').lathe([[0.0153, -0.0485], [0.0155, -0.0445]], 12, lace, { caps: false });
    b.surf('brass');
    for (let i = 0; i < 3; i++) b.ball(0.0023, BRASS, { p: [0.0155, -0.05 - i * 0.0058, -0.002] }, 0);
  }
  if (flap && lod < 2) {
    // The buttoned flap down the outside of the cuff.
    b.surf('wool').box(0.0026, 0.0245, 0.0108, flap, { p: [0.0152, -0.0555, -0.001] });
    if (lod === 0) { b.surf('brass'); for (let i = 0; i < 3; i++) b.ball(0.0022, BRASS, { p: [0.0168, -0.0475 - i * 0.008, -0.001] }, 0); }
  }
  // A fist: palm, curled fingers and thumb.
  const skin = glove ?? SKIN;
  b.surf(glove ? 'linen' : 'skin');
  if (lod === 2) b.ball(0.0125, skin, { p: [0, -0.079, 0.001] }, 0);
  else {
    b.ball(1, skin, { p: [0, -0.0765, -0.001], s: [0.0098, 0.0118, 0.0112] }, 1);
    if (lod === 0) {
      for (let i = 0; i < 4; i++) b.ball(1, skin, { p: [-0.007 + i * 0.0047, -0.0865, 0.0055], s: [0.0027, 0.0048, 0.0072] }, 0);
      b.ball(1, skin, { p: [0.0088, -0.0805, 0.0065], s: [0.0029, 0.0036, 0.0072], r: [0, -0.3, 0] }, 0);
    } else b.ball(1, skin, { p: [0, -0.086, 0.0045], s: [0.0098, 0.0048, 0.0072] }, 1);
  }
  extra?.(b);
  return b.build();
};

export const buildThigh = (trousers: string, lod: Lod = 0) => {
  const b = new GeoBuilder(lod);
  b.surf('wool').loft([
    { c: [0, 0.02, 0], a: 0.012, b: 0.018 }, { c: [0, 0.01, 0], a: 0.0235, b: 0.0305, fine: true }, { c: [0, -0.01, 0], a: 0.0262, b: 0.0325 },
    { c: [0, -0.045, 0.002], a: 0.0235, b: 0.0268 }, { c: [0, -0.078, 0.002], a: 0.0198, b: 0.0218 }, { c: [0, -MAN.thigh, 0.001], a: 0.0188, b: 0.0205 }, { c: [0, -MAN.thigh - 0.01, 0], a: 0.01, b: 0.011, fine: true },
  ], 10, trousers, { caps: true });
  b.shade((x, y) => (y > -0.03 ? 0.82 + Math.min(0.18, -y * 5 + 0.03) : 1) * (Math.abs(x) < 0.01 ? 0.95 : 1));
  return b.build();
};

/** Shin, gaiter and shoe, pivoting at the knee. */
export const buildShin = (trousers: string, gaiters: 'long' | 'short', lod: Lod = 0, boots = false) => {
  const b = new GeoBuilder(lod);
  const g = boots || gaiters === 'long';
  const black = boots ? '#2b2723' : BLACK;
  b.loft([
    { c: [0, 0.009, 0.001], a: 0.011, b: 0.012, color: trousers, surf: 'wool', fine: true }, { c: [0, 0, 0.001], a: 0.0188, b: 0.0205, color: trousers, surf: 'wool' },
    { c: [0, -0.012, 0.0005], a: 0.0186, b: 0.021, color: g ? black : trousers, surf: g ? (boots ? 'leather' : 'wool') : 'wool' },
    { c: [0, -0.036, -0.0025], a: 0.0182, b: 0.0218 },
    { c: [0, -0.068, -0.0005], a: 0.0152, b: 0.0172 },
    { c: [0, -0.0855, 0], a: g ? 0.0138 : 0.0172, b: g ? 0.0152 : 0.0192, color: black },
    { c: [0, -0.0885, 0.0005], a: 0.0138, b: 0.0155, fine: true },
    { c: [0, -0.1, 0.002], a: 0.0135, b: 0.0165 },
  ], 10, trousers, { caps: true });
  // The shoe: heel, instep and a rounded toe.
  b.surf('leather').loft([
    { c: [0, -0.1005, -0.0205], a: 0.0085, b: 0.008, n: 3 }, { c: [0, -0.0995, -0.012], a: 0.0135, b: 0.0125, n: 3 }, { c: [0, -0.1005, 0.008], a: 0.0142, b: 0.0115, n: 3 },
    { c: [0, -0.1035, 0.026], a: 0.0152, b: 0.0085, n: 3 }, { c: [0, -0.105, 0.0385], a: 0.012, b: 0.0068, n: 3 }, { c: [0, -0.1065, 0.044], a: 0.005, b: 0.004, n: 3 },
  ], 8, '#2f2822', { ref: [0, 1, 0], caps: true });
  if (g && !boots && lod === 0) {
    b.surf('brass');
    for (let i = 0; i < 7; i++) b.ball(0.0017, BRASS, { p: [0.0178 - i * 0.0005, -0.018 - i * 0.0115, 0.003] }, 0);
  }
  // Mud and dust thrown up on the march.
  b.stain('#7f6a48', (_x, y) => Math.max(0, Math.min(0.6, (-0.048 - y) * 8)));
  b.shade((_x, y, _z, _nx, ny) => (y < -0.1 ? 0.8 : 1) * (ny < -0.6 ? 0.6 : 1));
  return b.build();
};

export const buildFootThigh = (kind: FootKind, n: Nation, lod: Lod) => buildThigh(footUniform(n, kind).trousers, lod);
export const buildFootShin = (kind: FootKind, n: Nation, lod: Lod) => {
  const u = footUniform(n, kind);
  return buildShin(u.trousers, u.gaiters, lod, isOfficer(kind));
};
export const buildFootUpperArm = (kind: FootKind, n: Nation, lod: Lod) => {
  const u = footUniform(n, kind);
  return buildUpperArm(u.coat, u.shoulders, lod, u.chevrons);
};
export const buildFootForearm = (kind: FootKind, n: Nation, lod: Lod) => {
  const u = footUniform(n, kind);
  return buildForearm(u.coat, u.facing, u.lace && kind !== 'light' ? u.lace : u.piping ?? null, lod, isOfficer(kind) || u.colourBelt ? WHITE : null, kind === 'drummer' ? b => {
    // The drumstick, tipped with its acorn, held through the fist.
    b.surf('wood', 'z').rod([0, -MAN.fore, -0.02], [0, -MAN.fore - 0.022, 0.075], 0.0024, '#7a4a26', 5).ball(0.0042, '#7a4a26', { p: [0, -MAN.fore - 0.0225, 0.077] }, 1);
  } : undefined, u.cuffFlap);
};

// ---------------------------------------------------------------------------
// Weapons and implements, lying along +Z from the right hand, top side up (+Y).

export type FootWeapon = 'musket' | 'oldmusket' | 'rifle' | 'sword' | 'colour' | 'rammer' | 'linstock' | 'handspike' | 'shot' | 'rocket';

export const buildMusket = (n: Nation, lod: Lod = 0, o: { rifle?: boolean; carbine?: boolean; plain?: boolean } = {}) => {
  const b = new GeoBuilder(lod);
  const k = o.carbine ? 0.62 : o.rifle ? 0.76 : 1;
  const z = (v: number) => (v > 0 ? v * k : v);
  const { fittings: fit, bands } = FOOT_KIT[n];
  const fitColor = fit === 'brass' ? BRASS : STEEL;
  // Stock: a deep butt, slim wrist, and a fore-end running nearly to the muzzle.
  b.surf('wood', 'z').loft([
    { c: [0, -0.0165, -0.105], a: 0.0068, b: 0.0185, n: 3 }, { c: [0, -0.0162, -0.1], a: 0.0082, b: 0.0205, n: 3, fine: true }, { c: [0, -0.0118, -0.07], a: 0.008, b: 0.0168, n: 2.6 },
    { c: [0, -0.005, -0.032], a: 0.0066, b: 0.0102 }, { c: [0, -0.0008, -0.01], a: 0.0062, b: 0.0078 }, { c: [0, 0, 0.012], a: 0.0074, b: 0.0095, n: 3 },
    { c: [0, 0.0008, z(0.05)], a: 0.0074, b: 0.0092, n: 3 }, { c: [0, 0.0018, z(0.075)], a: 0.006, b: 0.0074 }, { c: [0, 0.0026, z(0.17)], a: 0.0054, b: 0.0066, fine: true }, { c: [0, 0.0032, z(0.272)], a: 0.0048, b: 0.0056 },
  ], 9, WALNUT, { ref: [0, 1, 0], caps: true });
  b.surf('steel', 'z').loft([
    { c: [0, 0.0078, 0.012], a: 0.0062, b: 0.0062 }, { c: [0, 0.0078, z(0.08)], a: 0.0055, b: 0.0055 }, { c: [0, 0.0078, z(0.325)], a: 0.0046, b: 0.0046 },
  ], 8, o.rifle ? '#5a4a3e' : STEEL, { ref: [0, 1, 0], caps: true });
  if (lod < 2) {
    // Lock, cock and frizzen on the right side; trigger guard; butt plate.
    b.surf('steel').box(0.0022, 0.0125, 0.034, STEEL, { p: [-0.0078, 0.0005, 0.024] });
    b.limb([-0.0095, 0.004, 0.012], [-0.0098, 0.0185, 0.006], 0.0032, 0.0045, STEEL).limb([-0.0098, 0.0185, 0.006], [-0.0098, 0.017, 0.016], 0.003, 0.003, '#8b8f96');
    b.limb([-0.0095, 0.007, 0.034], [-0.0095, 0.0195, 0.029], 0.0052, 0.0024, STEEL);
    b.surf(fit).limb([0, -0.0105, 0.03], [0, -0.0165, 0.012], 0.0036, 0.002, fitColor).limb([0, -0.0165, 0.012], [0, -0.0085, -0.018], 0.0036, 0.002, fitColor);
    b.box(0.0165, 0.041, 0.0028, fitColor, { p: [0, -0.0163, -0.106] });
    // Broad barrel bands, or British ramrod pipes.
    for (const f of [0.095, 0.185, 0.262]) b.loft([{ c: [0, 0.005, z(f)], a: 0.0076, b: 0.0095 }, { c: [0, 0.005, z(f) + (bands ? 0.0075 : 0.0045)], a: 0.0076, b: 0.0095 }], 8, fitColor, { ref: [0, 1, 0], caps: true });
    b.surf('steel', 'z').rod([0, -0.0058, z(0.1)], [0, -0.0028, z(0.3)], 0.0017, STEEL, 4); // ramrod
    if (o.rifle) b.surf('brass').box(0.0022, 0.013, 0.034, BRASS, { p: [-0.0083, -0.0125, -0.07], r: [0.06, 0, 0] }); // patch box
  }
  if (lod === 0) {
    b.surf('leather');
    const sling = o.rifle ? BLACK : WHITE;
    const pts: V3[] = [[0, -0.0205, -0.05], [0, -0.0265, 0.02], [0, -0.0235, z(0.1)], [0, -0.0065, z(0.182)]];
    for (let i = 0; i < 3; i++) b.limb(pts[i], pts[i + 1], 0.0072, 0.0014, sling, 0.001);
  }
  if (!o.rifle && !o.carbine && !o.plain) {
    // Socket bayonet: offset neck and a three-sided blade.
    b.surf('steel', 'z').rod([0, 0.0078, 0.312], [0, 0.0078, 0.334], 0.0062, STEEL, 7);
    b.limb([-0.003, 0.0078, 0.33], [-0.0085, 0.0078, 0.342], 0.0036, 0.0036, STEEL);
    b.add(new THREE.ConeGeometry(0.0042, 0.095, 3), '#e2e6ea', { p: [-0.0085, 0.0078, 0.389], r: [Math.PI / 2, 0, 0] });
  }
  b.shade((_x, _y, _z, _nx, ny) => 0.9 + ny * 0.1);
  return b.build();
};

/** Straight infantry officer's sword: spadroon or épée, held at the grip. */
export const buildSword = (lod: Lod = 0) => {
  const b = new GeoBuilder(lod);
  b.surf('leather', 'z').loft([{ c: [0, 0, -0.022], a: 0.0036, b: 0.0042 }, { c: [0, 0, 0], a: 0.0042, b: 0.005 }, { c: [0, 0, 0.019], a: 0.0036, b: 0.0042 }], 7, '#2d2620', { ref: [0, 1, 0], caps: true });
  b.surf('brass').ball(0.0055, GOLD, { p: [0, 0, -0.025] }, 1);
  b.loft([{ c: [0, 0, 0.018], a: 0.012, b: 0.0075 }, { c: [0, 0, 0.021], a: 0.012, b: 0.0075 }], 9, GOLD, { ref: [0, 1, 0], caps: true });
  if (lod < 2) b.limb([0, -0.0065, 0.018], [0, -0.0085, -0.004], 0.003, 0.0022, GOLD).limb([0, -0.0085, -0.004], [0, -0.003, -0.025], 0.003, 0.0022, GOLD);
  b.surf('steel', 'z').loft([
    { c: [0, 0, 0.02], a: 0.0014, b: 0.0046, n: 1.4 }, { c: [0, 0, 0.19], a: 0.0011, b: 0.0042, n: 1.4 }, { c: [0, 0, 0.225], a: 0.0008, b: 0.0028, n: 1.4 }, { c: [0, 0, 0.243], a: 0.0002, b: 0.0004 },
  ], 6, '#e6eaee', { ref: [0, 1, 0], caps: true });
  return b.build();
};

/** Where the colour's top corner hangs on its pole (along the pole from the lower hand). */
export const COLOUR_HANG = 0.6;

export const buildColourPole = (n: Nation, lod: Lod = 0) => {
  const { pole } = FOOT_KIT[n];
  const b = new GeoBuilder(lod);
  b.surf('wood', 'z').rod([0, 0, -0.13], [0, 0, 0.63], 0.0062, pole.color, b.seg(9));
  if (pole.finial === 'blade') {
    // A broad gilt spearhead bearing the royal or imperial eagle.
    b.surf('brass').loft([
      { c: [0, 0, 0.626], a: 0.0092, b: 0.0092 }, { c: [0, 0, 0.635], a: 0.0092, b: 0.0092 }, { c: [0, 0, 0.641], a: 0.0055, b: 0.005 }, { c: [0, 0, 0.654], a: 0.0145, b: 0.0034 }, { c: [0, 0, 0.674], a: 0.0142, b: 0.003 }, { c: [0, 0, 0.705], a: 0.0008, b: 0.0008 },
    ], 8, GOLD, { ref: [0, 1, 0], caps: true });
    if (lod < 2) for (const s of [-1, 1]) b.surf('iron').ball(1, BLACK, { p: [0, s * 0.003, 0.664], s: [0.0072, 0.0012, 0.0085] }, 1);
  } else if (pole.finial === 'spear') {
    b.surf('brass').loft([{ c: [0, 0, 0.628], a: 0.009, b: 0.009 }, { c: [0, 0, 0.636], a: 0.009, b: 0.009 }, { c: [0, 0, 0.645], a: 0.011, b: 0.004 }, { c: [0, 0, 0.678], a: 0.001, b: 0.001 }], 8, GOLD, { ref: [0, 1, 0], caps: true });
  } else {
    // The Imperial eagle, wings half spread on its plinth.
    b.surf('brass').box(0.022, 0.014, 0.012, GOLD, { p: [0, 0, 0.637] });
    b.ball(1, GOLD, { p: [0, 0, 0.659], s: [0.0085, 0.0078, 0.0155] }, 1).ball(0.0052, GOLD, { p: [0, 0.0035, 0.678] }, 1);
    for (const s of [-1, 1]) b.ball(1, GOLD, { p: [s * 0.0155, 0, 0.664], s: [0.0045, 0.0032, 0.0165], r: [0, s * 0.42, 0] }, 1);
    b.cone(0.0022, 0.006, 4, GOLD, { p: [0, 0.009, 0.677], r: [0.2, 0, 0] });
  }
  if (lod < 2) {
    // Cords and tassels below the finial.
    b.surf('brass');
    for (const s of [-1, 1]) b.rod([0, 0, 0.622], [s * 0.017, 0.004, 0.545], 0.0016, GOLD, 4).ball(1, GOLD, { p: [s * 0.0172, 0.004, 0.538], s: [0.0045, 0.0045, 0.009] }, 1);
  }
  return b.build();
};

/** Rammer and sponge: the sheepskin head for the bore at one end, the block at the other. */
export const buildRammer = (lod: Lod = 0) => {
  const b = new GeoBuilder(lod);
  b.surf('wood', 'z').rod([0, 0, -0.2], [0, 0, 0.36], 0.0062, '#94683a', b.seg(8));
  b.surf('fur', 'z').loft([{ c: [0, 0, 0.352], a: 0.009, b: 0.009 }, { c: [0, 0, 0.36], a: 0.0165, b: 0.0165 }, { c: [0, 0, 0.405], a: 0.0168, b: 0.0168 }, { c: [0, 0, 0.414], a: 0.008, b: 0.008 }], 9, '#cfc4ae', { ref: [0, 1, 0], caps: true });
  b.surf('wood', 'z').rod([0, 0, -0.232], [0, 0, -0.196], 0.0148, '#7d5630', b.seg(9));
  return b.build();
};

/** Linstock: the slow-match smouldering in its fork. */
export const LINSTOCK_TIP = 0.245;
export const buildLinstock = (lod: Lod = 0) => {
  const b = new GeoBuilder(lod);
  b.surf('wood', 'z').rod([0, 0, -0.13], [0, 0, 0.215], 0.0046, '#7d5630', b.seg(7));
  b.surf('iron').limb([0, 0, 0.21], [0.0085, 0, 0.245], 0.0026, 0.0026, IRON).limb([0, 0, 0.21], [-0.0085, 0, 0.245], 0.0026, 0.0026, IRON);
  b.surf('linen').add(new THREE.TorusGeometry(0.0085, 0.002, 4, 10), '#b9a981', { p: [0, 0, 0.15], r: [Math.PI / 2, 0, 0] });
  b.surf('plain').ball(0.0036, '#ff8a3a', { p: [0, 0, LINSTOCK_TIP] }, 0);
  return b.build();
};

export const buildHandspike = (lod: Lod = 0) => {
  const b = new GeoBuilder(lod);
  b.surf('wood', 'z').rod([0, 0, -0.16], [0, 0, 0.22], 0.0085, '#94683a', b.seg(8), 0.0058);
  return b.build();
};

/** Round shot strapped to its powder bag, cradled by the loader. */
const buildShot = (lod: Lod) => {
  const b = new GeoBuilder(lod);
  b.surf('iron').ball(0.021, '#3b3c41', {}, 2);
  b.surf('linen').loft([{ c: [0, 0, -0.058], a: 0.013, b: 0.013 }, { c: [0, 0, -0.05], a: 0.0195, b: 0.0195 }, { c: [0, 0, -0.012], a: 0.0205, b: 0.0205 }], 9, '#d8cfb8', { ref: [0, 1, 0], caps: true });
  return b.build();
};

/**
 * A Congreve rocket: an iron case with a pointed head, bound beside the end of a long stick that steadies its
 * flight. Lies along +Z with its tail (where the fire comes out) at ROCKET_TAIL.
 */
export const ROCKET_TAIL = 0.07;
export const buildRocket = (lod: Lod = 0) => {
  const b = new GeoBuilder(lod);
  b.surf('wood', 'z').rod([0, -0.0125, -0.42], [0, -0.0125, 0.155], 0.0044, '#a57b48', b.seg(6));
  b.surf('iron', 'z').loft([
    { c: [0, 0, 0.07], a: 0.0085, b: 0.0085 }, { c: [0, 0, 0.074], a: 0.0118, b: 0.0118 }, { c: [0, 0, 0.17], a: 0.0118, b: 0.0118 }, { c: [0, 0, 0.176], a: 0.0142, b: 0.0142, color: '#7b2f26' }, { c: [0, 0, 0.198], a: 0.0105, b: 0.0105 }, { c: [0, 0, 0.222], a: 0.0012, b: 0.0012 },
  ], 10, '#55585f', { ref: [0, 1, 0], caps: true });
  if (lod < 2) for (const z of [0.088, 0.14]) b.surf('iron').loft([{ c: [0, -0.0045, z], a: 0.0135, b: 0.0168 }, { c: [0, -0.0045, z + 0.006], a: 0.0135, b: 0.0168 }], 9, '#33353a', { ref: [0, 1, 0], caps: true });
  return b.build();
};

export const buildFootWeapon = (w: FootWeapon, n: Nation, lod: Lod) => {
  switch (w) {
    case 'musket': return buildMusket(n, lod);
    case 'oldmusket': return buildMusket(n, lod, { plain: true }); // no bayonet: the Landwehr used the butt
    case 'rifle': return buildMusket(n, lod, { rifle: FOOT_KIT[n].rifles });
    case 'sword': return buildSword(lod);
    case 'colour': return buildColourPole(n, lod);
    case 'rammer': return buildRammer(lod);
    case 'linstock': return buildLinstock(lod);
    case 'handspike': return buildHandspike(lod);
    case 'shot': return buildShot(lod);
    case 'rocket': return buildRocket(lod);
  }
};
