import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { czk, fetchAdminPrehled, formatUtcDate, formatUtcNaive } from "../api";
import { cetnost } from "../cz";
import { ErrorBox, LoadingBox } from "../components/Status";
import { STAV_OBJEDNAVKY_LABEL, type AdminPrehled } from "../types";

const PRESETY: { label: string; dni: number }[] = [
  { label: "7 dní", dni: 7 },
  { label: "30 dní", dni: 30 },
  { label: "90 dní", dni: 90 },
];

/** Datum před `dni` dny (včetně dneška) – UTC, aby sedělo na okno backendu. */
function predDni(dni: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - dni + 1);
  return d.toISOString().slice(0, 10);
}

function dnesniUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function AdminDashboardPage() {
  const [filtry, setFiltry] = useState<{ od?: string; do?: string }>({});
  const [draftOd, setDraftOd] = useState(() => predDni(30));
  const [draftDo, setDraftDo] = useState(dnesniUTC);
  const [data, setData] = useState<AdminPrehled | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const nacteni = useCallback(async (signal: AbortSignal) => {
    setError(null);
    try {
      const data = await fetchAdminPrehled(filtry, signal);
      if (!signal.aborted) setData(data);
    } catch (e) {
      if (signal.aborted) return;
      setData(null);
      setError(e instanceof Error ? e.message : "Načtení přehledu se nepovedlo.");
    }
  }, [filtry]);

  useEffect(() => {
    const controller = new AbortController();
    void nacteni(controller.signal);
    return () => controller.abort();
  }, [nacteni, reload]);

  const pouzijObdobi = (e: FormEvent) => {
    e.preventDefault();
    setFiltry({ od: draftOd || undefined, do: draftDo || undefined });
  };

  const nastavPreset = (dni: number) => {
    const od = predDni(dni);
    const do_ = dnesniUTC();
    setDraftOd(od);
    setDraftDo(do_);
    setFiltry({ od, do: do_ });
  };

  const [metrika, setMetrika] = useState<"trzby" | "objednavek">("objednavek");
  const [vybranyDen, setVybranyDen] = useState("");
  const maximum = Math.max(0, ...(data?.denni_rada.map(b => b[metrika]) ?? []));
  const bod = data?.denni_rada.find(b => b.den === vybranyDen)
    ?? data?.denni_rada.find(b => b[metrika] === maximum) ?? data?.denni_rada.at(-1);

  return (
    <>
      <div className="page-head"><h1>Přehled</h1></div>
      <form className="admin-bar" onSubmit={pouzijObdobi} role="search" aria-label="Volba období přehledu">
        <div className="admin-filter">
          <label className="field">
            <span>Období od</span>
            <input type="date" value={draftOd} max={draftDo || undefined} onChange={(e) => setDraftOd(e.target.value)} />
          </label>
          <label className="field">
            <span>Období do</span>
            <input type="date" value={draftDo} min={draftOd || undefined} onChange={(e) => setDraftDo(e.target.value)} />
          </label>
          <button type="submit" className="btn btn--gold btn--sm">
            Použít období
          </button>
        </div>
        <div className="admin-filter" aria-label="Rychlé volby období">
          {PRESETY.map((p) => (
            <button key={p.dni} type="button" className="chip" aria-pressed={draftOd === predDni(p.dni) && draftDo === dnesniUTC()} onClick={() => nastavPreset(p.dni)}>
              {p.label}
            </button>
          ))}
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setReload((r) => r + 1)}>
            Obnovit
          </button>
        </div>
      </form>

      {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
      {!data && !error ? <LoadingBox text="Načítám přehled…" /> : null}

      {data ? (
        <>
          <section className="admin-cards" aria-label="Souhrnné karty">
            <div className="admin-card">
              <p className="admin-card__num">{czk.format(data.trzby_zaplacene)}</p>
              <p className="admin-card__label">Zaplacené tržby celkem</p>
              <p className="admin-card__hint">Bez vrácených plateb</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{czk.format(data.hodnota_nestornovanych)}</p>
              <p className="admin-card__label">Hodnota nestornovaných objednávek</p>
              <p className="admin-card__hint">Včetně nezaplacených objednávek</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{data.objednavek_celkem}</p>
              <p className="admin-card__label">Objednávek celkem</p>
              <p className="admin-card__hint">K vyřízení: {data.objednavek_nova}</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{data.objednavek_v_obdobi}</p>
              <p className="admin-card__label">Nestornované objednávky v období</p>
              <p className="admin-card__hint">
                {formatUtcDate(data.obdobi_od)} – {formatUtcDate(data.obdobi_do)}
              </p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{data.zakazniku_celkem}</p>
              <p className="admin-card__label">Zákazníků celkem</p>
              <p className="admin-card__hint">Aktivní profily: {data.zakazniku_aktivnich}</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{data.produktu_celkem}</p>
              <p className="admin-card__label">Produktů celkem</p>
              <p className="admin-card__hint">
                <Link to="/admin/produkty?zasoba=nizka">Nízká zásoba: {data.produktu_nizka_zasoba}</Link>
                {" · "}<Link to="/admin/produkty?zasoba=vyprodane">Vyprodáno: {data.produktu_vyprodanych}</Link>
              </p>
            </div>
          </section>

          <section className="admin-panel" aria-label="Vývoj po dnech">
            <div className="admin-panel__head">
              <div>
                <h2>{metrika === "trzby" ? "Zaplacené tržby" : "Nestornované objednávky"} po dnech</h2>
                <p className="admin-card__hint">Tržby za období podle dne platby (UTC): {czk.format(data.trzby_v_obdobi)}</p>
              </div>
              <div className="admin-filter">
                {(["objednavek", "trzby"] as const).map(m => (
                  <button key={m} className={metrika === m ? "chip is-active" : "chip"}
                    aria-pressed={metrika === m} onClick={() => { setMetrika(m); setVybranyDen(""); }}>
                    {m === "trzby" ? "Zaplacené tržby" : "Objednávky bez storen"}
                  </button>
                ))}
              </div>
            </div>
            <div className="admin-series" aria-hidden="true">
              {data.denni_rada.map(b => (
                <div key={b.den} className={bod?.den === b.den ? "admin-series__col is-selected" : "admin-series__col"}
                  onPointerEnter={() => setVybranyDen(b.den)} onClick={() => setVybranyDen(b.den)}>
                  <div className={`admin-series__bar${b[metrika] === 0 ? " is-zero" : ""}`}
                    style={{ height: `${(b[metrika] / (maximum || 1)) * 100}%` }} />
                </div>
              ))}
            </div>
            <div className="admin-series__axis">
              <span>{formatUtcDate(data.obdobi_od)}</span>
              <span>Maximum: {metrika === "trzby" ? czk.format(maximum) : maximum}</span>
              <span>{formatUtcDate(data.obdobi_do)}</span>
            </div>
            {bod && <label className="admin-day">
              <select aria-label="Detail dne" value={bod.den} onChange={e => setVybranyDen(e.target.value)}>
                {data.denni_rada.map(b => <option key={b.den} value={b.den}>{formatUtcDate(b.den)}</option>)}
              </select>
              <span>{cetnost(bod.objednavek, "objednávka", "objednávky", "objednávek")} za {czk.format(bod.hodnota)} · Tržby {czk.format(bod.trzby)}</span>
            </label>}
          </section>

          <div className="admin-duo">
            <section className="admin-panel" aria-label="Rozdělení objednávek podle stavu">
              <h2>Stavy objednávek (celkem)</h2>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Stav</th>
                    <th className="num">Počet</th>
                    <th className="num">Hodnota</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rozdeleni_stavu.map((s) => (
                    <tr key={s.stav}>
                      <td>
                        <span className={`pill pill--${s.stav}`}>{STAV_OBJEDNAVKY_LABEL[s.stav]}</span>
                      </td>
                      <td className="num">{s.pocet}</td>
                      <td className="num">{czk.format(s.hodnota)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="admin-panel" aria-label="Nejprodávanější zboží">
              <h2>Nejprodávanější zboží</h2>
              {data.top_prodej.length === 0 ? (
                <p className="muted">Zatím nic prodáno – žebříček se plní nákupem.</p>
              ) : (
                <ol className="admin-rank">
                  {data.top_prodej.map((t, i) => (
                    <li key={t.parfem_id}>
                      <span className="admin-rank__pos">{i + 1}.</span>
                      <Link to={`/admin/produkty/${t.parfem_id}`}>
                        {t.znacka_nazev} {t.nazev}
                      </Link>
                      <span className="admin-rank__count">{cetnost(t.kusy_prodej, "kus", "kusy", "kusů")}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className="admin-panel" aria-label="Posledních pět objednávek">
            <h2>Poslední objednávky</h2>
            <table className="admin-list admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Vytvořeno</th>
                  <th>Zákazník</th>
                  <th>Stav</th>
                  <th className="num">Celkem</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.posledni_objednavky.map((o) => (
                  <tr key={o.objednavka_id}>
                    <td data-label="Číslo">#{o.objednavka_id}</td>
                    <td data-label="Vytvořeno">{formatUtcNaive(o.vytvoreno)}</td>
                    <td data-label="Zákazník">
                      <strong>
                        {o.zakaznik_jmeno} {o.zakaznik_prijmeni}
                      </strong>
                    </td>
                    <td data-label="Stav">
                      <span className={`pill pill--${o.stav}`}>{STAV_OBJEDNAVKY_LABEL[o.stav]}</span>
                    </td>
                    <td data-label="Celkem" className="num">{czk.format(o.celkova_cena)}</td>
                    <td data-label="Akce">
                      <Link to={`/admin/objednavky/${o.objednavka_id}`} className="btn btn--ghost btn--sm">
                        Detail
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}
    </>
  );
}
