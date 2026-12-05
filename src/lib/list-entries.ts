/** Ao adicionar itens numa lista: o que é novo, o que volta (estava marcado) e o que já está. Lógica pura. */

/** "Feijão  Preto" e "feijao preto" são o mesmo item. */
export function entryKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchListEntries(existing: { id: string; text: string; done: boolean }[], texts: string[]) {
  const byKey = new Map<string, { id: string; text: string; done: boolean }>();
  for (const e of existing) {
    const key = entryKey(e.text);
    // se houver repetidos antigos, prefere o que está em aberto
    const current = byKey.get(key);
    if (!current || (current.done && !e.done)) byKey.set(key, e);
  }

  const create: string[] = [];
  const reopen: { id: string; text: string }[] = [];
  const already: string[] = [];
  const seen = new Set<string>();
  for (const text of texts) {
    const key = entryKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    const found = byKey.get(key);
    if (!found) create.push(text);
    else if (found.done) reopen.push({ id: found.id, text: found.text });
    else already.push(found.text);
  }
  return { create, reopen, already };
}
