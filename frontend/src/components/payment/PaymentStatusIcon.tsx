/**
 * Stavová ikona platebního prototypu (fáze 8A) – znovupoužitelná.
 * Codex ji později může napojit na skutečnou platební logiku; zatím slouží
 * jen pro lokální simulaci. Barvy volíme tak, aby kontrast na tmavém
 * pozadí zůstal čitelný.
 */
type Stav = "probiha" | "uspech" | "zamitnuti" | "zruseni";

const TYPY: Record<Stav, { barva: string; titulek: string }> = {
  probiha: { barva: "var(--gold)", titulek: "Probíhá" },
  uspech: { barva: "var(--ok)", titulek: "Úspěšná" },
  zamitnuti: { barva: "var(--danger)", titulek: "Zamítnutá" },
  zruseni: { barva: "#b7d6ec", titulek: "Zrušená" },
};

export default function PaymentStatusIcon({ stav, size = 56 }: { stav: Stav; size?: number }) {
  const t = TYPY[stav];
  return (
    <span
      className="pay-ico"
      role="img"
      aria-label={t.titulek}
      style={{ width: size, height: size, color: t.barva }}
    >
      {stav === "probiha" ? (
        <svg viewBox="0 0 48 48" fill="none" strokeWidth="3" aria-hidden="true">
          <circle cx="24" cy="24" r="18" stroke="currentColor" opacity="0.25" />
          <path d="M42 24a18 18 0 0 0-18-18" stroke="currentColor" strokeLinecap="round" />
        </svg>
      ) : stav === "uspech" ? (
        <svg viewBox="0 0 48 48" fill="none" strokeWidth="3" aria-hidden="true">
          <circle cx="24" cy="24" r="18" stroke="currentColor" />
          <path d="M16 24l5 5 11-11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : stav === "zamitnuti" ? (
        <svg viewBox="0 0 48 48" fill="none" strokeWidth="3" aria-hidden="true">
          <circle cx="24" cy="24" r="18" stroke="currentColor" />
          <path d="M17 17l14 14M31 17l-14 14" stroke="currentColor" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" fill="none" strokeWidth="3" aria-hidden="true">
          <circle cx="24" cy="24" r="18" stroke="currentColor" />
          <path d="M14 24h20" stroke="currentColor" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
