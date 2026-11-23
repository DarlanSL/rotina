/** Calculadora simples (sem eval): estado + teclas. Lógica pura, coberta por testes. */

export type Op = "+" | "-" | "*" | "/";

export type CalcState = {
  /** O que aparece no visor (vírgula decimal) */
  display: string;
  /** Valor guardado antes da operação */
  acc: number | null;
  op: Op | null;
  /** Próximo dígito começa um número novo */
  fresh: boolean;
  /** Conta feita, para mostrar acima do visor: "120 + 30 =" */
  history: string;
  error: boolean;
};

export type Key = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "," | Op | "=" | "C" | "back" | "%" | "neg";

export const initialCalc: CalcState = { display: "0", acc: null, op: null, fresh: true, history: "", error: false };

const OP_LABEL: Record<Op, string> = { "+": "+", "-": "−", "*": "×", "/": "÷" };

export const toNumber = (display: string) => Number(display.replace(/\./g, "").replace(",", "."));

/** 1234.5 → "1.234,5" (até 10 casas, sem zeros sobrando) */
export function formatCalc(n: number): string {
  if (!Number.isFinite(n)) return "Erro";
  const rounded = Math.round(n * 1e10) / 1e10;
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 10, useGrouping: true }).format(rounded);
}

function apply(a: number, b: number, op: Op): number {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return b === 0 ? Number.NaN : a / b;
  }
}

/** Visor sem separador de milhar enquanto digita, para editar fácil. */
const raw = (display: string) => display.replace(/\./g, "");

export function press(s: CalcState, key: Key): CalcState {
  if (s.error && key !== "C") return press(initialCalc, key);

  if (/^\d$/.test(key)) {
    if (s.fresh) return { ...s, display: key, fresh: false };
    const current = raw(s.display);
    if (current.replace(/[-,]/g, "").length >= 15) return s;
    return { ...s, display: current === "0" ? key : current + key };
  }

  switch (key) {
    case ",": {
      if (s.fresh) return { ...s, display: "0,", fresh: false };
      return s.display.includes(",") ? s : { ...s, display: raw(s.display) + "," };
    }
    case "C":
      return initialCalc;
    case "back": {
      if (s.fresh) return s;
      const next = raw(s.display).slice(0, -1);
      return { ...s, display: next === "" || next === "-" ? "0" : next };
    }
    case "neg": {
      const n = -toNumber(s.display);
      return { ...s, display: formatCalc(n) };
    }
    case "%": {
      // 200 + 10% = 220 (10% de 200); sozinho, 10% = 0,1
      const n = toNumber(s.display);
      const value = s.acc !== null && (s.op === "+" || s.op === "-") ? (s.acc * n) / 100 : n / 100;
      return { ...s, display: formatCalc(value), fresh: true };
    }
    case "=": {
      if (s.op === null || s.acc === null) return { ...s, fresh: true };
      const b = toNumber(s.display);
      const result = apply(s.acc, b, s.op);
      const history = `${formatCalc(s.acc)} ${OP_LABEL[s.op]} ${formatCalc(b)} =`;
      if (!Number.isFinite(result)) return { ...initialCalc, display: "Erro", history, error: true };
      return { display: formatCalc(result), acc: null, op: null, fresh: true, history, error: false };
    }
    default: {
      // operação: se já havia uma pendente e um número novo, calcula antes (120 + 30 + …)
      const op = key as Op;
      const n = toNumber(s.display);
      if (s.op !== null && s.acc !== null && !s.fresh) {
        const result = apply(s.acc, n, s.op);
        if (!Number.isFinite(result)) return { ...initialCalc, display: "Erro", error: true };
        return { display: formatCalc(result), acc: result, op, fresh: true, history: `${formatCalc(result)} ${OP_LABEL[op]}`, error: false };
      }
      return { ...s, acc: s.acc !== null && s.fresh && s.op ? s.acc : n, op, fresh: true, history: `${formatCalc(s.acc !== null && s.fresh && s.op ? s.acc : n)} ${OP_LABEL[op]}` };
    }
  }
}
