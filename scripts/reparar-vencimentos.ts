/**
 * Conserta o próximo vencimento das contas afetadas pelo erro da regra (dez/2026):
 * ao pagar, o tipo da conta sobrescrevia o tipo da regra e o vencimento ia para o "1º domingo do mês".
 *
 * Só mexe em conta que repete, está em aberto e cujo vencimento é exatamente o valor errado que o erro
 * gravaria a partir do último pagamento — contas editadas à mão depois ficam como estão.
 * Pode rodar várias vezes (roda no deploy, depois das migrações).
 *
 *   npx tsx scripts/reparar-vencimentos.ts
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { addDays, fromDbDate, toDbDate } from "../src/lib/dates";
import { buggyNextBillDue, nextBillDue } from "../src/lib/bill-rule";

async function main() {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const bills = await db.bill.findMany({
      where: { active: true, repeatKind: { not: null }, payments: { some: {} } },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    let fixed = 0;
    for (const bill of bills) {
      const last = bill.payments[0];
      const due = fromDbDate(last.dueDate);
      const paid = fromDbDate(last.paidAt);
      const current = fromDbDate(bill.nextDueAt);
      const wrong = buggyNextBillDue(bill, due, paid);
      const right = nextBillDue(bill, due, paid, addDays);
      if (!right || current !== wrong || wrong === right) continue;
      await db.bill.update({ where: { id: bill.id }, data: { nextDueAt: toDbDate(right) } });
      fixed++;
      console.log(`Conta ${bill.id}: vencimento ${current} → ${right}`);
    }
    console.log(`Vencimentos conferidos: ${bills.length}; consertados: ${fixed}.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  // não derruba o deploy por causa do conserto
  console.error("Conserto de vencimentos falhou:", error instanceof Error ? error.message : error);
});
