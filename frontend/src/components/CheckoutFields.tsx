import { useState } from "react";
import type { KontaktNakupu, Misto } from "../types";
import { chybaEmail, chybaJmeno, chybaTelefon, type ChybyPoli } from "../validation";

const pole = [
  ["jmeno", "Jméno", "given-name", "text"],
  ["prijmeni", "Příjmení", "family-name", "text"],
  ["email", "E-mail", "email", "email"],
  ["telefon", "Telefon", "tel", "tel"],
] as const;

export function overKontakt(k: KontaktNakupu, vyzvednuti: boolean): ChybyPoli {
  const chyby: ChybyPoli = {};
  for (const [id, label] of pole) {
    const v = k[id] ?? "";
    const chyba = id === "telefon"
      ? vyzvednuti && !v.trim() ? "Pro vyzvednutí zásilky zadejte telefon." : chybaTelefon(v)
      : id === "email" ? chybaEmail(v) : chybaJmeno(v, label);
    if (chyba) chyby[id] = chyba;
  }
  return chyby;
}

export function KontaktniPole({ hodnoty, nastav, chyby, vyzvednuti }: {
  hodnoty: KontaktNakupu; nastav: (k: KontaktNakupu) => void; chyby: ChybyPoli; vyzvednuti: boolean;
}) {
  return <div className="kontakt-grid">
    {pole.map(([id, label, autocomplete, type]) =>
      <label key={id} className={`field ${chyby[id] ? "field--invalid" : ""}`}>
        <span>{label}{id === "telefon" && !vyzvednuti && " (volitelné)"}</span>
        <input id={`co-${id}`} type={type} autoComplete={autocomplete} value={hodnoty[id] ?? ""}
          aria-invalid={!!chyby[id]} aria-describedby={chyby[id] ? `err-${id}` : undefined}
          maxLength={id === "email" ? 120 : id === "telefon" ? 20 : 50}
          onChange={e => nastav({ ...hodnoty, [id]: e.target.value })} />
        {chyby[id] && <small className="field__error" id={`err-${id}`}>{chyby[id]}</small>}
      </label>)}
  </div>;
}

export function Vydejna({ mista, vybrano, zvol }: {
  mista: Misto[]; vybrano?: Misto; zvol: (id: string) => void;
}) {
  const [dotaz, hledej] = useState("");
  const filtr = dotaz.toLocaleLowerCase("cs").replace(/\s/g, "");
  const vysledky = mista.filter(m => (m.mesto.toLocaleLowerCase("cs") + m.psc).includes(filtr));
  return <div className="vydejna">
    <h3 className="co-blok">Výdejní místa · demo</h3>
    <label className="field">
      <span>Město nebo PSČ</span>
      <input type="search" id="co-vydejna" value={dotaz} onChange={e => hledej(e.target.value)} />
      <small className="field__hint">Fiktivní místa bez spojení s dopravcem.</small>
    </label>
    {vysledky.map(m => <label key={m.id} className={`vydejna__opt ${vybrano?.id === m.id ? "is-active" : ""}`}>
      <input type="radio" name="vydejna" checked={vybrano?.id === m.id} onChange={() => zvol(m.id)} />
      <span className="vydejna__body">
        <span className="vydejna__nazev">{m.nazev}</span>
        <span className="vydejna__meta">{m.ulice}, {m.psc} {m.mesto} · {m.typ} · {m.otevreno}</span>
      </span>
    </label>)}
    {!vysledky.length && <p role="status">Žádná shoda. Zkuste jiné město nebo PSČ.</p>}
    {vybrano && <p className="auth__info" role="status">Vybráno · {vybrano.nazev}, {vybrano.ulice}, {vybrano.mesto}</p>}
  </div>;
}
