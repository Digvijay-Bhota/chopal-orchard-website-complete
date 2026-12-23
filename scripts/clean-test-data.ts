/** Lists, or with --confirm-delete removes, test data. See GO_LIVE.md and lib/cleanTestData.ts. */

import { PrismaClient } from "@prisma/client";
import { runCleanUp } from "../lib/cleanTestData";

async function main() {
  process.exitCode = await runCleanUp(process.argv.slice(2), {
    url: process.env.DATABASE_URL,
    // The address is passed in, so the one printed is the one used.
    connect: (url) => new PrismaClient({ datasources: { db: { url } }, errorFormat: "minimal" }),
    print: (line) => console.log(line),
  });
}

if (require.main === module) main();
