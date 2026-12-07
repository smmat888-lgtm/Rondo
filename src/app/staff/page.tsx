"use client";

import { useCallback, useState } from "react";
import { api } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import ManagerBar from "../ManagerBar";

type Person = { id: string; name: string; role: string; hourlyRateCents: number; tipEligible: boolean };
type Edit = { name: string; role: string; rate: string; tips: boolean; pin: string };

const toEdit = (p: Person): Edit => ({ name: p.name, role: p.role, rate: (p.hourlyRateCents / 100).toFixed(2), tips: p.tipEligible, pin: "" });
const cents = (rate: string) => Math.round(Number(rate.replace(",", ".")) * 100);

export default function StaffPage() {
  const { t, server } = useLang();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [draft, setDraft] = useState<Edit>({ name: "", role: "", rate: "17.00", tips: true, pin: "" });

  const load = useCallback(async () => {
    const r = await api<{ staff: Person[] }>("/api/staff/manage");
    setPeople(r.staff);
    setEdits(Object.fromEntries(r.staff.map((p) => [p.id, toEdit(p)])));
  }, []);

  async function act(fn: () => Promise<unknown>, ok: string): Promise<boolean> {
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      setConfirm(null);
      await load();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: server((e as Error).message) });
      return false;
    }
  }

  const set = (id: string, patch: Partial<Edit>) => setEdits({ ...edits, [id]: { ...edits[id], ...patch } });

  return (
    <>
      <h1>{t("staff.title")}</h1>
      <p className="sub">{t("staff.lead")}</p>
      <ManagerBar onChange={(m) => (m ? load().catch(() => setPeople(null)) : setPeople(null))} />
      {msg && <div className={`banner ${msg.ok ? "ok" : "bad"}`}>{msg.text}</div>}
      {!people ? (
        <p className="muted">{t("staff.managersOnly")}</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>{t("common.name")}</th>
                <th>{t("staff.role")}</th>
                <th>{t("staff.rate")}</th>
                <th>{t("staff.tips")}</th>
                <th />
                <th>{t("staff.newPin")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const e = edits[p.id];
                if (!e) return null;
                return (
                  <tr key={p.id}>
                    <td>
                      <input aria-label={t("common.name")} value={e.name} onChange={(x) => set(p.id, { name: x.target.value })} />
                    </td>
                    <td>
                      <input aria-label={t("staff.role")} value={e.role} onChange={(x) => set(p.id, { role: x.target.value })} style={{ width: 110 }} />
                    </td>
                    <td>
                      <input aria-label={t("staff.rate")} inputMode="decimal" value={e.rate} onChange={(x) => set(p.id, { rate: x.target.value })} style={{ width: 80 }} />
                    </td>
                    <td>
                      <input aria-label={t("staff.tips")} type="checkbox" checked={e.tips} onChange={(x) => set(p.id, { tips: x.target.checked })} />
                    </td>
                    <td>
                      <button
                        className="btn ghost"
                        onClick={() =>
                          act(
                            () =>
                              api(`/api/staff/manage/${p.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({ name: e.name, role: e.role, hourlyRateCents: cents(e.rate), tipEligible: e.tips }),
                              }),
                            t("staff.saved"),
                          )
                        }
                      >
                        {t("staff.save")}
                      </button>
                    </td>
                    <td>
                      <input
                        aria-label={`${t("staff.newPin")} ${p.name}`}
                        type="password"
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={4}
                        value={e.pin}
                        onChange={(x) => set(p.id, { pin: x.target.value.replace(/\D/g, "") })}
                        style={{ width: 70 }}
                      />{" "}
                      <button
                        className="btn ghost"
                        disabled={e.pin.length !== 4}
                        onClick={() =>
                          act(
                            () => api(`/api/staff/manage/${p.id}`, { method: "POST", body: JSON.stringify({ pin: e.pin }) }),
                            t("staff.pinSet", { name: p.name }),
                          )
                        }
                      >
                        {t("staff.setPin")}
                      </button>
                    </td>
                    <td>
                      <button
                        className={`btn ${confirm === p.id ? "danger" : "ghost"}`}
                        onClick={() =>
                          confirm === p.id
                            ? act(() => api(`/api/staff/manage/${p.id}`, { method: "DELETE" }), t("staff.removed", { name: p.name }))
                            : setConfirm(p.id)
                        }
                      >
                        {confirm === p.id ? t("staff.sure", { name: p.name }) : t("staff.remove")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <p style={{ marginTop: 14 }}>
            <a className="btn ghost" href="/api/backup" download>
              {t("staff.backup")}
            </a>{" "}
            <span className="muted">{t("staff.backupHelp")}</span>
          </p>

          <h2>{t("staff.add")}</h2>
          <form
            className="row"
            onSubmit={(ev) => {
              ev.preventDefault();
              act(
                () =>
                  api("/api/staff/manage", {
                    method: "POST",
                    body: JSON.stringify({ name: draft.name, role: draft.role, hourlyRateCents: cents(draft.rate), tipEligible: draft.tips, pin: draft.pin }),
                  }),
                t("staff.added", { name: draft.name }),
              ).then((done) => done && setDraft({ name: "", role: "", rate: "17.00", tips: true, pin: "" }));
            }}
          >
            <label>
              {t("common.name")}
              <input value={draft.name} onChange={(x) => setDraft({ ...draft, name: x.target.value })} required />
            </label>
            <label>
              {t("staff.role")}
              <input value={draft.role} onChange={(x) => setDraft({ ...draft, role: x.target.value })} required style={{ width: 120 }} />
            </label>
            <label>
              {t("staff.rate")}
              <input inputMode="decimal" value={draft.rate} onChange={(x) => setDraft({ ...draft, rate: x.target.value })} required style={{ width: 80 }} />
            </label>
            <label>
              {t("staff.tips")}
              <input type="checkbox" checked={draft.tips} onChange={(x) => setDraft({ ...draft, tips: x.target.checked })} />
            </label>
            <label>
              {t("common.pin")}
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={4}
                value={draft.pin}
                onChange={(x) => setDraft({ ...draft, pin: x.target.value.replace(/\D/g, "") })}
                required
                style={{ width: 70 }}
              />
            </label>
            <button className="btn" disabled={draft.pin.length !== 4}>
              {t("staff.addBtn")}
            </button>
          </form>
        </>
      )}
    </>
  );
}
