import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="state-box">
      <h3>404 – Stránka neexistuje</h3>
      <p>Požadovanou adresu se nepodařilo najít. Zkuste ji opravit nebo se vraťte do katalogu.</p>
      {/* odkaz stylizovaný jako tlačítko – uvnitř <Link> nesmí být <button> (neplatné HTML) */}
      <Link to="/" className="btn btn--gold">
        ← Zpět na katalog
      </Link>
    </div>
  );
}
