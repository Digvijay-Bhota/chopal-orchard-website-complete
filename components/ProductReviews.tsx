import Rating from "@/components/Rating";
import ReviewForm from "@/components/ReviewForm";
import { indiaDay } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { loadProductReviews } from "@/lib/reviews";

/** The approved reviews of one apple, and the form to write one. */
export default async function ProductReviews({ productId, slug }: { productId: string; slug: string }) {
  // The apple can still be bought if reviews cannot be read.
  const loaded = await loadProductReviews(prisma, productId).catch((error) => {
    console.error("[REVIEWS_ERROR]", error);
    return null;
  });

  return (
    <section aria-labelledby="reviews-heading" className="mt-10 max-w-2xl border-t border-mist-200 pt-8">
      <h2 id="reviews-heading" className="text-2xl">
        Reviews
      </h2>

      {!loaded ? (
        <p className="notice mt-3">Reviews could not be loaded. Reload the page to try again.</p>
      ) : loaded.count === 0 ? (
        <p className="mt-3 text-mist-700">No reviews yet.</p>
      ) : (
        <>
          <p className="mt-2 text-mist-700">
            <span className="font-bold text-mist-900">{loaded.average.toFixed(1)} out of 5</span> from {loaded.count}{" "}
            {loaded.count === 1 ? "review" : "reviews"}
            {loaded.count > loaded.reviews.length && `. The newest ${loaded.reviews.length} are shown.`}
          </p>
          <ul className="mt-4 space-y-3">
            {loaded.reviews.map((review, index) => (
              <li key={index} className="card break-words">
                <Rating value={review.rating} />
                {review.title && <h3 className="mt-2 text-lg">{review.title}</h3>}
                <p className="mt-2 whitespace-pre-line leading-relaxed text-mist-700">{review.body}</p>
                <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-mist-600">
                  {review.isVerified && <span className="badge bg-pine-100 text-pine-900">Verified buyer</span>}
                  <time dateTime={review.createdAt.toISOString()}>{indiaDay(review.createdAt)}</time>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      <ReviewForm slug={slug} />
    </section>
  );
}
