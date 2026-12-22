// Preloaded into the browser-test server only (see playwright.config.ts).
// Replaces the database with a few made-up records. Nothing is ever connected.
const client = require("@prisma/client");
const bcrypt = require("bcryptjs");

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

// Sign-in accounts. The password is made up by playwright.config.ts.
const password = bcrypt.hashSync(process.env.E2E_ADMIN_PASSWORD, 4);
const users = ["ADMIN", "CUSTOMER"].map((role) => ({
  id: `sample-${role.toLowerCase()}`,
  email: `${role.toLowerCase()}@example.test`,
  firstName: "Sample",
  lastName: "User",
  role,
  password,
}));

// Payment tests each make up a Razorpay order id (order_fake_<key>), so they never share an order.
// Its order and its apple (slug pay-<key>, 10 kg in stock) exist from the first time they are asked for.
const orders = new Map();
const orderedProducts = new Map();

function addOrder(razorpayOrderId) {
  const key = /^order_fake_([a-z0-9-]+)$/.exec(razorpayOrderId)?.[1];
  const id = `pay-${key}`;
  if (!key || orders.has(id)) return;
  orderedProducts.set(id, product(id, "Sample Apple Ordered", { stockKg: 10 }));
  orders.set(id, {
    id,
    orderNumber: `SAMPLE-${key}`,
    razorpayOrderId,
    razorpayPaymentId: null,
    status: "PENDING",
    paymentStatus: "PENDING",
    total: 600,
    currency: "INR",
    guestName: "Test Buyer",
    guestEmail: "buyer@example.test",
    shippingPhone: "9000000000",
    holdExpiresAt: new Date(Date.now() + 15 * 60_000),
    refundRequired: false,
    refundReason: null,
    items: [{ productId: id, quantityKg: 5 }],
  });
}

client.PrismaClient = class FakePrismaClient {
  async $transaction(work) {
    return work(this);
  }
  async $queryRaw(parts) {
    if (!parts.join("?").endsWith("FOR UPDATE")) throw unsupported(parts);
    return [];
  }
  user = {
    async findUnique(args) {
      if (!only(args, ["where"]) || !only(args.where, ["email"])) throw unsupported(args);
      return users.find((user) => user.email === args.where.email) ?? null;
    },
  };
  order = {
    async findUnique(args) {
      if (!only(args, ["where", "include", "select"]) || !only(args.where, ["id"])) throw unsupported(args);
      return orders.get(args.where.id) ?? null;
    },
    async findFirst(args) {
      const { where } = args;
      if (!only(args, ["where", "include", "select"]) || !only(where, ["razorpayOrderId", "razorpayPaymentId", "NOT"])) {
        throw unsupported(args);
      }
      if (where.razorpayOrderId) addOrder(where.razorpayOrderId);
      const matches = (order) =>
        order.id !== where.NOT?.id &&
        ["razorpayOrderId", "razorpayPaymentId"].every((key) => !where[key] || order[key] === where[key]);
      return [...orders.values()].find(matches) ?? null;
    },
    async updateMany(args) {
      const { where, data } = args;
      if (!only(where, ["id", "razorpayOrderId", "paymentStatus"])) throw unsupported(args);
      const order = orders.get(where.id);
      if (!order || !Object.entries(where).every(([key, value]) => order[key] === value)) return { count: 0 };
      Object.assign(order, data);
      return { count: 1 };
    },
    async update(args) {
      if (!only(args, ["where", "data"]) || !only(args.where, ["id"])) throw unsupported(args);
      return Object.assign(orders.get(args.where.id), args.data);
    },
  };

  batchTraceability = {
    async findUnique(args) {
      if (!only(args, ["where", "include"]) || !only(args.where, ["batchCode"])) throw unsupported(args);
      return args.where.batchCode === batch.batchCode ? batch : null;
    },
  };
  product = {
    async findUnique(args) {
      const { where } = args;
      if (!only(args, ["where", "select"]) || !only(where, ["slug", "id"]) || !(where.slug || where.id)) {
        throw unsupported(args);
      }
      if (where.slug === DOWN_SLUG) throw new Error("Sample database failure");
      const slug = where.slug ?? where.id;
      return orderedProducts.get(slug) ?? products.find((item) => item.slug === slug) ?? null;
    },
    async update(args) {
      const { where, data } = args;
      if (!only(args, ["where", "data"]) || !only(data, ["stockKg"]) || !only(data.stockKg, ["decrement"])) {
        throw unsupported(args);
      }
      const item = orderedProducts.get(where.id);
      item.stockKg -= data.stockKg.decrement;
      return item;
    },
    async findMany(args = {}) {
      const { where } = args;
      if (!only(args, ["where", "select", "orderBy"]) || !only(where, ["isAvailable"])) throw unsupported(args);
      return products.filter((item) => where?.isAvailable === undefined || item.isAvailable === where.isAvailable);
    },
  };
};
