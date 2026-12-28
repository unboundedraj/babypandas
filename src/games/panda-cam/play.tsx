"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  Camera,
  Download,
  Film,
  ImageIcon,
  Loader2,
  RefreshCw,
  Share2,
  SwitchCamera,
  Timer,
  Trash2,
  Video,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import {
  MAX_CLIP_MS,
  clipClock,
  fileName,
  pickClipType,
  burst,
  rng,
  spawn,
  stepParticles,
  type Particle,
  type ParticleKind,
} from "./capture";
import { NEUTRAL, RULES, approach, newTrigger, readExpr, smoothExpr, stepTrigger, type Expr, type Trigger } from "./expressions";
import { EAR, POMPOM, restSpring, stepMotion, stepSpring, stillMotion, swingDrive, type Motion, type Spring } from "./physics";
import { faceFrame, smoothFaces, toPixels, type FaceFrame, type Point } from "./face";
import {
  FILTERS,
  TINTS,
  drawScene,
  emitPoint,
  readCamColors,
  type FaceFx,
  type FilterId,
  type TintId,
} from "./render";
import type { Tracker } from "./tracker";
import { FaceRenderer } from "./gl";

type Phase = "idle" | "starting" | "live" | "denied" | "nocamera" | "busy" | "insecure";
type Tracking = "loading" | "on" | "off";
type Shot = { id: number; url: string; type: string; name: string; kind: "photo" | "clip" };

const SMOOTH = 0.55;

type FaceState = {
  expr: Expr;
  motion: Motion;
  ears: [Spring, Spring];
  pompom: Spring;
  perk: number;
  slide: number;
  grow: number;
  glint: number;
  idle: number;
  triggers: Record<keyof Expr, Trigger>;
};

const newFaceState = (): FaceState => ({
  expr: NEUTRAL,
  motion: stillMotion(),
  ears: [restSpring(), restSpring()],
  pompom: restSpring(),
  perk: 0,
  slide: 0,
  grow: 0,
  glint: -1,
  idle: 0.3,
  triggers: { blink: newTrigger(), smile: newTrigger(), jaw: newTrigger(), brows: newTrigger(), pucker: newTrigger() },
});

type Emit = (kind: ParticleKind, at: Point, count: number, angle?: number, spread?: number) => void;

/**
 * Moves one face's springs and expression effects on by `dt` and fires the
 * filter's triggers. Returns what the renderer needs for this frame.
 */
function animateFace(st: FaceState, f: FaceFrame, filter: FilterId, dt: number, t: number, still: boolean, emit: Emit): FaceFx {
  const e = st.expr;
  st.motion = stepMotion(st.motion, f.pose, dt);
  if (still) {
    st.ears = [restSpring(), restSpring()];
    st.pompom = restSpring();
  } else {
    const drive = swingDrive(st.motion);
    st.ears = [stepSpring(st.ears[0], drive, dt, EAR), stepSpring(st.ears[1], drive, dt, EAR)];
    st.pompom = stepSpring(st.pompom, swingDrive(st.motion, 1.5), dt, POMPOM);
  }
  const fired = {} as Record<keyof Expr, boolean>;
  const nowMs = t * 1000;
  for (const k of Object.keys(RULES) as (keyof Expr)[]) {
    const r = stepTrigger(st.triggers[k], e[k], nowMs, RULES[k]);
    st.triggers[k] = r.t;
    fired[k] = r.fired;
  }
  const rate = still ? 1000 : 4;
  st.perk = approach(st.perk, e.brows > 0.4 ? 1 : 0, rate, dt);
  st.slide = approach(st.slide, filter === "shades" && e.brows > 0.4 ? 1 : 0, rate, dt);
  st.grow = approach(st.grow, filter === "bamboo" && e.brows > 0.4 ? 1 : 0, rate * 0.6, dt);
  if (st.glint >= 0) st.glint = st.glint + dt / 0.6 > 1 ? -1 : st.glint + dt / 0.6;

  const mouth = f.mouth;
  const kick = (v: number) => {
    st.ears = [{ ...st.ears[0], vel: st.ears[0].vel - v }, { ...st.ears[1], vel: st.ears[1].vel + v }];
  };
  switch (filter) {
    case "panda":
      if (fired.brows) kick(6);
      if (fired.jaw) emit("leaf", mouth, 10);
      if (fired.blink) emit("sparkle", f.eyes[1].center, 4, -Math.PI / 4, Math.PI);
      if (fired.smile) for (const ch of f.cheeks) emit("sparkle", ch, 3, -Math.PI / 2, Math.PI);
      break;
    case "shades":
      if (fired.smile && !still) st.glint = 0;
      if (fired.jaw) emit("sparkle", f.center, 8, -Math.PI / 2, Math.PI * 1.6);
      if (fired.brows) kick(4);
      break;
    case "bamboo":
      if (fired.jaw) emit("leaf", f.top, 16, -Math.PI / 2, Math.PI * 1.2);
      if (fired.smile) emit("leaf", f.top, 5, -Math.PI / 2, Math.PI);
      if (fired.brows) kick(5);
      break;
    case "sleepy":
      if (fired.jaw) {
        emit("z", f.top, 5, -Math.PI / 3, Math.PI / 2);
        st.pompom = { ...st.pompom, vel: st.pompom.vel + 5 };
      }
      break;
    case "hearts":
      if (fired.pucker) emit("heart", mouth, 3, -Math.PI / 2, Math.PI / 3);
      if (fired.jaw) emit("heart", mouth, 9);
      if (fired.smile) kick(3);
      break;
    case "none":
      break;
  }
  return {
    ears: [st.ears[0].angle, st.ears[1].angle],
    perk: st.perk,
    slide: st.slide,
    grow: st.grow,
    smile: e.smile,
    blink: e.blink,
    pompom: st.pompom.angle,
    glint: st.glint,
    t: still ? 0 : t,
  };
}

const noSubscribe = () => () => {};
let shareCheck: boolean | null = null;
/** Whether this browser can share files (the phone's share sheet). Checked once. */
function canShareFilesNow(): boolean {
  if (shareCheck === null) {
    try {
      const probe = new File([new Blob(["x"], { type: "image/jpeg" })], "x.jpg", { type: "image/jpeg" });
      shareCheck = Boolean(navigator.canShare?.({ files: [probe] }));
    } catch {
      shareCheck = false;
    }
  }
  return shareCheck;
}

export function PandaCamPlay() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<Tracker | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const shotsRef = useRef<Shot[]>([]);
  const countdownRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [tracking, setTracking] = useState<Tracking>("loading");
  const [faces, setFaces] = useState(0);
  const [filter, setFilter] = useState<FilterId>("panda");
  const [tint, setTint] = useState<TintId>("natural");
  const [mode, setMode] = useState<"photo" | "clip">("photo");
  const [timer, setTimer] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mirror, setMirror] = useState(true);
  const [canSwitch, setCanSwitch] = useState(false);
  const [clipType, setClipType] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [recordingSince, setRecordingSince] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [flash, setFlash] = useState(0);
  const [shots, setShots] = useState<Shot[]>([]);
  const [viewing, setViewing] = useState<Shot | null>(null);
  const reduced = usePrefersReducedMotion();

  // What the drawing loop reads without restarting.
  const live = useRef({ filter, tint, mirror, reduced });
  useEffect(() => {
    live.current = { filter, tint, mirror, reduced };
  }, [filter, tint, mirror, reduced]);
  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);

  useWakeLock(phase === "live");

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const loadFaceTracking = useCallback(() => {
    if (trackerRef.current) return;
    setTracking("loading");
    import("./tracker")
      .then(({ loadTracker }) => loadTracker())
      .then((t) => {
        trackerRef.current = t;
        setTracking("on");
      })
      .catch(() => setTracking("off"));
  }, []);

  const start = useCallback(
    async (want: "user" | "environment") => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setPhase("insecure");
        return;
      }
      setPhase("starting");
      stopStream();
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: want }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        const name = e instanceof DOMException ? e.name : "";
        setPhase(
          name === "NotAllowedError" || name === "SecurityError"
            ? "denied"
            : name === "NotReadableError" || name === "AbortError"
              ? "busy"
              : "nocamera",
        );
        return;
      }
      streamRef.current = stream;
      const settings = stream.getVideoTracks()[0]?.getSettings();
      setMirror(settings?.facingMode !== "environment" && want === "user");
      setFacing(want);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      setPhase("live");
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => setCanSwitch(list.filter((d) => d.kind === "videoinput").length > 1))
        .catch(() => {});
      setClipType(
        typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype
          ? pickClipType((t) => MediaRecorder.isTypeSupported(t))
          : null,
      );
      loadFaceTracking();
    },
    [loadFaceTracking, stopStream],
  );

  // Clean up everything when leaving the page.
  useEffect(
    () => () => {
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      if (countdownRef.current) window.clearInterval(countdownRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      trackerRef.current?.close();
      trackerRef.current = null;
      shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    },
    [],
  );

  // The drawing loop.
  useEffect(() => {
    if (phase !== "live") return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const colors = readCamColors(document.documentElement);
    const rand = rng(Date.now() & 0xffff);
    let smoothed: Point[][] = [];
    let blends: Record<string, number>[] = [];
    let frames: FaceFrame[] = [];
    let framePoints: Point[][] = [];
    // The 3D filters (WebGL); null on devices without it, which keep the 2D ones.
    let renderer3d: FaceRenderer | null | undefined;
    let states: FaceState[] = [];
    let particles: Particle[] = [];
    let lastVideoTime = -1;
    let lastNow = performance.now();
    let shownFaces = -1;
    let raf = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      if (video.readyState < 2 || !video.videoWidth) return;
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const { filter: fid, tint: tid, mirror: mir, reduced: still } = live.current;
      const tracker = trackerRef.current;
      if (tracker && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        try {
          const found = tracker.detect(video, now);
          const raw = found.map((f) => toPixels(f.points, w, h, mir));
          smoothed = smoothFaces(smoothed, raw, SMOOTH);
          blends = found.map((f) => f.blend);
          const pairs = smoothed.map((pts) => [pts, faceFrame(pts)] as const).filter((x): x is readonly [Point[], FaceFrame] => x[1] !== null);
          frames = pairs.map((x) => x[1]);
          framePoints = pairs.map((x) => x[0]);
        } catch {
          frames = [];
          framePoints = [];
        }
        if (frames.length !== shownFaces) {
          shownFaces = frames.length;
          setFaces(frames.length);
        }
      }
      if (states.length !== frames.length) states = frames.map((_, i) => states[i] ?? newFaceState());
      const t = now / 1000;
      const faces = frames.map((f, i) => {
        const st = states[i];
        st.expr = smoothExpr(st.expr, readExpr(blends[i] ?? {}, f.mouthOpen), 0.45);
        const fx = animateFace(st, f, fid, dt, t, still, (kind, at, n, angle, spread) => {
          if (!still) burst(particles, kind, at.x, at.y, n, f.pose.unit, rand, angle, spread);
        });
        // Gentle idle marks for the sleepy and hearts filters.
        if (!still && (fid === "sleepy" || fid === "hearts")) {
          st.idle -= dt;
          if (st.idle <= 0) {
            if (fid === "sleepy") {
              const p = emitPoint(f, "z", 0);
              spawn(particles, "z", p.x, p.y, f.pose.unit, rand);
              st.idle = st.expr.blink > 0.5 ? 0.35 : 1.1;
            } else {
              const p = emitPoint(f, "heart", Math.floor(now / 900));
              spawn(particles, "heart", p.x, p.y, f.pose.unit, rand);
              st.idle = 1.2;
            }
          }
        }
        return { frame: f, fx };
      });
      particles = still ? [] : stepParticles(particles, dt);
      if (renderer3d === undefined) {
        try {
          renderer3d = new FaceRenderer();
        } catch {
          renderer3d = null;
        }
      }
      let overlay: HTMLCanvasElement | null = null;
      if (renderer3d && fid !== "none" && faces.length) {
        try {
          overlay = renderer3d.render(faces.map((f, i) => ({ ...f, points: framePoints[i] })), fid, w, h, colors);
        } catch {
          renderer3d = null;
        }
      }
      drawScene(ctx, video, { w, h, mirror: mir, tint: tid, filter: fid, faces, particles, colors, still, overlay });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  // Clip clock.
  useEffect(() => {
    if (recordingSince === null) return;
    const id = window.setInterval(() => setElapsed(performance.now() - recordingSince), 200);
    return () => window.clearInterval(id);
  }, [recordingSince]);

  const addShot = useCallback((blob: Blob, kind: Shot["kind"], type: string) => {
    const url = URL.createObjectURL(blob);
    const shot: Shot = { id: Date.now() + Math.random(), url, type, name: fileName(type, new Date()), kind };
    setShots((list) => [shot, ...list]);
  }, []);

  const takePhoto = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    playSound("shutter");
    if (!live.current.reduced) setFlash((n) => n + 1);
    canvas.toBlob((blob) => blob && addShot(blob, "photo", "image/jpeg"), "image/jpeg", 0.92);
  }, [addShot]);

  const stopClip = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const startClip = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !clipType) return;
    const stream = canvas.captureStream(30);
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, { mimeType: clipType, videoBitsPerSecond: 2_500_000 });
    } catch {
      return;
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const auto = window.setTimeout(() => rec.state === "recording" && rec.stop(), MAX_CLIP_MS);
    rec.onstop = () => {
      window.clearTimeout(auto);
      stream.getTracks().forEach((t) => t.stop());
      setRecordingSince(null);
      setElapsed(0);
      recorderRef.current = null;
      const type = (rec.mimeType || clipType).split(";")[0];
      if (chunks.length) addShot(new Blob(chunks, { type }), "clip", type);
      playSound("beep");
    };
    recorderRef.current = rec;
    rec.start(250);
    playSound("beep");
    setRecordingSince(performance.now());
  }, [addShot, clipType]);

  const shutter = useCallback(() => {
    if (recordingSince !== null) {
      stopClip();
      return;
    }
    if (count !== null) {
      // Pressing again cancels the countdown.
      if (countdownRef.current) window.clearInterval(countdownRef.current);
      countdownRef.current = null;
      setCount(null);
      return;
    }
    const go = mode === "photo" ? takePhoto : startClip;
    if (!timer) {
      go();
      return;
    }
    let n = 3;
    setCount(n);
    playSound("beep");
    countdownRef.current = window.setInterval(() => {
      n -= 1;
      if (n <= 0) {
        if (countdownRef.current) window.clearInterval(countdownRef.current);
        countdownRef.current = null;
        setCount(null);
        go();
      } else {
        setCount(n);
        playSound("beep");
      }
    }, 1000);
  }, [count, mode, recordingSince, startClip, stopClip, takePhoto, timer]);

  // Stop recording if the tab is hidden.
  useEffect(() => {
    const onHide = () => document.hidden && stopClip();
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [stopClip]);

  const removeShot = (shot: Shot) => {
    URL.revokeObjectURL(shot.url);
    setShots((list) => list.filter((s) => s.id !== shot.id));
    setViewing(null);
  };

  const shareShot = async (shot: Shot) => {
    try {
      const blob = await fetch(shot.url).then((r) => r.blob());
      const file = new File([blob], shot.name, { type: shot.type });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Panda Cam" });
    } catch {
      // Cancelled or not allowed: nothing to do.
    }
  };
  const canShareFiles = useSyncExternalStore(noSubscribe, canShareFilesNow, () => false);

  const busy = count !== null || recordingSince !== null;
  const status =
    phase !== "live"
      ? ""
      : tracking === "loading"
        ? "Loading face tracking…"
        : tracking === "off"
          ? "Face tracking isn't available on this device, so filters are off. Tints still work."
          : filter === "none"
            ? "No filter."
            : faces === 0
              ? "Look at the camera to put the panda on."
              : `${faces === 1 ? "Panda on." : `${faces} pandas on.`} ${FILTERS.find((f) => f.id === filter)?.hint ?? ""}`;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link href="/games/panda-cam" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden="true" />
          Panda Cam
        </Link>
        {phase === "live" && canSwitch && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void start(facing === "user" ? "environment" : "user")}
          >
            <SwitchCamera aria-hidden="true" />
            Switch Camera
          </Button>
        )}
      </div>

      <div className="relative mx-auto overflow-hidden rounded-[1.75rem] bg-foreground shadow-clay">
        <video ref={videoRef} playsInline muted className="hidden" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          aria-label={phase === "live" ? `Camera picture with the ${FILTERS.find((f) => f.id === filter)?.name} filter` : undefined}
          role="img"
          className={cn(
            "mx-auto block h-auto max-h-[calc(100svh-19rem)] w-auto max-w-full",
            phase !== "live" && "hidden",
          )}
        />
        {phase !== "live" && (
          <div className="flex aspect-[4/3] max-h-[calc(100svh-19rem)] w-full flex-col items-center justify-center gap-4 p-6 text-center text-background">
            <StartPanel phase={phase} onStart={() => void start(facing)} />
          </div>
        )}
        {count !== null && (
          <div
            aria-live="assertive"
            className="pointer-events-none absolute inset-0 grid place-items-center text-[min(28vw,10rem)] font-black text-(--pc-white) [text-shadow:0_4px_24px_rgb(0_0_0/0.45)]"
          >
            {count}
          </div>
        )}
        {flash > 0 && (
          <div key={flash} aria-hidden="true" className="bp-cam-flash pointer-events-none absolute inset-0 bg-(--pc-white)" />
        )}
        {recordingSince !== null && (
          <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-(--pc-black)/70 px-3 py-1.5 text-sm font-bold text-(--pc-white) tabular-nums">
            <span className="size-2.5 rounded-full bg-destructive" aria-hidden="true" />
            {clipClock(elapsed)} / {clipClock(MAX_CLIP_MS)}
          </div>
        )}
      </div>

      {phase === "live" && (
        <>
          <p className="mt-3 flex min-h-6 items-center justify-center gap-2 text-center text-sm text-muted-foreground" aria-live="polite">
            {tracking === "loading" && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {status}
          </p>

          <div className="mt-3 flex items-center justify-center gap-3 sm:gap-5">
            <div className="flex rounded-full bg-muted p-1" role="radiogroup" aria-label="Capture">
              <ModeButton active={mode === "photo"} disabled={busy} onClick={() => setMode("photo")} icon={<Camera aria-hidden="true" />} label="Photo" />
              {clipType && (
                <ModeButton active={mode === "clip"} disabled={busy} onClick={() => setMode("clip")} icon={<Video aria-hidden="true" />} label="Clip" />
              )}
            </div>
            <button
              type="button"
              onClick={shutter}
              aria-label={
                recordingSince !== null
                  ? "Stop recording"
                  : count !== null
                    ? "Cancel the timer"
                    : mode === "photo"
                      ? "Take a photo"
                      : "Record a clip"
              }
              className="grid size-18 shrink-0 place-items-center rounded-full border-4 border-foreground bg-background shadow-puffy transition-transform outline-none focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95 motion-reduce:transition-none"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "block transition-[width,height,border-radius] duration-200 motion-reduce:transition-none",
                  recordingSince !== null
                    ? "size-6 rounded-md bg-destructive"
                    : mode === "clip"
                      ? "size-12 rounded-full bg-destructive"
                      : "size-12 rounded-full bg-primary",
                )}
              />
            </button>
            <Button
              variant={timer ? "default" : "outline"}
              size="icon-lg"
              aria-pressed={timer}
              aria-label="3-second timer"
              disabled={busy}
              onClick={() => setTimer((t) => !t)}
            >
              <Timer aria-hidden="true" />
            </Button>
          </div>

          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-bold">Filter</legend>
            <Chips items={FILTERS} value={filter} onChange={(v) => setFilter(v as FilterId)} />
          </fieldset>
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-bold">Colour</legend>
            <Chips items={TINTS} value={tint} onChange={(v) => setTint(v as TintId)} />
          </fieldset>

          <section className="mt-6" aria-label="Your photos and clips">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <ImageIcon className="size-4" aria-hidden="true" />
              Your shots
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Kept in this tab only until you download them.
            </p>
            {shots.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nothing yet. Press the big button to take one.</p>
            ) : (
              <ul className="mt-3 flex gap-3 overflow-x-auto pb-2">
                {shots.map((s) => (
                  <li key={s.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewing(s)}
                      aria-label={`Open ${s.kind === "photo" ? "photo" : "clip"} ${s.name}`}
                      className="relative block size-24 overflow-hidden rounded-2xl bg-muted shadow-clay outline-none focus-visible:ring-4 focus-visible:ring-ring/50"
                    >
                      {s.kind === "photo" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.url} alt="" className="size-full object-cover" />
                      ) : (
                        <>
                          <video src={s.url} muted playsInline preload="metadata" className="size-full object-cover" />
                          <Film className="absolute right-1.5 bottom-1.5 size-5 rounded bg-(--pc-black)/70 p-0.5 text-(--pc-white)" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-2xl">
          {viewing && (
            <>
              <DialogTitle>{viewing.kind === "photo" ? "Photo" : "Clip"}</DialogTitle>
              <DialogDescription className="sr-only">{viewing.name}</DialogDescription>
              {viewing.kind === "photo" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={viewing.url} alt="Your Panda Cam photo" className="max-h-[60svh] w-full rounded-xl object-contain" />
              ) : (
                <video src={viewing.url} controls autoPlay loop playsInline className="max-h-[60svh] w-full rounded-xl bg-(--pc-black)" />
              )}
              <div className="flex flex-wrap gap-2">
                <a href={viewing.url} download={viewing.name} className={buttonVariants()}>
                  <Download aria-hidden="true" />
                  Download
                </a>
                {canShareFiles && (
                  <Button variant="outline" onClick={() => void shareShot(viewing)}>
                    <Share2 aria-hidden="true" />
                    Share
                  </Button>
                )}
                <Button variant="ghost" onClick={() => removeShot(viewing)}>
                  <Trash2 aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StartPanel({ phase, onStart }: { phase: Phase; onStart: () => void }) {
  if (phase === "starting")
    return (
      <>
        <Loader2 className="size-8 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <p className="font-bold">Waiting for the camera…</p>
        <p className="max-w-sm text-sm opacity-80">If your browser asks, choose Allow.</p>
      </>
    );
  const copy: Record<Exclude<Phase, "starting" | "live">, { title: string; body: string; button: string | null }> = {
    idle: {
      title: "Turn on your camera to start",
      body: "Your browser will ask to use the camera. The picture stays on this device: nothing is uploaded.",
      button: "Turn On Camera",
    },
    denied: {
      title: "Camera access is blocked",
      body: "Allow the camera for this site (the camera or lock icon next to the address), then try again.",
      button: "Try Again",
    },
    nocamera: {
      title: "No camera found",
      body: "Connect a camera, or open Panda Cam on a phone or laptop with one.",
      button: "Try Again",
    },
    busy: {
      title: "The camera is busy",
      body: "Another app or tab may be using it. Close it, then try again.",
      button: "Try Again",
    },
    insecure: {
      title: "The camera needs a secure page",
      body: "Browsers only allow the camera on https pages. Open babypandas.vercel.app to use Panda Cam.",
      button: null,
    },
  };
  const c = copy[phase as keyof typeof copy];
  return (
    <>
      <Camera className="size-10" aria-hidden="true" />
      <p className="text-lg font-bold">{c.title}</p>
      <p className="max-w-sm text-sm opacity-80">{c.body}</p>
      {c.button && (
        <Button size="lg" onClick={onStart} className="mt-1">
          {phase === "idle" ? <Camera aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
          {c.button}
        </Button>
      )}
    </>
  );
}

function ModeButton({
  active,
  disabled,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold outline-none focus-visible:ring-4 focus-visible:ring-ring/50 disabled:opacity-50 [&_svg]:size-4",
        active ? "bg-background shadow-clay" : "text-muted-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function Chips({
  items,
  value,
  onChange,
}: {
  items: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          onClick={() => onChange(it.id)}
          className={cn(
            "h-11 rounded-full px-4 text-sm font-bold outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring/50 motion-reduce:transition-none",
            value === it.id ? "bg-primary text-primary-foreground shadow-puffy" : "bg-muted hover:bg-muted/70",
          )}
        >
          {it.name}
        </button>
      ))}
    </div>
  );
}
