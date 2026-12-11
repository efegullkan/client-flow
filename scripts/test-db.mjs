// Runs the SQL security tests against a scratch PostgreSQL database.
// Uses standard PG* env vars (PGHOST, PGPORT, PGUSER, PGPASSWORD). PGDATABASE defaults to clientflow_test.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

function findPsql() {
  if (process.env.PSQL) return process.env.PSQL;
  const probe = spawnSync("psql", ["--version"], { encoding: "utf8" });
  if (probe.status === 0) return "psql";
  const base = "C:/Program Files/PostgreSQL";
  if (existsSync(base)) {
    for (const v of readdirSync(base).sort().reverse()) {
      const p = path.join(base, v, "bin", "psql.exe");
      if (existsSync(p)) return p;
    }
  }
  console.error("psql not found. Install PostgreSQL client tools or set PSQL=/path/to/psql.");
  process.exit(2);
}

const psql = findPsql();
const db = process.env.PGDATABASE || "clientflow_test";
const base = ["-h", process.env.PGHOST || "localhost", "-U", process.env.PGUSER || "postgres", "-w", "-q", "-v", "ON_ERROR_STOP=1"];

function run(args, label) {
  const r = spawnSync(psql, [...base, ...args], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(`FAILED: ${label}\n${r.stderr || r.stdout}`);
    process.exit(1);
  }
  return r;
}

if (db === "postgres" || !db.includes("test")) {
  console.error(`Refusing to run against database "${db}": the name must contain "test" (the script drops and recreates it).`);
  process.exit(2);
}

run(["-d", "postgres", "-c", `drop database if exists ${db}`, "-c", `create database ${db}`], "create scratch database");
const files = [
  "supabase/tests/00_supabase_stubs.sql",
  ...readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort().map((f) => `supabase/migrations/${f}`),
];
for (const f of files) run(["-d", db, "-f", f], f);
const res = run(["-d", db, "-f", "supabase/tests/rls.test.sql"], "rls.test.sql");
const lines = (res.stderr || "").split("\n").filter((l) => l.includes("NOTICE:  ok -"));
console.log(`${lines.length} database checks passed`);
console.log((res.stdout || "").includes("ALL DATABASE SECURITY TESTS PASSED") ? "ALL DATABASE SECURITY TESTS PASSED" : "Unexpected output:\n" + res.stdout);
