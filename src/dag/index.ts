export interface Node { readonly id: string; readonly dependencies: readonly string[] }
/** Validates the complete graph before returning deterministic execution layers. */
export function layers(nodes: readonly Node[]): string[][] {
  const pending = new Map<string, Set<string>>();
  for (const node of nodes) {
    if (!node.id.trim() || pending.has(node.id)) throw new Error(`Identificador inválido ou duplicado: ${node.id}`);
    pending.set(node.id, new Set(node.dependencies));
  }
  for (const dependencies of pending.values()) {
    for (const id of dependencies) if (!pending.has(id)) throw new Error(`Dependência inexistente: ${id}`);
  }
  const result: string[][] = [];
  while (pending.size) {
    const ready = [...pending].filter(([, dependencies]) => dependencies.size === 0).map(([id]) => id);
    if (!ready.length) throw new Error('Ciclo detectado');
    result.push(ready);
    for (const id of ready) pending.delete(id);
    for (const dependencies of pending.values()) for (const id of ready) dependencies.delete(id);
  }
  return result;
}
