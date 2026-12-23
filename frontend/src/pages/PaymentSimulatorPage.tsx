import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { OrderDetail } from "../types";
import { czk, fetchMyOrder, detailHosta, simulovat } from "../api";
import Logo from "../components/Logo";
import PaymentStatusIcon from "../components/payment/PaymentStatusIcon";

type Stav = "prehled" | "probiha" | "uspech" | "zamitnuti" | "zruseni";

const VYSLEDKY: Record<"uspech" | "zamitnuti" | "zruseni", { titulek: string; text: string }> = {
  uspech: {
    titulek: "Simulovaná platba proběhla",
    text: "Toto je pouze školní simulace – žádná reálná objednávka nebyla zaplacena a žádné peníze se nepřevedly.",
  },
  zamitnuti: {
    titulek: "Simulovaná platba byla zamítnuta",
    text: "Objednávka zůstala nezaplacená. Simulaci můžete zopakovat.",
  },
  zruseni: {
    titulek: "Simulace byla zrušena",
    text: "Objednávka zůstala nezaplacená.",
  },
};

const POPISY_VOLBY: Record<"uspech" | "zamitnuti" | "zruseni", string> = {
  uspech: "úspěšná platba",
  zamitnuti: "zamítnutí platby",
  zruseni: "zrušení platby",
};

export default function PaymentSimulatorPage({ host = false }: { host?: boolean }) {
  const { id } = useParams();
  const cesta = `${host ? "/host" : ""}/objednavka/${id}`;
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const nadpis = useRef<HTMLHeadingElement>(null);
  const [stav, setStav] = useState<Stav>("prehled");
  const [volba, setVolba] = useState<"uspech" | "zamitnuti" | "zruseni">("uspech");
  const [pocetPokusu, setPocetPokusu] = useState(0);
  useEffect(() => {
    setOrder(null);
    setStav("prehled");
    setError("");
    setPocetPokusu(0);
    const controller = new AbortController();
    (host ? detailHosta : fetchMyOrder)(Number(id), controller.signal)
      .then(data => { if (!controller.signal.aborted) setOrder(data); }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [host, id]);
  useEffect(() => { nadpis.current?.focus(); }, [stav, order]);

  const spustit = async (cil: typeof volba) => {
    if (stav === "probiha" || !order) return;
    setVolba(cil);
    setStav("probiha");
    setPocetPokusu(p => p + 1);
    try {
      setOrder(await simulovat(order, cil));
      setStav(cil);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Simulaci nelze dokončit.");
    }
  };

  if (error || (stav === "prehled" && order && !order.lze_simulovat))
    return <div className="gate"><p role="alert">{error || "Platbu již nelze simulovat."}</p>
      <Link to={cesta}>Zpět na objednávku</Link></div>;
  if (!order) return <p role="status">Načítám objednávku…</p>;

  const vysledek = stav === "uspech" || stav === "zamitnuti" || stav === "zruseni" ? VYSLEDKY[stav] : null;

  return (
    <div className="demo-page">
      <div className="demo-page__pruh" role="status">
        Školní simulace. Žádná platební brána,
        žádné skutečné platby, žádný sběr kartových ani bankovních údajů.
      </div>

      <section className="pay-card">
        <header className="pay-card__head">
          <Logo />
          <span className="pay-card__badge">Demonstrační platba</span>
        </header>

        <h1 ref={nadpis} tabIndex={-1} className="pay-card__titul">
          {stav === "prehled" ? "Demonstrační platba" : vysledek ? vysledek.titulek : "Průběh platby"}
        </h1>
        <p className="pay-card__meta">
          Objednávka <strong>#{order.objednavka_id}</strong> · částka{" "}
          <strong>{czk.format(order.celkova_cena)}</strong>
          {pocetPokusu > 0 ? ` · ${pocetPokusu}. pokus o simulaci` : ""}
        </p>

        {stav === "prehled" ? (
          <>
            {order.polozky.map(p => <p key={p.parfem_id} className="pay-card__meta">{p.pocet} × {p.nazev} · {czk.format(p.soucet)}</p>)}
            <p className="pay-card__meta">{order.misto?.nazev ?? order.doprava_nazev} · {czk.format(order.cena_dopravy)}</p>
            <p className="pay-card__text">
              Zvolte, jak má simulace dopadnout. Platební údaje nepotřebujeme.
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
              Zpracováváme simulaci – {POPISY_VOLBY[volba]}… S bankou nekomunikujeme.
            </p>
          </div>
        ) : vysledek ? (
          <div className="pay-card__stav">
            <PaymentStatusIcon stav={stav} />
            <p className="pay-card__text">{vysledek.text}</p>
            <div className="pay-card__akce">
              {order.lze_simulovat && <button type="button" className="btn btn--gold btn--block" onClick={() => setStav("prehled")}>
                Zkusit znovu simulaci
              </button>}
            </div>
          </div>
        ) : null}

        <p className="pay-card__pata">
          <Link to={cesta} className="btn btn--ghost btn--block">Zpět na objednávku</Link>
        </p>
      </section>
    </div>
  );
}
