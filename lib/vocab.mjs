// Shared vocabulary for Year, Reviewed.
// The front end keeps its own copy of these lists in public/app.js,
// because the published site only serves the public folder.

export const CATEGORIES = [
  { id: "work", label: "Work" },
  { id: "money", label: "Money" },
  { id: "health", label: "Health" },
  { id: "people", label: "People" },
  { id: "learning", label: "Learning" },
  { id: "wins", label: "Wins" },
  { id: "hard", label: "Hard parts" },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c.label]),
);

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function monthName(month) {
  return MONTHS[month - 1] || "";
}
