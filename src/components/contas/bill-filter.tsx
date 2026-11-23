"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FilterIcon, LoaderIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { addDays, startOfMonthISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Data completa, com ano de 4 dígitos (enquanto digita, o ano passa por "0002", "0020"…) */
const FULL_DATE = /^(19|20)\d{2}-\d{2}-\d{2}$/;

const endOfMonth = (iso: string) => addDays(startOfMonthISO(addDays(startOfMonthISO(iso), 32)), -1);

/** Pessoa + "até quando": a lista, os totais e a previsão passam a ser só disso. */
export function BillFilter({
  payable,
  parties,
  who,
  until,
  today,
  showClosed,
}: {
  payable: boolean;
  parties: string[];
  who?: string;
  until: string;
  today: string;
  showClosed: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // o campo guarda o que está sendo digitado; o filtro só muda com a data completa
  const [date, setDate] = useState(until);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // filtro mudou (atalho, outra pessoa): o campo acompanha
  const [shownUntil, setShownUntil] = useState(until);
  if (shownUntil !== until) {
    setShownUntil(until);
    setDate(until);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  function onDateChange(value: string) {
    setDate(value);
    clearTimeout(timer.current);
    // ano com 4 dígitos e a partir de hoje (datas passadas não têm o que prever)
    if (!FULL_DATE.test(value) || value < today || value === until) return;
    timer.current = setTimeout(() => go({ ate: value }), 700);
  }

  function go(next: { quem?: string; ate?: string }) {
    const q = new URLSearchParams();
    if (!payable) q.set("tipo", "receber");
    const quem = "quem" in next ? next.quem : who;
    const ate = "ate" in next ? next.ate : until;
    if (quem) q.set("quem", quem);
    if (ate && ate !== endOfMonth(today)) q.set("ate", ate);
    if (showClosed) q.set("encerradas", "1");
    startTransition(() => router.push(`/contas${q.size ? `?${q}` : ""}`, { scroll: false }));
  }

  const monthEnd = endOfMonth(today);
  const quick = [
    { label: "Este mês", value: monthEnd },
    { label: "Próximo mês", value: endOfMonth(addDays(monthEnd, 1)) },
    { label: "3 meses", value: endOfMonth(addDays(startOfMonthISO(today), 31 * 2 + 15)) },
  ];

  return (
    <div className="mb-4 rounded-xl border bg-card p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <FilterIcon className="size-3.5" /> Filtrar
        {pending && <LoaderIcon className="size-3.5 animate-spin" />}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <label htmlFor="filtro-quem" className="text-sm font-medium">
            {payable ? "Para quem" : "Quem me deve"}
          </label>
          <NativeSelect
            id="filtro-quem"
            value={who ?? ""}
            onChange={(e) => go({ quem: e.target.value || undefined })}
          >
            <option value="">Todos</option>
            {parties.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </NativeSelect>
          {parties.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Preencha &quot;{payable ? "Para quem" : "Quem paga"}&quot; nas contas (botão de editar) para filtrar por
              pessoa.
            </p>
          )}
        </div>
        <div className="grid content-start gap-1.5">
          <label htmlFor="filtro-ate" className="text-sm font-medium">
            Até
          </label>
          <Input
            id="filtro-ate"
            type="date"
            min={today}
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            onBlur={() => date !== until && FULL_DATE.test(date) && date >= today && go({ ate: date })}
          />
          {date && date < today && <p className="text-xs text-amber-700 dark:text-amber-400">Escolha hoje ou uma data futura.</p>}
          <div className="flex flex-wrap gap-1.5">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => go({ ate: q.value })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                  until === q.value
                    ? "border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-500/15 dark:text-orange-200"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
