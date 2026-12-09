// Year, Reviewed: front end logic.
// Vocabulary lists mirror lib/vocab.mjs on the server. The published
// site only serves this folder, so the lists live here too.

const CATEGORIES = [
  { id: "work", label: "Work" },
  { id: "money", label: "Money" },
  { id: "health", label: "Health" },
  { id: "people", label: "People" },
  { id: "learning", label: "Learning" },
  { id: "wins", label: "Wins" },
  { id: "hard", label: "Hard parts" },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));
const DEMO_BOOK = "demo";
const BOOK_KEY = "yr-book-id";

const els = {
  demoBtn: document.getElementById("demoBtn"),
  bookBanner: document.getElementById("bookBanner"),
  ownBookBtn: document.getElementById("ownBookBtn"),
  form: document.getElementById("entryForm"),
  monthSel: document.getElementById("monthSel"),
  catSel: document.getElementById("catSel"),
  textInput: document.getElementById("textInput"),
  charCount: document.getElementById("charCount"),
  formError: document.getElementById("formError"),
  statEntries: document.getElementById("statEntries"),
  statMonths: document.getElementById("statMonths"),
  statTop: document.getElementById("statTop"),
  emptyState: document.getElementById("emptyState"),
  entriesList: document.getElementById("entriesList"),
  reviewBtn: document.getElementById("reviewBtn"),
  reviewError: document.getElementById("reviewError"),
  reviewLoading: document.getElementById("reviewLoading"),
  reviewOut: document.getElementById("reviewOut"),
  stubNote: document.getElementById("stubNote"),
  revHeadline: document.getElementById("revHeadline"),
  revStory: document.getElementById("revStory"),
  gridEntries: document.getElementById("gridEntries"),
  gridMonths: document.getElementById("gridMonths"),
  gridBusiest: document.getElementById("gridBusiest"),
  gridStreak: document.getElementById("gridStreak"),
  gridTop: document.getElementById("gridTop"),
  gridWords: document.getElementById("gridWords"),
  catBars: document.getElementById("catBars"),
  highlights: document.getElementById("highlights"),
  revLesson: document.getElementById("revLesson"),
  cardOneLiner: document.getElementById("cardOneLiner"),
  cardStats: document.getElementById("cardStats"),
  copyBtn: document.getElementById("copyBtn"),
  copyMsg: document.getElementById("copyMsg"),
};

function ownBookId() {
  let id = localStorage.getItem(BOOK_KEY);
  if (!id) {
    id = `book-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    localStorage.setItem(BOOK_KEY, id);
  }
  return id;
}

let currentBook = ownBookId();
let currentEntries = [];
let lastReview = null;

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data;
}

function showError(el, message) {
  el.textContent = message;
  el.hidden = !message;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

function renderEntries() {
  els.entriesList.replaceChildren();
  els.emptyState.hidden = currentEntries.length > 0;

  const byMonth = new Map();
  for (const entry of currentEntries) {
    if (!byMonth.has(entry.month)) byMonth.set(entry.month, []);
    byMonth.get(entry.month).push(entry);
  }

  for (const month of [...byMonth.keys()].sort((a, b) => a - b)) {
    const group = el("div", "month-group");
    group.append(el("h3", "month-name", MONTHS[month - 1]));
    for (const entry of byMonth.get(month)) {
      const row = el("div", "entry");
      const body = el("div", "entry-body");
      body.append(el("p", "entry-text", entry.text));
      body.append(
        el("span", "entry-meta", CATEGORY_LABELS[entry.category] || entry.category),
      );
      row.append(body);
      if (currentBook !== DEMO_BOOK) {
        const remove = el("button", "entry-remove", "Remove");
        remove.type = "button";
        remove.dataset.entryId = String(entry.id);
        remove.setAttribute("aria-label", `Remove entry: ${entry.text.slice(0, 40)}`);
        row.append(remove);
      }
      group.append(row);
    }
    els.entriesList.append(group);
  }

  const monthsCovered = new Set(currentEntries.map((e) => e.month)).size;
  els.statEntries.textContent = String(currentEntries.length);
  els.statMonths.textContent = String(monthsCovered);
  const counts = new Map();
  for (const entry of currentEntries) {
    counts.set(entry.category, (counts.get(entry.category) || 0) + 1);
  }
  let top = null;
  for (const [category, count] of counts) {
    if (!top || count > top.count) top = { category, count };
  }
  els.statTop.textContent = top ? CATEGORY_LABELS[top.category] : "None yet";
}

async function refreshEntries() {
  const data = await api(`/api/entries?book=${encodeURIComponent(currentBook)}`);
  currentEntries = data.entries;
  renderEntries();
}

function setBook(book) {
  currentBook = book;
  els.bookBanner.hidden = book !== DEMO_BOOK;
  els.reviewOut.hidden = true;
  lastReview = null;
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

function renderReview(review) {
  const { stats, narrative } = review;
  els.stubNote.hidden = review.source !== "local-stub";
  els.revHeadline.textContent = narrative.headline;

  els.revStory.replaceChildren();
  for (const paragraph of narrative.story.split(/\n\s*\n/)) {
    els.revStory.append(el("p", null, paragraph.trim()));
  }

  els.gridEntries.textContent = String(stats.totalEntries);
  els.gridMonths.textContent = String(stats.activeMonthCount);
  els.gridBusiest.textContent = stats.busiestMonth
    ? `${stats.busiestMonth.name} (${stats.busiestMonth.count})`
    : "None";
  els.gridStreak.textContent =
    stats.longestStreak.length > 0
      ? `${stats.longestStreak.length} months`
      : "None";
  els.gridTop.textContent = stats.topCategory
    ? `${stats.topCategory.label} (${stats.topCategory.share}%)`
    : "None";
  els.gridWords.textContent = String(stats.totalWords);

  els.catBars.replaceChildren();
  const maxCount = Math.max(1, ...stats.byCategory.map((c) => c.count));
  for (const row of stats.byCategory.filter((c) => c.count > 0)) {
    const line = el("div", "cat-row");
    line.append(el("span", "cat-name", row.label));
    const track = el("div", "cat-track");
    const fill = el("div", "cat-fill");
    fill.style.width = `${Math.round((row.count / maxCount) * 100)}%`;
    track.append(fill);
    line.append(track);
    line.append(el("span", "cat-count", `${row.count} · ${row.share}%`));
    els.catBars.append(line);
  }

  els.highlights.replaceChildren();
  for (const highlight of narrative.highlights) {
    const card = el("article", "highlight");
    card.append(el("h4", "highlight-title", highlight.title));
    card.append(el("p", "highlight-text", highlight.text));
    els.highlights.append(card);
  }

  els.revLesson.textContent = narrative.lesson;
  els.cardOneLiner.textContent = narrative.oneLiner;
  els.cardStats.textContent =
    `${stats.totalEntries} entries · ${stats.activeMonthCount} months · ` +
    `busiest month ${stats.busiestMonth ? stats.busiestMonth.name : "none"} · ` +
    `biggest theme ${stats.topCategory ? stats.topCategory.label : "none"}`;

  els.reviewOut.hidden = false;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

function initForm() {
  MONTHS.forEach((name, index) => {
    const option = el("option", null, name);
    option.value = String(index + 1);
    els.monthSel.append(option);
  });
  els.monthSel.value = String(new Date().getMonth() + 1);

  for (const category of CATEGORIES) {
    const option = el("option", null, category.label);
    option.value = category.id;
    els.catSel.append(option);
  }

  els.textInput.addEventListener("input", () => {
    els.charCount.textContent = `${els.textInput.value.length} of 600`;
  });

  els.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError(els.formError, "");
    if (currentBook === DEMO_BOOK) {
      showError(
        els.formError,
        "You are viewing the demo year, which is read only. Go back to your own year to add entries.",
      );
      return;
    }
    try {
      await api("/api/entries", {
        method: "POST",
        body: JSON.stringify({
          book: currentBook,
          month: Number(els.monthSel.value),
          category: els.catSel.value,
          text: els.textInput.value,
        }),
      });
      els.textInput.value = "";
      els.charCount.textContent = "0 of 600";
      await refreshEntries();
    } catch (error) {
      showError(els.formError, error.message);
    }
  });

  els.entriesList.addEventListener("click", async (event) => {
    const button = event.target.closest(".entry-remove");
    if (!button) return;
    try {
      await api(
        `/api/entries?book=${encodeURIComponent(currentBook)}&id=${button.dataset.entryId}`,
        { method: "DELETE" },
      );
      await refreshEntries();
    } catch (error) {
      showError(els.formError, error.message);
    }
  });
}

els.demoBtn.addEventListener("click", async () => {
  els.demoBtn.disabled = true;
  try {
    await api("/api/demo", { method: "POST", body: "{}" });
    setBook(DEMO_BOOK);
    await refreshEntries();
    document
      .getElementById("entriesHeading")
      .scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showError(els.formError, error.message);
  } finally {
    els.demoBtn.disabled = false;
  }
});

els.ownBookBtn.addEventListener("click", async () => {
  setBook(ownBookId());
  await refreshEntries();
});

els.reviewBtn.addEventListener("click", async () => {
  showError(els.reviewError, "");
  els.reviewBtn.disabled = true;
  els.reviewLoading.hidden = false;
  try {
    const review = await api("/api/review", {
      method: "POST",
      body: JSON.stringify({ book: currentBook }),
    });
    lastReview = review;
    renderReview(review);
    els.reviewOut.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showError(els.reviewError, error.message);
  } finally {
    els.reviewBtn.disabled = false;
    els.reviewLoading.hidden = true;
  }
});

els.copyBtn.addEventListener("click", async () => {
  if (!lastReview) return;
  const { stats, narrative } = lastReview;
  const text = [
    "My year, reviewed",
    narrative.oneLiner,
    `${stats.totalEntries} entries across ${stats.activeMonthCount} months. Busiest month: ${stats.busiestMonth ? stats.busiestMonth.name : "none"}. Biggest theme: ${stats.topCategory ? stats.topCategory.label : "none"}.`,
    "Made with Year, Reviewed.",
  ].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    els.copyMsg.textContent = "Copied. Paste it anywhere.";
  } catch {
    els.copyMsg.textContent = "Copy did not work in this browser. Long press the card text instead.";
  }
});

// ---------------------------------------------------------------------------

initForm();
refreshEntries().catch((error) => showError(els.formError, error.message));
