// Preloaded into the browser-test server only (see playwright.config.ts).
// Replaces the database with a few made-up records. Nothing is ever connected.
const client = require("@prisma/client");

/** Asking for this slug acts like a database that is down. */
const DOWN_SLUG = "sample-database-down";

const product = (slug, name, extra = {}) => ({
  id: slug,
  slug,
  name,
  variety: "ROYAL_DELICIOUS",
  tagline: "Sample tagline",
  description: "Sample description for tests.",
  shortDesc: "Sample short description.",
  pricePerKg: 120,
  comparePrice: null,
  stockKg: 100,
  isAvailable: true,
  isPreOrder: false,
  preOrderOpens: null,
  preOrderCloses: null,
  harvestStart: null,
  harvestEnd: null,
  images: [],
  seoTitle: null,
  seoDescription: null,
  createdAt: new Date("2020-01-01"),
  updatedAt: new Date("2020-01-01"),
  ...extra,
});

const products = [
  product("sample-in-season", "Sample Apple", {
    comparePrice: 150,
    harvestStart: new Date("2020-01-01"),
    harvestEnd: new Date("2099-12-31"),
    images: ["https://images.example.test/sample.svg"],
  }),
  product("sample-low-stock", "Sample Apple Low Stock", { stockKg: 7, comparePrice: 90 }),
  product("sample-sold-out", "Sample Apple Sold Out", { stockKg: 2 }),
  product("sample-off", "Sample Apple Off", { isAvailable: false }),
  product("sample-closed", "Sample Apple Closed", {
    harvestStart: new Date("2020-08-01"),
    harvestEnd: new Date("2020-10-01"),
  }),
  product("sample-script-text", "Sample Apple </script>", {
    description: "Sample </script><script>window.injected = true</script> text",
  }),
];

const only = (object, keys) => Object.keys(object ?? {}).every((key) => keys.includes(key));
const unsupported = (args) => new Error(`Fake database does not support ${JSON.stringify(args)}`);

const batch = {
  batchCode: "SAMPLE-1",
  harvestDate: new Date("2020-09-10"),
  treeBlock: "Sample block",
  farmerNotes: null,
  images: [],
  isVerified: true,
  product: { name: "Sample Apple", variety: "GOLDEN_DELICIOUS" },
};

client.PrismaClient = class FakePrismaClient {
  batchTraceability = {
    async findUnique(args) {
      if (!only(args, ["where", "include"]) || !only(args.where, ["batchCode"])) throw unsupported(args);
      return args.where.batchCode === batch.batchCode ? batch : null;
    },
  };
  product = {
    async findUnique(args) {
      const { where } = args;
      if (!only(args, ["where", "select"]) || !only(where, ["slug"]) || !where.slug) throw unsupported(args);
      if (where.slug === DOWN_SLUG) throw new Error("Sample database failure");
      return products.find((item) => item.slug === where.slug) ?? null;
    },
    async findMany(args = {}) {
      const { where } = args;
      if (!only(args, ["where", "select", "orderBy"]) || !only(where, ["isAvailable"])) throw unsupported(args);
      return products.filter((item) => where?.isAvailable === undefined || item.isAvailable === where.isAvailable);
    },
  };
};
