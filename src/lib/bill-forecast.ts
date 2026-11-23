/** Previsão de contas até uma data (inclui as próximas repetições). Lógica pura, coberta por testes. */
import { seriesDates, type Recurrence } from "@/lib/recurrence";

export type ForecastBill = {
  id: string;
  title: string;
  counterparty: string | null;
  amountCents: number | null;
  /** Próximo vencimento em aberto */
  nextDueAt: string;
  /** null = conta única */
  rule: Recurrence | null;
  /** Quantas ainda faltam (repeatTimes − pagas); null = sem fim */
  remaining: number | null;
};

export type ForecastItem = {
  billId: string;
  title: string;
  counterparty: string | null;
  date: string;
  amountCents: number | null;
  overdue: boolean;
};

/**
 * Cada vencimento em aberto até `untilIso` (inclusive), em ordem de data.
 * "A cada X dias contando do pagamento" é estimado a partir do próximo vencimento.
 */
export function billForecast(
  bills: ForecastBill[],
  untilIso: string,
  todayIso: string,
  addDays: (iso: string, n: number) => string,
) {
  const items: ForecastItem[] = [];
  for (const b of bills) {
    const dates = b.rule
      ? seriesDates(b.rule, b.nextDueAt, { untilIso, count: b.remaining ?? undefined }, addDays)
      : b.nextDueAt <= untilIso
        ? [b.nextDueAt]
        : [];
    for (const date of dates) {
      items.push({
        billId: b.id,
        title: b.title,
        counterparty: b.counterparty,
        date,
        amountCents: b.amountCents,
        overdue: date < todayIso,
      });
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "pt-BR"));
  const sum = (list: ForecastItem[]) => list.reduce((t, i) => t + (i.amountCents ?? 0), 0);
  return {
    items,
    totalCents: sum(items),
    overdueCents: sum(items.filter((i) => i.overdue)),
    /** Vencimentos sem valor informado (o total não os inclui) */
    withoutAmount: items.filter((i) => i.amountCents === null).length,
  };
}
