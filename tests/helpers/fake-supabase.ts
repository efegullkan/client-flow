/* Tiny in-memory stand-in for the parts of supabase-js the server modules use. */
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

export class FakeDb {
  tables: Record<string, Row[]> = {};
  calls: string[] = [];
  constructor(seed: Record<string, Row[]> = {}) {
    this.tables = JSON.parse(JSON.stringify(seed));
  }
  from(table: string) {
    this.calls.push(table);
    return new Query(this, table);
  }
}

class Query implements PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }> {
  private filters: Filter[] = [];
  private op: "select" | "insert" | "update" = "select";
  private payload: Row = {};
  private max = Infinity;
  private ordering: { col: string; asc: boolean } | null = null;
  constructor(
    private db: FakeDb,
    private table: string,
  ) {}
  select() {
    return this;
  }
  insert(row: Row) {
    this.op = "insert";
    this.payload = row;
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push((r) => r[col] === val);
    return this;
  }
  neq(col: string, val: unknown) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }
  in(col: string, vals: unknown[]) {
    this.filters.push((r) => vals.includes(r[col]));
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  orderBy(col: string, asc: boolean) {
    this.ordering = { col, asc };
    return this;
  }
  // supabase-js signature: order(column, { ascending })
  // (named differently above to keep the class simple)
  maybeSingle() {
    return this.run().then((r) => ({ data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data, error: r.error }));
  }
  single() {
    return this.maybeSingle();
  }
  then<T1, T2>(onfulfilled?: ((v: { data: unknown; error: { message: string; code?: string } | null }) => T1 | PromiseLike<T1>) | null, onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null) {
    return this.run().then(onfulfilled, onrejected);
  }
  private async run(): Promise<{ data: unknown; error: { message: string; code?: string } | null }> {
    const rows = (this.db.tables[this.table] ??= []);
    if (this.op === "insert") {
      const row = { id: `${this.table}-${rows.length + 1}`, ...this.payload };
      rows.push(row);
      return { data: [row], error: null };
    }
    let hits = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") {
      hits.forEach((r) => Object.assign(r, this.payload));
      return { data: hits, error: null };
    }
    if (this.ordering) {
      const { col, asc } = this.ordering;
      hits = [...hits].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
    }
    return { data: hits.slice(0, this.max), error: null };
  }
}

// supabase-js uses `.order(col, { ascending })`; expose it with that shape.
(Query.prototype as unknown as { order: (c: string, o?: { ascending?: boolean }) => Query }).order = function (this: Query, col, opts) {
  return this.orderBy(col, opts?.ascending ?? true);
};
