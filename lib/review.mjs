// Review assembly: statistics first, narrative second.

import { computeStats } from "./stats.mjs";
import { generateNarrative } from "./ai.mjs";

export class ReviewError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function buildReview(entries) {
  if (!entries || entries.length === 0) {
    throw new ReviewError(
      "There is nothing to review yet. Add some entries first, or load the demo year.",
      400,
    );
  }
  const stats = computeStats(entries);
  let narrative;
  try {
    narrative = await generateNarrative(entries, stats);
  } catch (error) {
    console.error("Narrative generation failed:", error);
    throw new ReviewError(
      "The review could not be written just now. Your entries are safe. Please try again in a moment.",
      502,
    );
  }
  return {
    stats,
    narrative,
    source: narrative.source,
    generatedAt: new Date().toISOString(),
  };
}
