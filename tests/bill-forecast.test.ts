import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { billForecast, type ForecastBill } from "@/lib/bill-forecast";

const base = { intervalDays: 30, monthDay: null, weekOrdinal: null, weekday: null };
const aluguel: ForecastBill = {
  id: "a",
  title: "Aluguel",
  counterparty: "João",
  amountCents: 100000,
  nextDueAt: "2026-11-10",
  rule: { ...base, kind: "MONTHLY_DAY", monthDay: 10 },
  remaining: null,
};
const emprestimo: ForecastBill = {
  id: "b",
  title: "Empréstimo",
  counterparty: "João",
  amountCents: 5000,
  nextDueAt: "2026-11-25",
  rule: null,
  remaining: null,
};

describe("billForecast", () => {
  it("soma as repetições até a data e separa o atrasado", () => {
    const f = billForecast([aluguel, emprestimo], "2027-01-31", "2026-11-23", addDays);
    expect(f.items.map((i) => i.date)).toEqual(["2026-11-10", "2026-11-25", "2026-12-10", "2027-01-10"]);
    expect(f.totalCents).toBe(305000);
    expect(f.overdueCents).toBe(100000);
  });

  it("respeita quantas parcelas faltam", () => {
    const f = billForecast([{ ...aluguel, remaining: 2 }], "2027-12-31", "2026-11-23", addDays);
    expect(f.items).toHaveLength(2);
  });

  it("conta única depois da data fica de fora; sem valor é contado à parte", () => {
    const f = billForecast([emprestimo, { ...emprestimo, id: "c", amountCents: null, nextDueAt: "2026-11-24" }], "2026-11-24", "2026-11-23", addDays);
    expect(f.items).toHaveLength(1);
    expect(f.totalCents).toBe(0);
    expect(f.withoutAmount).toBe(1);
  });
});
