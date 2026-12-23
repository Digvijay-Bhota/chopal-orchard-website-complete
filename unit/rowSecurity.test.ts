import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// Every table has row level security turned on by some file in prisma/sql, and the app
// reaches the database only through Prisma, which signs in as the table owner.

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

// Quoted text is matched too, so that "--" inside it is not taken for a comment.
const COMMENTS = /('(?:[^']|'')*'|"(?:[^"]|"")*")|--.*|\/\*[\s\S]*?\*\//g;
const statements = (sql: string) => sql.replace(COMMENTS, (_, quoted) => quoted ?? " ");
const comments = (sql: string) => [...sql.matchAll(COMMENTS)].filter((match) => !match[1]).join("\n");

// A table name, with or without quotes and "public.". Postgres lowercases an unquoted one.
const NAME = String.raw`(?:"?public"?\.)?(?:"(\w+)"|(\w+))`;
const tables = (sql: string, before: string, after = "") =>
  [...sql.matchAll(new RegExp(`${before}\\s+${NAME}${after}`, "gi"))].map(
    ([, quoted, bare]) => quoted ?? bare.toLowerCase()
  );
const ALTER = String.raw`\bALTER\s+TABLE(?:\s+IF\s+EXISTS)?(?:\s+ONLY)?`;
const enabled = (sql: string) => tables(sql, ALTER, String.raw`\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY\b`);
const disabled = (sql: string) => tables(sql, ALTER, String.raw`\s+DISABLE\s+ROW\s+LEVEL\s+SECURITY\b`);
const created = (sql: string) => tables(sql, String.raw`\bCREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?`);

const files = readdirSync(join(root, "prisma/sql")).filter((file) => file.endsWith(".sql"));
const allSql = files.map((file) => statements(read(`prisma/sql/${file}`))).join("\n;\n");

test("every table has row level security turned on in prisma/sql", () => {
  const models = [...read("prisma/schema.prisma").matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)];
  assert.ok(models.length > 0, "no models found in schema.prisma");
  const needed = models.map(([, name, body]) => /@@map\("(\w+)"\)/.exec(body)?.[1] ?? name);

  const on = new Set(enabled(allSql));
  const missing = [...needed, ...created(allSql)].filter((table) => !on.has(table));
  assert.deepEqual(missing, []);
});

test("no SQL file adds a policy, forces row level security or turns it off", () => {
  assert.doesNotMatch(allSql, /\bCREATE\s+POLICY\b/i);
  assert.doesNotMatch(allSql, /\bFORCE\s+ROW\s+LEVEL\s+SECURITY\b/i);
  assert.deepEqual(disabled(allSql), []);
});

test("the undo in 002 covers each table that 002 turns it on for", () => {
  const sql = read("prisma/sql/002_row_level_security.sql");
  assert.deepEqual(disabled(comments(sql)).sort(), enabled(statements(sql)).sort());
});

test("no package gives a second way into the database", () => {
  const { dependencies, devDependencies } = JSON.parse(read("package.json"));
  const other = /^(@supabase\/.+|@neondatabase\/.+|@vercel\/postgres|@prisma\/adapter-.+|pg|pg-.+|postgres)$/;
  assert.deepEqual(
    Object.keys({ ...dependencies, ...devDependencies }).filter((name) => other.test(name)),
    []
  );
});
