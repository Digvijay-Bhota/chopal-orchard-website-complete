import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// .env.example must name exactly the variables the code reads.

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const sources = ["app", "lib", "components", "prisma", "scripts"]
  .flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, encoding: "utf8" }).map((file) => join(folder, file))
  )
  .filter((file) => /\.(tsx?|prisma)$/.test(file))
  .concat("proxy.ts");

test(".env.example names every variable the code reads, and no others", () => {
  // next-auth reads this one itself.
  const used = new Set(["NEXTAUTH_URL"]);
  for (const file of sources) {
    const code = read(file);
    const named = [...code.matchAll(/process\s*\.\s*env\s*\.\s*(\w+)/g)];
    // A name read any other way, such as process.env[key], would be missed.
    assert.equal(named.length, [...code.matchAll(/process\s*\.\s*env\b/g)].length, `unreadable env use in ${file}`);
    for (const [, name] of [...named, ...code.matchAll(/\benv\("(\w+)"\)/g)]) used.add(name);
  }
  used.delete("NODE_ENV");

  const listed = [...read(".env.example").matchAll(/^(\w+)=/gm)].map(([, name]) => name);
  assert.deepEqual(listed.sort(), [...used].sort());
});

test(".env.example holds no values, and says what each name is for", () => {
  const lines = read(".env.example").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (!line || line.startsWith("#")) return;
    assert.match(line, /^\w+=$/, `line ${index + 1}`);
    assert.match(lines[index - 1], /^# (Required|Optional)/, `comment above line ${index + 1}`);
  });
});
