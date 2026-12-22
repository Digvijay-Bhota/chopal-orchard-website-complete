/** Customer-facing wording for each order status. */
export const STATUS_LABELS: Record<string, string> = {
  PENDING: "Waiting for payment confirmation",
  CONFIRMED: "Confirmed",
  PROCESSING: "Being prepared",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

export const statusLabel = (status: string) => STATUS_LABELS[status] ?? "Updated";
