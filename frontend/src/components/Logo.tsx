/**
 * Logo VELORA – originální monogram + wordmark.
 *
 * Značka: prémiová česká parfumerie. Mark je kreslený cestami (SVG <path>),
 * ne písmem – aby favicon i hlavička vypadaly identicky bez ohledu na to,
 * jestli je zrovna načtené serifové písmo. Barevné kódy jsou pevné (zlatá),
 * aby logo fungovalo na tmavém i světlém pozadí.
 */

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      {/* jemný zlatý kruh jako rám – decentní, ne křiklavý */}
      <circle cx="32" cy="32" r="27" fill="none" stroke="#C9A66B" strokeWidth="1.4" opacity="0.55" />
      {/* monogram V – dvě tapered stopy se sejdou ve spodním vrcholu */}
      <path
        d="M21 17 L32 47 L43 17"
        fill="none"
        stroke="#C9A66B"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* kapka / jiskra nad vrcholem – připomíná kapku vůně */}
      <circle cx="32" cy="12.5" r="2.4" fill="#E6CB98" />
    </svg>
  );
}

export default function Logo({
  withWordmark = true,
  size = 40,
}: {
  withWordmark?: boolean;
  size?: number;
}) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      {withWordmark ? (
        <span className="logo__text">
          <span className="logo__word">VELORA</span>
          <span className="logo__tag">Parfumerie</span>
        </span>
      ) : null}
    </span>
  );
}
