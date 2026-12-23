"use client";

import { FormEvent, useRef, useState } from "react";
import Field from "@/components/Field";
import { rupees } from "@/lib/format";
import { leftToRefund, type Order } from "./OrderSummary";
import { sendJson } from "./sendJson";

const UNSENT = ["PENDING", "CONFIRMED", "PROCESSING", "PACKED"];

type Target = "" | "order" | "second";

/** Cancels a paid order that has not left, and records refunds made by hand. Neither moves money. */
export default function RefundActions({
  order,
  onChange,
}: {
  order: Order;
  onChange: (order: Partial<Order> & { id: string }) => void;
}) {
  const left = leftToRefund(order);
  const secondDue = !!order.secondPaymentDue;
  const canCancel = order.paymentStatus === "COMPLETED" && UNSENT.includes(order.status);

  const [restock, setRestock] = useState(false);
  const [picked, setPicked] = useState<Target>("");
  // Null until typed in, so it follows what is left.
  const [typed, setTyped] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ form: "cancel" | "refund"; message: string } | null>(null);
  const [done, setDone] = useState("");
  // Stops a second submit before the button has been disabled.
  const sending = useRef(false);

  const target: Target = !secondDue ? "order" : left > 0 ? picked : "second";
  // A second payment is normally the same amount as the order.
  const amount = typed ?? String(target === "second" ? Number(order.total) : left);

  async function send(form: "cancel" | "refund", body: object, success: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(null);
    setDone("");
    try {
      const { ok, data } = await sendJson(`/api/admin/orders/${order.id}/${form}`, "POST", body);
      if (!ok) return setFailed({ form, message: data.error || "That did not work." });
      onChange(data);
      setDone(success);
      setPicked("");
      setTyped(null);
      setReference("");
    } catch {
      setFailed({ form, message: "Could not confirm it was saved. Reload the page and check before trying again." });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function cancel() {
    const stock = restock ? " and put the apples back in stock" : "";
    if (!window.confirm(`Cancel this order${stock}? The site does not email the buyer about it.`)) return;
    send("cancel", { restock }, "Order cancelled. The site does not email the buyer, so tell them yourself.");
  }

  function record(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    const question = `Record a refund of ${rupees(value)}? Only if it has been made. This cannot be undone here.`;
    if (!window.confirm(question)) return;
    send(
      "refund",
      { reference: reference.trim(), amount: value, extraPayment: target === "second" },
      "Refund recorded."
    );
  }

  const error = (form: "cancel" | "refund") =>
    failed?.form === form && (
      <p role="alert" className="notice-error">
        {failed.message}
      </p>
    );

  const canRefund = left > 0 || secondDue;
  if (!canCancel && !canRefund && !done) return null;

  return (
    <>
      {done && (
        <p role="status" className="notice-success mt-4">
          {done}
        </p>
      )}

      {canCancel && (
        <section className="card mt-4 space-y-3" aria-labelledby="cancel-order">
          <h2 id="cancel-order" className="text-lg">
            Cancel order
          </h2>
          <p className="text-sm">This does not refund the buyer, and the site does not email them about it.</p>
          <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-ruby-700"
              checked={restock}
              onChange={(event) => setRestock(event.target.checked)}
              aria-describedby="restock-hint"
            />
            Put the apples back in stock
          </label>
          <p id="restock-hint" className="text-xs text-mist-600">
            Only if the box never left.
          </p>
          {error("cancel")}
          <button type="button" className="btn-danger w-full" disabled={busy} onClick={cancel}>
            Cancel order
          </button>
        </section>
      )}

      {canRefund && (
        <form className="card mt-4 space-y-4" onSubmit={record} aria-labelledby="record-refund">
          <h2 id="record-refund" className="text-lg">
            Record a refund
          </h2>
          <p className="notice-warn">This only keeps a record. Make the refund in Razorpay first.</p>
          {secondDue && (
            <fieldset>
              <legend className="label">Which payment was refunded?</legend>
              {(
                [
                  ["order", "The order's payment"],
                  ["second", "The second payment"],
                ] as const
              )
                .filter(([value]) => value === "second" || left > 0)
                .map(([value, label]) => (
                  <label key={value} className="flex min-h-12 items-center gap-3 text-sm font-semibold">
                    <input
                      type="radio"
                      name="refund-target"
                      className="h-5 w-5 shrink-0 accent-ruby-700"
                      checked={target === value}
                      onChange={() => {
                        setPicked(value);
                        setTyped(null);
                      }}
                      required
                    />
                    {label}
                  </label>
                ))}
            </fieldset>
          )}
          <Field
            id="refund-amount"
            label="Amount refunded (₹)"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            max={target === "second" ? undefined : left}
            value={amount}
            onChange={(event) => setTyped(event.target.value)}
            required
          />
          <Field
            id="refund-reference"
            label="Reference"
            hint="The refund ID from Razorpay, or the bank or UPI reference."
            autoComplete="off"
            minLength={4}
            maxLength={100}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            required
          />
          {error("refund")}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "Saving…" : "Record refund"}
          </button>
        </form>
      )}
    </>
  );
}
