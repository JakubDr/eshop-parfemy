/**
 * productVisuals – stabilní mapování produktů na vizuál.
 *
 * Každý parfém má vlastní tvar flakonu + paletu (sklo, uzávěr), aby se karty
 * navzájem lišily – NE jeden tvar s jiným písmenem. Klíčem je parfem_id
 * (stabilní identifikátor z databáze). `image` je očekávaný název souboru ve
 * složce src/assets/products – až fotograf dodá skutečnou fotku, stačí ji tam
 * vložit pod tento název (bez změny kódu, viz ProductImage + import.meta.glob).
 */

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
  image: string;
  alt: string;
}

/** Klíče = parfem_id. Očekávaný název souboru odpovídá značce + názvu vůně. */
export const VISUAL_BY_ID: Record<number, Visual> = {
  1: { variant: "column", palette: "noir", image: "1-dior-sauvage-edp.webp", alt: "Ilustrace flakonu Dior Sauvage Eau de Parfum" },
  2: { variant: "round", palette: "amber", image: "2-dior-homme-intense.webp", alt: "Ilustrace flakonu Dior Homme Intense" },
  3: { variant: "column", palette: "azure", image: "3-chanel-bleu-de-chanel.webp", alt: "Ilustrace flakonu Chanel Bleu de Chanel" },
  4: { variant: "square", palette: "rose", image: "4-chanel-coco-mademoiselle.webp", alt: "Ilustrace flakonu Chanel Coco Mademoiselle" },
  5: { variant: "barrel", palette: "amber", image: "5-valentino-uomo-born-in-roma-intense.webp", alt: "Ilustrace flakonu Valentino Uomo Born in Roma Intense" },
  6: { variant: "round", palette: "rose", image: "6-valentino-donna-born-in-roma.webp", alt: "Ilustrace flakonu Valentino Donna Born in Roma" },
  7: { variant: "round", palette: "azure", image: "7-armani-acqua-di-gio-profond.webp", alt: "Ilustrace flakonu Giorgio Armani Acqua di Giò Profondo" },
  8: { variant: "arch", palette: "rose", image: "8-armani-my-way.webp", alt: "Ilustrace flakonu Giorgio Armani My Way" },
  9: { variant: "column", palette: "azure", image: "9-versace-dylan-blue.webp", alt: "Ilustrace flakonu Versace Dylan Blue" },
  10: { variant: "round", palette: "crystal", image: "10-versace-bright-crystal.webp", alt: "Ilustrace flakonu Versace Bright Crystal" },
  11: { variant: "column", palette: "noir", image: "11-ysl-y-eau-de-parfum.webp", alt: "Ilustrace flakonu Yves Saint Laurent Y Eau de Parfum" },
  12: { variant: "square", palette: "champagne", image: "12-ysl-libre.webp", alt: "Ilustrace flakonu Yves Saint Laurent Libre" },
  13: { variant: "barrel", palette: "amber", image: "13-rabanne-1-million-parfum.webp", alt: "Ilustrace flakonu Rabanne 1 Million Parfum" },
  14: { variant: "teardrop", palette: "rose", image: "14-rabanne-fame.webp", alt: "Ilustrace flakonu Rabanne Fame" },
  15: { variant: "round", palette: "amber", image: "15-hugo-boss-bottled-elixir.webp", alt: "Ilustrace flakonu Hugo Boss Bottled Elixir" },
  16: { variant: "oval", palette: "noir", image: "16-hugo-boss-the-scent.webp", alt: "Ilustrace flakonu Hugo Boss The Scent" },
  17: { variant: "square", palette: "crystal", image: "17-chanel-paris-edimbourg.webp", alt: "Ilustrace flakonu Chanel Paris–Édimbourg" },
  18: { variant: "teardrop", palette: "oud", image: "18-dior-oud-ispahan.webp", alt: "Ilustrace flakonu Dior Oud Ispahan" },
  19: { variant: "barrel", palette: "amber", image: "19-armani-stronger-with-you-intensely.webp", alt: "Ilustrace flakonu Giorgio Armani Stronger With You Intensely" },
  20: { variant: "hexagon", palette: "azure", image: "20-versace-eros.webp", alt: "Ilustrace flakonu Versace Eros" },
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
    image: `${id}-produkt.webp`,
    alt: `Ilustrace flakonu výrobku #${id}`,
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
