import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchBrands, fetchCategories, fetchProducts } from "../api";
import { ErrorBox } from "../components/Status";

interface Stats {
  produkty: number | null;
  znacky: number | null;
  kategorie: number | null;
}

const ENTITIES: { name: string; desc: string }[] = [
  { name: "zakaznik", desc: "Zákazník – jméno, e-mail (unikátní), telefon, stav účtu." },
  { name: "objednavka", desc: "Objednávka – odkazuje na zákazníka a způsob dopravy, nese adresu, stav a celkovou cenu." },
  { name: "polozka_objednavky", desc: "Položka objednávky – propojuje objednávku s konkrétním parfémem (počet, cena za kus, sleva)." },
  { name: "parfem", desc: "Parfém – značka, kategorie, koncentrace, objem, cena, zásoba, hodnocení." },
  { name: "znacka", desc: "Značka – země původu, rok založení, web a vazba na parfémy." },
  { name: "kategorie", desc: "Kategorie vůně – název + určení (dámská/pánská/unisex/dětská)." },
  { name: "dopravce", desc: "Dopravce – přepravní společnost (např. Zásilkovna, PPL)." },
  { name: "zpusob_dopravy", desc: "Způsob dopravy – konkrétní služba dopravce s cenou a odhadem dnů." },
  { name: "platba", desc: "Platba – metoda, částka a stav. Unikátní klíč povoluje nejvýše jednu platbu na objednávku." },
];

export default function ProjectPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    Promise.all([
      fetchBrands(controller.signal),
      fetchCategories(controller.signal),
      fetchProducts(
        { q: "", znackaId: null, kategorieId: null, cenaMin: "", cenaMax: "", sort: "cena_asc" },
        1,
        1,
        controller.signal,
      ),
    ])
      .then(([brands, categories, products]) => {
        setStats({ znacky: brands.length, kategorie: categories.length, produkty: products.total });
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [reload]);

  return (
    <div className="project">
      <div className="project__hero">
        <h1>O projektu</h1>
        <p>
          Jak se z návrhu databáze stala funkční parfumerie? Na příkladu jedné
          objednávky ukazujeme cestu od výběru vůně po uložení nákupu.
        </p>
      </div>

      {error ? (
        <ErrorBox error={`Statistiku se nepodařilo načíst: ${error}`} onRetry={() => setReload((r) => r + 1)} />
      ) : null}

      <section className="project__section">
        <span className="project__phase">01 · Školní projekt</span>
        <h2>Původní zadání</h2>
        <p>
          Úkolem bylo navrhnout databázi e-shopu s alespoň pěti propojenými entitami.
          Výsledkem je diagram vztahů, dokumentace, relační model v MySQL Workbench
          a SQL soubor s devíti tabulkami a ukázkovými daty.
        </p>
      </section>

      <section className="project__section">
        <h2>Relační databáze parfumerie</h2>
        <p>
          Každý parfém patří jedné značce a jedné kategorii. Zákazník může vytvořit
          více objednávek. Každá z nich odkazuje na jeden způsob dopravy u konkrétního
          dopravce. Záznam o platbě může zatím chybět.
        </p>
        {stats ? (
          <div className="stats">
            <div className="stat">
              <div className="stat__num">{stats.produkty ?? "—"}</div>
              <div className="stat__label">Parfémy v nabídce</div>
            </div>
            <div className="stat">
              <div className="stat__num">{stats.znacky ?? "—"}</div>
              <div className="stat__label">Značky</div>
            </div>
            <div className="stat">
              <div className="stat__num">{stats.kategorie ?? "—"}</div>
              <div className="stat__label">Kategorie</div>
            </div>
            <div className="stat">
              <div className="stat__num">9</div>
              <div className="stat__label">Původní tabulky</div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="project__section">
        <h2>Devět původních entit</h2>
        <div className="entities">
          {ENTITIES.map((e) => (
            <div className="entity" key={e.name}>
              <div className="entity__name">{e.name}</div>
              <div className="entity__desc">{e.desc}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="project__section">
        <h2>Jak se uchová cena při nákupu?</h2>
        <p>
          Objednávka může obsahovat více parfémů a stejný parfém se může objevit
          v mnoha objednávkách. Vazbu <strong>M : N</strong> zajišťuje tabulka{" "}
          <code>polozka_objednavky</code>. Pro každou dvojici objednávky a parfému
          ukládá počet kusů, jednotkovou cenu a slevu. Pozdější změna ceny v katalogu
          tak neovlivní historii nákupů.
        </p>
      </section>

      <section className="project__section">
        <span className="project__phase">02 · Webová aplikace</span>
        <h2>Architektura aplikace</h2>
        <p>
          K původním tabulkám přibylo pět dalších. Přihlášení využívá tabulku{" "}
          <code>uzivatel</code>, obsah košíku ukládají <code>kosik</code> a{" "}
          <code>polozka_kosiku</code>. Změny zásob a stavů objednávek evidují{" "}
          <code>skladovy_pohyb</code> a <code>historie_objednavky</code>.
        </p>
        <div className="arch">
          <div className="arch__layer">
            <span className="arch__badge">Prohlížeč</span>
            <span className="arch__txt">
              React a TypeScript zobrazí nabídku a odešlou výběr zákazníka na server.
            </span>
          </div>
          <div className="arch__layer">
            <span className="arch__badge">API</span>
            <span className="arch__txt">
              FastAPI ověří vstupy, zkontroluje zásoby a spočítá cenu včetně dopravy.
            </span>
          </div>
          <div className="arch__layer">
            <span className="arch__badge">ORM</span>
            <span className="arch__txt">
              SQLAlchemy 2 uloží objednávku, položky a změny zásob v jedné transakci.
            </span>
          </div>
          <div className="arch__layer">
            <span className="arch__badge">Databáze</span>
            <span className="arch__txt">
              MySQL 8.4 uchovává data ve schématu <code>eshop_parfemy</code>, migrace spravuje Alembic.
            </span>
          </div>
        </div>
      </section>

      <section className="project__section">
        <span className="project__phase">03 · Provoz</span>
        <h2>Nasazení v Kubernetes</h2>
        <p>
          Kubernetes provozuje web a API v samostatných kontejnerech.
          Ingress směruje požadavky na <code>/api</code> k FastAPI.
          Stránky, písma a fotografie poskytuje Nginx. K databázi přistupuje server.
        </p>
      </section>

      <section className="project__section">
        <h2>Repozitář</h2>
        <p>
          Zdrojové kódy, dokumentace i historie vývoje jsou veřejně dostupné na
          GitHubu.
        </p>
        <a href="https://github.com/JakubDr/eshop-parfemy" target="_blank" rel="noreferrer" className="btn btn--gold github-cta">
          Otevřít repozitář na GitHubu
        </a>
      </section>

      <section className="project__section">
        <h2>Poznámky na závěr</h2>
        <p className="ai-note">
          S návrhem, kódem a testy pomáhal AI asistent. Ukázková data jsou fiktivní
          a obchod nepřijímá skutečné platby. Dokumentace API je dostupná na <a href="/docs">/docs</a>.
        </p>
        <p>
          <Link to="/">Zpět do katalogu</Link>
        </p>
      </section>
    </div>
  );
}
