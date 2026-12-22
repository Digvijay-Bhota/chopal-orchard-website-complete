"use client";

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import SentNotice from "@/components/SentNotice";
import { BODY_MAX, BODY_MIN, ReviewErrors, reviewErrors, TITLE_MAX } from "@/lib/reviewFields";

type Errors = ReviewErrors & { orderNumber?: string; phone?: string };

// In the order they appear, so the first bad one gets focus.
const FIELD_IDS = {
  rating: "review-rating-1",
  title: "review-title",
  body: "review-body",
  orderNumber: "review-order",
  phone: "review-phone",
} as const;

export default function ReviewForm({ slug }: { slug: string }) {
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");

    const found: Errors = {
      ...reviewErrors(rating, title, body),
      ...(!orderNumber.trim() && { orderNumber: "Enter your order number." }),
      ...(phone.replace(/\D/g, "").length < 10 && { phone: "Enter the 10 digit phone number." }),
    };
    setErrors(found);
    const first = (Object.keys(FIELD_IDS) as (keyof Errors)[]).find((name) => found[name]);
    if (first) return document.getElementById(FIELD_IDS[first])?.focus();

    setBusy(true);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productSlug: slug, orderNumber, phone, rating, title, body }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok) setSent(true);
      else setMessage(data?.error || "Could not send your review. Please try again.");
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <SentNotice title="Thank you for your review" className="mt-6">
        <p className="mt-1">It will appear here after we check it.</p>
      </SentNotice>
    );
  }

  return (
    <details className="card mt-6">
      <summary className="-my-3 cursor-pointer py-3 font-semibold">Write a review</summary>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <p className="text-sm text-mist-700">
          For buyers of this apple. Your order number and phone number are only used to check the order. They are not
          shown.
        </p>

        <div
          role="radiogroup"
          aria-labelledby="review-rating-label"
          aria-describedby={`review-rating-hint${errors.rating ? " review-rating-error" : ""}`}
          aria-invalid={errors.rating ? true : undefined}
        >
          <p id="review-rating-label" className="label">
            Rating
          </p>
          <div className="grid max-w-xs grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((value) => (
              <label
                key={value}
                className="flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-xl border border-mist-300 py-1 text-sm font-semibold has-[:checked]:border-ruby-700 has-[:checked]:bg-ruby-50"
              >
                <input
                  id={`review-rating-${value}`}
                  type="radio"
                  name="rating"
                  value={value}
                  className="accent-ruby-700"
                  checked={rating === value}
                  onChange={() => setRating(value)}
                />
                <span>
                  {value}
                  <span className="sr-only"> out of 5</span>
                </span>
              </label>
            ))}
          </div>
          <p id="review-rating-hint" className="mt-1 text-xs text-mist-600">
            1 is poor, 5 is excellent
          </p>
          {errors.rating && (
            <p id="review-rating-error" className="field-error">
              {errors.rating}
            </p>
          )}
        </div>

        <Field
          id="review-title"
          label="Title (optional)"
          hint={`Up to ${TITLE_MAX} characters`}
          maxLength={TITLE_MAX}
          value={title}
          error={errors.title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div>
          <label htmlFor="review-body" className="label">
            Your review
          </label>
          <textarea
            id="review-body"
            rows={4}
            className="input"
            maxLength={BODY_MAX}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={`review-body-hint${errors.body ? " review-body-error" : ""}`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <p id="review-body-hint" className="mt-1 text-xs text-mist-600">
            {BODY_MIN} to {BODY_MAX} characters
          </p>
          {errors.body && (
            <p id="review-body-error" className="field-error">
              {errors.body}
            </p>
          )}
        </div>

        <Field
          id="review-order"
          label="Order number"
          hint="Starts with CHP-ORD"
          autoCapitalize="characters"
          autoComplete="off"
          value={orderNumber}
          error={errors.orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
        />
        <Field
          id="review-phone"
          label="Phone number"
          type="tel"
          autoComplete="tel"
          hint="The one used for the order"
          value={phone}
          error={errors.phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        {message && (
          <p role="alert" className="notice-error">
            {message}
          </p>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "Sending…" : "Send review"}
        </button>
      </form>
    </details>
  );
}
