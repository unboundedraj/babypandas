"use client";

import { ContactShadows, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { useRef } from "react";
import * as THREE from "three";

/** Fixed toy colours (the scene sits on a transparent canvas, so it works on both themes). */
const C = {
  fur: "#f7f5f0",
  ink: "#20222a",
  blue: "#2f6bea",
  pink: "#e0468f",
  mint: "#2fb39a",
  amber: "#f0a23b",
  table: "#efe9df",
  leg: "#d9cfbf",
  mat: "#d9e4fb",
  board: "#ffffff",
  line: "#c8ccd8",
  cheek: "#f4b6cf",
};

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Camera keyframes along the scroll: wide → orbit right → orbit left → above → dive into the board. */
const TIMES = [0, 0.3, 0.5, 0.7, 0.9, 1];
const CAMERA = new THREE.CatmullRomCurve3([v(0, 7.4, 21.5), v(10.5, 6.5, 8.5), v(-9.5, 7.5, 7.5), v(-1.2, 11.5, 4.2), v(-0.6, 4.4, 0.9), v(-0.6, 1.7, 0.2)]);
const LOOK = new THREE.CatmullRomCurve3([v(0, 4.2, -1), v(0, 0.9, -1), v(0, 0.6, -0.5), v(0, 0, 0), v(-0.6, 0, 0), v(-0.6, 0, 0)]);

const smooth = (x: number) => x * x * (3 - 2 * x);

/** Map scroll progress (0–1) to a curve parameter, easing between keyframes. */
function curveParam(p: number) {
  const clamped = Math.min(1, Math.max(0, p));
  let k = 0;
  while (k < TIMES.length - 2 && clamped > TIMES[k + 1]) k++;
  const local = (clamped - TIMES[k]) / (TIMES[k + 1] - TIMES[k]);
  return (k + smooth(Math.min(1, Math.max(0, local)))) / (TIMES.length - 1);
}

/** The finished game shown on the board: X forks and wins down the left column. */
const MOVES: { cell: number; mark: "x" | "o"; at: number }[] = [
  { cell: 4, mark: "x", at: -1 },
  { cell: 1, mark: "o", at: -1 },
  { cell: 0, mark: "x", at: 0.6 },
  { cell: 8, mark: "o", at: 0.64 },
  { cell: 6, mark: "x", at: 0.68 },
  { cell: 2, mark: "o", at: 0.72 },
  { cell: 3, mark: "x", at: 0.76 },
];
const WIN_AT = 0.8;
const cellPos = (i: number): [number, number, number] => [((i % 3) - 1) * 1.2, 0.36, (Math.floor(i / 3) - 1) * 1.2];

function Rounded({ args, position, rotation, color, radius = 0.12 }: { args: [number, number, number]; position: [number, number, number]; rotation?: [number, number, number]; color: string; radius?: number }) {
  return (
    <RoundedBox args={args} radius={radius} smoothness={4} position={position} rotation={rotation} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.55} />
    </RoundedBox>
  );
}

function Panda() {
  const head = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    if (head.current) {
      // Look a little toward the camera, with a slow idle sway.
      const toward = Math.atan2(camera.position.x, camera.position.z + 4.4) * 0.35;
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, toward + Math.sin(t * 0.6) * 0.06, 0.05);
      head.current.rotation.z = Math.sin(t * 0.8) * 0.03;
    }
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012;
  });
  return (
    <group position={[0, 0, -4.5]}>
      <group ref={body}>
        <Rounded args={[3.1, 3.2, 2.6]} position={[0, -0.2, 0]} color={C.fur} radius={0.7} />
        <Rounded args={[3.12, 1.1, 2.62]} position={[0, 0.9, 0]} color={C.ink} radius={0.45} />
        {/* arms resting on the table */}
        <Rounded args={[0.95, 0.9, 2.4]} position={[-1.55, 0.45, 1.15]} rotation={[0.18, 0.12, 0]} color={C.ink} radius={0.4} />
        <Rounded args={[0.95, 0.9, 2.4]} position={[1.55, 0.45, 1.15]} rotation={[0.18, -0.12, 0]} color={C.ink} radius={0.4} />
      </group>
      <group ref={head} position={[0, 2.75, 0.2]}>
        <Rounded args={[3.1, 2.7, 2.6]} position={[0, 0, 0]} color={C.fur} radius={0.85} />
        <Rounded args={[0.95, 0.95, 0.6]} position={[-1.25, 1.25, -0.1]} color={C.ink} radius={0.4} />
        <Rounded args={[0.95, 0.95, 0.6]} position={[1.25, 1.25, -0.1]} color={C.ink} radius={0.4} />
        <Rounded args={[0.72, 0.9, 0.2]} position={[-0.62, 0.08, 1.26]} rotation={[0, 0, 0.35]} color={C.ink} radius={0.09} />
        <Rounded args={[0.72, 0.9, 0.2]} position={[0.62, 0.08, 1.26]} rotation={[0, 0, -0.35]} color={C.ink} radius={0.09} />
        <mesh position={[-0.58, 0.16, 1.38]}>
          <sphereGeometry args={[0.15, 16, 16]} />
          <meshStandardMaterial color={C.fur} />
        </mesh>
        <mesh position={[0.58, 0.16, 1.38]}>
          <sphereGeometry args={[0.15, 16, 16]} />
          <meshStandardMaterial color={C.fur} />
        </mesh>
        <mesh position={[-0.56, 0.15, 1.5]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial color={C.ink} />
        </mesh>
        <mesh position={[0.56, 0.15, 1.5]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial color={C.ink} />
        </mesh>
        <Rounded args={[0.42, 0.26, 0.2]} position={[0, -0.42, 1.3]} color={C.ink} radius={0.1} />
        <Rounded args={[0.5, 0.26, 0.1]} position={[-0.98, -0.5, 1.22]} color={C.cheek} radius={0.1} />
        <Rounded args={[0.5, 0.26, 0.1]} position={[0.98, -0.5, 1.22]} color={C.cheek} radius={0.1} />
      </group>
    </group>
  );
}

function Pawn({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.3, 0.2, 24]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.22, 0.5, 24]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.75, 0]} castShadow>
        <sphereGeometry args={[0.17, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
    </group>
  );
}

function Die({ position, rotation }: { position: [number, number, number]; rotation: [number, number, number] }) {
  const pips: [number, number][] = [
    [-0.17, -0.17],
    [0.17, 0.17],
    [0, 0],
    [-0.17, 0.17],
    [0.17, -0.17],
  ];
  return (
    <group position={position} rotation={rotation}>
      <Rounded args={[0.7, 0.7, 0.7]} position={[0, 0, 0]} color="#ffffff" radius={0.14} />
      {pips.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.355, z]}>
          <sphereGeometry args={[0.065, 12, 12]} />
          <meshStandardMaterial color={C.ink} />
        </mesh>
      ))}
    </group>
  );
}

function Piece({ cell, mark, at, progress }: { cell: number; mark: "x" | "o"; at: number; progress: MotionValue<number> }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const target = progress.get() >= at ? 1 : 0;
    const s = THREE.MathUtils.damp(ref.current.scale.x, target, 14, delta);
    ref.current.scale.setScalar(Math.max(0.0001, s));
  });
  return (
    <group ref={ref} position={cellPos(cell)} scale={at < 0 ? 1 : 0.0001}>
      {mark === "x" ? (
        <>
          <Rounded args={[0.95, 0.2, 0.24]} position={[0, 0, 0]} rotation={[0, Math.PI / 4, 0]} color={C.blue} radius={0.08} />
          <Rounded args={[0.95, 0.2, 0.24]} position={[0, 0, 0]} rotation={[0, -Math.PI / 4, 0]} color={C.blue} radius={0.08} />
        </>
      ) : (
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.34, 0.11, 18, 40]} />
          <meshStandardMaterial color={C.pink} roughness={0.45} />
        </mesh>
      )}
    </group>
  );
}

function WinLine({ progress }: { progress: MotionValue<number> }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const target = progress.get() >= WIN_AT ? 1 : 0;
    ref.current.scale.z = Math.max(0.0001, THREE.MathUtils.damp(ref.current.scale.z, target, 10, delta));
  });
  return (
    <mesh ref={ref} position={[-1.2, 0.5, 0]} scale={[1, 1, 0.0001]}>
      <boxGeometry args={[0.16, 0.08, 3.4]} />
      <meshStandardMaterial color={C.pink} emissive={C.pink} emissiveIntensity={0.6} />
    </mesh>
  );
}

function Table({ progress }: { progress: MotionValue<number> }) {
  return (
    <group>
      <Rounded args={[8, 0.5, 7.4]} position={[0, -0.25, 0]} color={C.table} radius={0.22} />
      {[
        [-3.4, -3],
        [3.4, -3],
        [-3.4, 3],
        [3.4, 3],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, -1.85, z]} castShadow>
          <cylinderGeometry args={[0.2, 0.16, 2.8, 16]} />
          <meshStandardMaterial color={C.leg} roughness={0.7} />
        </mesh>
      ))}
      <Rounded args={[5, 0.06, 5]} position={[0, 0.03, 0]} color={C.mat} radius={0.03} />
      {/* board */}
      <Rounded args={[3.7, 0.22, 3.7]} position={[0, 0.17, 0]} color={C.board} radius={0.1} />
      {[-0.6, 0.6].map((o) => (
        <group key={o}>
          <mesh position={[o, 0.29, 0]}>
            <boxGeometry args={[0.07, 0.03, 3.3]} />
            <meshStandardMaterial color={C.line} />
          </mesh>
          <mesh position={[0, 0.29, o]}>
            <boxGeometry args={[3.3, 0.03, 0.07]} />
            <meshStandardMaterial color={C.line} />
          </mesh>
        </group>
      ))}
      {MOVES.map((m) => (
        <Piece key={m.cell} {...m} progress={progress} />
      ))}
      <WinLine progress={progress} />
      {/* props around the board */}
      <Die position={[3.05, 0.36, 1.9]} rotation={[0, 0.5, 0]} />
      <Die position={[2.55, 0.36, 2.75]} rotation={[0, -0.3, 0]} />
      <Pawn position={[-3.1, 0, 1.4]} color={C.blue} />
      <Pawn position={[-2.6, 0, 2.15]} color={C.pink} />
      <Pawn position={[-3.25, 0, 2.55]} color={C.mint} />
      <Pawn position={[-2.45, 0, 2.95]} color={C.amber} />
      {/* a phone for pass and play */}
      <group position={[2.85, 0.07, -1.3]} rotation={[0, -0.35, 0]}>
        <Rounded args={[1.05, 0.12, 1.95]} position={[0, 0, 0]} color={C.ink} radius={0.06} />
        <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.88, 1.72]} />
          <meshBasicMaterial color="#cfe0ff" />
        </mesh>
      </group>
      {/* cards */}
      <Rounded args={[1, 0.04, 1.4]} position={[-2.75, 0.03, -1.6]} rotation={[0, 0.3, 0]} color="#ffffff" radius={0.02} />
      <Rounded args={[1, 0.04, 1.4]} position={[-2.6, 0.07, -1.45]} rotation={[0, -0.15, 0]} color={C.pink} radius={0.02} />
    </group>
  );
}

function Rig({ progress, still }: { progress: MotionValue<number>; still: boolean }) {
  const lookRef = useRef(new THREE.Vector3());
  const posRef = useRef(new THREE.Vector3());
  const lookNow = useRef(new THREE.Vector3(0, 4.2, -1));
  useFrame((frame, delta) => {
    const { size, pointer } = frame;
    const camera = frame.camera;
    const pos = posRef.current;
    const look = lookRef.current;
    // The still picture (reduced motion) uses the angled view from the first orbit.
    const u = curveParam(still ? 0.27 : progress.get());
    CAMERA.getPoint(u, pos);
    LOOK.getPoint(u, look);
    // Narrow screens: step back so the whole table fits early on.
    const aspect = size.width / size.height;
    if (aspect < 1.2) pos.sub(look).multiplyScalar(1 + (1.2 - aspect) * 0.85 * (1 - u)).add(look);
    // At the start, the hero text sits on top: move the frame up so the table shows below it.
    const heroLift = still ? 0 : (1 - Math.min(1, u * 5)) * (aspect < 1.2 ? 3.4 : 1.7);
    pos.y += heroLift;
    look.y += heroLift;
    // A little pointer parallax at the start.
    const sway = (1 - Math.min(1, u * 4)) * (still ? 0 : 1);
    pos.x += pointer.x * 0.9 * sway;
    pos.y += pointer.y * 0.5 * sway;
    const k = still ? 1 : 1 - Math.pow(0.0008, delta);
    camera.position.lerp(pos, k);
    lookNow.current.lerp(look, k);
    camera.lookAt(lookNow.current);
  });
  return null;
}

export default function SceneCanvas({ progress, active, still }: { progress: MotionValue<number>; active: boolean; still: boolean }) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      frameloop={still ? "demand" : active ? "always" : "never"}
      camera={{ fov: 34, position: [0, 7.4, 21.5], near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <hemisphereLight args={["#ffffff", "#e9e2d6", 1.1]} />
      <directionalLight position={[6, 12, 7]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-bias={-0.0005} />
      <directionalLight position={[-8, 5, -4]} intensity={0.45} color="#dbe6ff" />
      {/* rim light from behind: outlines the black parts against a dark page */}
      <directionalLight position={[0, 8, -14]} intensity={1.4} color="#ffffff" />
      <Rig progress={progress} still={still} />
      <group position={[0, 0, 0]}>
        <Panda />
        <Table progress={progress} />
      </group>
      <ContactShadows position={[0, -3.25, 0]} opacity={0.35} scale={22} blur={2.6} far={6} />
    </Canvas>
  );
}
