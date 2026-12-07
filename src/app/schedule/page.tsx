"use client";

import { useCallback, useEffect, useState } from "react";
import { api, dayLabel, timeIn, dateIn, type StaffLite } from "@/lib/client";
import { addDays, formatHours, formatMoney, minutesBetween } from "@/lib/time";
import { NOVA_SCOTIA, rulesFor, type ProvinceRules } from "@/lib/rules";
import ManagerBar from "../ManagerBar";
import { useLang } from "@/lib/i18n";
import type { PunchType } from "@/lib/hours";

type Shift = { id: string; staffId: string; role: string; startAt: string; endAt: string; note: string | null };
type OpenShift = {
  id: string;
  role: string;
  startAt: string;
  endAt: string;
  status: "draft" | "open" | "filled" | "unfilled";
  reason: string | null;
  filledBy: string | null;
  offers: { staffId: string; status: string }[];
};
type Note = { id: string; subject: string; body: string; createdAt: string };
type Week = {
  weekStart: string;
  days: string[];
  publishedAt: string | null;
  shifts: Shift[];
  timeOff: { staffId: string; date: string; note: string | null }[];
  openShifts: OpenShift[];
  inbox: Note[];
};
type Draft = { staffId: string; date: string; start: string; end: string; role: string };
type Issue = { level: "block" | "warn" | "info"; message: string; extraCostCents?: number };
type Built = { created: number; open: unknown[]; trimmed: unknown[]; costCents: number; budgetCents: number | null; notes: string[] };

export default function SchedulePage() {
  const { t, lang, server } = useLang();
  const [tz, setTz] = useState("America/Halifax");
  const [staff, setStaff] = useState<StaffLite[]>([]);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [budget, setBudget] = useState("");
  const [built, setBuilt] = useState<Built | null>(null);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [busy, setBusy] = useState(false);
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
    setBuilt(null);
    setIssues(null);
    // Refresh so open-shift offers and answers show up without reloading.
    const timer = setInterval(() => load(anchor).catch(() => {}), 30000);
    return () => clearInterval(timer);
  }, [anchor, load]);
  useEffect(() => {
    if (!isManager || !week) return setReview(null);
    api<{ items: NonNullable<typeof review> }>(`/api/review?week=${week.weekStart}`)
      .then((r) => setReview(r.items))
      .catch(() => setReview(null));
  }, [isManager, week, reviewTick]);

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

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      await load(anchor).catch(() => {});
    }
  }

  async function save() {
    if (!draft) return;
    await run(async () => {
      if (draft.staffId) await api("/api/shifts", { method: "POST", body: JSON.stringify(draft) });
      else await api("/api/open-shifts", { method: "POST", body: JSON.stringify(draft) });
      setDraft(null);
    });
  }

  const remove = (id: string) => run(async () => void (await api(`/api/shifts/${id}`, { method: "DELETE" })));
  const findCover = (id: string) => run(async () => void (await api(`/api/shifts/${id}/callout`, { method: "POST", body: "{}" })));

  function autoBuild(replace: boolean) {
    if (!week) return;
    const dollars = budget.trim() ? Math.round(Number(budget) * 100) : null;
    if (dollars != null && !Number.isFinite(dollars)) return setError(t("auto.nan"));
    run(async () => {
      setIssues(null);
      setBuilt(await api<Built>("/api/schedule/auto", { method: "POST", body: JSON.stringify({ week: week.weekStart, budgetCents: dollars, replace }) }));
    });
  }

  const check = () => run(async () => setIssues((await api<{ issues: Issue[] }>(`/api/schedule/check?week=${week!.weekStart}`)).issues));

  function publish(confirmWarnings: boolean) {
    run(async () => {
      const res = await fetch("/api/schedule/publish", { method: "POST", body: JSON.stringify({ week: week!.weekStart, confirmWarnings }) });
      const r = (await res.json()) as { published: boolean; issues: Issue[]; breaksAdded: number; error?: string };
      if (!res.ok && res.status !== 409) throw new Error(r.error ?? "Publish failed");
      setIssues(r.published ? null : r.issues);
      setBuilt(null);
      if (r.published) setError(null);
    });
  }

  if (!week) return <p className="muted">{t("schedule.loading")}</p>;
  const today = dateIn(new Date().toISOString(), tz);
  const now = Date.now();
  const shiftsOn = (staffId: string, day: string) => week.shifts.filter((s) => s.staffId === staffId && dateIn(s.startAt, tz) === day);
  const openOn = (day: string) => week.openShifts.filter((o) => dateIn(o.startAt, tz) === day);
  const weekMinutes = (staffId: string) =>
    week.shifts.filter((s) => s.staffId === staffId).reduce((sum, s) => sum + minutesBetween(s.startAt, s.endAt), 0);
  const name = (id: string | null) => staff.find((s) => s.id === id)?.name ?? "";
  const first = (n: string) => n.split(" ")[0];
  const roles = [...new Set(staff.map((s) => s.role))];
  const published = week.publishedAt != null;
  const blocked = issues?.some((i) => i.level === "block");
  const warned = issues?.some((i) => i.level === "warn");
  const offOn = (staffId: string, day: string) => week.timeOff.find((o) => o.staffId === staffId && o.date === day);
  const draftOff = draft?.staffId ? offOn(draft.staffId, draft.date) : undefined;

  return (
    <>
      <h1>
        {t("schedule.title")}{" "}
        <span className={`tag ${published ? "on" : "break"}`}>{published ? t("schedule.published") : t("schedule.draft")}</span>
      </h1>
      <p className="sub">
        {t("schedule.lead", {
          day: dayLabel(week.weekStart, lang),
          h: rules.overtimeAfterMinutes / 60,
          province: t(rules.province === "QC" ? "province.QC" : "province.NS"),
        })}{" "}
        {published ? t("schedule.leadPublished") : t("schedule.leadDraft")}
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
        {isManager && (
          <a className="btn ghost" href={`/api/payroll?week=${week.weekStart}&format=csv`} download>
            {t("schedule.payroll")}
          </a>
        )}
      </div>

      {isManager && !published && (
        <div className="card row" style={{ marginBottom: 14 }}>
          <label>
            {t("auto.budget")}
            <input inputMode="decimal" placeholder={t("auto.budgetPh")} value={budget} onChange={(e) => setBudget(e.target.value)} style={{ width: 160 }} />
          </label>
          {week.shifts.length === 0 ? (
            <button className="btn" disabled={busy} onClick={() => autoBuild(false)}>
              {t("auto.build")}
            </button>
          ) : (
            <button className="btn ghost" disabled={busy} onClick={() => autoBuild(true)}>
              {t("auto.rebuild")}
            </button>
          )}
          <button className="btn" disabled={busy || week.shifts.length === 0} onClick={check}>
            {t("auto.check")}
          </button>
        </div>
      )}
      {error && <div className="banner bad">{server(error)}</div>}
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

      {built && (
        <div className="banner ok">
          <b>
            {t("auto.ready", {
              n: built.created,
              cost: formatMoney(built.costCents, lang),
              budget: built.budgetCents != null ? t("auto.budgetNote", { amount: formatMoney(built.budgetCents, lang) }) : "",
            })}
          </b>
          {built.notes.map((n) => (
            <div key={n}>{n}</div>
          ))}
        </div>
      )}

      {issues && (
        <div className="card" style={{ marginBottom: 14 }}>
          <b>{blocked ? t("check.block") : warned ? t("check.warn") : t("check.pass")}</b>
          <ul className="issues">
            {issues.map((i, n) => (
              <li key={n} className={i.level === "block" ? "err" : i.level === "warn" ? "warn" : "muted"}>
                {i.message}
              </li>
            ))}
          </ul>
          {!blocked && (
            <button className="btn" disabled={busy} onClick={() => publish(true)}>
              {warned ? t("publish.anyway") : t("publish.go")}
            </button>
          )}
        </div>
      )}

      {draft && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="row">
            <div>
              <b>{draft.staffId ? name(draft.staffId) : t("open.title")}</b>
              <div className="muted">{dayLabel(draft.date, lang)}</div>
            </div>
            {!draft.staffId && (
              <label>
                {t("open.role")}
                <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
                  {roles.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t("schedule.start")}
              <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
            </label>
            <label>
              {t("schedule.end")}
              <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
            </label>
            <button className="btn" onClick={save}>
              {draft.staffId ? t("schedule.addShift") : t("open.post")}
            </button>
            <button className="btn ghost" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </button>
          </div>
          {draft.end < draft.start && <p className="muted">{t("schedule.overnight")}</p>}
          {!draft.staffId && <p className="muted">{t("open.hint")}</p>}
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
                    {offOn(s.id, d) && (
                      <span className="tag late" title={offOn(s.id, d)?.note ?? ""}>
                        {t("dayoff.tag")}
                      </span>
                    )}
                    {shiftsOn(s.id, d).map((sh) => (
                      <div key={sh.id} className="chip" title={sh.note ?? undefined}>
                        <span>
                          {timeIn(sh.startAt, tz, lang)} {t("common.to")} {timeIn(sh.endAt, tz, lang)}
                          {sh.note && <small className="status">{t("shift.breakPlanned")}</small>}
                        </span>
                        {isManager && (
                          <span>
                            {published && Date.parse(sh.endAt) > now && (
                              <button aria-label={t("shift.findCover")} title={t("shift.findCover")} onClick={() => findCover(sh.id)}>
                                ↺
                              </button>
                            )}
                            <button aria-label={t("schedule.remove")} onClick={() => remove(sh.id)}>
                              ×
                            </button>
                          </span>
                        )}
                      </div>
                    ))}
                    {isManager && (
                      <button
                        className="add"
                        aria-label={t("schedule.addFor", { name: s.name, day: dayLabel(d, lang) })}
                        onClick={() => setDraft({ staffId: s.id, date: d, start: "17:00", end: "23:00", role: s.role })}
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

          <div className="who">
            <b>{t("open.row")}</b>
            <span className="muted">{t("open.rowSub")}</span>
          </div>
          {week.days.map((d) => (
            <div key={d} className="cell">
              {openOn(d).map((o) => (
                <div key={o.id} className={`chip open ${o.status}`} title={o.reason ?? undefined}>
                  <span>
                    {o.role} {timeIn(o.startAt, tz, lang)} {t("common.to")} {timeIn(o.endAt, tz, lang)}
                    <small className="status">{openStatus(o, (id) => first(name(id)), t)}</small>
                  </span>
                </div>
              ))}
              {isManager && (
                <button
                  className="add"
                  aria-label={t("open.addOn", { day: dayLabel(d, lang) })}
                  onClick={() => setDraft({ staffId: "", date: d, start: "17:00", end: "23:00", role: roles[0] ?? "Server" })}
                >
                  +
                </button>
              )}
            </div>
          ))}
          <div />
        </div>
      </div>

      {isManager && <h2>{t("inbox.title")}</h2>}
      {!isManager ? null : week.inbox.length === 0 ? (
        <p className="muted">{t("inbox.none")}</p>
      ) : (
        <table>
          <tbody>
            {week.inbox.map((n) => (
              <tr key={n.id}>
                <td className="muted" style={{ whiteSpace: "nowrap" }}>
                  {dayLabel(dateIn(n.createdAt, tz), lang)} {timeIn(n.createdAt, tz, lang)}
                </td>
                <td>
                  <b>{n.subject}</b>
                  <div className="muted">{n.body}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function openStatus(o: OpenShift, name: (id: string | null) => string, t: ReturnType<typeof useLang>["t"]): string {
  if (o.status === "filled") return t("open.filled", { name: name(o.filledBy) });
  if (o.status === "unfilled") return t("open.unfilled");
  if (o.status === "draft") return t("open.draft");
  const pending = o.offers.filter((x) => x.status === "pending").map((x) => name(x.staffId));
  return pending.length ? t("open.asking", { names: pending.join(", ") }) : t("open.finding");
}

// Grid rows are flat children of the CSS grid; this keeps the JSX readable.
function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
