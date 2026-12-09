import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { billRule, buggyNextBillDue, nextBillDue } from "@/lib/bill-rule";

// A conta real do relato: a receber, todo dia 10, recebida em 09/12/2026 (vencimento 10/12)
const penteadeira = {
  kind: "RECEIVABLE",
  repeatKind: "MONTHLY_DAY" as const,
  intervalDays: 30,
  monthDay: 10,
  weekOrdinal: null,
  weekday: null,
};

describe("regra da conta", () => {
  it("o tipo da conta não sobrescreve o tipo da regra", () => {
    expect(billRule(penteadeira)?.kind).toBe("MONTHLY_DAY");
  });

  it("todo dia 10: depois de receber em 09/12, o próximo é 10/01", () => {
    expect(nextBillDue(penteadeira, "2026-12-10", "2026-12-09", addDays)).toBe("2027-01-10");
  });

  it("reproduz o valor errado gravado antes (03/01, 1º domingo) para poder consertar", () => {
    expect(buggyNextBillDue(penteadeira, "2026-12-10", "2026-12-09")).toBe("2027-01-03");
  });

  it("conta única não tem próximo", () => {
    expect(nextBillDue({ ...penteadeira, repeatKind: null }, "2026-12-10", "2026-12-09", addDays)).toBeNull();
  });
});
