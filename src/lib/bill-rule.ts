/** Regra de repetição de uma conta — lógica pura, coberta por testes. */
import { dueAfterCompletion, nextMonthlyOccurrence, type Recurrence, type RepeatKind } from "@/lib/recurrence";

type BillRuleFields = {
  repeatKind: RepeatKind | null;
  intervalDays: number;
  monthDay: number | null;
  weekOrdinal: number | null;
  weekday: number | null;
};

/**
 * Só os campos da regra. (Antes a conta inteira era espalhada na regra e o tipo da conta,
 * "PAYABLE"/"RECEIVABLE", sobrescrevia o tipo da regra — o próximo vencimento saía errado.)
 */
export function billRule(b: BillRuleFields): Recurrence | null {
  if (!b.repeatKind) return null;
  return {
    kind: b.repeatKind,
    intervalDays: b.intervalDays,
    monthDay: b.monthDay,
    weekOrdinal: b.weekOrdinal,
    weekday: b.weekday,
  };
}

type AddDays = (iso: string, n: number) => string;

/** Próximo vencimento depois de pagar `dueIso` em `paidIso`. */
export function nextBillDue(b: BillRuleFields, dueIso: string, paidIso: string, addDays: AddDays): string | null {
  const rule = billRule(b);
  return rule ? dueAfterCompletion(rule, dueIso, paidIso, addDays) : null;
}

/** O que a versão com erro gravava (para achar e consertar só as contas afetadas). */
export function buggyNextBillDue(b: BillRuleFields, dueIso: string, paidIso: string): string {
  const wrong = { kind: "BROKEN", intervalDays: b.intervalDays, monthDay: b.monthDay, weekOrdinal: b.weekOrdinal, weekday: b.weekday };
  return nextMonthlyOccurrence(wrong as unknown as Recurrence, dueIso > paidIso ? dueIso : paidIso, false);
}
