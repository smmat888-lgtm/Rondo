import { describe, expect, it } from "vitest";
import { DICT, serverText, translate } from "../src/lib/i18n";

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe("English / French screens", () => {
  it("every French line exists and uses the same placeholders as the English one", () => {
    for (const [key, en] of Object.entries(DICT.en)) {
      const fr = DICT.fr[key as keyof typeof DICT.en];
      expect(fr, key).toBeTruthy();
      expect(vars(fr), key).toBe(vars(en));
    }
  });

  it("fills placeholders", () => {
    expect(translate("fr", "clock.waiting", { n: 2 })).toBe("2 en attente d'envoi");
    expect(translate("en", "me.overtime", { h: 40 })).toBe("Overtime (past 40h)");
  });

  it("translates the server's own messages and leaves unknown ones as they are", () => {
    expect(serverText("fr", "Wrong PIN")).toBe("Mauvais NIP");
    expect(serverText("fr", "Too many wrong PINs. Try again in 12 min.")).toBe("Trop de NIP erronés. Réessayez dans 12 min.");
    expect(serverText("fr", "Worked 5.5h in a row without a 30-min break")).toBe("5,5 h de travail d'affilée sans pause de 30 min");
    expect(serverText("fr", "Hourly rate is below the QC tipped minimum wage")).toMatch(/pourboire \(QC\)/);
    expect(serverText("fr", "Hourly rate is below the NS minimum wage")).toBe("Le taux horaire est sous le salaire minimum (NS)");
    expect(serverText("fr", "Something new")).toBe("Something new");
    expect(serverText("en", "Wrong PIN")).toBe("Wrong PIN");
  });
});
