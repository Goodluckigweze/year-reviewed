// Storage layer for Year, Reviewed.
//
// Two backends behind one small interface:
//
// 1. Netlify Database (the live path). Uses the official
//    @netlify/database client, whose presence in package.json is what
//    makes Netlify provision the database. The schema also ships as a
//    migration in netlify/database/migrations, which Netlify applies
//    on deploy; the CREATE TABLE IF NOT EXISTS below is a safety net.
//
// 2. Local JSON file (the local path). Used when LOCAL_STORE=1, or
//    automatically when no database connection exists, so the whole
//    app can be run and tested on a laptop with no Netlify account.
//    Data lives in .local-data/store.json and never leaves the machine.
//
// Selection: LOCAL_STORE=1 forces the local backend. Otherwise the
// database backend is tried first and the local backend is the
// fallback if no connection is available.

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_BOOK, DEMO_ENTRIES } from "./demo-data.mjs";

const projectRoot = path.dirname(
  fileURLToPath(new URL("../package.json", import.meta.url)),
);
const localFile =
  process.env.LOCAL_STORE_PATH ||
  path.join(projectRoot, ".local-data", "store.json");

function normaliseRow(row) {
  return {
    id: Number(row.id),
    book: row.book,
    month: Number(row.month),
    category: row.category,
    text: row.text,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

// ---------------------------------------------------------------------------
// Netlify Database backend
// ---------------------------------------------------------------------------

let dbClientPromise = null;

async function getDb() {
  if (!dbClientPromise) {
    dbClientPromise = (async () => {
      const { getDatabase } = await import("@netlify/database");
      const db = getDatabase();
      await db.sql`
        CREATE TABLE IF NOT EXISTS entries (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          book TEXT NOT NULL,
          month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
          category TEXT NOT NULL CHECK (category IN ('work', 'money', 'health', 'people', 'learning', 'wins', 'hard')),
          text TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await db.sql`
        CREATE INDEX IF NOT EXISTS entries_book_idx ON entries (book, month, id)
      `;
      return db;
    })();
  }
  return dbClientPromise;
}

const databaseStore = {
  name: "netlify-database",
  async listEntries(book) {
    const db = await getDb();
    const rows = await db.sql`
      SELECT id, book, month, category, text, created_at
      FROM entries WHERE book = ${book} ORDER BY month, id
    `;
    return rows.map(normaliseRow);
  },
  async addEntry({ book, month, category, text }) {
    const db = await getDb();
    const rows = await db.sql`
      INSERT INTO entries (book, month, category, text)
      VALUES (${book}, ${month}, ${category}, ${text})
      RETURNING id, book, month, category, text, created_at
    `;
    return normaliseRow(rows[0]);
  },
  async deleteEntry(book, id) {
    const db = await getDb();
    const rows = await db.sql`
      DELETE FROM entries WHERE book = ${book} AND id = ${id} RETURNING id
    `;
    return rows.length > 0;
  },
  async clearBook(book) {
    const db = await getDb();
    await db.sql`DELETE FROM entries WHERE book = ${book}`;
  },
};

// ---------------------------------------------------------------------------
// Local JSON file backend
// ---------------------------------------------------------------------------

async function readLocalData() {
  try {
    const raw = await fs.readFile(localFile, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.entries)) return parsed;
  } catch {
    // Missing or unreadable file: start empty.
  }
  return { entries: [], nextId: 1 };
}

async function writeLocalData(data) {
  await fs.mkdir(path.dirname(localFile), { recursive: true });
  await fs.writeFile(localFile, JSON.stringify(data, null, 2), "utf8");
}

const localStore = {
  name: "local-json",
  async listEntries(book) {
    const data = await readLocalData();
    return data.entries
      .filter((e) => e.book === book)
      .sort((a, b) => a.month - b.month || a.id - b.id);
  },
  async addEntry({ book, month, category, text }) {
    const data = await readLocalData();
    const entry = {
      id: data.nextId,
      book,
      month,
      category,
      text,
      created_at: new Date().toISOString(),
    };
    data.nextId += 1;
    data.entries.push(entry);
    await writeLocalData(data);
    return entry;
  },
  async deleteEntry(book, id) {
    const data = await readLocalData();
    const before = data.entries.length;
    data.entries = data.entries.filter(
      (e) => !(e.book === book && e.id === Number(id)),
    );
    if (data.entries.length === before) return false;
    await writeLocalData(data);
    return true;
  },
  async clearBook(book) {
    const data = await readLocalData();
    data.entries = data.entries.filter((e) => e.book !== book);
    await writeLocalData(data);
  },
};

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

let selectedPromise = null;

export async function getStore() {
  if (!selectedPromise) {
    selectedPromise = (async () => {
      if (process.env.LOCAL_STORE === "1") return localStore;
      try {
        // Probe the database backend with the cheapest possible call.
        await databaseStore.listEntries("__probe__");
        return databaseStore;
      } catch (error) {
        console.warn(
          `Netlify Database unavailable (${error.name || "error"}); using local store.`,
        );
        dbClientPromise = null;
        return localStore;
      }
    })();
  }
  return selectedPromise;
}

export async function seedDemo(store) {
  const existing = await store.listEntries(DEMO_BOOK);
  if (existing.length === 0) {
    for (const entry of DEMO_ENTRIES) {
      await store.addEntry({ book: DEMO_BOOK, ...entry });
    }
  }
  return store.listEntries(DEMO_BOOK);
}
