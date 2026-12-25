export type CoverPalette = {
  base: string;
  soft: string;
  deep: string;
  // Text and controls placed on `base`, and what sits on top of those.
  ink: string;
  onInk: string;
  track: string;
};

const PALETTES: CoverPalette[] = [
  { base: '#f2603c', soft: '#ffc9a8', deep: '#7a1d0c', ink: '#2b0a03', onInk: '#ffffff', track: '#c8452a' },
  { base: '#f5bb3d', soft: '#fff0c2', deep: '#8a4b00', ink: '#2e1a00', onInk: '#ffffff', track: '#c98f16' },
  { base: '#8fc7ea', soft: '#e3f3fc', deep: '#17507a', ink: '#0a2a42', onInk: '#ffffff', track: '#5f9fc6' },
  { base: '#1f7a6c', soft: '#a9dccb', deep: '#0d3f37', ink: '#ffffff', onInk: '#0d3f37', track: '#4f9b8f' },
  { base: '#f0a9c2', soft: '#fde4ec', deep: '#8c2650', ink: '#3a0a1f', onInk: '#ffffff', track: '#cf7d9b' }
];

export const COVER_MOTIFS = [
  'rays',
  'ring',
  'dots',
  'waves',
  'blocks',
  'peak',
  'bars',
  'overlap',
  'steps'
] as const;

export type CoverMotif = (typeof COVER_MOTIFS)[number];

export type Cover = { palette: CoverPalette; motif: CoverMotif; quarterTurns: number };

// FNV-1a: neighbouring arXiv IDs differ in one digit and must not look alike.
function hash(value: string): number {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    result = Math.imul(result ^ value.charCodeAt(index), 0x01000193);
  }
  return result >>> 0;
}

/** The same paper always gets the same cover, with nothing stored. */
export function coverFor(arxivId: string): Cover {
  const seed = hash(arxivId);
  return {
    palette: PALETTES[(seed >>> 8) % PALETTES.length],
    motif: COVER_MOTIFS[seed % COVER_MOTIFS.length],
    quarterTurns: (seed >>> 16) % 4
  };
}
