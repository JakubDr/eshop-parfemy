import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="state-box">
      <h3>404 – Stránka neexistuje</h3>
      <p>Požadovanou adresu se nepodařilo najít.</p>
      <Link to="/">
        <button type="button">← Zpět na katalog</button>
      </Link>
    </div>
  );
}
