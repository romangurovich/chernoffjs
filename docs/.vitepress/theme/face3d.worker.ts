// Renders 3D faces off the main thread. Jobs on the same `channel` replace each
// other while queued, so a dragged slider only renders its latest value.
import { rasterizeFace3D, TEMPLATES_3D } from '../../../src/index';
import type { Job3D } from './render3d';

interface Queued { id: number; job: Job3D }
const queue: Queued[] = [];
let busy = false;

self.onmessage = (e: MessageEvent<Queued>) => {
  const { job } = e.data;
  if (job.channel) {
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i]!.job.channel === job.channel) {
        self.postMessage({ id: queue[i]!.id, dropped: true });
        queue.splice(i, 1);
      }
    }
  }
  queue.push(e.data);
  if (!busy) void run();
};

async function run() {
  busy = true;
  while (queue.length) {
    const { id, job } = queue.shift()!;
    try {
      const img = rasterizeFace3D(job.params, {
        template: TEMPLATES_3D[job.template] ?? TEMPLATES_3D.realistic,
        width: job.width, height: job.height, yaw: job.yaw, pitch: job.pitch,
        style: job.style, dimensions: job.dimensions, supersample: job.supersample, lighting: job.lighting,
      });
      (self as unknown as Worker).postMessage({ id, width: img.width, height: img.height, data: img.data }, [img.data.buffer]);
    } catch (err) {
      self.postMessage({ id, error: String(err) });
    }
    // Yield so newer messages can arrive and replace queued jobs.
    await new Promise((r) => setTimeout(r, 0));
  }
  busy = false;
}
