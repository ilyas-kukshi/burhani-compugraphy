/** A greyscale image: one byte per pixel, 0 = black, 255 = white, row by row. */
export interface Gray {
  width: number;
  height: number;
  data: Uint8Array;
}

export const at = (g: Gray, x: number, y: number): number => {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= g.width || yi >= g.height) return 255;
  return g.data[yi * g.width + xi]!;
};

/** Shrinks by an integer factor, keeping the darkest pixel of each block so thin lines survive. */
export function shrink(g: Gray, factor: number): Gray {
  if (factor <= 1) return g;
  const width = Math.floor(g.width / factor);
  const height = Math.floor(g.height / factor);
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let darkest = 255;
      for (let dy = 0; dy < factor; dy++) {
        const row = (y * factor + dy) * g.width + x * factor;
        for (let dx = 0; dx < factor; dx++) darkest = Math.min(darkest, g.data[row + dx]!);
      }
      data[y * width + x] = darkest;
    }
  }
  return { width, height, data };
}

/** Paper and ink levels: the 90th and 0.3rd percentiles of brightness (forms are mostly paper). */
export function levels(g: Gray): { paper: number; ink: number } {
  const hist = new Uint32Array(256);
  for (let i = 0; i < g.data.length; i++) hist[g.data[i]!]!++;
  const pick = (fraction: number) => {
    let seen = 0;
    const target = g.data.length * fraction;
    for (let v = 0; v < 256; v++) {
      seen += hist[v]!;
      if (seen >= target) return v;
    }
    return 255;
  };
  return { paper: pick(0.9), ink: pick(0.003) };
}

/** The brightness below which a pixel counts as ink, halfway between ink and paper. */
export const inkThreshold = (g: Gray) => {
  const { paper, ink } = levels(g);
  return (paper + ink) / 2;
};
