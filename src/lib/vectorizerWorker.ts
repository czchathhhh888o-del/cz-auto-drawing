import {
  type VectorizeOptions,
  type VectorizeResult,
  vectorizeRgbaBuffer,
} from './strokeVectorizer';

export interface WorkerRequest {
  id: number;
  pixels: ArrayBufferLike;
  width: number;
  height: number;
  options: VectorizeOptions;
}

export interface WorkerResponse {
  id: number;
  result: VectorizeResult;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, pixels, width, height, options } = event.data;
  const bytes = new Uint8ClampedArray(pixels);
  const result = vectorizeRgbaBuffer(bytes, width, height, options);
  const msg: WorkerResponse = { id, result };
  self.postMessage(msg);
};
