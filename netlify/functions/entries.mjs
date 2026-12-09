// Entries API: list, add and remove entries for a book.
// A "book" is one visitor's year, identified by an id the browser
// generates and keeps in local storage. There are no accounts.

import { getStore } from "../../lib/store.mjs";
import { validateBook, validateEntryInput } from "../../lib/validate.mjs";

function json(body, status = 200) {
  return Response.json(body, { status });
}

export default async (req) => {
  const url = new URL(req.url);
  try {
    const store = await getStore();

    if (req.method === "GET") {
      const book = url.searchParams.get("book");
      const bookError = validateBook(book);
      if (bookError) return json({ error: bookError }, 400);
      const entries = await store.listEntries(book);
      return json({ entries, store: store.name });
    }

    if (req.method === "POST") {
      const input = await req.json().catch(() => null);
      const { value, error } = validateEntryInput(input);
      if (error) return json({ error }, 400);
      const entry = await store.addEntry(value);
      return json({ entry }, 201);
    }

    if (req.method === "DELETE") {
      const book = url.searchParams.get("book");
      const id = url.searchParams.get("id");
      const bookError = validateBook(book);
      if (bookError) return json({ error: bookError }, 400);
      if (!id || !/^\d+$/.test(id)) {
        return json({ error: "A numeric entry id is required." }, 400);
      }
      const deleted = await store.deleteEntry(book, Number(id));
      if (!deleted) return json({ error: "That entry was not found." }, 404);
      return json({ deleted: true });
    }

    return json({ error: "Method not allowed." }, 405);
  } catch (error) {
    console.error("entries function failed:", error);
    return json(
      { error: "Something went wrong on our side. Please try again." },
      500,
    );
  }
};

export const config = { path: "/api/entries" };
