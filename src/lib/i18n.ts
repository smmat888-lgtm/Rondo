// English and French (Quebec) for the screens. Quebec workplaces need French
// (Charter of the French language), so every screen staff see has both.
// French text is a first draft: have a native Quebec French speaker check it
// before a Montreal pilot.
//
// Use in a page:  const { t, lang } = useLang();  t("clock.title")
// Placeholders:   t("me.weekOf", { day: "Mon 7" })  ->  "Week of Mon 7"

"use client";

import { useEffect, useState } from "react";
import type { PunchType } from "./hours";

export type Lang = "en" | "fr";
const KEY = "rondo.lang";

const en = {
  "nav.schedule": "Schedule",
  "nav.clock": "Time clock",
  "nav.me": "My hours",
  "nav.tips": "Tips",
  "nav.switch": "Français",

  "common.prevWeek": "Previous week",
  "common.thisWeek": "This week",
  "common.nextWeek": "Next week",
  "common.cancel": "Cancel",
  "common.done": "Done",
  "common.signOut": "Sign out",
  "common.pin": "PIN",
  "common.name": "Name",
  "common.choose": "Choose...",
  "common.to": "to",
  "common.loading": "Loading...",

  "state.on": "On the clock",
  "state.break": "On break",
  "state.off": "Off",

  "punch.in": "Clock in",
  "punch.break_start": "Start break",
  "punch.break_end": "End break",
  "punch.out": "Clock out",

  "clock.title": "Time clock",
  "clock.online": "Online",
  "clock.offline": "Offline: punches are saved on this device and sent when the connection is back",
  "clock.waiting": "{n} waiting to sync",
  "clock.tapName": "Tap your name.",
  "clock.hi": "Hi {name}, enter your PIN",
  "clock.delete": "Delete",
  "clock.wrongPin": "That PIN didn't match. Try again.",
  "clock.refused": "{n} punch(es) were refused by the server (usually a wrong PIN). Tell a manager so they can add the time by hand.",
  "clock.punchFor": "{punch} for {name} at {time}",
  "clock.savedSynced": "Saved. This is your punch receipt.",
  "clock.savedLocal": "Saved on this device. It will be sent automatically. Your time counts from when you tapped.",
  "clock.seeAll": "You can see every punch and its receipt under My hours.",

  "me.title": "My hours",
  "me.lead": "See your shifts, every punch with its receipt, your hours and your tips.",
  "me.show": "Show my hours",
  "me.weekOf": "Week of {day}",
  "me.hoursWorked": "Hours worked",
  "me.overtime": "Overtime (past {h}h)",
  "me.estPay": "Estimated pay",
  "me.tips": "Tips",
  "me.callIn": "Includes {amount} for the 3-hour minimum on a short shift.",
  "me.estimate": "Estimate before deductions. Your pay stub from the employer is the official record.",
  "me.scheduled": "Scheduled",
  "me.noShifts": "No shifts this week yet. You'll see them once your manager publishes the schedule.",
  "me.worked": "Worked",
  "me.noPunches": "No punches this week.",
  "me.day": "Day",
  "me.in": "In",
  "me.out": "Out",
  "me.breaks": "Breaks",
  "me.paid": "Paid",
  "me.none": "None",
  "me.receipts": "Punch receipts",
  "me.when": "When",
  "me.punch": "Punch",
  "me.receipt": "Receipt",
  "me.late": "Sent after reconnecting",
  "me.daysOff": "Days off",
  "me.daysOffLead": "Ask for a day off. Your manager sees it on the schedule.",
  "me.noDaysOff": "No days off asked for in the next 4 weeks.",
  "me.ask": "Ask for this day off",
  "me.reason": "Reason (optional)",
  "me.cancelDayOff": "Cancel",
  "dayoff.tag": "Day off",
  "review.title": "Needs a look ({n})",
  "review.none": "Nothing odd in this week's punches.",
  "review.help": "Fix these before payroll: talk to the person, then add the missing punch here.",
  "review.fix": "Add punch",
  "review.add": "Add",
  "review.added": "Punch added. {name} sees it on My hours as added by you.",
  "dayoff.warn": "{name} asked for this day off{note}. You can still add the shift.",

  "schedule.title": "Schedule",
  "schedule.loading": "Loading schedule...",
  "schedule.lead": "Week of {day}. Managers: hover a day and press + to add a shift. Anyone scheduled past {h} hours is highlighted, because overtime starts there in {province}.",
  "schedule.payroll": "Payroll CSV (hours worked)",
  "schedule.staff": "Staff",
  "schedule.total": "Total",
  "schedule.overtime": "Overtime",
  "schedule.addFor": "Add shift for {name} on {day}",
  "schedule.remove": "Remove shift",
  "schedule.newShift": "New shift for {name} on {day}",
  "schedule.start": "Start",
  "schedule.end": "End",
  "schedule.save": "Save",
  "schedule.addShift": "Add shift",
  "schedule.overnight": "Ends after midnight, on the next day.",
  "schedule.week": "Week",
  "province.NS": "Nova Scotia",
  "province.QC": "Quebec",

  "tips.title": "Tips",
  "tips.lead": "Enter the night's tip pool. Rondo splits it by hours each tip-eligible person worked, to the cent. Managers are left out of the pool.",
  "tips.prevDay": "Previous day",
  "tips.day": "Day",
  "tips.nextDay": "Next day",
  "tips.pool": "Tip pool for {day} (C$)",
  "tips.save": "Save split",
  "tips.update": "Update split",
  "tips.who": "Who",
  "tips.hours": "Hours",
  "tips.share": "Share",
  "tips.nobody": "Nobody tip-eligible has finished a shift on this day yet.",
  "tips.saved": "Saved. {amount} split across {n} people.",

  "mgr.signedIn": "Signed in as {name} (manager)",
  "mgr.prompt": "Managers sign in to make changes:",
  "mgr.manager": "Manager",
  "mgr.signIn": "Sign in",
  "me.offerTitle": "Shift up for grabs",
  "me.offerAnswerBy": "Answer by {time}, first yes gets it.",
  "me.take": "Take it",
  "me.cant": "Can't",
  "me.taken": "It's yours. It's on your schedule now.",
  "me.declined": "No problem. Rondo will ask someone else.",
  "me.cantMake": "Can't make it",
  "me.cantConfirm": "Tell your manager you can't make this shift? Rondo will find cover.",
  "me.calledOut": "Your manager knows. Rondo is finding cover, so you don't have to.",
  "me.messages": "Messages",
  "avail.title": "When I can work",
  "avail.lead": "Rondo only schedules you, and only offers you open shifts, inside these times. 00:00 to 00:00 means all day.",
  "avail.on": "Available",
  "avail.off": "Not available",
  "avail.save": "Save availability",
  "avail.saved": "Availability saved. Rondo uses it for every schedule it builds.",
  "dow.0": "Sun",
  "dow.1": "Mon",
  "dow.2": "Tue",
  "dow.3": "Wed",
  "dow.4": "Thu",
  "dow.5": "Fri",
  "dow.6": "Sat",
  "schedule.published": "Published",
  "schedule.draft": "Draft",
  "schedule.leadPublished": "Staff can see this week. If someone can't make a shift, press ↺ and Rondo finds cover.",
  "schedule.leadDraft": "Let Rondo build the week from your last four, then check and publish. Staff see it only after you publish.",
  "auto.budget": "Labour budget for the week (optional)",
  "auto.budgetPh": "e.g. 4200",
  "auto.build": "Auto-build this week",
  "auto.rebuild": "Rebuild draft",
  "auto.check": "Check and publish",
  "auto.ready": "Draft ready: {n} shifts, {cost} in wages{budget}.",
  "auto.budgetNote": " (budget {amount})",
  "auto.nan": "Budget must be a number",
  "check.block": "Fix these before publishing",
  "check.warn": "Check these, then publish",
  "check.pass": "All rules pass",
  "publish.anyway": "Publish anyway",
  "publish.go": "Publish and notify staff",
  "shift.breakPlanned": "break planned",
  "shift.findCover": "Can't make it: find cover",
  "open.title": "Open shift",
  "open.role": "Role",
  "open.post": "Post open shift",
  "open.hint": "Rondo offers it to staff who can take it without overtime or clashes, best fit first.",
  "open.row": "Open shifts",
  "open.rowSub": "Rondo fills these",
  "open.addOn": "Post an open shift on {day}",
  "open.filled": "Filled by {name}",
  "open.unfilled": "Nobody available",
  "open.draft": "Offered after publish",
  "open.asking": "Asking {names}",
  "open.finding": "Finding cover",
  "inbox.title": "What Rondo did",
  "inbox.none": "Nothing yet. Call-outs, pick-ups and published schedules show up here.",
};

type Key = keyof typeof en;

const fr: Record<Key, string> = {
  "nav.schedule": "Horaire",
  "nav.clock": "Pointeuse",
  "nav.me": "Mes heures",
  "nav.tips": "Pourboires",
  "nav.switch": "English",

  "common.prevWeek": "Semaine précédente",
  "common.thisWeek": "Cette semaine",
  "common.nextWeek": "Semaine suivante",
  "common.cancel": "Annuler",
  "common.done": "Terminé",
  "common.signOut": "Se déconnecter",
  "common.pin": "NIP",
  "common.name": "Nom",
  "common.choose": "Choisir...",
  "common.to": "à",
  "common.loading": "Chargement...",

  "state.on": "Au travail",
  "state.break": "En pause",
  "state.off": "Pas en service",

  "punch.in": "Pointer l'arrivée",
  "punch.break_start": "Commencer la pause",
  "punch.break_end": "Finir la pause",
  "punch.out": "Pointer le départ",

  "clock.title": "Pointeuse",
  "clock.online": "En ligne",
  "clock.offline": "Hors ligne : les pointages sont enregistrés sur cet appareil et envoyés au retour de la connexion",
  "clock.waiting": "{n} en attente d'envoi",
  "clock.tapName": "Touchez votre nom.",
  "clock.hi": "Bonjour {name}, entrez votre NIP",
  "clock.delete": "Effacer",
  "clock.wrongPin": "Ce NIP ne correspond pas. Réessayez.",
  "clock.refused": "{n} pointage(s) refusé(s) par le serveur (souvent un mauvais NIP). Avisez un gérant pour qu'il ajoute les heures à la main.",
  "clock.punchFor": "{punch} pour {name} à {time}",
  "clock.savedSynced": "Enregistré. Voici votre reçu de pointage.",
  "clock.savedLocal": "Enregistré sur cet appareil. Il sera envoyé automatiquement. Vos heures comptent à partir du moment où vous avez touché l'écran.",
  "clock.seeAll": "Vous pouvez voir chaque pointage et son reçu dans Mes heures.",

  "me.title": "Mes heures",
  "me.lead": "Voyez vos quarts, chaque pointage avec son reçu, vos heures et vos pourboires.",
  "me.show": "Voir mes heures",
  "me.weekOf": "Semaine du {day}",
  "me.hoursWorked": "Heures travaillées",
  "me.overtime": "Heures supplémentaires (après {h} h)",
  "me.estPay": "Paie estimée",
  "me.tips": "Pourboires",
  "me.callIn": "Comprend {amount} pour le minimum de 3 heures d'un quart court.",
  "me.estimate": "Estimation avant retenues. Le relevé de paie de l'employeur fait foi.",
  "me.scheduled": "À l'horaire",
  "me.noShifts": "Aucun quart cette semaine pour l'instant. Vous les verrez quand votre gérant publiera l'horaire.",
  "me.worked": "Travaillé",
  "me.noPunches": "Aucun pointage cette semaine.",
  "me.day": "Jour",
  "me.in": "Arrivée",
  "me.out": "Départ",
  "me.breaks": "Pauses",
  "me.paid": "Payé",
  "me.none": "Aucune",
  "me.receipts": "Reçus de pointage",
  "me.when": "Quand",
  "me.punch": "Pointage",
  "me.receipt": "Reçu",
  "me.late": "Envoyé après la reconnexion",
  "me.daysOff": "Congés",
  "me.daysOffLead": "Demandez un jour de congé. Votre gérant le voit à l'horaire.",
  "me.noDaysOff": "Aucun congé demandé dans les 4 prochaines semaines.",
  "me.ask": "Demander ce jour de congé",
  "me.reason": "Raison (facultatif)",
  "me.cancelDayOff": "Annuler",
  "dayoff.tag": "Congé",
  "review.title": "À vérifier ({n})",
  "review.none": "Rien d'anormal dans les pointages de la semaine.",
  "review.help": "Réglez ces points avant la paie : parlez à la personne, puis ajoutez ici le pointage manquant.",
  "review.fix": "Ajouter un pointage",
  "review.add": "Ajouter",
  "review.added": "Pointage ajouté. {name} le voit dans Mes heures, indiqué comme ajouté par vous.",
  "dayoff.warn": "{name} a demandé ce jour de congé{note}. Vous pouvez quand même ajouter le quart.",

  "schedule.title": "Horaire",
  "schedule.loading": "Chargement de l'horaire...",
  "schedule.lead": "Semaine du {day}. Gérants : survolez un jour et appuyez sur + pour ajouter un quart. Toute personne prévue plus de {h} heures est surlignée, car les heures supplémentaires commencent là au {province}.",
  "schedule.payroll": "Paie CSV (heures travaillées)",
  "schedule.staff": "Personnel",
  "schedule.total": "Total",
  "schedule.overtime": "Heures sup.",
  "schedule.addFor": "Ajouter un quart pour {name} le {day}",
  "schedule.remove": "Retirer le quart",
  "schedule.newShift": "Nouveau quart pour {name} le {day}",
  "schedule.start": "Début",
  "schedule.end": "Fin",
  "schedule.save": "Enregistrer",
  "schedule.addShift": "Ajouter le quart",
  "schedule.overnight": "Se termine après minuit, le lendemain.",
  "schedule.week": "Semaine",
  "province.NS": "Nouvelle-Écosse",
  "province.QC": "Québec",

  "tips.title": "Pourboires",
  "tips.lead": "Entrez la masse des pourboires de la soirée. Rondo la partage selon les heures travaillées par chaque personne admissible, au cent près. Les gérants sont exclus du partage.",
  "tips.prevDay": "Jour précédent",
  "tips.day": "Jour",
  "tips.nextDay": "Jour suivant",
  "tips.pool": "Pourboires du {day} ($ CA)",
  "tips.save": "Enregistrer le partage",
  "tips.update": "Mettre à jour le partage",
  "tips.who": "Qui",
  "tips.hours": "Heures",
  "tips.share": "Part",
  "tips.nobody": "Aucune personne admissible n'a encore terminé de quart ce jour-là.",
  "tips.saved": "Enregistré. {amount} partagés entre {n} personnes.",

  "mgr.signedIn": "Connecté comme {name} (gérant)",
  "mgr.prompt": "Les gérants se connectent pour faire des changements :",
  "mgr.manager": "Gérant",
  "mgr.signIn": "Se connecter",
  "me.offerTitle": "Quart à prendre",
  "me.offerAnswerBy": "Répondez avant {time}, le premier oui l'obtient.",
  "me.take": "Je le prends",
  "me.cant": "Je ne peux pas",
  "me.taken": "Il est à vous. Il est maintenant à votre horaire.",
  "me.declined": "Pas de problème. Rondo demandera à quelqu'un d'autre.",
  "me.cantMake": "Je ne peux pas venir",
  "me.cantConfirm": "Dire à votre gérant que vous ne pouvez pas faire ce quart? Rondo trouvera un remplaçant.",
  "me.calledOut": "Votre gérant est avisé. Rondo cherche un remplaçant, vous n'avez rien à faire.",
  "me.messages": "Messages",
  "avail.title": "Mes disponibilités",
  "avail.lead": "Rondo vous met à l'horaire et vous offre des quarts seulement dans ces heures. 00:00 à 00:00 veut dire toute la journée.",
  "avail.on": "Disponible",
  "avail.off": "Pas disponible",
  "avail.save": "Enregistrer mes disponibilités",
  "avail.saved": "Disponibilités enregistrées. Rondo les utilise pour chaque horaire qu'il prépare.",
  "dow.0": "dim.",
  "dow.1": "lun.",
  "dow.2": "mar.",
  "dow.3": "mer.",
  "dow.4": "jeu.",
  "dow.5": "ven.",
  "dow.6": "sam.",
  "schedule.published": "Publié",
  "schedule.draft": "Brouillon",
  "schedule.leadPublished": "Le personnel voit cette semaine. Si quelqu'un ne peut pas faire un quart, appuyez sur ↺ et Rondo trouve un remplaçant.",
  "schedule.leadDraft": "Laissez Rondo préparer la semaine à partir des quatre dernières, puis vérifiez et publiez. Le personnel la voit seulement après la publication.",
  "auto.budget": "Budget de main-d'œuvre de la semaine (facultatif)",
  "auto.budgetPh": "ex. 4200",
  "auto.build": "Préparer la semaine automatiquement",
  "auto.rebuild": "Refaire le brouillon",
  "auto.check": "Vérifier et publier",
  "auto.ready": "Brouillon prêt : {n} quarts, {cost} en salaires{budget}.",
  "auto.budgetNote": " (budget {amount})",
  "auto.nan": "Le budget doit être un nombre",
  "check.block": "Corrigez ceci avant de publier",
  "check.warn": "Vérifiez ceci, puis publiez",
  "check.pass": "Toutes les règles sont respectées",
  "publish.anyway": "Publier quand même",
  "publish.go": "Publier et aviser le personnel",
  "shift.breakPlanned": "pause prévue",
  "shift.findCover": "Absence : trouver un remplaçant",
  "open.title": "Quart ouvert",
  "open.role": "Poste",
  "open.post": "Publier le quart ouvert",
  "open.hint": "Rondo l'offre au personnel qui peut le prendre sans heures supplémentaires ni conflit, le meilleur choix d'abord.",
  "open.row": "Quarts ouverts",
  "open.rowSub": "Rondo les comble",
  "open.addOn": "Publier un quart ouvert le {day}",
  "open.filled": "Pris par {name}",
  "open.unfilled": "Personne de disponible",
  "open.draft": "Offert après la publication",
  "open.asking": "Demande à {names}",
  "open.finding": "Recherche d'un remplaçant",
  "inbox.title": "Ce que Rondo a fait",
  "inbox.none": "Rien pour l'instant. Les absences, les quarts pris et les horaires publiés apparaissent ici.",
};

export const DICT: Record<Lang, Record<Key, string>> = { en, fr };

export function translate(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  const text = DICT[lang][key] ?? en[key];
  return text.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function punchLabel(lang: Lang, t: PunchType): string {
  return translate(lang, `punch.${t}` as Key);
}

// Messages that come from the server in English (errors, pay warnings, punch flags).
const SERVER_FR: [RegExp, string][] = [
  [/^Wrong PIN$/, "Mauvais NIP"],
  [/^That PIN didn't match$/, "Ce NIP ne correspond pas"],
  [/^Manager sign-in needed$/, "Connexion d'un gérant requise"],
  [/^Only managers can sign in here$/, "Seuls les gérants peuvent se connecter ici"],
  [/^Too many wrong PINs\. Try again in (\d+) min\.$/, "Trop de NIP erronés. Réessayez dans $1 min."],
  [/^Missing clock-out$/, "Départ non pointé"],
  [/^Break started twice$/, "Pause commencée deux fois"],
  [/^Break ended without starting$/, "Pause terminée sans avoir commencé"],
  [/^Device clock is ahead of server time$/, "L'horloge de l'appareil est en avance sur celle du serveur"],
  [/^Synced more than a day late$/, "Envoyé plus d'un jour en retard"],
  [/^That day has already passed$/, "Cette journée est déjà passée"],
  [/^No day off on that date$/, "Aucun congé à cette date"],
  [/^That isn't your shift$/, "Ce n'est pas votre quart"],
  [/^Still clocked in after 16 hours: probably forgot to clock out$/, "Toujours au travail après 16 heures : départ probablement oublié"],
  [/^"Clock out" with no clock-in$/, "« Pointer le départ » sans pointage d'arrivée"],
  [/^"Start break" with no clock-in$/, "« Commencer la pause » sans pointage d'arrivée"],
  [/^"End break" with no clock-in$/, "« Finir la pause » sans pointage d'arrivée"],
  [/^Added by manager (.+)$/, "Ajouté par le gérant $1"],
  [/^That time is in the future$/, "Cette heure est dans le futur"],
  [/^Shift needs a length$/, "Le quart doit avoir une durée"],
  [/^Tip amount must be zero or more$/, "Le montant des pourboires doit être de zéro ou plus"],
  [/^Hourly rate is below the (\w+) tipped minimum wage$/, "Le taux horaire est sous le salaire minimum des employés à pourboire ($1)"],
  [/^Hourly rate is below the (\w+) +minimum wage$/, "Le taux horaire est sous le salaire minimum ($1)"],
  [/^Worked ([\d.]+)h in a row without a (\d+)-min break$/, "$1 h de travail d'affilée sans pause de $2 min"],
];

export function serverText(lang: Lang, text: string): string {
  if (lang === "en") return text;
  // French uses a decimal comma: 5.5 h -> 5,5 h
  for (const [re, fr] of SERVER_FR) if (re.test(text)) return text.replace(re, fr).replace(/(\d)\.(\d)/g, "$1,$2");
  return text;
}

function initialLang(): Lang {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "en" || saved === "fr") return saved;
  } catch {
    // storage blocked: fall back to the browser language
  }
  return navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en";
}

const listeners = new Set<(l: Lang) => void>();

export function setLang(l: Lang) {
  try {
    window.localStorage.setItem(KEY, l);
  } catch {
    // fine: applies to this page only
  }
  listeners.forEach((fn) => fn(l));
}

// Starts in English (same as the server render), then switches to the saved or browser language.
export function useLang() {
  const [lang, set] = useState<Lang>("en");
  useEffect(() => {
    set(initialLang());
    listeners.add(set);
    return () => {
      listeners.delete(set);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "fr" ? "fr-CA" : "en-CA";
  }, [lang]);
  return {
    lang,
    t: (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars),
    punch: (p: PunchType) => punchLabel(lang, p),
    server: (text: string) => serverText(lang, text),
  };
}
