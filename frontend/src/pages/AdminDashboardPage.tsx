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
  const [draftOd, setDraftOd] = useState("");
  const [draftDo, setDraftDo] = useState("");
  const [data, setData] = useState<AdminPrehled | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const nacteni = useCallback(async () => {
    setError(null);
    try {
      setData(await fetchAdminPrehled(filtry));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Načtení přehledu se nepovedlo.");
    }
  }, [filtry]);

  useEffect(() => {
    nacteni().catch(() => undefined);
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

  const maxRada = data ? Math.max(1, ...data.denni_rada.map((b) => b.objednavek)) : 1;

  return (
    <>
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
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setDraftOd("");
              setDraftDo("");
              setFiltry({});
            }}
          >
            Implicitních 30 dní
          </button>
        </div>
        <div className="admin-filter" aria-label="Rychlé volby období">
          {PRESETY.map((p) => (
            <button key={p.dni} type="button" className="chip" onClick={() => nastavPreset(p.dni)}>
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
              <p className="admin-card__label">Tržby zaplacené (celkem)</p>
              <p className="admin-card__hint">jen platby skutečně označené za zaplacené</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{czk.format(data.hodnota_nestornovanych)}</p>
              <p className="admin-card__label">Hodnota nestornovaných objednávek</p>
              <p className="admin-card__hint">slibované tržby napříč celou dobou</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{data.objednavek_celkem}</p>
              <p className="admin-card__label">Objednávek celkem</p>
              <p className="admin-card__hint">{data.objednavek_nova} čeká na vyřízení</p>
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
              <p className="admin-card__hint">{data.zakazniku_aktivnich} aktivních</p>
            </div>
            <div className="admin-card">
              <p className="admin-card__num">{data.produktu_celkem}</p>
              <p className="admin-card__label">Produktů celkem</p>
              <p className="admin-card__hint">
                {data.produktu_nizka_zasoba} nízká zásoba · {data.produktu_vyprodanych} vyprodáno
              </p>
            </div>
          </section>

          <section className="admin-panel" aria-label="Vývoj objednávek po dnech">
            <div className="admin-panel__head">
              <h2>Denní řada – nestornované objednávky</h2>
              <span className="muted">
                {cetnost(data.denni_rada.length, "den", "dny", "dní")} v okně {formatUtcDate(data.obdobi_od)} –{" "}
                {formatUtcDate(data.obdobi_do)}
              </span>
            </div>
            <div className="admin-series" role="img" aria-label="Sloupcový graf počtu objednávek po dnech">
              {data.denni_rada.map((bod) => (
                <div
                  key={bod.den}
                  className="admin-series__col"
                  title={`${formatUtcDate(bod.den)}: ${cetnost(bod.objednavek, "objednávka", "objednávky", "objednávek")}, ${czk.format(bod.hodnota)}`}
                >
                  <div
                    className={`admin-series__bar${bod.objednavek === 0 ? " is-zero" : ""}`}
                    style={{ height: `${Math.round((bod.objednavek / maxRada) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="admin-series__axis" aria-hidden="true">
              <span>{formatUtcDate(data.denni_rada[0].den)}</span>
              <span>{formatUtcDate(data.denni_rada[data.denni_rada.length - 1].den)}</span>
            </div>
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
                      <span className="admin-rank__count">{cetnost(t.kusy_prodej, "kus", "kusy", "kusů")} prodáno</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className="admin-panel" aria-label="Posledních pět objednávek">
            <h2>Poslední objednávky</h2>
            <table className="admin-table">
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
                    <td>#{o.objednavka_id}</td>
                    <td>{formatUtcNaive(o.vytvoreno)}</td>
                    <td>
                      <strong>
                        {o.zakaznik_jmeno} {o.zakaznik_prijmeni}
                      </strong>
                    </td>
                    <td>
                      <span className={`pill pill--${o.stav}`}>{STAV_OBJEDNAVKY_LABEL[o.stav]}</span>
                    </td>
                    <td className="num">{czk.format(o.celkova_cena)}</td>
                    <td>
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
