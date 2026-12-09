import type { Dimension, Row } from '../core/dimensions.js';

/** A small tabular data set bundled with a recommended face encoding. */
export interface Dataset {
  id: string;
  name: string;
  description: string;
  /** Where the numbers come from. Synthetic sets say so. */
  source: string;
  /** Column holding the display label for each row. */
  labelColumn: string;
  /** Numeric columns. */
  columns: string[];
  rows: Row[];
  /** A sensible hand-picked encoding of `columns` onto features. */
  dimensions: Dimension[];
}
