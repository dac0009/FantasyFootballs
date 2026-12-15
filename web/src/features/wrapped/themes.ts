import type { CSSProperties } from "react";

/**
 * One palette per owner (the pipeline hands out theme 0–11, unique per owner).
 * Each wrap is a box of keepsakes: `bg` is the backdrop, `paper`/`paperInk`
 * are the keepsakes themselves, `hot` is the one loud color, `cool` the second.
 */
export interface Theme { name: string; bg: string; deep: string; ink: string; paper: string; paperInk: string; hot: string; cool: string }

export const THEMES: Theme[] = [
  { name: "Gridiron", bg: "#0f5a3c", deep: "#0a3d29", ink: "#f4eedb", paper: "#f6f0dc", paperInk: "#1d2a22", hot: "#f2c230", cool: "#9ad1b0" },
  { name: "Grape", bg: "#3b1d5e", deep: "#27123f", ink: "#f8ecff", paper: "#fbf3ff", paperInk: "#2a1540", hot: "#ff8fb1", cool: "#b9a3ff" },
  { name: "Cobalt", bg: "#1f3fbf", deep: "#142a85", ink: "#eef2ff", paper: "#f4f6ff", paperInk: "#101b4d", hot: "#ffd23f", cool: "#8ad7ff" },
  { name: "Cherry", bg: "#a3122a", deep: "#6f0b1c", ink: "#fff1e6", paper: "#fff6ec", paperInk: "#3d0710", hot: "#ffe3a3", cool: "#ffb3a7" },
  { name: "Lagoon", bg: "#0b6b6f", deep: "#064649", ink: "#ecfffb", paper: "#f2fffc", paperInk: "#06343a", hot: "#ffb4a2", cool: "#7fe3d6" },
  { name: "Mustard", bg: "#d9a400", deep: "#a67d00", ink: "#1b1a14", paper: "#fff8e1", paperInk: "#1b1a14", hot: "#2440ff", cool: "#ffe680" },
  { name: "Midnight", bg: "#14213d", deep: "#0b1427", ink: "#f1f3f8", paper: "#f5f2ea", paperInk: "#14213d", hot: "#fca311", cool: "#7f9cd6" },
  { name: "Mint", bg: "#9fe2bf", deep: "#6cc79a", ink: "#0d2b24", paper: "#f3fff8", paperInk: "#0d2b24", hot: "#e4572e", cool: "#2a7f62" },
  { name: "Plum", bg: "#5b2a49", deep: "#3c1b30", ink: "#fdeef6", paper: "#fff5fa", paperInk: "#3a1a2f", hot: "#9be564", cool: "#e7a3c9" },
  { name: "Sky", bg: "#6ec3f4", deep: "#3a9fd8", ink: "#0e2a42", paper: "#f4fbff", paperInk: "#0e2a42", hot: "#ff4f79", cool: "#ffffff" },
  { name: "Slate", bg: "#3a3f4b", deep: "#262a33", ink: "#f0f1f4", paper: "#f3f1ec", paperInk: "#262a33", hot: "#ff9f1c", cool: "#9fb4c7" },
  { name: "Tangerine", bg: "#ff6b1a", deep: "#d94e00", ink: "#1a1a40", paper: "#fff7ef", paperInk: "#1a1a40", hot: "#fff275", cool: "#1a1a40" },
];

/** The league tape: colors that belong to no single owner. */
export const LEAGUE_THEME: Theme = { name: "League", bg: "#12355b", deep: "#0b2340", ink: "#f6f1e4", paper: "#f6f1e4", paperInk: "#12355b", hot: "#ff5d73", cool: "#f7d06b" };

export function themeFor(index: number | null | undefined): Theme {
  return index == null ? LEAGUE_THEME : THEMES[((index % THEMES.length) + THEMES.length) % THEMES.length];
}

export function themeStyle(theme: Theme): CSSProperties {
  return {
    "--w-bg": theme.bg, "--w-deep": theme.deep, "--w-ink": theme.ink, "--w-paper": theme.paper,
    "--w-paper-ink": theme.paperInk, "--w-hot": theme.hot, "--w-cool": theme.cool,
  } as CSSProperties;
}
