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

/** A slug like this fails the first time it is asked for, then works: for "Try again". */
const DOWN_ONCE = /^sample-down-once-[a-z0-9]+$/;
const failedOnce = new Set();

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
    shippingName: "Test Buyer",
    shippingPhone: "9000000000",
    shippingAddress: "1 Test Road",
    shippingCity: "Testville",
    shippingState: "Test State",
    shippingPincode: "110001",
    holdExpiresAt: new Date(Date.now() + 15 * 60_000),
    refundRequired: false,
    refundReason: null,
    items: [{ productId: id, quantityKg: 5, product: { name: "Sample Apple Ordered" } }],
  });
}

// Review tests each make up a key. Their apple (slug review-<key>) and its paid order
// (REVIEW-<KEY>) exist from the first time either is asked for.
function addReviewOrder(key) {
  const id = `review-${key}`;
  if (orders.has(id)) return;
  orderedProducts.set(id, product(id, "Sample Apple Reviewed"));
  orders.set(id, {
    id,
    orderNumber: id.toUpperCase(),
    status: "DELIVERED",
    paymentStatus: "COMPLETED",
    shippingPhone: "9000000000",
    guestPhone: null,
    items: [{ productId: id, quantityKg: 5, product: { slug: id } }],
  });
}

/** An apple whose reviews cannot be read. */
const REVIEWS_DOWN = "sample-reviews-down";
orderedProducts.set(REVIEWS_DOWN, product(REVIEWS_DOWN, "Sample Apple Reviews Down"));

const reviews = [];
const pick = (object, select) => Object.fromEntries(Object.keys(select).map((key) => [key, object[key]]));

/** Like pick, but follows nested selects too, as the database would. */
function project(value, select) {
  if (Array.isArray(value)) return value.map((item) => project(item, select));
  if (!value) return value;
  return Object.fromEntries(
    Object.entries(select).map(([key, wanted]) => [
      key,
      wanted?.select ? project(value[key], wanted.select) : value[key],
    ])
  );
}

/** The reviews that match, newest first. */
function reviewsWhere(where = {}, args = where) {
  if (!only(where, ["productId", "isFeatured"])) throw unsupported(args);
  if (where.productId === REVIEWS_DOWN) throw new Error("Sample review failure");
  return reviews
    .filter((review) => Object.entries(where).every(([key, value]) => review[key] === value))
    .sort((a, b) => b.createdAt - a.createdAt);
}

// Visit bookings. Saving one is only possible inside a transaction that holds the day's lock.
const bookings = [];
const DAY_MS = 24 * 60 * 60 * 1000;

/** For each lock, the moment the last transaction in line lets go of it. */
const lockQueues = new Map();

/** Waits for everyone ahead, then returns the function that lets the next one in. */
async function takeLock(key) {
  const ahead = lockQueues.get(key) ?? Promise.resolve();
  let release;
  const mine = new Promise((done) => (release = done));
  lockQueues.set(key, ahead.then(() => mine));
  await ahead;
  return release;
}

function bookingsIn(locks) {
  const locked = (date) => locks.has(Math.floor(date.getTime() / DAY_MS));
  return {
    async aggregate(args) {
      const { where, _sum } = args;
      const { tourDate, status } = where ?? {};
      if (
        !only(args, ["where", "_sum"]) || !only(_sum, ["guestCount"]) || !only(where, ["tourDate", "status"]) ||
        !only(tourDate, ["gte", "lt"]) || tourDate.lt - tourDate.gte !== DAY_MS || status?.not !== "CANCELLED" ||
        !locked(tourDate.gte)
      ) {
        throw unsupported(args);
      }
      const total = bookings
        .filter((item) => item.tourDate >= tourDate.gte && item.tourDate < tourDate.lt && item.status !== status.not)
        .reduce((sum, item) => sum + item.guestCount, 0);
      // Slow on purpose: without the lock, two requests at once would both see this total.
      await new Promise((done) => setTimeout(done, 100));
      return { _sum: { guestCount: total || null } };
    },
    async create(args) {
      const { data, select } = args;
      const fields = [
        "bookingNumber", "guestName", "guestEmail", "guestPhone", "tourDate", "guestCount", "tourSlot", "amount",
        "specialRequests",
      ];
      if (!only(args, ["data", "select"]) || !only(data, fields) || !select || !locked(data.tourDate)) {
        throw unsupported(args);
      }
      if (bookings.some((item) => item.bookingNumber === data.bookingNumber)) {
        throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      }
      const booking = { id: `booking-${bookings.length + 1}`, status: "CONFIRMED", ...data };
      bookings.push(booking);
      return pick(booking, select);
    },
  };
}

// Farm stay requests. Saving one is only possible inside a transaction that holds the stays' lock, key 0.
const stays = [];

function staysIn(locks) {
  return {
    async findMany(args) {
      const { where, select } = args;
      const { status, checkIn, checkOut } = where ?? {};
      if (
        !only(args, ["where", "select"]) || !only(where, ["status", "checkIn", "checkOut"]) || !only(status, ["in"]) ||
        !only(checkIn, ["lt"]) || !only(checkOut, ["gt"]) || !select || !locks.has(0)
      ) {
        throw unsupported(args);
      }
      return stays
        .filter((item) => status.in.includes(item.status) && item.checkIn < checkIn.lt && item.checkOut > checkOut.gt)
        .map((item) => pick(item, select));
    },
    async create(args) {
      const { data, select } = args;
      const fields = [
        "requestNumber", "guestName", "guestEmail", "guestPhone", "stayType", "guestCount", "checkIn", "checkOut",
        "mealsWanted", "specialRequests",
      ];
      if (!only(args, ["data", "select"]) || !only(data, fields) || !select || !locks.has(0)) throw unsupported(args);
      const stay = { id: `stay-${stays.length + 1}`, status: "REQUESTED", ...data };
      stays.push(stay);
      return pick(stay, select);
    },
  };
}

// The email log. Its id is the primary key, which is what stops an email going twice.
const emails = new Map();

const matchesEmail = (row, where) =>
  Object.entries(where).every(([key, value]) => {
    if (key === "OR") return value.some((one) => matchesEmail(row, one));
    if (value !== null && typeof value === "object") {
      if (!only(value, ["lt", "not"])) throw unsupported(where);
      return "not" in value ? row[key] !== value.not : row[key] !== null && row[key] < value.lt;
    }
    if (!["id", "type", "status", "error"].includes(key)) throw unsupported(where);
    return row[key] === value;
  });

const notificationLog = {
  async create(args) {
    const { data, select } = args;
    const fields = ["id", "type", "recipient", "subject", "body", "status", "error"];
    if (!only(args, ["data", "select"]) || !only(data, fields) || !data.id || !select) throw unsupported(args);
    if (emails.has(data.id)) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
    const row = { sentAt: null, createdAt: new Date(), ...data };
    emails.set(row.id, row);
    return pick(row, select);
  },
  async updateMany(args) {
    const { where, data } = args;
    const fields = ["status", "error", "sentAt", "recipient", "subject", "body"];
    // One row by its id, or the daily clean-up of old ones.
    if (!only(args, ["where", "data"]) || !only(data, fields) || !(where.id || where.createdAt)) throw unsupported(args);
    const rows = [...emails.values()].filter((row) => matchesEmail(row, where));
    rows.forEach((row) => Object.assign(row, data));
    return { count: rows.length };
  },
  async findUnique(args) {
    const { where, select } = args;
    if (!only(args, ["where", "select"]) || !only(where, ["id"]) || !select) throw unsupported(args);
    const row = emails.get(where.id);
    return row ? pick(row, select) : null;
  },
  async count(args) {
    if (!only(args, ["where"])) throw unsupported(args);
    return [...emails.values()].filter((row) => matchesEmail(row, args.where)).length;
  },
  async findMany(args) {
    const { where, select, skip = 0, take } = args;
    if (!only(args, ["where", "orderBy", "skip", "take", "select"]) || !select) throw unsupported(args);
    return [...emails.values()]
      .filter((row) => matchesEmail(row, where))
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id))
      .slice(skip, skip + take)
      .map((row) => pick(row, select));
  },
};

// Wholesale enquiries.
const enquiries = [];
const b2BInquiry = {
  async create(args) {
    const { data, select } = args;
    const fields = [
      "inquiryNumber", "companyName", "contactName", "email", "phone", "designation", "businessType",
      "annualVolumeKg", "targetPrice", "varieties", "deliveryCity", "deliveryState", "deliveryPincode",
      "packagingType", "deliveryFrequency", "startDate", "contractMonths", "specialRequirements",
    ];
    if (!only(args, ["data", "select"]) || !only(data, fields) || !select) throw unsupported(args);
    if (enquiries.some((item) => item.inquiryNumber === data.inquiryNumber)) {
      throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
    }
    const enquiry = { id: `enquiry-${enquiries.length + 1}`, ...data };
    enquiries.push(enquiry);
    return pick(enquiry, select);
  },
  async findUnique(args) {
    const { where, select } = args;
    if (!only(args, ["where", "select"]) || !only(where, ["id"]) || !select) throw unsupported(args);
    const enquiry = enquiries.find((item) => item.id === where.id);
    return enquiry ? pick(enquiry, select) : null;
  },
};

client.PrismaClient = class FakePrismaClient {
  notificationLog = notificationLog;
  b2BInquiry = b2BInquiry;
  farmStayRequest = {
    async findUnique(args) {
      const { where, select } = args;
      if (!only(args, ["where", "select"]) || !only(where, ["id"]) || !select) throw unsupported(args);
      const stay = stays.find((item) => item.id === where.id);
      return stay ? pick(stay, select) : null;
    },
  };
  tourBooking = {
    async findUnique(args) {
      const { where, select } = args;
      if (!only(args, ["where", "select"]) || !only(where, ["id"]) || !select) throw unsupported(args);
      const booking = bookings.find((item) => item.id === where.id);
      return booking ? pick(booking, select) : null;
    },
  };
  async $transaction(work) {
    const locks = new Set();
    const releases = [];
    const tx = Object.create(this);
    tx.tourBooking = bookingsIn(locks);
    tx.farmStayRequest = staysIn(locks);
    tx.$executeRaw = async (parts, ...values) => {
      const [space, day] = values;
      if (parts.join("?") !== "SELECT pg_advisory_xact_lock(?::int4, ?::int4)" || !values.every(Number.isInteger)) {
        throw unsupported(parts);
      }
      if (!locks.has(day)) {
        releases.push(await takeLock(`${space}:${day}`));
        locks.add(day);
      }
      return 1;
    };
    try {
      return await work(tx);
    } finally {
      releases.forEach((release) => release());
    }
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
      const { where } = args;
      if (!only(args, ["where", "include", "select"]) || !only(where, ["id", "orderNumber"])) throw unsupported(args);
      const key = /^REVIEW-([A-Z0-9-]+)$/.exec(where.orderNumber ?? "")?.[1];
      if (key) addReviewOrder(key.toLowerCase());
      const found =
        where.orderNumber === undefined
          ? orders.get(where.id)
          : [...orders.values()].find((order) => order.orderNumber === where.orderNumber);
      if (!found) return null;
      return args.select ? project(found, args.select) : found;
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
    async findUniqueOrThrow(args) {
      if (!only(args, ["where", "include"]) || !only(args.where, ["id"]) || !orders.has(args.where.id)) {
        throw unsupported(args);
      }
      return orders.get(args.where.id);
    },
    async updateMany(args) {
      const { where, data } = args;
      if (!only(where, ["id", "razorpayOrderId", "paymentStatus", "status"])) throw unsupported(args);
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

  review = {
    async create(args) {
      const { data, select } = args;
      const fields = ["id", "productId", "rating", "title", "body", "isVerified", "isFeatured"];
      if (!only(args, ["data", "select"]) || !only(data, fields) || !data.id) throw unsupported(args);
      if (reviews.some((review) => review.id === data.id)) {
        throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      }
      const review = { ...data, createdAt: new Date() };
      reviews.push(review);
      return pick(review, select);
    },
    async aggregate(args) {
      const { where, _avg, _count } = args;
      if (!only(args, ["where", "_avg", "_count"]) || !only(_avg, ["rating"]) || _count !== true) {
        throw unsupported(args);
      }
      const found = reviewsWhere(where, args);
      const sum = found.reduce((total, review) => total + review.rating, 0);
      return { _count: found.length, _avg: { rating: found.length ? sum / found.length : null } };
    },
    async count(args) {
      if (!only(args, ["where"])) throw unsupported(args);
      return reviewsWhere(args.where, args).length;
    },
    async findMany(args) {
      const { where, select, skip = 0, take } = args;
      if (!only(args, ["where", "orderBy", "skip", "take", "select"]) || !select) throw unsupported(args);
      return reviewsWhere(where, args)
        .slice(skip, skip + take)
        .map((review) => {
          const apple = orderedProducts.get(review.productId);
          return pick({ ...review, product: apple && pick(apple, { name: true, slug: true }) }, select);
        });
    },
    async updateMany(args) {
      const { where, data } = args;
      if (!only(args, ["where", "data"]) || !only(where, ["id"]) || !only(data, ["isFeatured"])) throw unsupported(args);
      const review = reviews.find((item) => item.id === where.id);
      if (review) Object.assign(review, data);
      return { count: review ? 1 : 0 };
    },
    async deleteMany(args) {
      if (!only(args, ["where"]) || !only(args.where, ["id"])) throw unsupported(args);
      const index = reviews.findIndex((item) => item.id === args.where.id);
      if (index >= 0) reviews.splice(index, 1);
      return { count: index >= 0 ? 1 : 0 };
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
      if (DOWN_ONCE.test(where.slug)) {
        if (failedOnce.has(where.slug)) return product(where.slug, "Sample Apple Back Again");
        failedOnce.add(where.slug);
        throw new Error("Sample database failure");
      }
      const slug = where.slug ?? where.id;
      const key = /^review-([a-z0-9-]+)$/.exec(slug)?.[1];
      if (key) addReviewOrder(key);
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
