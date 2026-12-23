import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { czk } from "../api";
import Logo from "../components/Logo";
import PaymentStatusIcon from "../components/payment/PaymentStatusIcon";

/**
 * Lokální prototyp platební obrazovky (fáze 8D) – NENÍ součástí zákaznického
 * nákupního procesu. Žádná platební brána, žádná karta, žádný CVV/PIN,
 * žádné bankovní údaje, žádný skutečný převod. Nikdy tudy neprojde reálná
 * objednávka ani se přes ni nemění sklad nebo stav objednávky.
 *
 * Slouží jako vizuální návrh + znovupoužitelné komponenty, které může
 * Codex později napojit na backend. Simulace běží výhradně v prohlížeči.
 */
type Stav = "prehled" | "probiha" | "uspech" | "zamitnuti" | "zruseni";

const DEMO_OBJEDNAVKA = "DV-1001";
const DEMO_CASTKA = 2859;

const VYSLEDKY: Record<"uspech" | "zamitnuti" | "zruseni", { titulek: string; text: string }> = {
  uspech: {
    titulek: "Simulovaná platba proběhla",
    text: "Toto je pouze školní simulace – žádná reálná objednávka nebyla zaplacena a žádné peníze se nepřevedly.",
  },
  zamitnuti: {
    titulek: "Simulovaná platba byla zamítnuta",
    text: "Obchod o tom nemá žádnou informaci – skutečné objednávky se tento pokus nedotkl.",
  },
  zruseni: {
    titulek: "Simulace byla zrušena",
    text: "Platba neběží a nic se neuložilo – ani tudy, ani do backendu.",
  },
};

const POPISY_VOLBY: Record<"uspech" | "zamitnuti" | "zruseni", string> = {
  uspech: "úspěšná platba",
  zamitnuti: "zamítnutí platby",
  zruseni: "zrušení platby",
};

export default function PaymentSimulatorPage() {
  const [stav, setStav] = useState<Stav>("prehled");
  const [volba, setVolba] = useState<"uspech" | "zamitnuti" | "zruseni">("uspech");
  const [pocetPokusu, setPocetPokusu] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const spustit = (cil: "uspech" | "zamitnuti" | "zruseni") => {
    if (stav === "probiha") return;
    setVolba(cil);
    setStav("probiha");
    setPocetPokusu((p) => p + 1);
    timer.current = setTimeout(() => setStav(cil), 1400);
  };

  const navrat = () => {
    if (timer.current) clearTimeout(timer.current);
    setStav("prehled");
  };

  const vysledek = stav === "uspech" || stav === "zamitnuti" || stav === "zruseni" ? VYSLEDKY[stav] : null;

  return (
    <div className="demo-page">
      <div className="demo-page__pruh" role="status">
        Školní simulace – vizuální návrh platební obrazovky. Žádná platební brána,
        žádné skutečné platby, žádný sběr kartových ani bankovních údajů.
      </div>

      <section className="pay-card">
        <header className="pay-card__head">
          <Logo />
          <span className="pay-card__badge">Demonstrační platba</span>
        </header>

        <h1 className="pay-card__titul">
          {stav === "prehled" ? "Demonstrační platba" : vysledek ? vysledek.titulek : "Průběh platby"}
        </h1>
        <p className="pay-card__meta">
          Demonstrační objednávka <strong>{DEMO_OBJEDNAVKA}</strong> · částka{" "}
          <strong>{czk.format(DEMO_CASTKA)}</strong>
          {pocetPokusu > 0 ? ` · ${pocetPokusu}. pokus o simulaci` : ""}
        </p>

        {stav === "prehled" ? (
          <>
            <p className="pay-card__text">
              Zvolte, jak má simulace dopadnout. Žádné platební údaje se neptáme –
              v reálném e-shopu by tady stál formulář od licencovaného poskytovatele.
            </p>
            <div className="pay-card__akce">
              <button
                type="button"
                className="btn btn--gold btn--block"
                onClick={() => spustit("uspech")}
              >
                Simulovat úspěšnou platbu
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--block"
                onClick={() => spustit("zamitnuti")}
              >
                Simulovat zamítnutí platby
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--block"
                onClick={() => spustit("zruseni")}
              >
                Simulovat zrušení platby
              </button>
            </div>
          </>
        ) : stav === "probiha" ? (
          <div className="pay-card__stav">
            <PaymentStatusIcon stav="probiha" />
            <p>
              Zpracováváme simulaci – {POPISY_VOLBY[volba]}… žádná komunikace s bankou probíhá,
              nic se neposílá.
            </p>
          </div>
        ) : vysledek ? (
          <div className="pay-card__stav">
            <PaymentStatusIcon stav={stav} />
            <p className="pay-card__text">{vysledek.text}</p>
            <div className="pay-card__akce">
              <button type="button" className="btn btn--gold btn--block" onClick={navrat}>
                Zkusit znovu simulaci
              </button>
              <Link to="/" className="btn btn--ghost btn--block">
                Ukončit a vrátit se do katalogu
              </Link>
            </div>
          </div>
        ) : null}

        <p className="pay-card__pata">
          Tento prototyp nevolá žádné API. Vazba na skutečnou objednávku bude součástí
          pozdějšího napojení (viz předávací dokument fáze 8A).
        </p>
      </section>
    </div>
  );
}
