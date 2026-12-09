// Demo seeding: loads the built-in demo year into the shared demo
// book (id "demo") the first time it is asked for, then returns it.

import { getStore, seedDemo } from "../../lib/store.mjs";
import { DEMO_BOOK } from "../../lib/demo-data.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405 });
  }
  try {
    const store = await getStore();
    const entries = await seedDemo(store);
    return Response.json({ book: DEMO_BOOK, entries, store: store.name });
  } catch (error) {
    console.error("demo function failed:", error);
    return Response.json(
      { error: "The demo year could not be loaded. Please try again." },
      { status: 500 },
    );
  }
};

export const config = { path: "/api/demo" };
