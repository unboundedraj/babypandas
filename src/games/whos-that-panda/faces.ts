/**
 * The 24 pandas of Who's That Panda?, the questions about them, and the
 * answers. Plain TypeScript (no React), shared by the engine, the bot and the
 * room server.
 */

export type Hat = "none" | "beanie" | "bow" | "leaf";
export type Scarf = "none" | "blue" | "pink" | "mint" | "amber";
export type Mood = "happy" | "sleepy" | "surprised";

export interface Face {
  id: number;
  name: string;
  hat: Hat;
  scarf: Scarf;
  mood: Mood;
  glasses: boolean;
  freckles: boolean;
  bamboo: boolean;
}

const NAMES = [
  "Mochi", "Bao", "Tofu", "Noodle", "Sesame", "Lychee", "Peanut", "Biscuit",
  "Pebble", "Maple", "Pudding", "Kiwi", "Olive", "Nori", "Sprout", "Ginger",
  "Clover", "Waffle", "Taro", "Button", "Pepper", "Hazel", "Juniper", "Dumpling",
] as const;
const HATS: Hat[] = ["none", "beanie", "bow", "leaf"];
const SCARVES: Scarf[] = ["none", "blue", "pink", "mint", "amber"];
const MOODS: Mood[] = ["happy", "sleepy", "surprised"];

/** Every panda differs from every other in at least one way (tested). */
export const FACES: readonly Face[] = NAMES.map((name, i) => ({
  id: i,
  name,
  hat: HATS[i % 4],
  mood: MOODS[Math.floor(i / 4) % 3],
  scarf: SCARVES[(i * 3 + Math.floor(i / 8)) % 5],
  glasses: (i * 5 + Math.floor(i / 12)) % 7 < 3,
  freckles: (i * 11 + 2) % 5 < 2,
  bamboo: (i * 7 + Math.floor(i / 6)) % 6 < 2,
}));

export interface Question {
  id: string;
  text: string;
  /** Short form for chips. */
  label: string;
  group: "Head" | "Face" | "Scarf" | "Other";
  test: (f: Face) => boolean;
}

export const QUESTIONS: readonly Question[] = [
  { id: "hat", label: "Anything on its head?", text: "Is your panda wearing anything on its head?", group: "Head", test: (f) => f.hat !== "none" },
  { id: "beanie", label: "Beanie?", text: "Is your panda wearing a beanie?", group: "Head", test: (f) => f.hat === "beanie" },
  { id: "bow", label: "Bow?", text: "Is your panda wearing a bow?", group: "Head", test: (f) => f.hat === "bow" },
  { id: "leaf", label: "Leaf on its head?", text: "Does your panda have a leaf on its head?", group: "Head", test: (f) => f.hat === "leaf" },
  { id: "glasses", label: "Glasses?", text: "Is your panda wearing glasses?", group: "Face", test: (f) => f.glasses },
  { id: "freckles", label: "Freckles?", text: "Does your panda have freckles?", group: "Face", test: (f) => f.freckles },
  { id: "happy", label: "Smiling?", text: "Is your panda smiling?", group: "Face", test: (f) => f.mood === "happy" },
  { id: "sleepy", label: "Sleepy?", text: "Does your panda look sleepy?", group: "Face", test: (f) => f.mood === "sleepy" },
  { id: "surprised", label: "Surprised?", text: "Does your panda look surprised?", group: "Face", test: (f) => f.mood === "surprised" },
  { id: "scarf", label: "Any scarf?", text: "Is your panda wearing a scarf?", group: "Scarf", test: (f) => f.scarf !== "none" },
  { id: "blue", label: "Blue scarf?", text: "Is your panda wearing a blue scarf?", group: "Scarf", test: (f) => f.scarf === "blue" },
  { id: "pink", label: "Pink scarf?", text: "Is your panda wearing a pink scarf?", group: "Scarf", test: (f) => f.scarf === "pink" },
  { id: "mint", label: "Mint scarf?", text: "Is your panda wearing a mint scarf?", group: "Scarf", test: (f) => f.scarf === "mint" },
  { id: "amber", label: "Amber scarf?", text: "Is your panda wearing an amber scarf?", group: "Scarf", test: (f) => f.scarf === "amber" },
  { id: "bamboo", label: "Holding bamboo?", text: "Is your panda holding bamboo?", group: "Other", test: (f) => f.bamboo },
  { id: "a-m", label: "Name from A to M?", text: "Does your panda's name start with a letter from A to M?", group: "Other", test: (f) => f.name[0] <= "M" },
];

export const questionById = (id: string) => QUESTIONS.find((q) => q.id === id) ?? null;
export const faceById = (id: number) => FACES[id];
