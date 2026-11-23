import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { BillCard } from "@/components/contas/bill-card";
import { BillFormDialog } from "@/components/contas/bill-form";
import { CalculatorDialog } from "@/components/contas/calculator";
import { requireUser } from "@/lib/session";
import { listBills } from "@/lib/queries/bills";
import { formatBRL } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contas" };

function Tab({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
        active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

function Total({ label, count, cents, className }: { label: string; count: number; cents: number; className?: string }) {
  return (
    <div className={cn("rounded-xl border bg-card p-3", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{formatBRL(cents)}</p>
      <p className="text-xs text-muted-foreground">
        {count} {count === 1 ? "conta" : "contas"}
      </p>
    </div>
  );
}

/** Monta o endereço mantendo os filtros (tipo, pessoa, quitadas). */
function contasHref(p: { receber: boolean; quem?: string; encerradas?: boolean }) {
  const q = new URLSearchParams();
  if (p.receber) q.set("tipo", "receber");
  if (p.quem) q.set("quem", p.quem);
  if (p.encerradas) q.set("encerradas", "1");
  const qs = q.toString();
  return qs ? `/contas?${qs}` : "/contas";
}

export default async function ContasPage(props: PageProps<"/contas">) {
  const user = await requireUser();
  const { tipo, encerradas, quem } = await props.searchParams;
  const kind = tipo === "receber" ? "RECEIVABLE" : "PAYABLE";
  const payable = kind === "PAYABLE";
  const showClosed = encerradas === "1";
  const who = typeof quem === "string" && quem.trim() ? quem.trim() : undefined;
  const { today, bills, totals, parties } = await listBills(user, kind, showClosed, who);
  const names = parties.map((p) => p.name);
  const here = { receber: !payable, quem: who, encerradas: showClosed };

  return (
    <>
      <PageHeader
        module="contas"
        title="Contas"
        description="Vencimentos a pagar e a receber, com repetição igual às rotinas."
      >
        <CalculatorDialog />
        <BillFormDialog key={`${kind}-${who ?? ""}`} kind={kind} today={today} parties={names} defaultParty={who} />
      </PageHeader>

      <nav className="mb-4 inline-flex rounded-xl bg-muted p-1" aria-label="Tipo de conta">
        <Tab href="/contas" active={payable}>
          A pagar
        </Tab>
        <Tab href="/contas?tipo=receber" active={!payable}>
          A receber
        </Tab>
      </nav>

      {parties.length > 0 && (
        <nav aria-label={payable ? "Filtrar por quem recebe" : "Filtrar por quem paga"} className="-mx-4 mb-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">{payable ? "Para quem" : "Quem deve"}</p>
          <ul className="flex gap-2 pb-1 md:flex-wrap">
            <li>
              <Link
                href={contasHref({ ...here, quem: undefined })}
                aria-current={!who ? "true" : undefined}
                className={cn(
                  "inline-flex items-center rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors",
                  !who ? "border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-500/15 dark:text-orange-200" : "hover:bg-muted",
                )}
              >
                Todos
              </Link>
            </li>
            {parties.map((p) => {
              const active = who?.toLocaleLowerCase("pt-BR") === p.name.toLocaleLowerCase("pt-BR");
              return (
                <li key={p.name}>
                  <Link
                    href={contasHref({ ...here, quem: active ? undefined : p.name })}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors",
                      active ? "border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-500/15 dark:text-orange-200" : "hover:bg-muted",
                      !p.open && !active && "text-muted-foreground",
                    )}
                  >
                    {p.name}
                    {p.cents > 0 && <span className="text-xs tabular-nums opacity-75">{formatBRL(p.cents)}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Total
          label="Atrasadas"
          {...totals.overdue}
          className={totals.overdue.count ? "border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-500/10" : undefined}
        />
        <Total label="Vencem este mês" {...totals.month} />
        <Total label={payable ? "Pago este mês" : "Recebido este mês"} {...totals.done} />
      </div>

      {bills.length === 0 ? (
        <EmptyState>
          {who
            ? `Nenhuma conta ${showClosed ? "" : "em aberto "}${payable ? "para" : "de"} ${who}.`
            : payable
              ? 'Nenhuma conta a pagar. Crie a primeira, ex: "Aluguel, todo dia 10".'
              : 'Nenhuma conta a receber. Crie a primeira, ex: "Salário, todo 5º dia".'}
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {bills.map((b) => (
            <BillCard key={b.id} bill={b} today={today} parties={names} />
          ))}
        </ul>
      )}

      <p className="mt-6 text-center text-sm">
        <Link href={contasHref({ ...here, encerradas: !showClosed })} className="text-muted-foreground hover:text-foreground">
          {showClosed ? "Ocultar quitadas" : "Mostrar quitadas"}
        </Link>
      </p>
    </>
  );
}
