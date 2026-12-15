import { ImageResponse } from "next/og";
import { site } from "@/lib/site";

export const alt = "babypandas: free games to play with friends in seconds, no signup";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#1d1f26";
const PAPER = "#fcfaf6";
const BLUE = "#2f5fe0";
const PINK = "#d63f86";

export default function OpengraphImage() {
  const cell = { width: 110, height: 110, borderRadius: 26, background: "#eef0f6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 76, fontWeight: 800 };
  const board = ["X", "O", "O", "X", "X", "", "X", "", "O"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, padding: 72, alignItems: "center", justifyContent: "space-between", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 620 }}>
          <div style={{ display: "flex", alignItems: "flex-end", fontSize: 44, fontWeight: 800, color: INK }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", justifyContent: "space-between", margin: "0 -6px -4px -6px" }}>
                <div style={{ width: 20, height: 20, borderRadius: 99, background: INK }} />
                <div style={{ width: 20, height: 20, borderRadius: 99, background: INK }} />
              </div>
              <span>baby</span>
            </div>
            <span style={{ color: BLUE }}>pandas</span>
          </div>
          <div style={{ marginTop: 40, fontSize: 76, fontWeight: 800, lineHeight: 1.05, color: INK, display: "flex", flexDirection: "column" }}>
            <span>Play with friends</span>
            <span>in seconds.</span>
            <span style={{ color: BLUE }}>No signup.</span>
          </div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#5b5f6b" }}>{`Free games for 1 to 16 players · ${site.name}`}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, padding: 28, background: "white", borderRadius: 44, border: "2px solid #e6e2da" }}>
          {[0, 1, 2].map((row) => (
            <div key={row} style={{ display: "flex", gap: 18 }}>
              {[0, 1, 2].map((col) => {
                const i = row * 3 + col;
                const m = board[i];
                return (
                  <div key={i} style={{ ...cell, color: m === "X" ? BLUE : PINK, background: [0, 3, 6].includes(i) ? "#fbe3ee" : "#eef0f6" }}>
                    {m}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
