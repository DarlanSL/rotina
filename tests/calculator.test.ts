import { describe, expect, it } from "vitest";
import { initialCalc, press, type Key } from "@/lib/calculator";

const run = (keys: Key[]) => keys.reduce(press, initialCalc);

describe("calculadora", () => {
  it("contas básicas", () => {
    expect(run(["1", "2", "0", "+", "3", "0", "="]).display).toBe("150");
    expect(run(["1", "0", "-", "2", "5", "="]).display).toBe("-15");
    expect(run(["1", "2", "*", "3", "="]).display).toBe("36");
    expect(run(["1", "0", "/", "4", "="]).display).toBe("2,5");
  });

  it("encadeia operações", () => {
    const s = run(["1", "0", "0", "+", "5", "0", "+"]);
    expect(s.display).toBe("150");
    expect(run(["1", "0", "0", "+", "5", "0", "+", "2", "5", "="]).display).toBe("175");
  });

  it("vírgula, milhar e porcentagem", () => {
    expect(run(["8", "9", ",", "9", "0", "*", "1", "2", "="]).display).toBe("1.078,8");
    expect(run(["2", "0", "0", "+", "1", "0", "%", "="]).display).toBe("220");
    expect(run(["5", "0", "%"]).display).toBe("0,5");
  });

  it("apagar, limpar e trocar sinal", () => {
    expect(run(["1", "2", "3", "back"]).display).toBe("12");
    expect(run(["7", "back"]).display).toBe("0");
    expect(run(["5", "neg"]).display).toBe("-5");
    expect(run(["5", "+", "3", "C"])).toEqual(initialCalc);
  });

  it("divisão por zero mostra erro e o próximo número recomeça", () => {
    const s = run(["5", "/", "0", "="]);
    expect(s.display).toBe("Erro");
    expect(press(s, "7").display).toBe("7");
  });

  it("histórico da conta", () => {
    expect(run(["1", "2", "0", "+", "3", "0", "="]).history).toBe("120 + 30 =");
  });
});
