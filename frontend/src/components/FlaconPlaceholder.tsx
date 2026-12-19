import { useId } from "react";

/**
 * Ilustrační „flakón“ – důstojná grafická plocha místo fotografie.
 * Puvodni DB neobsahuje tabulku s obrázky, proto nic neimponujeme.
 * Barva je deterministicky odvozená od ID produktu (stejny produkt =
 * stejny flakón) a iniciály pocházejí z nazvu značky.
 */
export default function FlaconPlaceholder({
  productId,
  brand,
}: {
  productId: number;
  brand: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const hue = (productId * 47) % 360;
  const hue2 = (hue + 35) % 360;
  const initials = brand
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <svg viewBox="0 0 200 240" role="img" aria-label={`Ilustrace flakonu – ${brand}`}>
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={`hsl(${hue} 22% 14%)`} />
          <stop offset="100%" stopColor={`hsl(${hue2} 26% 22%)`} />
        </linearGradient>
        <linearGradient id={`glass-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={`hsl(${hue} 45% 62%)`} stopOpacity="0.85" />
          <stop offset="100%" stopColor={`hsl(${hue2} 55% 32%)`} stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <rect width="200" height="240" fill={`url(#bg-${uid})`} />
      <rect x="92" y="28" width="16" height="14" rx="3" fill="#c8a15a" />
      <rect x="88" y="42" width="24" height="10" rx="4" fill="#e8d9b8" opacity="0.9" />
      <rect x="62" y="52" width="76" height="150" rx="26" fill={`url(#glass-${uid})`} stroke="#c8a15a" strokeWidth="2" />
      <rect x="74" y="118" width="52" height="66" rx="12" fill="#141215" opacity="0.55" />
      <text
        x="100"
        y="158"
        textAnchor="middle"
        fill="#e8d9b8"
        fontFamily="Georgia, serif"
        fontSize="34"
        letterSpacing="2"
      >
        {initials}
      </text>
      <path d="M70 100 Q100 70 130 100" fill="none" stroke="#e8d9b8" strokeOpacity="0.35" strokeWidth="2" />
    </svg>
  );
}
