import { describe, expect, it } from "vitest";
import { listNameSchema, splitListEntries } from "@/lib/validations";

describe("splitListEntries", () => {
  it("um item por vírgula, ponto e vírgula ou linha", () => {
    expect(splitListEntries("arroz, feijão; café\nleite")).toEqual(["arroz", "feijão", "café", "leite"]);
  });
  it("ignora vazios, espaços extras e repetidos", () => {
    expect(splitListEntries("  2 kg   arroz ,, arroz,\n\n ")).toEqual(["2 kg arroz", "arroz"]);
    expect(splitListEntries("pão, pão")).toEqual(["pão"]);
    expect(splitListEntries("   ")).toEqual([]);
  });
  it("corta textos longos", () => {
    expect(splitListEntries("x".repeat(500))[0]).toHaveLength(200);
  });
});

describe("listNameSchema", () => {
  it("exige nome e limita o tamanho", () => {
    expect(listNameSchema.safeParse("  Mercado ").data).toBe("Mercado");
    expect(listNameSchema.safeParse("  ").success).toBe(false);
    expect(listNameSchema.safeParse("x".repeat(61)).success).toBe(false);
  });
});

import { matchListEntries } from "@/lib/list-entries";

describe("matchListEntries", () => {
  const existing = [
    { id: "1", text: "Arroz", done: true },
    { id: "2", text: "Feijão", done: false },
  ];

  it("item marcado volta para a lista em vez de duplicar", () => {
    expect(matchListEntries(existing, ["arroz"])).toEqual({ create: [], reopen: [{ id: "1", text: "Arroz" }], already: [] });
  });

  it("item que já está em aberto não duplica (sem acento e maiúsculas contam igual)", () => {
    expect(matchListEntries(existing, ["FEIJAO", "café"])).toEqual({ create: ["café"], reopen: [], already: ["Feijão"] });
  });

  it("repetido no mesmo envio entra uma vez", () => {
    expect(matchListEntries([], ["Pão", "pao"]).create).toEqual(["Pão"]);
  });
});
