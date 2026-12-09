// Narrative generation for Year, Reviewed.
//
// Live path: Netlify AI Gateway. Netlify injects OPENAI_API_KEY and
// OPENAI_BASE_URL into the function runtime, so the official OpenAI
// SDK is constructed with a short timeout and no retries, and Netlify
// authenticates the call upstream. No provider key is ever stored in
// this project.
// The gateway activates after the site's first production deploy.
//
// Local path: a deterministic stub composer, selected when AI_STUB=1
// or when no gateway variables are present. It writes a genuine
// review from the same computed statistics and entries, so the whole
// product can be exercised locally. The review payload always carries
// a "source" field, and the page labels stub reviews as demonstration
// mode, so the two are never confused.
//
// In both paths the statistics come from lib/stats.mjs. The model is
// instructed to use only the figures and entries it is given.

import { CATEGORY_LABELS, monthName } from "./vocab.mjs";

const MODEL = process.env.AI_MODEL || "gpt-4o-mini";

function gatewayAvailable() {
  return Boolean(process.env.OPENAI_BASE_URL) && process.env.AI_STUB !== "1";
}

function statsBrief(stats) {
  return {
    totalEntries: stats.totalEntries,
    totalWords: stats.totalWords,
    activeMonthCount: stats.activeMonthCount,
    busiestMonth: stats.busiestMonth
      ? `${stats.busiestMonth.name} with ${stats.busiestMonth.count} entries`
      : null,
    longestStreak: `${stats.longestStreak.length} months in a row (${stats.longestStreak.startName} to ${stats.longestStreak.endName})`,
    topCategory: stats.topCategory
      ? `${stats.topCategory.label} with ${stats.topCategory.count} entries (${stats.topCategory.share} percent)`
      : null,
    categoryBreakdown: stats.byCategory
      .filter((c) => c.count > 0)
      .map((c) => `${c.label}: ${c.count}`)
      .join(", "),
  };
}

function entriesBrief(entries) {
  return entries
    .map(
      (e) =>
        `[${monthName(e.month)} / ${CATEGORY_LABELS[e.category] || e.category}] ${e.text}`,
    )
    .join("\n");
}

async function generateWithGateway(entries, stats) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ timeout: 7000, maxRetries: 0 });

  const system = [
    "You write personal year-in-review pieces for an app called Year, Reviewed.",
    "Write in British English, in a warm and honest second person voice.",
    "Use only the statistics and entries provided. Never invent numbers, names, places or events.",
    "Return a single JSON object with these keys:",
    "headline: a short headline for the year, at most 10 words.",
    "story: a narrative review of about 130 to 180 words, in two paragraphs separated by a blank line.",
    "highlights: exactly three items, each an object with title (a few words naming the moment) and text (one or two sentences drawn from a real entry).",
    "lesson: one honest lesson the year teaches, one or two sentences.",
    "oneLiner: a single sentence summary of the year, at most 25 words, suitable for a share card.",
    "Do not use em dashes. Use plain punctuation.",
  ].join("\n");

  const user = [
    "Statistics computed from the entries:",
    JSON.stringify(statsBrief(stats), null, 2),
    "",
    "The entries, in the order they happened:",
    entriesBrief(entries),
  ].join("\n");

  const completion = await client.chat.completions.create({
    model: MODEL,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });

  const raw = completion.choices?.[0]?.message?.content;
  if (!raw) throw new Error("The model returned an empty response.");
  const parsed = JSON.parse(raw);
  return normaliseNarrative(parsed, "ai-gateway");
}

function normaliseNarrative(parsed, source) {
  const highlights = Array.isArray(parsed.highlights)
    ? parsed.highlights
        .filter((h) => h && typeof h.text === "string")
        .slice(0, 3)
        .map((h) => ({
          title: typeof h.title === "string" ? h.title : "A moment that mattered",
          text: h.text,
        }))
    : [];
  const narrative = {
    headline: typeof parsed.headline === "string" ? parsed.headline : "",
    story: typeof parsed.story === "string" ? parsed.story : "",
    highlights,
    lesson: typeof parsed.lesson === "string" ? parsed.lesson : "",
    oneLiner: typeof parsed.oneLiner === "string" ? parsed.oneLiner : "",
    source,
  };
  if (!narrative.headline || !narrative.story || narrative.highlights.length < 1) {
    throw new Error("The narrative was incomplete.");
  }
  return narrative;
}

// ---------------------------------------------------------------------------
// Local stub composer
// ---------------------------------------------------------------------------

function pickHighlights(entries) {
  const byLength = [...entries].sort(
    (a, b) => b.text.split(/\s+/).length - a.text.split(/\s+/).length,
  );
  const picked = [];
  const usedCategories = new Set();
  for (const entry of byLength) {
    if (picked.length >= 3) break;
    if (usedCategories.has(entry.category) && byLength.length > 3) continue;
    picked.push(entry);
    usedCategories.add(entry.category);
  }
  for (const entry of byLength) {
    if (picked.length >= 3) break;
    if (!picked.includes(entry)) picked.push(entry);
  }
  return picked
    .sort((a, b) => a.month - b.month)
    .map((entry) => ({
      title: `${monthName(entry.month)}: ${CATEGORY_LABELS[entry.category] || entry.category}`,
      text: entry.text,
    }));
}

function generateWithStub(entries, stats) {
  const top = stats.topCategory;
  const busiest = stats.busiestMonth;
  const hardCount = stats.byCategory.find((c) => c.category === "hard")?.count || 0;

  const headline = top
    ? `The year ${top.label.toLowerCase()} took centre stage`
    : "A year worth looking back on";

  const para1 =
    `You recorded ${stats.totalEntries} entries across ${stats.activeMonthCount} months of the year, ` +
    `and ${busiest ? `${busiest.name} was your busiest month with ${busiest.count} of them. ` : ""}` +
    (stats.longestStreak.length > 1
      ? `Your longest run of monthly entries lasted ${stats.longestStreak.length} months, from ${stats.longestStreak.startName} to ${stats.longestStreak.endName}, which says something about showing up even when there was little to report.`
      : `The entries are spread unevenly, which is honest in its own way: some months give you more to write about than others.`);

  const para2 =
    (top
      ? `${top.label} led the year with ${top.count} entries, about ${top.share} percent of everything you wrote down. `
      : "") +
    (hardCount > 0
      ? `You also recorded ${hardCount} hard ${hardCount === 1 ? "part" : "parts"} of the year, and you kept writing through them, which is part of why the good entries carry weight. `
      : "") +
    (stats.lastEntry
      ? `The year closed in ${stats.lastEntry.monthName} with this: ${stats.lastEntry.text}`
      : "");

  const lesson =
    hardCount > 0
      ? "The hard months did not cancel the good ones. Most of what you are proud of this year happened in the same season as something difficult, and both belong in the record."
      : "Consistency beat intensity this year. The months you wrote a little, often, are the ones that added up to a story.";

  const oneLiner = top
    ? `${stats.totalEntries} entries across ${stats.activeMonthCount} months, and ${top.label.toLowerCase()} led the way.`
    : `${stats.totalEntries} entries across ${stats.activeMonthCount} months. A year that was worth writing down.`;

  return {
    headline,
    story: `${para1}\n\n${para2}`,
    highlights: pickHighlights(entries),
    lesson,
    oneLiner,
    source: "local-stub",
  };
}

export async function generateNarrative(entries, stats) {
  if (gatewayAvailable()) {
    try {
      return await generateWithGateway(entries, stats);
    } catch (error) {
      console.error(
        "AI Gateway narrative generation failed; using the local stub instead:",
        error,
      );
      return generateWithStub(entries, stats);
    }
  }
  return generateWithStub(entries, stats);
}
