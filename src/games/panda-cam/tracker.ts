/**
 * Loads MediaPipe's Face Landmarker (Apache-2.0) from our own site: the WASM
 * files are copied to /mediapipe by scripts/copy-mediapipe.mjs and the model
 * lives in /models. The camera picture is processed in the browser and never
 * leaves the device. Browser only: import it dynamically.
 */
import type { FaceLandmarker } from "@mediapipe/tasks-vision";

export const MAX_FACES = 4;

/** One face: landmarks (0..1, z on the same scale as x) and expression scores (0..1) by name. */
export type TrackedFace = { points: { x: number; y: number; z: number }[]; blend: Record<string, number> };

export type Tracker = {
  detect(video: HTMLVideoElement, timeMs: number): TrackedFace[];
  close(): void;
};

async function create(delegate: "GPU" | "CPU"): Promise<FaceLandmarker> {
  const { FaceLandmarker } = await import("@mediapipe/tasks-vision");
  return FaceLandmarker.createFromOptions(
    { wasmLoaderPath: "/mediapipe/vision_wasm_internal.js", wasmBinaryPath: "/mediapipe/vision_wasm_internal.wasm" },
    {
      baseOptions: { modelAssetPath: "/models/face_landmarker.task", delegate },
      runningMode: "VIDEO",
      numFaces: MAX_FACES,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    },
  );
}

export async function loadTracker(): Promise<Tracker> {
  let lm: FaceLandmarker;
  try {
    lm = await create("GPU");
  } catch {
    // Some devices can't use the GPU path; the CPU one is slower but works.
    lm = await create("CPU");
  }
  let last = -1;
  return {
    detect(video, timeMs) {
      // MediaPipe needs strictly increasing timestamps.
      const t = timeMs <= last ? last + 1 : timeMs;
      last = t;
      const res = lm.detectForVideo(video, t);
      return res.faceLandmarks.map((face, i) => {
        const blend: Record<string, number> = {};
        for (const c of res.faceBlendshapes?.[i]?.categories ?? []) blend[c.categoryName] = c.score;
        return { points: face.map((p) => ({ x: p.x, y: p.y, z: p.z })), blend };
      });
    },
    close() {
      lm.close();
    },
  };
}
