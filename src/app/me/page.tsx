"use client";

import { Fragment, useEffect, useState } from "react";
import { api, dateIn, dayLabel, timeIn, type StaffLite } from "@/lib/client";
import { type PunchType } from "@/lib/hours";
import { useLang } from "@/lib/i18n";
import { addDays, formatHours, formatMoney } from "@/lib/time";

type Session = { start: string; end: string | null; paidMinutes: number; flags: string[]; breaks: { start: string; end: string | null }[] };
type Window = { dow: number; start: string; end: string };

type Week = {
  timezone: string;
  overtimeAfterHours: number;
  week: string[];
  staff: { name: string; role: string; hourlyRateCents: number };
  shifts: { id: string; startAt: string; endAt: string; note: string | null }[];
  offers: { offerId: string; role: string; startAt: string; endAt: string; expiresAt: string }[];
  notifications: { id: string; subject: string; body: string; createdAt: string }[];
  availability: Window[];
  sessions: Session[];
  punches: { id: string; type: PunchType; clientTime: string; receiptCode: string; syncedLate: boolean; flag: string | null }[];
  pay: {
    paidMinutes: number;
    regularMinutes: number;
    overtimeMinutes: number;
    overtimePayCents: number;
    callInTopUpCents: number;
    grossCents: number;
    warnings: string[];
  };
  tipsCents: number;
  timeOff: { date: string; note: string | null }[];
};

export default function MyHoursPage() {
  const { t, lang, punch, server } = useLang();
  const [staff, setStaff] = useState<StaffLite[]>([]);
  const [staffId, setStaffId] = useState("");
  const [pin, setPin] = useState("");
  const [anchor, setAnchor] = useState<string | undefined>();
  const [data, setData] = useState<Week | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [offDate, setOffDate] = useState("");
  const [offNote, setOffNote] = useState("");

  useEffect(() => {
    api<{ staff: StaffLite[] }>("/api/staff").then((r) => setStaff(r.staff));
  }, []);

  async function act(url: string, payload: object, done: string) {
    try {
      await api(url, { method: "POST", body: JSON.stringify({ staffId, pin, ...payload }) });
      setNotice(done);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setNotice(null);
    }
    await load(anchor);
  }

  async function load(week?: string) {
    try {
      setData(await api<Week>("/api/me", { method: "POST", body: JSON.stringify({ staffId, pin, week }) }));
      setAnchor(week);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function dayOff(method: "POST" | "DELETE", date: string, note?: string) {
    try {
      await api("/api/me/timeoff", { method, body: JSON.stringify({ staffId, pin, date, note }) });
      setOffDate("");
      setOffNote("");
      await load(anchor);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!data) {
    return (
      <>
        <h1>{t("me.title")}</h1>
        <p className="sub">{t("me.lead")}</p>
        {error && <div className="banner bad">{server(error)}</div>}
        <form
          className="card row"
          style={{ maxWidth: 560 }}
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
        >
          <label>
            {t("common.name")}
            <select value={staffId} onChange={(e) => setStaffId(e.target.value)} required>
              <option value="">{t("common.choose")}</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("common.pin")}
            <input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} required />
          </label>
          <button className="btn">{t("me.show")}</button>
        </form>
      </>
    );
  }

  const tz = data.timezone;
  const weekStart = data.week[0];
  return (
    <>
      <h1>{data.staff.name}</h1>
      <p className="sub">
        {t("me.weekOf", { day: dayLabel(weekStart, lang) })} · {data.staff.role} ·{" "}
        {formatMoney(data.staff.hourlyRateCents, lang)}/h
      </p>
      <div className="row" style={{ marginBottom: 14 }}>
        <button className="btn ghost" onClick={() => load(addDays(anchor ?? weekStart, -7))}>
          {t("common.prevWeek")}
        </button>
        <button className="btn ghost" onClick={() => load(undefined)}>
          {t("common.thisWeek")}
        </button>
        <button className="btn ghost" onClick={() => load(addDays(anchor ?? weekStart, 7))}>
          {t("common.nextWeek")}
        </button>
        <button className="btn ghost" onClick={() => { setData(null); setPin(""); }}>
          {t("common.signOut")}
        </button>
      </div>

      {notice && <div className="banner ok">{notice}</div>}

      {data.offers.map((o) => (
        <div key={o.offerId} className="card offer">
          <div>
            <b>{t("me.offerTitle")}</b>
            <div>
              {o.role}, {dayLabel(dateIn(o.startAt, tz), lang)} {timeIn(o.startAt, tz, lang)} {t("common.to")} {timeIn(o.endAt, tz, lang)}
            </div>
            <div className="muted">{t("me.offerAnswerBy", { time: timeIn(o.expiresAt, tz, lang) })}</div>
          </div>
          <div className="row">
            <button className="btn" onClick={() => act("/api/me/offer", { offerId: o.offerId, accept: true }, t("me.taken"))}>
              {t("me.take")}
            </button>
            <button className="btn ghost" onClick={() => act("/api/me/offer", { offerId: o.offerId, accept: false }, t("me.declined"))}>
              {t("me.cant")}
            </button>
          </div>
        </div>
      ))}

      <div className="cards">
        <Stat k={t("me.hoursWorked")} v={formatHours(data.pay.paidMinutes, lang)} />
        <Stat k={t("me.overtime", { h: data.overtimeAfterHours })} v={formatHours(data.pay.overtimeMinutes, lang)} />
        <Stat k={t("me.estPay")} v={formatMoney(data.pay.grossCents, lang)} />
        <Stat k={t("me.tips")} v={formatMoney(data.tipsCents, lang)} />
      </div>
      {data.pay.callInTopUpCents > 0 && (
        <p className="muted">{t("me.callIn", { amount: formatMoney(data.pay.callInTopUpCents, lang) })}</p>
      )}
      <p className="muted">{t("me.estimate")}</p>
      {data.pay.warnings.map((w, i) => (
        <div key={i} className="banner">
          {server(w)}
        </div>
      ))}

      {error && <div className="banner bad">{server(error)}</div>}

      <h2>{t("me.daysOff")}</h2>
      <p className="muted">{t("me.daysOffLead")}</p>
      {data.timeOff.length === 0 ? (
        <p className="muted">{t("me.noDaysOff")}</p>
      ) : (
        <table>
          <tbody>
            {data.timeOff.map((o) => (
              <tr key={o.date}>
                <td>
                  {dayLabel(o.date, lang)} ({o.date})
                </td>
                <td className="muted">{o.note}</td>
                <td>
                  <button className="btn ghost" onClick={() => dayOff("DELETE", o.date)}>
                    {t("me.cancelDayOff")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form
        className="row"
        style={{ marginTop: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (offDate) dayOff("POST", offDate, offNote);
        }}
      >
        <input type="date" value={offDate} onChange={(e) => setOffDate(e.target.value)} required />
        <input placeholder={t("me.reason")} value={offNote} maxLength={200} onChange={(e) => setOffNote(e.target.value)} />
        <button className="btn" disabled={!offDate}>
          {t("me.ask")}
        </button>
      </form>

      <h2>{t("me.scheduled")}</h2>
      {data.shifts.length === 0 ? (
        <p className="muted">{t("me.noShifts")}</p>
      ) : (
        <table>
          <tbody>
            {data.shifts.map((s) => (
              <tr key={s.id}>
                <td>{dayLabel(dateIn(s.startAt, tz), lang)}</td>
                <td>
                  {timeIn(s.startAt, tz, lang)} {t("common.to")} {timeIn(s.endAt, tz, lang)}
                  {s.note && <div className="muted">{s.note}</div>}
                </td>
                <td style={{ textAlign: "right" }}>
                  {Date.parse(s.endAt) > Date.now() && (
                    <button
                      className="btn ghost"
                      onClick={() => {
                        if (confirm(t("me.cantConfirm"))) act(`/api/shifts/${s.id}/callout`, {}, t("me.calledOut"));
                      }}
                    >
                      {t("me.cantMake")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>{t("me.worked")}</h2>
      {data.sessions.length === 0 ? (
        <p className="muted">{t("me.noPunches")}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{t("me.day")}</th>
              <th>{t("me.in")}</th>
              <th>{t("me.out")}</th>
              <th>{t("me.breaks")}</th>
              <th>{t("me.paid")}</th>
            </tr>
          </thead>
          <tbody>
            {data.sessions.map((s, i) => (
              <tr key={i}>
                <td>{dayLabel(dateIn(s.start, tz), lang)}</td>
                <td>{timeIn(s.start, tz, lang)}</td>
                <td>{s.end ? timeIn(s.end, tz, lang) : <span className="tag on">{t("state.on")}</span>}</td>
                <td>{s.breaks.length || t("me.none")}</td>
                <td>
                  {formatHours(s.paidMinutes, lang)}
                  {s.flags.map((f) => (
                    <div key={f} className="warn">
                      {server(f)}
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data.notifications.length > 0 && (
        <>
          <h2>{t("me.messages")}</h2>
          <table>
            <tbody>
              {data.notifications.map((n) => (
                <tr key={n.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>
                    {dayLabel(dateIn(n.createdAt, tz), lang)} {timeIn(n.createdAt, tz, lang)}
                  </td>
                  <td>
                    <b>{n.subject}</b>
                    <div className="muted" style={{ whiteSpace: "pre-line" }}>
                      {n.body}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <Availability initial={data.availability} save={(windows) => act("/api/me/availability", { windows }, t("avail.saved"))} />

      <h2>{t("me.receipts")}</h2>
      <table>
        <thead>
          <tr>
            <th>{t("me.when")}</th>
            <th>{t("me.punch")}</th>
            <th>{t("me.receipt")}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {data.punches.map((p) => (
            <tr key={p.id}>
              <td>
                {dayLabel(dateIn(p.clientTime, tz), lang)} {timeIn(p.clientTime, tz, lang)}
              </td>
              <td>{punch(p.type)}</td>
              <td className="code">{p.receiptCode}</td>
              <td>
                {p.syncedLate && <span className="tag late">{t("me.late")}</span>}
                {p.flag && <div className="warn">{server(p.flag)}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Availability(props: { initial: Window[]; save: (w: Window[]) => void }) {
  const { t } = useLang();
  // No rows saved means "any time", shown as every day ticked 00:00 to 00:00.
  const start = (dow: number) => props.initial.find((w) => w.dow === dow);
  const [rows, setRows] = useState(() =>
    [0, 1, 2, 3, 4, 5, 6].map((dow) => ({
      on: props.initial.length === 0 || !!start(dow),
      start: start(dow)?.start ?? "00:00",
      end: start(dow)?.end ?? "00:00",
    })),
  );
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const anyTime = rows.every((r) => r.on && r.start === "00:00" && r.end === "00:00");

  return (
    <>
      <h2>{t("avail.title")}</h2>
      <p className="muted">{t("avail.lead")}</p>
      <div className="card avail">
        {rows.map((r, i) => (
          <Fragment key={i}>
            <b>{t(`dow.${i}` as "dow.0")}</b>
            <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={r.on} onChange={(e) => set(i, { on: e.target.checked })} /> {r.on ? t("avail.on") : t("avail.off")}
            </label>
            <span className="row">
              {r.on && (
                <>
                  <input type="time" value={r.start} onChange={(e) => set(i, { start: e.target.value })} />
                  <span className="muted">{t("common.to")}</span>
                  <input type="time" value={r.end} onChange={(e) => set(i, { end: e.target.value })} />
                </>
              )}
            </span>
          </Fragment>
        ))}
        <span />
        <button className="btn" onClick={() => props.save(anyTime ? [] : rows.flatMap((r, dow) => (r.on ? [{ dow, start: r.start, end: r.end }] : [])))}>
          {t("avail.save")}
        </button>
      </div>
    </>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="card stat">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}
