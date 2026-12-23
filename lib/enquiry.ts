/** Plain wording for wholesale enquiries, shared by the public form and the admin. */

export const BUSINESS_TYPES: Record<string, string> = {
  RETAIL_CHAIN: "Retail chain or supermarket",
  HOTEL_RESTAURANT: "Hotel, restaurant or café",
  EXPORTER: "Fruit exporter",
  PROCESSOR: "Food or juice processor",
  DISTRIBUTOR: "Distributor or wholesaler",
  ONLINE_STORE: "Online store",
  OTHER: "Other",
};

/** The varieties the public form offers. */
export const VARIETIES: Record<string, string> = {
  ROYAL_DELICIOUS: "Royal Delicious",
  RED_DELICIOUS: "Red Delicious",
  GOLDEN_DELICIOUS: "Golden Delicious",
  DARK_BARON: "Dark Baron",
};

export const ALL_VARIETIES: Record<string, string> = {
  ...VARIETIES,
  FUJI: "Fuji",
  GRANNY_SMITH: "Granny Smith",
  CHINESE_GOLDEN: "Chinese Golden",
  GALA: "Gala",
  RED_CHIEF: "Red Chief",
  SUPER_CHIEF: "Super Chief",
  SCARLET_SPUR: "Scarlet Spur",
  OREGON_SPUR: "Oregon Spur",
  JEROMINE: "Jeromine",
};

/** The readable name of a stored variety. */
export const varietyName = (variety: string) => ALL_VARIETIES[variety] ?? variety;

export const PACKAGING: Record<string, string> = {
  CARTON_10KG: "Carton, 10 kg",
  CARTON_5KG: "Carton, 5 kg",
  CARTON_15KG: "Carton, 15 kg",
  WOODEN_CRATE_20KG: "Wooden crate, 20 kg",
  CUSTOM: "Something else",
};

export const FREQUENCIES: Record<string, string> = {
  MONTHLY: "Monthly",
  WEEKLY: "Weekly",
  BIWEEKLY: "Every two weeks",
  QUARTERLY: "Every three months",
  ON_DEMAND: "When needed",
};

export const ENQUIRY_STATUSES: Record<string, string> = {
  NEW: "New",
  UNDER_REVIEW: "Under review",
  QUOTE_SENT: "Quote sent",
  NEGOTIATING: "Negotiating",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CONVERTED: "Became a customer",
};
