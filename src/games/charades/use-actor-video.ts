"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The actor's camera, sent straight to every other player's browser (WebRTC,
 * one connection per viewer). Video only: the microphone is never asked for.
 * The room server only relays the set-up messages ("signals").
 *
 * Protocol: a viewer sends `hello` to the actor (again every few seconds until
 * video arrives); the actor answers with an `offer`; the viewer replies with an
 * `answer`; both trickle `ice` candidates.
 */

/** ICE servers to use (free STUN, plus a relay login while the budget allows); kept in a ref so updates don't drop calls. */
export type IceRef = { readonly current: RTCIceServer[] };
/** Kept low so a phone can send to a whole room (up to 15 viewers). */
const MAX_BITRATE = 350_000;

export type Signal =
  | { kind: "hello" }
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | { kind: "ice"; candidate: RTCIceCandidateInit };

export type CameraState = "off" | "asking" | "on" | "blocked";
export type ViewerState = "waiting" | "connecting" | "playing" | "failed";

type SignalSink = (to: string, data: Signal) => void;
type SignalSource = (listener: (from: string, data: unknown) => void) => () => void;

function isSignal(data: unknown): data is Signal {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return d.kind === "hello" || ((d.kind === "offer" || d.kind === "answer") && typeof d.sdp === "string") || (d.kind === "ice" && typeof d.candidate === "object");
}

/** Camera for the actor: ask for it once, keep it until the turn ends. */
export function useCamera(wanted: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("off");
  const streamRef = useRef<MediaStream | null>(null);

  const start = useCallback(async () => {
    if (streamRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("blocked");
      return;
    }
    setState("asking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 20, max: 24 } },
      });
      streamRef.current = s;
      setStream(s);
      setState("on");
    } catch {
      setState("blocked");
    }
  }, []);

  useEffect(() => {
    if (wanted) return;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const id = window.setTimeout(() => {
      setStream(null);
      setState("off");
    }, 0);
    return () => window.clearTimeout(id);
  }, [wanted]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);
  return { stream, state, start };
}

async function capBitrate(sender: RTCRtpSender) {
  try {
    const params = sender.getParameters();
    params.encodings = params.encodings?.length ? params.encodings : [{}];
    params.encodings[0].maxBitrate = MAX_BITRATE;
    await sender.setParameters(params);
  } catch {
    // Not supported everywhere; the browser picks a bitrate itself.
  }
}

/** Actor side: one connection per viewer who says hello, while `stream` is live. */
export function useSendVideo(stream: MediaStream | null, ice: IceRef, send: SignalSink, subscribe: SignalSource) {
  const peers = useRef(new Map<string, RTCPeerConnection>());
  const waiting = useRef(new Set<string>());
  const offeredAt = useRef(new Map<string, number>());
  const streamRef = useRef(stream);

  const offerTo = useCallback(
    async (key: string) => {
      const s = streamRef.current;
      if (!s) {
        waiting.current.add(key);
        return;
      }
      peers.current.get(key)?.close();
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      peers.current.set(key, pc);
      offeredAt.current.set(key, Date.now());
      pc.onicecandidate = (e) => e.candidate && send(key, { kind: "ice", candidate: e.candidate.toJSON() });
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          if (peers.current.get(key) === pc) peers.current.delete(key);
        }
      };
      for (const track of s.getVideoTracks()) void capBitrate(pc.addTrack(track, s));
      try {
        await pc.setLocalDescription(await pc.createOffer());
        send(key, { kind: "offer", sdp: pc.localDescription!.sdp });
      } catch {
        pc.close();
      }
    },
    [send, ice],
  );

  useEffect(() => {
    streamRef.current = stream;
    if (stream) {
      const keys = [...waiting.current];
      waiting.current.clear();
      keys.forEach((k) => void offerTo(k));
    } else {
      peers.current.forEach((pc) => pc.close());
      peers.current.clear();
    }
  }, [stream, offerTo]);

  useEffect(
    () =>
      subscribe((from, data) => {
        if (!isSignal(data)) return;
        if (data.kind === "hello") {
          // Re-offer only when there's no live connection to this viewer (it failed or
          // closed, the viewer reloaded and the old one dropped, or no answer came in 8 seconds).
          const pc = peers.current.get(from);
          const dead = !pc || ["failed", "closed", "disconnected"].includes(pc.connectionState);
          const stuck = pc?.signalingState === "have-local-offer" && Date.now() - (offeredAt.current.get(from) ?? 0) > 8000;
          if (dead || stuck) void offerTo(from);
        } else if (data.kind === "answer") {
          const pc = peers.current.get(from);
          if (pc && pc.signalingState === "have-local-offer") void pc.setRemoteDescription({ type: "answer", sdp: data.sdp }).catch(() => {});
        } else if (data.kind === "ice") {
          void peers.current.get(from)?.addIceCandidate(data.candidate).catch(() => {});
        }
      }),
    [subscribe, offerTo],
  );

  useEffect(() => {
    const all = peers.current;
    return () => {
      all.forEach((pc) => pc.close());
      all.clear();
    };
  }, []);
}

/** Viewer side: ask the actor for video and show it. */
export function useReceiveVideo(actorKey: string | null, active: boolean, ice: IceRef, send: SignalSink, subscribe: SignalSource) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState<ViewerState>("waiting");
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const queued = useRef<RTCIceCandidateInit[]>([]);

  useEffect(() => {
    if (!active || !actorKey) return;
    let stopped = false;
    let attempts = 0;
    let createdAt = 0;
    const reset = () => {
      pcRef.current?.close();
      pcRef.current = null;
      queued.current = [];
      setStream(null);
    };
    const off = subscribe(async (from, data) => {
      if (stopped || from !== actorKey || !isSignal(data)) return;
      if (data.kind === "offer") {
        reset();
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        pcRef.current = pc;
        createdAt = Date.now();
        pc.onicecandidate = (e) => e.candidate && send(actorKey, { kind: "ice", candidate: e.candidate.toJSON() });
        pc.ontrack = (e) => setStream(e.streams[0] ?? new MediaStream([e.track]));
        pc.onconnectionstatechange = () => {
          // "Playing" only once the connection is really up, not when the track is merely announced.
          if (pc.connectionState === "connected") setState("playing");
          // A dropped connection: forget it, so the next hello asks for a new one.
          if (pc.connectionState === "failed" || pc.connectionState === "closed") {
            if (pcRef.current === pc) pcRef.current = null;
            setState("connecting");
          }
        };
        setState("connecting");
        try {
          await pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
          for (const c of queued.current.splice(0)) await pc.addIceCandidate(c).catch(() => {});
          await pc.setLocalDescription(await pc.createAnswer());
          send(actorKey, { kind: "answer", sdp: pc.localDescription!.sdp });
        } catch {
          setState("failed");
        }
      } else if (data.kind === "ice") {
        const pc = pcRef.current;
        if (pc?.remoteDescription) void pc.addIceCandidate(data.candidate).catch(() => {});
        else queued.current.push(data.candidate);
      }
    });
    // Say hello now, and again until video plays (the actor's camera may not be ready yet).
    const hello = () => {
      // Only while there's no connection yet, the last one dropped, or one hasn't connected in 10 seconds.
      const pc = pcRef.current;
      if (pc && (pc.connectionState === "connected" || Date.now() - createdAt < 10_000)) return;
      if (pc) reset();
      attempts += 1;
      if (attempts > 12) setState((s) => (s === "playing" ? s : "failed"));
      send(actorKey, { kind: "hello" });
    };
    hello();
    const id = window.setInterval(hello, 4000);
    return () => {
      stopped = true;
      off();
      window.clearInterval(id);
      reset();
      setStream(null);
      setState("waiting");
    };
  }, [actorKey, active, ice, send, subscribe]);

  return { stream, state };
}
