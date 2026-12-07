"use client";

import { useEffect, useState } from "react";
import { api, dayLabel } from "@/lib/client";
import { splitTips } from "@/lib/tips";
import { addDays, formatHours, formatMoney } from "@/lib/time";
import ManagerBar from "../ManagerBar";
import { useLang } from "@/lib/i18n";

type TipDay = {
  date: string;
  poolCents: number | null;
  shares: { staffId: string; name: string; minutes: number; amountCents: number }[];
};

export default function TipsPage() {
  const { t, lang, server } = useLang();
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Halifax" }).format(new Date()));
  const [day, setDay] = useState<TipDay | null>(null);
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setMsg(null);
    api<TipDay>(`/api/tips?date=${date}`).then((d) => {
      setDay(d);
      setAmount(d.poolCents == null ? "" : (d.poolCents / 100).toFixed(2));
    });
  }, [date]);

  const cents = Math.round(parseFloat(amount || "0") * 100);
  const valid = Number.isFinite(cents) && cents >= 0;
  // Live preview while typing; the server does the same split when saving.
  const preview = day && valid ? splitTips(cents, day.shares) : [];
  const names = new Map(day?.shares.map((s) => [s.staffId, s.name]));

  async function save() {
    try {
      const d = await api<TipDay>("/api/tips", { method: "POST", body: JSON.stringify({ date, amountCents: cents }) });
      setDay(d);
      setMsg({ ok: true, text: t("tips.saved", { amount: formatMoney(cents, lang), n: d.shares.length }) });
    } catch (e) {
      setMsg({ ok: false, text: server((e as Error).message) });
    }
  }

  return (
    <>
      <h1>{t("tips.title")}</h1>
      <p className="sub">{t("tips.lead")}</p>
      <ManagerBar />
      <div className="row" style={{ marginBottom: 14 }}>
        <button className="btn ghost" onClick={() => setDate(addDays(date, -1))}>
          {t("tips.prevDay")}
        </button>
        <label>
          {t("tips.day")}
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <button className="btn ghost" onClick={() => setDate(addDays(date, 1))}>
          {t("tips.nextDay")}
        </button>
      </div>
      {msg && <div className={`banner ${msg.ok ? "ok" : "bad"}`}>{msg.text}</div>}

      <div className="card" style={{ maxWidth: 640 }}>
        <div className="row">
          <label>
            {t("tips.pool", { day: dayLabel(date, lang) })}
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          </label>
          <button className="btn" onClick={save} disabled={!valid || !day?.shares.some((s) => s.minutes > 0)}>
            {day?.poolCents == null ? t("tips.save") : t("tips.update")}
          </button>
        </div>
        <table style={{ marginTop: 14 }}>
          <thead>
            <tr>
              <th>{t("tips.who")}</th>
              <th>{t("tips.hours")}</th>
              <th>{t("tips.share")}</th>
            </tr>
          </thead>
          <tbody>
            {preview.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">
                  {t("tips.nobody")}
                </td>
              </tr>
            )}
            {preview.map((s) => (
              <tr key={s.staffId}>
                <td>{names.get(s.staffId)}</td>
                <td>{formatHours(s.minutes, lang)}</td>
                <td>{formatMoney(s.amountCents, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
