"use client";

import { useCallback, useEffect, useState } from "react";
import { api, dayLabel, timeIn, dateIn, type StaffLite } from "@/lib/client";
import { addDays, formatHours, minutesBetween } from "@/lib/time";
import { NOVA_SCOTIA, rulesFor, type ProvinceRules } from "@/lib/rules";
import ManagerBar from "../ManagerBar";
import { useLang } from "@/lib/i18n";
import type { PunchType } from "@/lib/hours";
import { availabilityProblem, type DayAvailability } from "@/lib/availability";

type Shift = { id: string; staffId: string; role: string; startAt: string; endAt: string; note: string | null };
type Week = {
  weekStart: string;
  days: string[];
  shifts: Shift[];
  timeOff: { staffId: string; date: string; note: string | null }[];
  availability: Record<string, DayAvailability[]>;
  swaps: { id: string; shiftId: string; fromStaffId: string; fromName: string; toStaffId: string | null; toName: string | null; status: string; startAt: string; endAt: string; role: string }[];
};
type Draft = { staffId: string; date: string; start: string; end: string };

export default function SchedulePage() {
  const { t, lang, server } = useLang();
  const [tz, setTz] = useState("America/Halifax");
  const [staff, setStaff] = useState<StaffLite[]>([]);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isManager, setIsManager] = useState(false);
  const [rules, setRules] = useState<ProvinceRules>(NOVA_SCOTIA);
  const [fix, setFix] = useState<{ i: number; staffId: string; type: PunchType; date: string; time: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewTick, setReviewTick] = useState(0);
  const [review, setReview] = useState<{ staffId: string; name: string; when: string | null; text: string }[] | null>(null);

  const load = useCallback(async (date: string | null) => {
    const q = date ? `?week=${date}` : "";
    setWeek(await api<Week>(`/api/shifts${q}`));
  }, []);

  useEffect(() => {
    api<{ venue: { timezone: string; province: string }; staff: StaffLite[] }>("/api/staff").then((r) => {
      setTz(r.venue.timezone);
      try {
        setRules(rulesFor(r.venue.province));
      } catch {
        // unknown province: keep the default
      }
      setStaff(r.staff);
    });
  }, []);
  useEffect(() => {
    load(anchor).catch((e) => setError(e.message));
  }, [anchor, load]);
  useEffect(() => {
    if (!isManager || !week) return setReview(null);
    api<{ items: NonNullable<typeof review> }>(`/api/review?week=${week.weekStart}`)
      .then((r) => setReview(r.items))
      .catch(() => setReview(null));
  }, [isManager, week, reviewTick]);

  async function copyLastWeek() {
    if (!week) return;
    try {
      const r = await api<{ copied: number; skipped: number }>("/api/shifts/copy", {
        method: "POST",
        body: JSON.stringify({ from: addDays(week.weekStart, -7), to: week.weekStart }),
      });
      setNotice(t("tools.copied", r));
      setError(null);
      await load(anchor);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function decide(id: string, approve: boolean) {
    try {
      await api(`/api/swaps/${id}`, { method: "POST", body: JSON.stringify({ approve }) });
      setError(null);
      await load(anchor);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function addFix() {
    if (!fix) return;
    try {
      await api("/api/punches/manager", { method: "POST", body: JSON.stringify(fix) });
      setNotice(t("review.added", { name: name(fix.staffId) }));
      setFix(null);
      setError(null);
      setReviewTick((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save() {
    if (!draft) return;
    try {
      await api("/api/shifts", { method: "POST", body: JSON.stringify(draft) });
      setDraft(null);
      setError(null);
      await load(anchor);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/shifts/${id}`, { method: "DELETE" });
      setError(null);
      await load(anchor);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!week) return <p className="muted">{t("schedule.loading")}</p>;
  const today = dateIn(new Date().toISOString(), tz);
  const shiftsOn = (staffId: string, day: string) =>
    week.shifts.filter((s) => s.staffId === staffId && dateIn(s.startAt, tz) === day);
  const weekMinutes = (staffId: string) =>
    week.shifts.filter((s) => s.staffId === staffId).reduce((sum, s) => sum + minutesBetween(s.startAt, s.endAt), 0);
  const name = (id: string) => staff.find((s) => s.id === id)?.name ?? "";
  const offOn = (staffId: string, day: string) => week.timeOff.find((o) => o.staffId === staffId && o.date === day);
  const draftOff = draft ? offOn(draft.staffId, draft.date) : undefined;
  const draftAvail = draft
    ? availabilityProblem(week.availability[draft.staffId] ?? [], draft.date, draft.start, draft.end)
    : null;
  const unavailable = (staffId: string, day: string) =>
    week.availability[staffId]?.[new Date(`${day}T12:00:00Z`).getUTCDay()]?.available === false;

  return (
    <>
      <h1>{t("schedule.title")}</h1>
      <p className="print-only">{t("me.weekOf", { day: dayLabel(week.weekStart, lang) })}</p>
      <p className="sub">
        {t("schedule.lead", {
          day: dayLabel(week.weekStart, lang),
          h: rules.overtimeAfterMinutes / 60,
          province: t(rules.province === "QC" ? "province.QC" : "province.NS"),
        })}
      </p>
      <ManagerBar onChange={(m) => setIsManager(!!m)} />
      <div className="row" style={{ marginBottom: 14 }}>
        <button className="btn ghost" onClick={() => setAnchor(addDays(week.weekStart, -7))}>
          {t("common.prevWeek")}
        </button>
        <button className="btn ghost" onClick={() => setAnchor(null)}>
          {t("common.thisWeek")}
        </button>
        <button className="btn ghost" onClick={() => setAnchor(addDays(week.weekStart, 7))}>
          {t("common.nextWeek")}
        </button>
        <button className="btn ghost no-print" onClick={() => window.print()}>
          {t("tools.print")}
        </button>
        {isManager && (
          <button className="btn ghost" onClick={copyLastWeek}>
            {t("tools.copy")}
          </button>
        )}
        {isManager && (
          <a className="btn ghost" href={`/api/payroll?week=${week.weekStart}&format=csv`} download>
            {t("schedule.payroll")}
          </a>
        )}
      </div>
      {error && <div className="banner bad">{server(error)}</div>}
      {isManager && week.swaps.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <b>{t("swap.requests", { n: week.swaps.filter((w) => w.status === "taken").length })}</b>
          <table>
            <tbody>
              {week.swaps.map((w) => {
                const d = dateIn(w.startAt, tz);
                const startHm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(w.startAt));
                const endHm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(w.endAt));
                const warn =
                  w.toStaffId &&
                  (availabilityProblem(week.availability[w.toStaffId] ?? [], d, startHm, endHm) ||
                    (week.timeOff.some((o) => o.staffId === w.toStaffId && o.date === d) ? t("dayoff.tag") : null));
                return (
                  <tr key={w.id}>
                    <td>
                      {dayLabel(d, lang)} {timeIn(w.startAt, tz, lang)} {t("common.to")} {timeIn(w.endAt, tz, lang)}
                    </td>
                    <td>
                      {w.status === "taken"
                        ? t("swap.requestLine", { to: w.toName ?? "", from: w.fromName })
                        : t("swap.openLine", { from: w.fromName })}
                      {warn && <div className="warn">{w.toName}: {server(warn)}</div>}
                    </td>
                    <td>
                      {w.status === "taken" && (
                        <>
                          <button className="btn" onClick={() => decide(w.id, true)}>
                            {t("swap.approve")}
                          </button>{" "}
                          <button className="btn ghost" onClick={() => decide(w.id, false)}>
                            {t("swap.decline")}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {notice && (
        <div className="banner ok" onClick={() => setNotice(null)}>
          {notice}
        </div>
      )}
      {review && (
        <div className="card" style={{ marginBottom: 14 }}>
          <b>{t("review.title", { n: review.length })}</b>
          {review.length === 0 ? (
            <p className="muted">{t("review.none")}</p>
          ) : (
            <>
              <p className="muted">{t("review.help")}</p>
              <table>
                <tbody>
                  {review.map((r, i) => (
                    <tr key={i}>
                      <td>{r.name}</td>
                      <td>{r.when ? `${dayLabel(dateIn(r.when, tz), lang)} ${timeIn(r.when, tz, lang)}` : ""}</td>
                      <td>
                        {server(r.text)}
                        {fix?.i === i && (
                          <form
                            className="row"
                            style={{ marginTop: 6 }}
                            onSubmit={(e) => {
                              e.preventDefault();
                              addFix();
                            }}
                          >
                            <select value={fix.type} onChange={(e) => setFix({ ...fix, type: e.target.value as PunchType })}>
                              {(["in", "break_start", "break_end", "out"] as PunchType[]).map((p) => (
                                <option key={p} value={p}>
                                  {t(`punch.${p}`)}
                                </option>
                              ))}
                            </select>
                            <input type="date" value={fix.date} onChange={(e) => setFix({ ...fix, date: e.target.value })} required />
                            <input type="time" value={fix.time} onChange={(e) => setFix({ ...fix, time: e.target.value })} required />
                            <button className="btn">{t("review.add")}</button>
                            <button type="button" className="btn ghost" onClick={() => setFix(null)}>
                              {t("common.cancel")}
                            </button>
                          </form>
                        )}
                      </td>
                      <td>
                        {r.when && fix?.i !== i && (
                          <button
                            className="btn ghost"
                            onClick={() =>
                              setFix({
                                i,
                                staffId: r.staffId,
                                type: /no clock-in/.test(r.text) ? "in" : /Break started twice/.test(r.text) ? "break_end" : "out",
                                date: dateIn(r.when!, tz),
                                time: "",
                              })
                            }
                          >
                            {t("review.fix")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}

      {draft && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="row">
            <div>
              <b>{name(draft.staffId)}</b>
              <div className="muted">{dayLabel(draft.date, lang)}</div>
            </div>
            <label>
              {t("schedule.start")}
              <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
            </label>
            <label>
              {t("schedule.end")}
              <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
            </label>
            <button className="btn" onClick={save}>
              {t("schedule.addShift")}
            </button>
            <button className="btn ghost" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </button>
          </div>
          {draft.end < draft.start && <p className="muted">{t("schedule.overnight")}</p>}
          {draftAvail && (
            <div className="banner">{t("avail.warn", { name: name(draft.staffId), reason: server(draftAvail) })}</div>
          )}
          {draftOff && (
            <div className="banner">
              {t("dayoff.warn", { name: name(draft.staffId), note: draftOff.note ? ` (${draftOff.note})` : "" })}
            </div>
          )}
        </div>
      )}

      <div className="grid-wrap">
        <div className="grid">
          <div className="head">{t("schedule.staff")}</div>
          {week.days.map((d) => (
            <div key={d} className={`head ${d === today ? "today" : ""}`}>
              {dayLabel(d, lang)}
            </div>
          ))}
          <div className="head">{t("schedule.week")}</div>

          {staff.map((s) => {
            const total = weekMinutes(s.id);
            return (
              <Row key={s.id}>
                <div className="who">
                  <b>{s.name}</b>
                  <span className="muted">{s.role}</span>
                </div>
                {week.days.map((d) => (
                  <div key={d} className="cell">
                    {unavailable(s.id, d) && <span className="tag">{t("avail.tagNone")}</span>}
                    {offOn(s.id, d) && (
                      <span className="tag late" title={offOn(s.id, d)?.note ?? ""}>
                        {t("dayoff.tag")}
                      </span>
                    )}
                    {shiftsOn(s.id, d).map((sh) => (
                      <div key={sh.id} className="chip">
                        {week.swaps.some((w) => w.shiftId === sh.id) && <span className="tag late">{t("swap.offered")}</span>}
                        <span>
                          {timeIn(sh.startAt, tz, lang)} {t("common.to")} {timeIn(sh.endAt, tz, lang)}
                        </span>
                        {isManager && (
                          <button aria-label={t("schedule.remove")} onClick={() => remove(sh.id)}>
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {isManager && (
                      <button
                        className="add"
                        aria-label={t("schedule.addFor", { name: s.name, day: dayLabel(d, lang) })}
                        onClick={() => setDraft({ staffId: s.id, date: d, start: "17:00", end: "23:00" })}
                      >
                        +
                      </button>
                    )}
                  </div>
                ))}
                <div className={`total ${total > rules.overtimeAfterMinutes ? "over" : ""}`}>
                  {formatHours(total, lang)}
                  {total > rules.overtimeAfterMinutes && <div>{t("schedule.overtime")}</div>}
                </div>
              </Row>
            );
          })}
        </div>
      </div>
    </>
  );
}

// Grid rows are flat children of the CSS grid; this keeps the JSX readable.
function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
