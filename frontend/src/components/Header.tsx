import { Link } from "react-router-dom";
import ApiStatusBadge from "./ApiStatusBadge";

export default function Header() {
  return (
    <header className="header">
      <div className="header__inner">
        <Link to="/" className="header__brand" aria-label="Domů na katalog">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="28" y="8" width="8" height="7" rx="2" fill="#c8a15a" />
            <rect x="26" y="15" width="12" height="5" rx="2" fill="#e8d9b8" />
            <rect x="22" y="20" width="20" height="34" rx="7" fill="#221e26" stroke="#c8a15a" strokeWidth="2" />
            <path d="M26 44 Q32 30 38 44" fill="none" stroke="#c8a15a" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="header__title">
            E-shop s parfémy
            <small>eshop_parfemy · MySQL · FastAPI</small>
          </span>
        </Link>
        <ApiStatusBadge />
      </div>
    </header>
  );
}
