"use client";

import { useEffect, useReducer, useState } from "react";
import { CalculatorIcon, CheckIcon, CopyIcon, DeleteIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { initialCalc, press, type Key } from "@/lib/calculator";
import { cn } from "@/lib/utils";

type Pad = { key: Key; label: React.ReactNode; aria: string; tone?: "op" | "fn" | "eq"; wide?: boolean };

const PAD: Pad[] = [
  { key: "C", label: "C", aria: "Limpar", tone: "fn" },
  { key: "neg", label: "±", aria: "Trocar sinal", tone: "fn" },
  { key: "%", label: "%", aria: "Porcentagem", tone: "fn" },
  { key: "/", label: "÷", aria: "Dividir", tone: "op" },
  { key: "7", label: "7", aria: "7" },
  { key: "8", label: "8", aria: "8" },
  { key: "9", label: "9", aria: "9" },
  { key: "*", label: "×", aria: "Multiplicar", tone: "op" },
  { key: "4", label: "4", aria: "4" },
  { key: "5", label: "5", aria: "5" },
  { key: "6", label: "6", aria: "6" },
  { key: "-", label: "−", aria: "Subtrair", tone: "op" },
  { key: "1", label: "1", aria: "1" },
  { key: "2", label: "2", aria: "2" },
  { key: "3", label: "3", aria: "3" },
  { key: "+", label: "+", aria: "Somar", tone: "op" },
  { key: "back", label: <DeleteIcon className="size-5" />, aria: "Apagar" },
  { key: "0", label: "0", aria: "0" },
  { key: ",", label: ",", aria: "Vírgula" },
  { key: "=", label: "=", aria: "Igual", tone: "eq" },
];

/** Teclado do computador → tecla da calculadora */
function keyFromEvent(e: KeyboardEvent): Key | null {
  if (/^\d$/.test(e.key)) return e.key as Key;
  const map: Record<string, Key> = {
    "+": "+",
    "-": "-",
    "*": "*",
    x: "*",
    "/": "/",
    ",": ",",
    ".": ",",
    "%": "%",
    Enter: "=",
    "=": "=",
    Backspace: "back",
    Escape: "C",
    Delete: "C",
  };
  return map[e.key] ?? null;
}

/** Calculadora para somar contas, dividir valores etc. */
export function CalculatorDialog() {
  const [open, setOpen] = useState(false);
  const [state, dispatch] = useReducer(press, initialCalc);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const key = keyFromEvent(e);
      if (!key || e.ctrlKey || e.metaKey || e.altKey) return;
      // Esc fecha a janela; no teclado da calculadora, "C" limpa
      if (e.key === "Escape") return;
      e.preventDefault();
      dispatch(key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(state.display);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // sem permissão de área de transferência: ignora
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline">
            <CalculatorIcon /> Calculadora
          </Button>
        }
      />
      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>Calculadora</DialogTitle>
        </DialogHeader>
        <div className="rounded-xl bg-muted px-4 py-3 text-right">
          <p className="h-4 truncate text-xs text-muted-foreground" aria-live="polite">
            {state.history}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={copy}
              aria-label="Copiar resultado"
              disabled={state.error}
              className="shrink-0"
            >
              {copied ? <CheckIcon className="text-emerald-600" /> : <CopyIcon />}
            </Button>
            <output
              aria-label="Resultado"
              className={cn(
                "min-w-0 flex-1 truncate font-semibold tabular-nums",
                state.display.length > 12 ? "text-2xl" : "text-3xl",
              )}
            >
              {state.display}
            </output>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {PAD.map((b) => (
            <button
              key={b.key}
              type="button"
              aria-label={b.aria}
              onClick={() => dispatch(b.key)}
              className={cn(
                "flex h-12 items-center justify-center rounded-xl text-lg font-medium transition-colors select-none active:scale-95",
                !b.tone && "bg-card ring-1 ring-border hover:bg-muted",
                b.tone === "fn" && "bg-muted hover:bg-muted/70",
                b.tone === "op" &&
                  (state.op === b.key && state.fresh
                    ? "bg-orange-600 text-white"
                    : "bg-orange-100 text-orange-800 hover:bg-orange-200 dark:bg-orange-500/15 dark:text-orange-300"),
                b.tone === "eq" && "bg-orange-600 text-white hover:bg-orange-700",
              )}
            >
              {b.label}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
