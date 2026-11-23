"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalculatorIcon, CheckIcon, CopyIcon, DeleteIcon, GripHorizontalIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { initialCalc, press, type Key } from "@/lib/calculator";
import { cn } from "@/lib/utils";

type Pad = { key: Key; label: React.ReactNode; aria: string; tone?: "op" | "fn" | "eq" };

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
  { key: "back", label: <DeleteIcon className="size-4" />, aria: "Apagar" },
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
    Delete: "C",
  };
  return map[e.key] ?? null;
}

/** Digitando num campo da página: o teclado é do campo, não da calculadora. */
function typingInField(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
}

const POS_KEY = "rotina:calc:pos";
type Pos = { x: number; y: number };

function loadPos(): Pos | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    return raw ? (JSON.parse(raw) as Pos) : null;
  } catch {
    return null;
  }
}

/**
 * Calculadora flutuante: fica por cima da página sem bloquear — dá para rolar e ver os valores das contas.
 * Arraste pela barra de cima para mudar de lugar.
 */
export function CalculatorPanel() {
  const [open, setOpen] = useState(false);
  const [state, dispatch] = useReducer(press, initialCalc);
  const [copied, setCopied] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typingInField(e.target)) return;
      if (e.key === "Escape") return setOpen(false);
      const key = keyFromEvent(e);
      if (!key) return;
      e.preventDefault();
      dispatch(key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function clamp(p: Pos): Pos {
    const el = panel.current;
    const w = el?.offsetWidth ?? 260;
    const h = el?.offsetHeight ?? 380;
    return {
      x: Math.min(Math.max(p.x, 4), window.innerWidth - w - 4),
      y: Math.min(Math.max(p.y, 4), window.innerHeight - h - 4),
    };
  }

  function onPointerDown(e: React.PointerEvent) {
    const rect = panel.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current) return;
    setPos(clamp({ x: e.clientX - drag.current.dx, y: e.clientY - drag.current.dy }));
  }

  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    try {
      if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos));
    } catch {
      // sem armazenamento: só não lembra o lugar
    }
  }

  function toggle() {
    if (!open) {
      const saved = loadPos();
      // posição salva só vale se ainda couber na tela (ex.: girou o celular)
      setPos(saved && saved.x < window.innerWidth - 80 && saved.y < window.innerHeight - 80 ? saved : null);
    }
    setOpen((o) => !o);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(state.display);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // sem permissão de área de transferência
    }
  }

  return (
    <>
      <Button variant={open ? "secondary" : "outline"} onClick={toggle} aria-expanded={open}>
        <CalculatorIcon /> Calculadora
      </Button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label="Calculadora"
            style={pos ? { left: pos.x, top: pos.y } : undefined}
            className={cn(
              "fixed z-50 w-64 rounded-2xl border bg-popover p-3 text-popover-foreground shadow-2xl",
              !pos && "right-4 bottom-24 md:bottom-6",
            )}
          >
            <div
              className="-mx-1 -mt-1 mb-2 flex cursor-grab touch-none items-center gap-1 rounded-lg px-1 py-0.5 active:cursor-grabbing"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <GripHorizontalIcon className="size-4 text-muted-foreground" />
              <span className="flex-1 text-xs font-medium text-muted-foreground">Calculadora · arraste aqui</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Fechar calculadora"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setOpen(false)}
              >
                <XIcon />
              </Button>
            </div>
            <div className="mb-2 rounded-xl bg-muted px-3 py-2 text-right">
              <p className="h-4 truncate text-xs text-muted-foreground" aria-live="polite">
                {state.history}
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-xs"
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
                    state.display.length > 11 ? "text-lg" : "text-2xl",
                  )}
                >
                  {state.display}
                </output>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PAD.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  aria-label={b.aria}
                  onClick={() => dispatch(b.key)}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-lg text-base font-medium transition-colors select-none active:scale-95",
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
          </div>,
          document.body,
        )}
    </>
  );
}
