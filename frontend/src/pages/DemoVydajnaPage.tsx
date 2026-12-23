import { useState } from "react";
import { Link } from "react-router-dom";

/**
 * Lokální prototyp výběru výdejního místa (fáze 8A) – DEMONSTRAČNÍ data.
 *
 * Skutečné napojení na Zásilkovnu či jiného dopravce zde není a nikdy se
 * nepředstírá. Backend zatím nemá pole pro výdejní místo ani API na jeho
 * uložení – proto výběr zůstává jen v prohlížeči a nikdy se nedostane do
 * objednávky. Požadavek na rozšíření API je popsán v předávacím dokumentu.
 */
interface Misto {
  id: string;
  nazev: string;
  adresa: string;
  otevreno: string;
}

const DEMO_MISTA: Misto[] = [
  { id: "d1", nazev: "Demo výdejna Brno – centrum", adresa: "Václavské 1", otevreno: "po–pa 08–18" },
  { id: "d2", nazev: "Demo výdejna Ostrava – nádraží", adresa: "Nádražní 2", otevreno: "po–so 07–19" },
  { id: "d3", nazev: "Demo výdejna Praha – Vinohrady", adresa: "Slezská 3", otevreno: "po–pa 08–20" },
  { id: "d4", nazev: "Demo výdejna Plzeň – centrum", adresa: "Americká 4", otevreno: "po–pa 08–17" },
  { id: "d5", nazev: "Demo výdejna Olomouc – holice", adresa: "Holická 5", otevreno: "po–pa 08–16" },
];

export default function DemoVydajnaPage() {
  const [vybrano, setVybrano] = useState<Misto | null>(null);

  return (
    <div className="demo-page">
      <div className="demo-page__pruh" role="status">
        Demonstrační výdejní místa – fiktivní data pro školní projekt. Nejde o skutečné
        napojení na dopravce; výběr se nikam neukládá.
      </div>

      <section className="pay-card">
        <h1 className="pay-card__titul">Výběr výdejního místa (prototyp)</h1>
        <p className="pay-card__text">
          Takto by mohl vypadat výběr výdejny v budoucnu. Zásilku na výdejnu zatím
          nelze v objednávce vyjádřit – backend nemá pole <code>vydajeni_misto_id</code>{" "}
          ani tabulku výdejních míst. Proto výběr zůstává jen v prohlížeči.
        </p>

        <div className="vydejna">
          {DEMO_MISTA.map((m) => (
            <label
              key={m.id}
              className={`vydejna__opt ${vybrano?.id === m.id ? "is-active" : ""}`}
            >
              <input
                type="radio"
                name="vydejna"
                value={m.id}
                checked={vybrano?.id === m.id}
                onChange={() => setVybrano(m)}
              />
              <span className="vydejna__body">
                <span className="vydejna__nazev">{m.nazev}</span>
                <span className="vydejna__meta">
                  {m.adresa} · {m.otevreno} · <em>demo</em>
                </span>
              </span>
            </label>
          ))}
        </div>

        {vybrano ? (
          <p className="auth__info" role="status">
            Vybráno: {vybrano.nazev}. Výběr platí jen v tomto okně – do objednávky ho
            backend neumí zapsat (viz docs/HANDOFF-V1.4.0.md). <Link to="/checkout">Zpět na checkout</Link>
          </p>
        ) : (
          <p className="pay-card__meta">Zatím nevybráno žádné místo.</p>
        )}

        <div className="pay-card__akce">
          <Link to="/checkout" className="btn btn--ghost btn--block">
            ← Zpět na dokončení nákupu
          </Link>
          <Link to="/" className="btn btn--ghost btn--block">
            Ukončit a vrátit se do katalogu
          </Link>
        </div>
      </section>
    </div>
  );
}
