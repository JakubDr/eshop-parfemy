import { useId, type ReactElement } from "react";
import { PALETTES, brandInitials, type PaletteName, type VariantName } from "../productVisuals";

/**
 * FlaconScene – originální ilustrace flakonu. Pozadí je PRŮZEDLNÉ; barevnou
 * plochu (podstavec / osvětlení) dodává CSS kontejner (.card__media,
 * .detail__media, .hero__stage). Každá varianta má jiný obrys těla i uzávěr,
 * proto se karty vizuálně liší – ne jen písmenem.
 */

interface Props {
  variant: VariantName;
  palette: PaletteName;
  brand: string;
  className?: string;
}

export default function FlaconScene({ variant, palette, brand, className }: Props) {
  const uid = useId().replace(/[^a-z0-9]/gi, "");
  const pal = PALETTES[palette];
  const initials = brandInitials(brand);
  const gGlass = `gl-${uid}`;
  const gCap = `cap-${uid}`;
  const gHi = `hi-${uid}`;
  const clip = `cl-${uid}`;

  // Geometrie těla + uzávěru podle varianty. Tělo používá skelný gradient.
  let body: ReactElement;
  let cap: ReactElement;
  const glass = { fill: `url(#${gGlass})`, stroke: "#c9a66b", strokeOpacity: 0.55, strokeWidth: 1.4 };

  switch (variant) {
    case "column":
      body = <rect x={62} y={74} width={76} height={150} rx={16} {...glass} />;
      cap = (
        <g>
          <rect x={80} y={68} width={40} height={12} rx={3} fill={`url(#${gCap})`} />
          <rect x={84} y={44} width={32} height={26} rx={4} fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "round":
      body = <circle cx={100} cy={150} r={64} {...glass} />;
      cap = (
        <g>
          <rect x={86} y={70} width={28} height={12} rx={3} fill={`url(#${gCap})`} />
          <circle cx={100} cy={54} r={17} fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "square":
      body = <rect x={50} y={74} width={100} height={150} rx={7} {...glass} />;
      cap = (
        <g>
          <rect x={74} y={66} width={52} height={11} rx={3} fill={`url(#${gCap})`} />
          <rect x={78} y={40} width={44} height={28} rx={3} fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "barrel":
      body = (
        <path
          d="M64 74 C40 112 40 188 64 224 L136 224 C160 188 160 112 136 74 Z"
          {...glass}
        />
      );
      cap = (
        <g>
          <rect x={76} y={68} width={48} height={11} rx={3} fill={`url(#${gCap})`} />
          <rect x={80} y={44} width={40} height={26} rx={4} fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "arch":
      body = (
        <path d="M58 224 L58 120 C58 80 142 80 142 120 L142 224 Z" {...glass} />
      );
      cap = (
        <g>
          <rect x={86} y={64} width={28} height={12} rx={3} fill={`url(#${gCap})`} />
          <circle cx={100} cy={52} r={14} fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "teardrop":
      body = (
        <path d="M100 46 C146 92 150 160 100 222 C50 160 54 92 100 46 Z" {...glass} />
      );
      cap = (
        <g>
          <circle cx={100} cy={40} r={12} fill={`url(#${gCap})`} />
          <rect x={96} y={48} width={8} height={10} fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "oval":
      body = <ellipse cx={100} cy={152} rx={54} ry={72} {...glass} />;
      cap = (
        <g>
          <rect x={80} y={66} width={40} height={11} rx={3} fill={`url(#${gCap})`} />
          <path d="M82 70 C82 46 118 46 118 70 Z" fill={`url(#${gCap})`} />
        </g>
      );
      break;
    case "hexagon":
      body = (
        <path d="M100 64 L146 90 L146 198 L100 224 L54 198 L54 90 Z" {...glass} />
      );
      cap = (
        <path d="M100 32 L120 44 L120 58 L100 70 L80 58 L80 44 Z" fill={`url(#${gCap})`} />
      );
      break;
  }

  return (
    <svg viewBox="0 0 200 250" className={className} role="img" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gGlass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pal.glassTop} />
          <stop offset="100%" stopColor={pal.glassBottom} />
        </linearGradient>
        <linearGradient id={gCap} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pal.capTop} />
          <stop offset="100%" stopColor={pal.cap} />
        </linearGradient>
        <linearGradient id={gHi} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={pal.highlight} stopOpacity="0.0" />
          <stop offset="45%" stopColor={pal.highlight} stopOpacity="0.5" />
          <stop offset="60%" stopColor={pal.highlight} stopOpacity="0.0" />
        </linearGradient>
        <clipPath id={clip}>{body}</clipPath>
      </defs>

      {/* jemný kontaktní stín pod flakonem */}
      <ellipse cx={100} cy={232} rx={52} ry={7} fill="#120f0c" opacity="0.28" />

      {body}
      {cap}

      {/* skleněný odlesk – jen uvnitř těla */}
      <g clipPath={`url(#${clip})`}>
        <rect x={0} y={0} width={200} height={250} fill={`url(#${gHi})`} />
      </g>

      {/* popisek – decentní stuha se značkou (vedlejší rozlišení, hlavní je tvar) */}
      <g clipPath={`url(#${clip})`}>
        <rect x={40} y={140} width={120} height={34} fill="#0e0c0f" opacity="0.34" />
        <text
          x={100}
          y={162}
          textAnchor="middle"
          fill={pal.label}
          fontFamily="Georgia, 'Times New Roman', serif"
          fontSize="18"
          letterSpacing="3"
        >
          {initials}
        </text>
      </g>
    </svg>
  );
}
