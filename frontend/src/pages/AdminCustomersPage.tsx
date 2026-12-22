import AdminConfirm from "../components/AdminConfirm";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { czk, deactivateAdminCustomer, fetchAdminCustomers, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { cetnost } from "../cz";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  ADMIN_SORT_ZAKAZNIKU_LABEL,
  type AdminSortZakazniku,
  type AdminZakaznik,
} from "../types";

const SORTY = Object.keys(ADMIN_SORT_ZAKAZNIKU_LABEL) as AdminSortZakazniku[];
const PAGE_SIZE = 20;

export default function AdminCustomersPage() {
  const { isAdmin, status, user } = useAuth();
  const [draftQ, setDraftQ] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<AdminSortZakazniku>("registrace_desc");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<{ items: AdminZakaznik[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [akceChyba, setAkceChyba] = useState<string | null>(null);
  const [potvrzeni, setPotvrzeni] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);

  const nacteni = useCallback(async (signal: AbortSignal) => {
    setError(null);
    try {
      const res = await fetchAdminCustomers({
        q: q.trim() || undefined,
        sort,
        page,
        page_size: PAGE_SIZE,
      }, signal);
      if (signal.aborted) return;
      setData({ items: res.items, total: res.total, pages: res.pages });
    } catch (e) {
      if (signal.aborted) return;
      setData(null);
      setError(e instanceof Error ? e.message : "Načtení zákazníků se nepovedlo.");
    }
  }, [q, sort, page]);

  useEffect(() => {
    const controller = new AbortController();
    if (status === "authed" && isAdmin) void nacteni(controller.signal);
    return () => controller.abort();
  }, [status, isAdmin, nacteni, reload]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Správa zákazníků</h1>
        <p>Stránka je dostupná pouze administrátorům.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  const vyhledat = (e: FormEvent) => {
    e.preventDefault();
    setQ(draftQ);
    setPage(1);
  };

  const deaktivace = async (zakaznik: AdminZakaznik) => {
    setAkceChyba(null);
    setPotvrzeni(null);
    setPending(zakaznik.zakaznik_id);
    try {
      await deactivateAdminCustomer(zakaznik.zakaznik_id);
      setReload((r) => r + 1);
    } catch (e) {
      setAkceChyba(
        e instanceof Error
          ? e.message
          : "Deaktivace se nepovedla. Zkuste to prosím znovu.",
      );
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Zákazníci</h1>
          <p>
            {data
              ? `${cetnost(data.total, "profil", "profily", "profilů")} ${q.trim() ? `pro hledání „${q.trim()}“` : "celkem"} · strana ${page} / ${data.pages}`
              : "…"}
          </p>
        </div>
      </div>

      <form className="admin-bar" onSubmit={vyhledat} aria-label="Filtr zákazníků">
        <div className="admin-filter">
          <label className="field">
            <span>Hledat jméno nebo e-mail</span>
            <input
              type="search"
              value={draftQ}
              maxLength={120}
              placeholder="např. Alena nebo alena@example.com"
              onChange={(e) => {
                setDraftQ(e.target.value);
              }}
            />
          </label>
          <button type="submit" className="btn btn--gold btn--sm">
            Hledat
          </button>
        </div>
        <div className="admin-filter">
          <label className="field">
            <span>Řadit</span>
            <select value={sort} onChange={(e) => { setSort(e.target.value as AdminSortZakazniku); setPage(1); }}>
              {SORTY.map((s) => (
                <option key={s} value={s}>
                  {ADMIN_SORT_ZAKAZNIKU_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setReload((r) => r + 1)}>
            Obnovit
          </button>
        </div>
      </form>

      {akceChyba ? (
        <p className="auth__error" role="alert">
          {akceChyba}
        </p>
      ) : null}
      {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
      {!data && !error ? <LoadingBox text="Načítám zákazníky…" /> : null}

      {data ? (
        data.items.length === 0 ? (
          <div className="gate">
            <h2>Žádný zákazník neodpovídá hledání</h2>
            <p>Zadejte jiné jméno, příjmení nebo e-mail.</p>
          </div>
        ) : (
          <table className="admin-list admin-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Jméno</th>
                <th>Kontakt</th>
                <th>Registrace</th>
                <th className="num">Objednávek</th>
                <th className="num">Obrat bez storn</th>
                <th>Stav</th>
                <th>Akce</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((z) => (
                <tr key={z.zakaznik_id}>
                  <td data-label="Číslo">#{z.zakaznik_id}</td>
                  <td data-label="Jméno">
                    <strong>
                      <Link to={`/admin/zakaznici/${z.zakaznik_id}`}>
                        {z.jmeno} {z.prijmeni}
                      </Link>
                    </strong>
                  </td>
                  <td data-label="Kontakt">
                    {z.email}
                    {z.telefon ? <><br /><span className="muted">{z.telefon}</span></> : null}
                  </td>
                  <td data-label="Registrace">{formatUtcNaive(z.registrace)}</td>
                  <td data-label="Objednávek" className="num">{z.pocet_objednavek}</td>
                  <td data-label="Obrat bez storn" className="num">{czk.format(z.hodnota_nestornovanych)}</td>
                  <td data-label="Stav">
                    <span className={`pill ${z.aktivni ? "pill--zaplacena" : "pill--neaktivni"}`}>
                      {z.aktivni ? "aktivní" : "neaktivní"}
                    </span>
                    {z.ma_uctet ? (
                      <span className="muted"> · účet {z.ucet_aktivni ? "aktivní" : "také neaktivní"}</span>
                    ) : (
                      <span className="muted"> · bez účtu</span>
                    )}
                  </td>
                  <td data-label="Akce">
                    <div className="admin__actions">
                      <Link to={`/admin/zakaznici/${z.zakaznik_id}`} className="btn btn--ghost btn--sm">
                        Detail
                      </Link>
                      {z.aktivni && z.zakaznik_id !== user?.zakaznik_id ? (
                        potvrzeni === z.zakaznik_id ? (
                          <AdminConfirm title={`Deaktivovat profil #${z.zakaznik_id}?`}
                            description={`${z.jmeno} ${z.prijmeni} · Ukončíte všechna přihlášení. Historie objednávek zůstane zachována.`}
                            action="Deaktivovat" danger onCancel={() => setPotvrzeni(null)}
                            onConfirm={() => { setPotvrzeni(null); void deaktivace(z); }} />
                        ) : (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            disabled={pending !== null} onClick={() => setPotvrzeni(z.zakaznik_id)}
                          >
                            Deaktivovat
                          </button>
                        )
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : null}

      {data && data.pages > 1 ? (
        <nav className="pagination" aria-label="Stránkování">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            ← předchozí
          </button>
          <span>
            strana {page} / {data.pages}
          </span>
          <button type="button" onClick={() => setPage((p) => Math.min(data.pages, p + 1))} disabled={page >= data.pages}>
            další →
          </button>
        </nav>
      ) : null}
    </>
  );
}
