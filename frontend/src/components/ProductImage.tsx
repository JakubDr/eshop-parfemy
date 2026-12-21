import { useRef, useState } from "react";
import FlaconScene from "./FlaconScene";
import { visualFor } from "../productVisuals";
import products from "../../public/velora/products.json";

const photos = new Map(Object.values(products).map(p => [p.parfem_id, p]));

interface Props {
  productId: number;
  brand: string;
  name: string;
  size?: "thumb" | "card" | "detail";
}

export default function ProductImage({ productId, brand, name, size = "thumb" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState<number>();
  const photo = photos.get(productId);
  if (!photo || failed === productId) {
    const visual = visualFor(productId);
    return <FlaconScene variant={visual.variant} palette={visual.palette} brand={brand} />;
  }

  const alt = `Flakon parfému ${brand} – ${name}`;
  if (size === "detail") {
    return (
      <>
        <button type="button" className="photo-open" aria-label={`Zvětšit fotografii – ${name}`}
          onClick={() => {
            const modal = dialog.current;
            if (!modal) return;
            modal.showModal();
            modal.scrollLeft = (modal.scrollWidth - modal.clientWidth) / 2;
          }}>
          <img src={photo.detail} width={960} height={960} alt={alt} onError={() => setFailed(productId)} />
          <span aria-hidden="true">＋</span>
        </button>
        <dialog ref={dialog} className="photo-dialog" aria-label={alt}
          onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
          <img src={photo.detail} width={960} height={960} alt={alt} />
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Zavřít ×</button>
        </dialog>
      </>
    );
  }

  return (
    <img src={photo.card} alt={alt} width={400} height={400} loading="lazy" decoding="async"
      srcSet={size === "card" ? `${photo.card} 400w, ${photo.detail} 960w` : undefined}
      sizes={size === "card" ? "(max-width: 430px) 94vw, (max-width: 760px) 46vw, (max-width: 1040px) 31vw, min(23vw, 285px)" : undefined}
      onError={() => setFailed(productId)} />
  );
}
