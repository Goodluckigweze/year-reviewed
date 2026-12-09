// Input validation shared by the API functions.

import { CATEGORY_IDS } from "./vocab.mjs";

const BOOK_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function validateBook(book) {
  if (typeof book !== "string" || !BOOK_PATTERN.test(book)) {
    return "A valid book id is required.";
  }
  return null;
}

export function validateEntryInput(input) {
  if (!input || typeof input !== "object") {
    return { error: "Request body must be a JSON object." };
  }
  const bookError = validateBook(input.book);
  if (bookError) return { error: bookError };

  const month = Number(input.month);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return { error: "Month must be a whole number between 1 and 12." };
  }
  if (!CATEGORY_IDS.includes(input.category)) {
    return { error: "Category is not recognised." };
  }
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (text.length < 3) {
    return { error: "Please write a little more than that." };
  }
  if (text.length > 600) {
    return { error: "Entries are limited to 600 characters." };
  }
  return { value: { book: input.book, month, category: input.category, text } };
}
