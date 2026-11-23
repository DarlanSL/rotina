import { formatDateBR } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { ForecastItem } from "@/lib/bill-forecast";
import { cn } from "@/lib/utils";

/** "João te deve R$ 3.050,00 até 31/01" + cada vencimento (inclui as próximas repetições). */
export function ForecastCard({
  payable,
  who,
  until,
  forecast,
}: {
  payable: boolean;
  who?: string;
  until: string;
  forecast: { items: ForecastItem[]; totalCents: number; overdueCents: number; withoutAmount: number };
}) {
  const title = who
    ? payable
      ? `Você deve a ${who}`
      : `${who} te deve`
    : payable
      ? "Total a pagar"
      : "Total a receber";

  return (
    <section className="mb-6 rounded-xl border border-orange-200 bg-orange-50/60 p-4 dark:border-orange-500/30 dark:bg-orange-500/5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium">
          {title} <span className="font-normal text-muted-foreground">até {formatDateBR(until)}</span>
        </h2>
        <p className="text-2xl font-semibold tabular-nums">{formatBRL(forecast.totalCents)}</p>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {forecast.items.length} {forecast.items.length === 1 ? "vencimento" : "vencimentos"}
        {forecast.overdueCents > 0 && (
          <span className="font-medium text-red-700 dark:text-red-400">
            {" "}
            · {formatBRL(forecast.overdueCents)} em atraso
          </span>
        )}
        {forecast.withoutAmount > 0 && ` · ${forecast.withoutAmount} sem valor informado`}
      </p>

      {forecast.items.length > 0 && (
        <details className="group mt-3">
          <summary className="cursor-pointer text-sm font-medium text-orange-800 select-none dark:text-orange-300">
            Ver cada vencimento
          </summary>
          <ul className="mt-2 max-h-80 divide-y overflow-y-auto rounded-lg border bg-card">
            {forecast.items.map((i) => (
              <li key={`${i.billId}-${i.date}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span
                  className={cn(
                    "w-12 shrink-0 tabular-nums text-muted-foreground",
                    i.overdue && "font-medium text-red-700 dark:text-red-400",
                  )}
                >
                  {formatDateBR(i.date).slice(0, 5)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {i.title}
                  {!who && i.counterparty && <span className="text-muted-foreground"> · {i.counterparty}</span>}
                </span>
                <span className="shrink-0 tabular-nums">{i.amountCents !== null ? formatBRL(i.amountCents) : "—"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
