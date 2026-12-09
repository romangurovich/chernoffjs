import type { FaceParams, Lighting, Style3D } from '../../../src/index';

export interface Job3D {
  params: Partial<FaceParams>;
  template: string;
  width: number;
  height: number;
  yaw?: number;
  pitch?: number;
  style?: Partial<Style3D>;
  dimensions?: { scale?: [number, number, number] };
  lighting?: Partial<Lighting>;
  supersample?: number;
  /** Jobs sharing a channel replace each other while queued (latest wins). */
  channel?: string;
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (img: ImageData | null) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./face3d.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, width, height, data, dropped, error } = e.data;
      const done = pending.get(id);
      pending.delete(id);
      if (error) console.error('chernoffjs worker:', error);
      done?.(dropped || error ? null : new ImageData(new Uint8ClampedArray(data), width, height));
    };
  }
  return worker;
}

/** Render a 3D face in the worker. Resolves `null` if a newer job on the same channel replaced it. */
export function render3D(job: Job3D): Promise<ImageData | null> {
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    // Plain data only: reactive proxies can't be cloned into the worker.
    getWorker().postMessage({ id, job: JSON.parse(JSON.stringify(job)) });
  });
}
