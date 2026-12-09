// Statistics engine for Year, Reviewed.
//
// Every number shown in a review comes from here, computed from the
// stored entries. The language model never invents statistics; it only
// writes prose around the figures this module produces.

import { CATEGORIES, CATEGORY_LABELS, monthName } from "./vocab.mjs";

function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function longestStreak(activeMonths) {
  // activeMonths: sorted array of distinct month numbers, each with
  // at least one entry. A streak is a run of consecutive months.
  let best = { length: 0, startMonth: null, endMonth: null };
  let runStart = null;
  let prev = null;
  for (const month of activeMonths) {
    if (prev === null || month !== prev + 1) {
      runStart = month;
    }
    const length = month - runStart + 1;
    if (length > best.length) {
      best = { length, startMonth: runStart, endMonth: month };
    }
    prev = month;
  }
  return best;
}

export function computeStats(entries) {
  const sorted = [...entries].sort((a, b) => {
    if (a.month !== b.month) return a.month - b.month;
    return (a.id ?? 0) - (b.id ?? 0);
  });

  const byMonthMap = new Map();
  const byCategoryMap = new Map();
  let totalWords = 0;
  let longestEntry = null;

  for (const entry of sorted) {
    byMonthMap.set(entry.month, (byMonthMap.get(entry.month) || 0) + 1);
    byCategoryMap.set(
      entry.category,
      (byCategoryMap.get(entry.category) || 0) + 1,
    );
    const words = wordCount(entry.text);
    totalWords += words;
    if (!longestEntry || words > longestEntry.words) {
      longestEntry = {
        month: entry.month,
        monthName: monthName(entry.month),
        category: entry.category,
        categoryLabel: CATEGORY_LABELS[entry.category] || entry.category,
        text: entry.text,
        words,
      };
    }
  }

  const byMonth = [];
  for (let month = 1; month <= 12; month += 1) {
    byMonth.push({
      month,
      name: monthName(month),
      count: byMonthMap.get(month) || 0,
    });
  }

  const activeMonths = byMonth.filter((m) => m.count > 0).map((m) => m.month);

  let busiestMonth = null;
  for (const m of byMonth) {
    if (m.count > 0 && (!busiestMonth || m.count > busiestMonth.count)) {
      busiestMonth = { month: m.month, name: m.name, count: m.count };
    }
  }

  const total = sorted.length;
  const byCategory = CATEGORIES.map((c) => {
    const count = byCategoryMap.get(c.id) || 0;
    return {
      category: c.id,
      label: c.label,
      count,
      share: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  }).sort((a, b) => b.count - a.count);

  const topCategory = total > 0 ? byCategory[0] : null;
  const streak = longestStreak(activeMonths);

  const first = sorted[0] || null;
  const last = sorted[sorted.length - 1] || null;
  const describe = (entry) =>
    entry
      ? {
          month: entry.month,
          monthName: monthName(entry.month),
          category: entry.category,
          categoryLabel: CATEGORY_LABELS[entry.category] || entry.category,
          text: entry.text,
        }
      : null;

  return {
    totalEntries: total,
    totalWords,
    activeMonths,
    activeMonthCount: activeMonths.length,
    byMonth,
    byCategory,
    topCategory,
    busiestMonth,
    longestStreak: {
      length: streak.length,
      startMonth: streak.startMonth,
      startName: streak.startMonth ? monthName(streak.startMonth) : null,
      endMonth: streak.endMonth,
      endName: streak.endMonth ? monthName(streak.endMonth) : null,
    },
    firstEntry: describe(first),
    lastEntry: describe(last),
    longestEntry,
  };
}
