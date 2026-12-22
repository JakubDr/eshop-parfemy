import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  activateAdminCustomer,
  czk,
  deactivateAdminCustomer,
  fetchAdminCustomer,
  formatUtcNaive,
  updateAdminCustomer,
} from "../api";
import { useAuth } from "../auth";
import { ErrorBox, LoadingBox } from "../components/Status";
import { STAV_OBJEDNAVKY_LABEL, type AdminZakaznikDetail } from "../types";

export default function AdminCustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin, status } = useAuth();
  const [detail, setDetail] = useState<AdminZakaznikDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  // editační formulář – jméno, příjmení, telefon (e-mail měnit nelze)
  const [jmeno, setJmeno] = useState("");
  const [prijmeni, setPrijmeni] = useState("");
  const [telefon, setTelefon] = useState("");
  const [formChyba, setFormChyba] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [potvrzeni, setPotvrzeni] = useState<"aktivace" | "deaktivace" | null>(null);
  const [akceChyba, setAkceChyba] = useState<string | null>(null);
  const [akcePending, setAkcePending] = useState(false);

  const nacteni = useCallback(async () => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      setError("Neplatná adresa zákazníka.");
      return;
    }
    try {
      const data = await fetchAdminCustomer(numericId);
      setDetail(data);
      setJmeno(data.zakaznik.jmeno);
      setPrijmeni(data.zakaznik.prijmeni);
      setTelefon(data.zakaznik.telefon ?? "");
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Načtení zákazníka se nepovedlo.");
    }
  }, [id]);

  useEffect(() => {
    if (status === "authed" && isAdmin) nacteni().catch(() => undefined);
  }, [status, isAdmin, nacteni]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Detail zákazníka</h1>
        <p>Přístup pouze pro administrátory.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (error) return <ErrorBox error={error} onRetry={() => void nacteni()} />;
  if (!detail) return <LoadingBox text="Načítám zákazníka…" />;

  const zakaznik = detail.zakaznik;

  const ulozit = async (e: FormEvent) => {
    e.preventDefault();
    setFormChyba(null);
    setFormOk(null);
    setSaving(true);
    try {
      const updated = await updateAdminCustomer(zakaznik.zakaznik_id, {
        jmeno: jmeno.trim(),
        prijmeni: prijmeni.trim(),
        telefon: telefon.trim() || null,
      });
      setDetail(updated);
      setFormOk("Změny byly uloženy.");
    } catch (e) {
      setFormChyba(e instanceof Error ? e.message : "Uložení se nepovedlo.");
    } finally {
      setSaving(false);
    }
  };

  const prepnoutStav = async (aktivni: boolean) => {
    setAkceChyba(null);
    setPotvrzeni(null);
    setAkcePending(true);
    try {
      const updated = aktivni
        ? await activateAdminCustomer(zakaznik.zakaznik_id)
        : await deactivateAdminCustomer(zakaznik.zakaznik_id);
      setDetail(updated);
    } catch (e) {
      setAkceChyba(
        e instanceof Error
          ? e.message
          : "Změnu aktivace nelze provést – obraťte se na CLI operátora.",
      );
    } finally {
      setAkcePending(false);
    }
  };

  return (
    <>
      <div className="admin__head">
        <Link to="/admin/zakaznici" className="detail__back">
          ← Zpět na zákazníky
        </Link>
        <h1 className="order__title">
          {zakaznik.jmeno} {zakaznik.prijmeni}
          <span className={`pill ${zakaznik.aktivni ? "pill--zaplacena" : "pill--neaktivni"}`}>
            {zakaznik.aktivni ? "aktivní" : "neaktivní"}
          </span>
        </h1>
      </div>

      {akceChyba ? (
        <p className="auth__error" role="alert">
          {akceChyba}
        </p>
      ) : null}

      <div className="order__grid">
        <section className="order__block">
          <h2>Profil a kontakty</h2>
          <dl className="admin-kv">
            <dt>Zákazník</dt>
            <dd>#{zakaznik.zakaznik_id}</dd>
            <dt>E-mail</dt>
            <dd>{zakaznik.email}</dd>
            <dt>Registrace</dt>
            <dd>{formatUtcNaive(zakaznik.registrace)}</dd>
            <dt>Účet k prihlaseni</dt>
            <dd>{zakaznik.ma_uctet ? (zakaznik.ucet_aktivni ? "ano – aktivní" : "ano – neaktivní") : "ne"}</dd>
            <dt>Objednávek</dt>
            <dd>{zakaznik.pocet_objednavek}</dd>
            <dt>Obrat bez storn</dt>
            <dd>{czk.format(zakaznik.hodnota_nestornovanych)}</dd>
          </dl>

          <h2>Upravit profil</h2>
          <p className="admin-form__note">
            E-mail je unikátní klíč napojený na účet – mění ho výhradně CLI operátor. Role se přes rozhraní
            nastavit nedá.
          </p>
          {formChyba ? (
            <p className="admin-form__error" role="alert">
              {formChyba}
            </p>
          ) : null}
          {formOk ? (
            <p className="admin-form__ok" role="status">
              {formOk}
            </p>
          ) : null}
          <form className="admin-form" onSubmit={ulozit}>
            <div className="admin-form__row">
              <label className="field">
                <span>Jméno</span>
                <input value={jmeno} onChange={(e) => setJmeno(e.target.value)} required minLength={2} maxLength={50} />
              </label>
              <label className="field">
                <span>Příjmení</span>
                <input value={prijmeni} onChange={(e) => setPrijmeni(e.target.value)} required minLength={2} maxLength={50} />
              </label>
            </div>
            <label className="field">
              <span>Telefon (volitelný)</span>
              <input value={telefon} onChange={(e) => setTelefon(e.target.value)} maxLength={20} placeholder="např. +420 777 123 456" />
            </label>
            <div className="admin-form__actions">
              <button type="submit" className="btn btn--gold btn--sm" disabled={saving}>
                {saving ? "Ukládám…" : "Uložit změny"}
              </button>
            </div>
          </form>

          <h2>Aktivace účtu</h2>
          <p className="admin-form__note">
            Deaktivace okamžitě přestane platit na všechny dříve vydané tokeny – zákazník okamžitě přijde o
            přihlášení. Historie objednávek zůstává nedotčená.
          </p>
          {zakaznik.aktivni ? (
            potvrzeni === "deaktivace" ? (
              <div className="admin__actions">
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  disabled={akcePending}
                  onClick={() => prepnoutStav(false)}
                >
                  {akcePending ? "…" : "Ano, deaktivovat"}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPotvrzeni(null)}>
                  Zrušit
                </button>
              </div>
            ) : (
              <div className="admin__actions">
                <button type="button" className="btn btn--danger btn--sm" onClick={() => setPotvrzeni("deaktivace")}>
                  Deaktivovat profil i účet
                </button>
              </div>
            )
          ) : (
            <div className="admin__actions">
              <button type="button" className="btn btn--gold btn--sm" disabled={akcePending} onClick={() => prepnoutStav(true)}>
                {akcePending ? "…" : "Obnovit aktivaci"}
              </button>
            </div>
          )}
        </section>

        <aside className="order__side">
          <section className="order__block">
            <h2>Historie objednávek</h2>
            {detail.objednavky.length === 0 ? (
              <p className="order__muted">Zatím nic nenakoupil.</p>
            ) : (
              <table className="order-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Stav</th>
                    <th className="num">Celkem</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {detail.objednavky.map((o) => (
                    <tr key={o.objednavka_id}>
                      <td>#{o.objednavka_id}</td>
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
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
