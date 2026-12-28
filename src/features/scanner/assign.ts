/**
 * Hungarian algorithm: gives each row its own column at the lowest total cost.
 * Needs rows <= columns. Returns the column chosen for each row.
 */
export function assign(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length;
  if (!n) return [];
  const m = cost[0].length;
  const u = new Float64Array(n + 1);
  const v = new Float64Array(m + 1);
  const match = new Int32Array(m + 1);
  const way = new Int32Array(m + 1);
  for (let row = 1; row <= n; row++) {
    match[0] = row;
    let column = 0;
    const slack = new Float64Array(m + 1).fill(Infinity);
    const used = new Uint8Array(m + 1);
    do {
      used[column] = 1;
      const r = match[column];
      let delta = Infinity;
      let nextColumn = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const reduced = cost[r - 1][j - 1] - u[r] - v[j];
        if (reduced < slack[j]) {
          slack[j] = reduced;
          way[j] = column;
        }
        if (slack[j] < delta) {
          delta = slack[j];
          nextColumn = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[match[j]] += delta;
          v[j] -= delta;
        } else slack[j] -= delta;
      }
      column = nextColumn;
    } while (match[column] !== 0);
    while (column) {
      match[column] = match[way[column]];
      column = way[column];
    }
  }
  const result = new Array<number>(n);
  for (let j = 1; j <= m; j++) if (match[j]) result[match[j] - 1] = j - 1;
  return result;
}
