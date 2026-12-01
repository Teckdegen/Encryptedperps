import type { CSSProperties } from "react";

/** Terminal palette: the brand's charcoal / paper / mist / stone, green-red only for direction. */
export const T = {
  bg: "#161616",
  panel: "#1d1d1d",
  raised: "#2a2a2a",
  line: "rgba(245,242,238,0.08)",
  paper: "#f5f2ee",
  stone: "#e3deda",
  mist: "#b8b2ac",
  dim: "#7d7771",
  long: "#3ecf8e",
  short: "#f0616d",
} as const;

export const themeVars = {
  "--bg": T.bg,
  "--panel": T.panel,
  "--raised": T.raised,
  "--line": T.line,
  "--paper": T.paper,
  "--stone": T.stone,
  "--mist": T.mist,
  "--dim": T.dim,
  "--long": T.long,
  "--short": T.short,
} as CSSProperties;
