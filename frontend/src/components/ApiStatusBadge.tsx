import { useEffect, useState } from "react";
import { fetchHealth } from "../api";

type Status = "checking" | "ok" | "down";

/**
 * Zelená/červená tečka podle /api/health – overuje API *i* databázi.
 * Kontrola se opakuje každých 30 s, aby badge zůstal upřímný i po výpadku.
 */
export default function ApiStatusBadge() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        await fetchHealth();
        if (alive) setStatus("ok");
      } catch {
        if (alive) setStatus("down");
      }
    };
    check();
    const timer = window.setInterval(check, 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="header__status" title="Stav API + databáze">
      <span className={`status-dot ${status === "ok" ? "status-dot--ok" : ""}`} />
      {status === "checking"
        ? "ověřuji dostupnost…"
        : status === "ok"
          ? "API + databáze běží"
          : "API nedostupné"}
    </div>
  );
}
