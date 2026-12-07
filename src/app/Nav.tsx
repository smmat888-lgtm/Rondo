"use client";

import { usePathname } from "next/navigation";
import { setLang, useLang } from "@/lib/i18n";

const LINKS = [
  ["/schedule", "nav.schedule"],
  ["/clock", "nav.clock"],
  ["/me", "nav.me"],
  ["/tips", "nav.tips"],
  ["/staff", "nav.staff"],
] as const;

export default function Nav() {
  const path = usePathname();
  const { t, lang } = useLang();
  return (
    <nav className="nav">
      {LINKS.map(([href, key]) => (
        <a key={href} href={href} className={path.startsWith(href) ? "on" : ""}>
          {t(key)}
        </a>
      ))}
      <button
        className="btn ghost"
        style={{ marginLeft: 8, padding: "4px 10px" }}
        onClick={() => setLang(lang === "fr" ? "en" : "fr")}
        lang={lang === "fr" ? "en" : "fr"}
      >
        {t("nav.switch")}
      </button>
    </nav>
  );
}
