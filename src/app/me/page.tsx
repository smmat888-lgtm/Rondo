"use client";

import { useEffect, useState } from "react";
import { api, dateIn, dayLabel, timeIn, type StaffLite } from "@/lib/client";
import { type PunchType } from "@/lib/hours";
import { useLang } from "@/lib/i18n";
import type { DayAvailability } from "@/lib/availability";
import { addDays, formatHours, formatMoney } from "@/lib/time";

type Session = { start: string; end: string | null; paidMinutes: number; flags: string[]; breaks: { start: string; end: string | null }[] };
type Week = {
  timezone: string;
  overtimeAfterHours: number;
  week: string[];
  staff: { name: string; role: string; hourlyRateCents: number };
  shifts: { id: string; startAt: string; endAt: string }[];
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
  availability: DayAvailability[];
  swaps: { id: string; shiftId: string; fromStaffId: string; fromName: string; toStaffId: string | null; toName: string | null; status: string; startAt: string; endAt: string; role: string }[];
};

export default function MyHoursPage() {
  const { t, lang, punch, server } = useLang();
  const [staff, setStaff] = useState<StaffLite[]>([]);
  const [staffId, setStaffId] = useState("");
  const [pin, setPin] = useState("");
  const [anchor, setAnchor] = useState<string | undefined>();
  const [data, setData] = useState<Week | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offDate, setOffDate] = useState("");
  const [offNote, setOffNote] = useState("");
  const [avail, setAvail] = useState<DayAvailability[] | null>(null);
  const [availMsg, setAvailMsg] = useState<string | null>(null);

  useEffect(() => {
    api<{ staff: StaffLite[] }>("/api/staff").then((r) => setStaff(r.staff));
  }, []);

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

  async function swap(action: "offer" | "take" | "cancel", id: string) {
    try {
      const key = action === "offer" ? "shiftId" : "swapId";
      await api("/api/me/swaps", { method: "POST", body: JSON.stringify({ staffId, pin, action, [key]: id }) });
      setError(null);
      await load(anchor);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function saveAvail() {
    if (!avail) return;
    try {
      await api("/api/me/availability", { method: "PUT", body: JSON.stringify({ staffId, pin, days: avail }) });
      setAvailMsg(t("avail.saved"));
      setError(null);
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
        <button className="btn ghost" onClick={() => { setData(null); setPin(""); setAvail(null); setAvailMsg(null); }}>
          {t("common.signOut")}
        </button>
      </div>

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

      <h2>{t("avail.title")}</h2>
      <p className="muted">{t("avail.lead")}</p>
      {(() => {
        const days = avail ?? data.availability;
        const set = (i: number, patch: Partial<DayAvailability>) => {
          setAvailMsg(null);
          setAvail(days.map((d) => (d.weekday === i ? { ...d, ...patch } : d)));
        };
        const mode = (d: DayAvailability) => (!d.available ? "none" : d.from || d.to ? "between" : "any");
        return (
          <table>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 0].map((i) => {
                const d = days[i];
                return (
                  <tr key={i}>
                    <td>{t(`day.${i}` as "day.0")}</td>
                    <td>
                      <select
                        value={mode(d)}
                        aria-label={t(`day.${i}` as "day.0")}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === "any") set(i, { available: true, from: null, to: null });
                          if (v === "none") set(i, { available: false, from: null, to: null });
                          if (v === "between") set(i, { available: true, from: d.from ?? "17:00", to: d.to ?? "23:59" });
                        }}
                      >
                        <option value="any">{t("avail.any")}</option>
                        <option value="none">{t("avail.none")}</option>
                        <option value="between">{t("avail.between")}</option>
                      </select>
                    </td>
                    <td>
                      {mode(d) === "between" && (
                        <>
                          <input type="time" value={d.from ?? ""} onChange={(e) => set(i, { from: e.target.value || null })} />{" "}
                          {t("common.to")}{" "}
                          <input type="time" value={d.to ?? ""} onChange={(e) => set(i, { to: e.target.value || null })} />
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      })()}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={saveAvail} disabled={!avail}>
          {t("avail.save")}
        </button>
        {availMsg && <span className="tag on">{availMsg}</span>}
      </div>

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
                </td>
                <td>
                  {(() => {
                    const w = data.swaps.find((x) => x.shiftId === s.id);
                    if (w) {
                      return (
                        <>
                          <span className="tag late">
                            {w.status === "taken" ? t("swap.takenBy", { name: w.toName ?? "" }) : t("swap.offered")}
                          </span>{" "}
                          <button className="btn ghost" onClick={() => swap("cancel", w.id)}>
                            {t("swap.cancel")}
                          </button>
                        </>
                      );
                    }
                    return Date.parse(s.startAt) > Date.now() ? (
                      <button className="btn ghost" onClick={() => swap("offer", s.id)}>
                        {t("swap.offer")}
                      </button>
                    ) : null;
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>{t("swap.grabs")}</h2>
      <p className="muted">{t("swap.grabsLead")}</p>
      {(() => {
        const grabs = data.swaps.filter(
          (w) => w.fromStaffId !== staffId && (w.status === "open" || w.toStaffId === staffId),
        );
        return grabs.length === 0 ? (
          <p className="muted">{t("swap.noGrabs")}</p>
        ) : (
          <table>
            <tbody>
              {grabs.map((w) => (
                <tr key={w.id}>
                  <td>{dayLabel(dateIn(w.startAt, tz), lang)}</td>
                  <td>
                    {timeIn(w.startAt, tz, lang)} {t("common.to")} {timeIn(w.endAt, tz, lang)}
                  </td>
                  <td>
                    {w.role} · {t("swap.from", { name: w.fromName })}
                  </td>
                  <td>
                    {w.toStaffId === staffId ? (
                      <span className="tag late">{t("swap.youTook")}</span>
                    ) : (
                      <button className="btn" onClick={() => swap("take", w.id)}>
                        {t("swap.take")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      })()}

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

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="card stat">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}
