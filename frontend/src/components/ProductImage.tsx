import { useState } from "react";
import FlaconScene from "./FlaconScene";
import { visualFor } from "../productVisuals";

/**
 * Produktové fotografie se načítají automaticky podle ID ze složky
 * src/assets/products (např. "3-chanel-bleu-de-chanel.webp"). Až fotograf
 * soubor vloží, objeví se bez jakékoli změny kódu. Bez souboru se kreslí
 * ilustrace. Glob je eager, aby se názevresolvedil při buildu.
 */
const PHOTOS = import.meta.glob("../assets/products/*.{webp,avif,png,jpg,jpeg,svg}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const PHOTO_BY_ID: Record<number, string> = {};
for (const [path, url] of Object.entries(PHOTOS)) {
  const match = path.match(/\/(\d+)-/);
  if (match) PHOTO_BY_ID[Number(match[1])] = url;
}

interface Props {
  productId: number;
  brand: string;
  name: string;
  className?: string;
  /** true pro obrázek nad ohybem (hero/detail) – načte se hned. */
  eager?: boolean;
}

export default function ProductImage({ productId, brand, name, className, eager = false }: Props) {
  const visual = visualFor(productId);
  const photo = PHOTO_BY_ID[productId];
  const [photoFailed, setPhotoFailed] = useState(false);

  const alt = photo ? `Produkt ${name} – ${brand}` : visual.alt;

  if (photo && !photoFailed) {
    return (
      <img
        src={photo}
        alt={alt}
        width={200}
        height={250}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className={className}
        onError={() => setPhotoFailed(true)}
      />
    );
  }

  return <FlaconScene variant={visual.variant} palette={visual.palette} brand={brand} className={className} />;
}
