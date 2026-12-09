// Review generation: reads the book's entries from the database,
// computes the statistics from them, then asks Netlify AI Gateway
// to write the narrative around those figures.

import { getStore } from "../../lib/store.mjs";
import { validateBook } from "../../lib/validate.mjs";
import { buildReview, ReviewError } from "../../lib/review.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405 });
  }
  try {
    const body = await req.json().catch(() => null);
    const bookError = validateBook(body?.book);
    if (bookError) {
      return Response.json({ error: bookError }, { status: 400 });
    }
    const store = await getStore();
    const entries = await store.listEntries(body.book);
    const review = await buildReview(entries);
    return Response.json(review);
  } catch (error) {
    if (error instanceof ReviewError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("review function failed:", error);
    return Response.json(
      { error: "Something went wrong on our side. Please try again." },
      { status: 500 },
    );
  }
};

export const config = { path: "/api/review" };
