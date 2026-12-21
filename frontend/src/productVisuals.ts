/** Záložní SVG flakony podle parfem_id. Fotografie mapuje public/velora/products.json. */
export type VariantName =
  | "column"
  | "round"
  | "square"
  | "barrel"
  | "arch"
  | "teardrop"
  | "oval"
  | "hexagon";

export type PaletteName = "noir" | "azure" | "amber" | "rose" | "crystal" | "champagne" | "oud";

export interface Palette {
  glassTop: string;
  glassBottom: string;
  cap: string;
  capTop: string;
  highlight: string;
  label: string;
}

export const PALETTES: Record<PaletteName, Palette> = {
  noir: { glassTop: "#243343", glassBottom: "#0b1016", cap: "#c9a66b", capTop: "#e6cb98", highlight: "#8aa0b4", label: "#e6cb98" },
  azure: { glassTop: "#2f6092", glassBottom: "#112740", cap: "#e6cb98", capTop: "#f2e2bd", highlight: "#82b3da", label: "#e6cb98" },
  amber: { glassTop: "#7a552e", glassBottom: "#3a2413", cap: "#e6cb98", capTop: "#f2e2bd", highlight: "#cf9d63", label: "#f2e2bd" },
  rose: { glassTop: "#b06a72", glassBottom: "#6e3640", cap: "#e6cb98", capTop: "#f2e2bd", highlight: "#e2a6ac", label: "#f2e2bd" },
  crystal: { glassTop: "#e7d3d7", glassBottom: "#b39aa2", cap: "#c9a66b", capTop: "#e6cb98", highlight: "#fff2f3", label: "#9c7c45" },
  champagne: { glassTop: "#d3b588", glassBottom: "#9c7c45", cap: "#e6cb98", capTop: "#f2e2bd", highlight: "#ecd6a6", label: "#3a2413" },
  oud: { glassTop: "#4a3660", glassBottom: "#1c1426", cap: "#c9a66b", capTop: "#e6cb98", highlight: "#8a6ca6", label: "#e6cb98" },
};

export interface Visual {
  variant: VariantName;
  palette: PaletteName;
}

/** Klíče odpovídají parfem_id. */
export const VISUAL_BY_ID: Record<number, Visual> = {
  1: { variant: "column", palette: "noir" },
  2: { variant: "round", palette: "amber" },
  3: { variant: "column", palette: "azure" },
  4: { variant: "square", palette: "rose" },
  5: { variant: "barrel", palette: "amber" },
  6: { variant: "round", palette: "rose" },
  7: { variant: "round", palette: "azure" },
  8: { variant: "arch", palette: "rose" },
  9: { variant: "column", palette: "azure" },
  10: { variant: "round", palette: "crystal" },
  11: { variant: "column", palette: "noir" },
  12: { variant: "square", palette: "champagne" },
  13: { variant: "barrel", palette: "amber" },
  14: { variant: "teardrop", palette: "rose" },
  15: { variant: "round", palette: "amber" },
  16: { variant: "oval", palette: "noir" },
  17: { variant: "square", palette: "crystal" },
  18: { variant: "teardrop", palette: "oud" },
  19: { variant: "barrel", palette: "amber" },
  20: { variant: "hexagon", palette: "azure" },
};

/** Pro produkty mimo mapování (např. nový parfém) odvodí vizuál deterministicky. */
export function visualFor(id: number): Visual {
  const known = VISUAL_BY_ID[id];
  if (known) return known;
  const variants: VariantName[] = ["column", "round", "square", "barrel", "arch", "teardrop", "oval", "hexagon"];
  const palettes: PaletteName[] = ["noir", "azure", "amber", "rose", "crystal", "champagne", "oud"];
  return {
    variant: variants[id % variants.length],
    palette: palettes[id % palettes.length],
  };
}

/** Iniciály značky (max 2 písmena) – vedlejší detail, hlavní rozlišení je tvar. */
export function brandInitials(brand: string): string {
  return brand
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
