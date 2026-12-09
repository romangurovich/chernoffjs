/** Colors and quality settings for 3D faces. Any subset can be overridden. */
export interface Style3D {
  skin: string;
  /** Hair color, used by the `hair` part. */
  hair: string;
  lips: string;
  brow: string;
  iris: string;
  sclera: string;
  mouthInside: string;
  teeth: string;
  /** Cheek and nose-tip warmth, `0..1`. */
  blush: number;
  /** How strongly features are painted (lips, brows, iris), `0..1`. `0` gives an unpainted clay look. */
  paintStrength: number;
  /** Mesh resolution multiplier: `1` default, `0.5` for big grids, `1.5` for close-ups. */
  detail: number;
}

export const DEFAULT_STYLE_3D: Style3D = {
  skin: '#cf9472', hair: '#3a281e', lips: '#a24a55', brow: '#2e2019', iris: '#4f6f8f', sclera: '#f2efe9',
  mouthInside: '#4a1418', teeth: '#ece6da', blush: 0.25, paintStrength: 1, detail: 1,
};

/** A few skin tones to start from. */
export const SKIN_TONES = {
  porcelain: '#f3d4c2', light: '#e8b99a', medium: '#e0ac8a', olive: '#c89f73', tan: '#b07a55', brown: '#8d5a3c', deep: '#5c3a26',
} as const;
