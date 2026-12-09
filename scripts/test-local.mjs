// End-to-end local test for Year, Reviewed.
//
// Starts the real local server (real function handlers, local JSON
// store, stub narrative) on a test port with a throwaway store file,
// then exercises the whole product over HTTP:
//   page load, demo seeding, entry create and delete, validation,
//   statistics correctness against an independent recomputation,
//   streak logic, and full review generation.
//
// Usage: npm test

import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_ENTRIES } from "../lib/demo-data.mjs";
import { computeStats } from "../lib/stats.mjs";

const projectRoot = path.dirname(
  fileURLToPath(new URL("../package.json", import.meta.url)),
);
const PORT = 8977;
const BASE = `http://localhost:${PORT}`;

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` :: ${detail}` : ""}`);
  }
}

async function call(method, route, body) {
  const response = await fetch(`${BASE}${route}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Non-JSON response (the HTML page).
  }
  return { status: response.status, data, text };
}

async function waitForServer(child) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Server did not start in time.");
}

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "yr-test-"));
const storePath = path.join(tmpDir, "store.json");

const child = spawn("node", ["scripts/local-server.mjs"], {
  cwd: projectRoot,
  env: {
    ...process.env,
    PORT: String(PORT),
    LOCAL_STORE: "1",
    AI_STUB: "1",
    LOCAL_STORE_PATH: storePath,
  },
  stdio: ["ignore", "pipe", "pipe"],
});
child.stderr.on("data", (chunk) => process.stderr.write(`[server] ${chunk}`));

try {
  await waitForServer(child);

  // 1. Page loads and is the real page.
  const page = await call("GET", "/");
  check("page loads with status 200", page.status === 200);
  check("page carries the app name", page.text.includes("Year, Reviewed"));

  // 1b. Demo banner wiring. The harness speaks HTTP only and cannot
  //     click through the page, so these checks pin the two halves of
  //     the banner contract that a browser would rely on: the banner
  //     starts hidden in the markup, the script toggles it from the
  //     current book, and the stylesheet keeps the hidden attribute
  //     authoritative over the banner's flex display rule (the flex
  //     rule on its own kept the banner on screen after returning to
  //     the visitor's own book, which is the bug these checks guard).
  check(
    "demo banner starts hidden in the page",
    page.text.includes('id="bookBanner" class="book-banner" hidden'),
  );
  const appJs = await call("GET", "/app.js");
  check(
    "app script loads and drives the banner from the current book",
    appJs.status === 200 && appJs.text.includes("bookBanner.hidden"),
  );
  const css = await call("GET", "/styles.css");
  check(
    "stylesheet keeps the hidden attribute authoritative",
    css.status === 200 &&
      /\[hidden\]\s*\{[^}]*display:\s*none\s*!important/.test(css.text),
  );

  // 2. A fresh book is empty.
  const fresh = await call("GET", "/api/entries?book=e2e-fresh");
  check("fresh book has no entries", fresh.status === 200 && fresh.data.entries.length === 0);

  // 3. Demo seeding.
  const seeded = await call("POST", "/api/demo", {});
  check(
    "demo seed returns every demo entry",
    seeded.status === 200 && seeded.data.entries.length === DEMO_ENTRIES.length,
    `got ${seeded.data?.entries?.length}`,
  );
  const demoList = await call("GET", "/api/entries?book=demo");
  check(
    "demo entries are stored and listed",
    demoList.data.entries.length === DEMO_ENTRIES.length,
  );
  check(
    "stored entries carry month, category and text",
    demoList.data.entries.every(
      (e) => e.month >= 1 && e.month <= 12 && e.category && e.text.length > 10,
    ),
  );

  // 4. Demo seeding is idempotent.
  const seededAgain = await call("POST", "/api/demo", {});
  check(
    "demo seed is idempotent",
    seededAgain.data.entries.length === DEMO_ENTRIES.length,
  );

  // 5. Review generation on the demo year, with stats cross-checked
  //    against an independent recomputation from the stored entries.
  const review = await call("POST", "/api/review", { book: "demo" });
  check("review generates", review.status === 200, JSON.stringify(review.data));
  const expected = computeStats(demoList.data.entries);
  const stats = review.data?.stats || {};
  check("review source is the local stub", review.data?.source === "local-stub");
  check(
    "stats total matches recomputation",
    stats.totalEntries === expected.totalEntries,
  );
  check(
    "stats busiest month matches recomputation",
    stats.busiestMonth?.month === expected.busiestMonth.month,
    `api ${stats.busiestMonth?.month} vs expected ${expected.busiestMonth.month}`,
  );
  check(
    "stats top category matches recomputation",
    stats.topCategory?.category === expected.topCategory.category,
  );
  check(
    "stats streak matches recomputation",
    stats.longestStreak?.length === expected.longestStreak.length,
    `api ${stats.longestStreak?.length} vs expected ${expected.longestStreak.length}`,
  );
  check(
    "stats active months match recomputation",
    stats.activeMonthCount === expected.activeMonthCount,
  );
  const narrative = review.data?.narrative || {};
  check("narrative has a headline", typeof narrative.headline === "string" && narrative.headline.length > 3);
  check("narrative has a story", typeof narrative.story === "string" && narrative.story.length > 100);
  check("narrative has three highlights", Array.isArray(narrative.highlights) && narrative.highlights.length === 3);
  check("narrative has a lesson", typeof narrative.lesson === "string" && narrative.lesson.length > 10);
  check("narrative has a one liner", typeof narrative.oneLiner === "string" && narrative.oneLiner.length > 10);
  check(
    "highlights quote real stored entries",
    narrative.highlights.every((h) =>
      demoList.data.entries.some((e) => e.text === h.text),
    ),
  );

  // 6. Entry creation on a personal book.
  const created = await call("POST", "/api/entries", {
    book: "e2e-mine",
    month: 6,
    category: "wins",
    text: "Finished the community fun run and raised money for the school library.",
  });
  check("entry creation returns 201", created.status === 201, JSON.stringify(created.data));
  check(
    "created entry echoes its fields",
    created.data?.entry?.month === 6 && created.data?.entry?.category === "wins",
  );
  const mine = await call("GET", "/api/entries?book=e2e-mine");
  check("personal book now holds one entry", mine.data.entries.length === 1);
  const singleReview = await call("POST", "/api/review", { book: "e2e-mine" });
  check(
    "review for a book with exactly one entry succeeds",
    singleReview.status === 200 && singleReview.data?.stats?.totalEntries === 1,
    JSON.stringify(singleReview.data),
  );
  check(
    "one entry review carries one highlight",
    singleReview.data?.narrative?.highlights?.length === 1,
    JSON.stringify(singleReview.data?.narrative?.highlights),
  );
  check(
    "one entry review is complete",
    typeof singleReview.data?.narrative?.headline === "string" &&
      singleReview.data.narrative.headline.length > 3 &&
      typeof singleReview.data?.narrative?.story === "string" &&
      singleReview.data.narrative.story.length > 10 &&
      typeof singleReview.data?.narrative?.lesson === "string" &&
      singleReview.data.narrative.lesson.length > 10 &&
      typeof singleReview.data?.narrative?.oneLiner === "string" &&
      singleReview.data.narrative.oneLiner.length > 10,
  );

  // 7. Streak logic through the API: months 3, 4, 5 and 9 give a
  //    longest streak of 3 and 4 active months.
  for (const month of [3, 4, 5, 9]) {
    await call("POST", "/api/entries", {
      book: "e2e-streak",
      month,
      category: "learning",
      text: `A note from month ${month} about steady practice and small gains.`,
    });
  }
  const streakReview = await call("POST", "/api/review", { book: "e2e-streak" });
  check(
    "streak of three consecutive months is detected",
    streakReview.data?.stats?.longestStreak?.length === 3,
    JSON.stringify(streakReview.data?.stats?.longestStreak),
  );
  check(
    "four active months are counted",
    streakReview.data?.stats?.activeMonthCount === 4,
  );

  // 8. Validation.
  const badMonth = await call("POST", "/api/entries", {
    book: "e2e-mine", month: 13, category: "wins", text: "A perfectly fine entry.",
  });
  check("month 13 is rejected with 400", badMonth.status === 400);
  const badCategory = await call("POST", "/api/entries", {
    book: "e2e-mine", month: 5, category: "bogus", text: "A perfectly fine entry.",
  });
  check("unknown category is rejected with 400", badCategory.status === 400);
  const shortText = await call("POST", "/api/entries", {
    book: "e2e-mine", month: 5, category: "wins", text: "hi",
  });
  check("very short text is rejected with 400", shortText.status === 400);
  const noBook = await call("GET", "/api/entries");
  check("missing book id is rejected with 400", noBook.status === 400);

  // 9. Deletion.
  const entryId = created.data.entry.id;
  const removed = await call(
    "DELETE",
    `/api/entries?book=e2e-mine&id=${entryId}`,
  );
  check("deletion succeeds", removed.status === 200 && removed.data.deleted === true);
  const afterDelete = await call("GET", "/api/entries?book=e2e-mine");
  check("book is empty after deletion", afterDelete.data.entries.length === 0);
  const removeMissing = await call(
    "DELETE",
    "/api/entries?book=e2e-mine&id=999999",
  );
  check("deleting a missing entry returns 404", removeMissing.status === 404);

  // 10. Review on an empty book is a clean 400, not a crash.
  const emptyReview = await call("POST", "/api/review", { book: "e2e-fresh" });
  check("review on an empty book returns 400", emptyReview.status === 400);
  check(
    "empty review error explains itself",
    typeof emptyReview.data?.error === "string" && emptyReview.data.error.length > 10,
  );

  // 11. A gateway failure falls back to the local stub. The gateway
  //     is marked available here, but its endpoint is unreachable.
  process.env.OPENAI_BASE_URL = "http://127.0.0.1:8999/v1";
  process.env.OPENAI_API_KEY = "test-key";
  delete process.env.AI_STUB;
  const { buildReview } = await import("../lib/review.mjs");
  const gatewayFallback = await buildReview([DEMO_ENTRIES[0]]);
  check(
    "forced gateway failure returns a local stub review",
    gatewayFallback.source === "local-stub" &&
      gatewayFallback.narrative.source === "local-stub",
    JSON.stringify(gatewayFallback),
  );
  check(
    "forced gateway failure returns a complete review",
    gatewayFallback.stats.totalEntries === 1 &&
      gatewayFallback.narrative.headline.length > 3 &&
      gatewayFallback.narrative.story.length > 10 &&
      gatewayFallback.narrative.highlights.length >= 1 &&
      gatewayFallback.narrative.lesson.length > 10 &&
      gatewayFallback.narrative.oneLiner.length > 10,
    JSON.stringify(gatewayFallback),
  );
} finally {
  child.kill("SIGTERM");
  await fs.rm(tmpDir, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
