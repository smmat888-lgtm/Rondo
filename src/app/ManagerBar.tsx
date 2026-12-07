"use client";

import { useEffect, useState } from "react";
import { api, type StaffLite } from "@/lib/client";
import { useLang } from "@/lib/i18n";

type Mgr = { id: string; name: string } | null;

// Sign-in strip for manager-only actions (schedule changes, tip pools, payroll).
// Staff can still look at the schedule and tips without signing in.
export default function ManagerBar({ onChange }: { onChange?: (m: Mgr) => void }) {
  const { t, server } = useLang();
  const [mgr, setMgr] = useState<Mgr | undefined>(undefined);
  const [managers, setManagers] = useState<StaffLite[]>([]);
  const [staffId, setStaffId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ manager: Mgr }>("/api/manager")
      .then((r) => {
        setMgr(r.manager);
        onChange?.(r.manager);
      })
      .catch(() => setMgr(null));
    api<{ staff: StaffLite[] }>("/api/staff")
      .then((r) => {
        const m = r.staff.filter((s) => s.role.toLowerCase() === "manager");
        setManagers(m);
        if (m.length) setStaffId(m[0].id);
      })
      .catch(() => {});
    // onChange is a callback prop; run once on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn() {
    try {
      const r = await api<{ manager: Mgr }>("/api/manager", { method: "POST", body: JSON.stringify({ staffId, pin }) });
      setMgr(r.manager);
      setPin("");
      setError(null);
      onChange?.(r.manager);
    } catch (e) {
      setError((e as Error).message);
      setPin("");
    }
  }

  async function signOut() {
    await api("/api/manager", { method: "DELETE" }).catch(() => {});
    setMgr(null);
    onChange?.(null);
  }

  if (mgr === undefined) return null;
  if (mgr) {
    return (
      <div className="status" style={{ marginBottom: 14 }}>
        <span className="dot" />
        {t("mgr.signedIn", { name: mgr.name })}
        <button className="btn ghost" onClick={signOut} style={{ marginLeft: 10 }}>
          {t("common.signOut")}
        </button>
      </div>
    );
  }
  return (
    <form
      className="row"
      style={{ marginBottom: 14, alignItems: "end" }}
      onSubmit={(e) => {
        e.preventDefault();
        signIn();
      }}
    >
      <span className="muted">{t("mgr.prompt")}</span>
      <label>
        {t("mgr.manager")}
        <select value={staffId} onChange={(e) => setStaffId(e.target.value)}>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("common.pin")}
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          style={{ width: 80 }}
        />
      </label>
      <button className="btn" type="submit" disabled={pin.length !== 4 || !staffId}>
        {t("mgr.signIn")}
      </button>
      {error && <span className="tag late">{server(error)}</span>}
    </form>
  );
}
