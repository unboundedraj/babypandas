/** Built-in pictures: original artwork made for babypandas (no third-party licences). */
export const PICTURES = [
  { id: "bamboo-sunset", name: "Bamboo Sunset", src: "/puzzles/bamboo-sunset.svg" },
  { id: "patchwork", name: "Patchwork Panda", src: "/puzzles/patchwork.svg" },
  { id: "night-sky", name: "Night Sky", src: "/puzzles/night-sky.svg" },
  { id: "game-night", name: "Game Night", src: "/puzzles/game-night.svg" },
] as const;

export type PictureId = (typeof PICTURES)[number]["id"];
export const UPLOAD_ID = "upload";
/** Where an uploaded (already cropped) picture waits for the play page, in this tab only. */
export const UPLOAD_STORAGE_KEY = "babypandas:puzzle-upload";

export const pictureById = (id: string | null) => PICTURES.find((p) => p.id === id);
