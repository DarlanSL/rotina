import "server-only";
import { db } from "@/lib/db";
import { addDays, diffDays, fromDbDate, startOfMonthISO, todayISO, toDbDate } from "@/lib/dates";
import { getDeadlineStatus } from "@/lib/deadlines";
import { describeRecurrence, type RepeatKind } from "@/lib/recurrence";
import type { CurrentUser } from "@/lib/session";
import type { BillKind } from "@/generated/prisma/enums";
import { billForecast } from "@/lib/bill-forecast";

type BillRow = {
  id: string;
  kind: BillKind;
  title: string;
  notes: string | null;
  counterparty: string | null;
  amountCents: number | null;
  repeatKind: RepeatKind | null;
  intervalDays: number;
  monthDay: number | null;
  weekOrdinal: number | null;
  weekday: number | null;
  repeatTimes: number | null;
  alertDaysBefore: number;
  nextDueAt: Date;
  active: boolean;
};

export function toBillView(b: BillRow, today: string) {
  const nextDue = fromDbDate(b.nextDueAt);
  return {
    id: b.id,
    kind: b.kind,
    title: b.title,
    notes: b.notes,
    counterparty: b.counterparty,
    amountCents: b.amountCents,
    repeatKind: b.repeatKind,
    intervalDays: b.intervalDays,
    monthDay: b.monthDay,
    weekOrdinal: b.weekOrdinal,
    weekday: b.weekday,
    repeatTimes: b.repeatTimes,
    /** "todo dia 10 do mês"…; null = conta única */
    repeatLabel: b.repeatKind ? describeRecurrence({ ...b, kind: b.repeatKind }) : null,
    alertDaysBefore: b.alertDaysBefore,
    nextDueAt: nextDue,
    daysLeft: diffDays(nextDue, today),
    status: getDeadlineStatus(nextDue, b.alertDaysBefore, today),
    active: b.active,
  };
}

export type BillView = ReturnType<typeof toBillView>;

export type BillPaymentView = { id: string; dueDate: string; paidAt: string; amountCents: number | null };

export const endOfMonthISO = (iso: string) => addDays(startOfMonthISO(addDays(startOfMonthISO(iso), 32)), -1);

/**
 * Contas de um tipo (a pagar ou a receber) com histórico e totais do mês.
 * `who` filtra pela pessoa; `until` é a data da previsão (padrão: fim do mês).
 */
export async function listBills(user: CurrentUser, kind: BillKind, showClosed: boolean, who?: string, until?: string) {
  const today = todayISO(user.timezone);
  const monthStart = startOfMonthISO(today);
  const monthEnd = endOfMonthISO(today);
  // previsão: até 5 anos à frente, no máximo
  const limit = addDays(today, 5 * 366);
  const forecastUntil = until && until >= today ? (until > limit ? limit : until) : monthEnd;

  const party = who ? { counterparty: { equals: who, mode: "insensitive" as const } } : {};
  const [rows, paidThisMonth, partyRows] = await Promise.all([
    db.bill.findMany({
      where: { userId: user.id, kind, active: showClosed ? undefined : true, ...party },
      orderBy: [{ active: "desc" }, { nextDueAt: "asc" }],
      include: {
        payments: { orderBy: { paidAt: "desc" }, take: 24 },
        _count: { select: { payments: true } },
      },
    }),
    db.billPayment.findMany({
      where: { bill: { userId: user.id, kind, ...party }, paidAt: { gte: toDbDate(monthStart), lte: toDbDate(monthEnd) } },
      select: { amountCents: true },
    }),
    // pessoas (para o filtro): total em aberto de cada uma
    db.bill.findMany({
      where: { userId: user.id, kind, counterparty: { not: null } },
      select: { counterparty: true, amountCents: true, active: true },
    }),
  ]);

  const byName = new Map<string, { name: string; open: number; cents: number }>();
  for (const r of partyRows) {
    const key = r.counterparty!.toLocaleLowerCase("pt-BR");
    const p = byName.get(key) ?? { name: r.counterparty!, open: 0, cents: 0 };
    if (r.active) {
      p.open += 1;
      p.cents += r.amountCents ?? 0;
    }
    byName.set(key, p);
  }
  const parties = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const bills = rows.map((b) => ({
    ...toBillView(b, today),
    paidCount: b._count.payments,
    payments: b.payments.map(
      (p): BillPaymentView => ({
        id: p.id,
        dueDate: fromDbDate(p.dueDate),
        paidAt: fromDbDate(p.paidAt),
        amountCents: p.amountCents,
      }),
    ),
  }));

  const open = bills.filter((b) => b.active);
  const sum = (list: { amountCents: number | null }[]) => list.reduce((t, b) => t + (b.amountCents ?? 0), 0);
  const overdue = open.filter((b) => b.daysLeft < 0);
  const dueThisMonth = open.filter((b) => b.daysLeft >= 0 && b.nextDueAt <= monthEnd);

  const forecast = billForecast(
    open.map((b) => ({
      id: b.id,
      title: b.title,
      counterparty: b.counterparty,
      amountCents: b.amountCents,
      nextDueAt: b.nextDueAt,
      rule: b.repeatKind ? { kind: b.repeatKind, intervalDays: b.intervalDays, monthDay: b.monthDay, weekOrdinal: b.weekOrdinal, weekday: b.weekday } : null,
      remaining: b.repeatTimes !== null ? Math.max(b.repeatTimes - b.paidCount, 0) : null,
    })),
    forecastUntil,
    today,
    addDays,
  );

  return {
    today,
    monthEnd,
    forecastUntil,
    forecast,
    bills,
    parties,
    totals: {
      overdue: { count: overdue.length, cents: sum(overdue) },
      month: { count: dueThisMonth.length, cents: sum(dueThisMonth) },
      done: { count: paidThisMonth.length, cents: sum(paidThisMonth) },
    },
  };
}

export type BillWithHistory = Awaited<ReturnType<typeof listBills>>["bills"][number];
