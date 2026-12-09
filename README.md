# Year, Reviewed

A personal year-in-review generator, built for Netlify Unwrapped, Track 2
(year-in-review apps). A visitor records short notes about their year,
sorted by month and theme, or loads the built-in demo year. On demand the
app counts everything up and writes a polished review: headline figures, a
written narrative, three highlight moments, one honest lesson, and a
shareable summary card.

## Using the app

No account is needed. Open the live site and everything happens on one
page.

1. **Start with the demo year, or your own.** Click "Load the demo year"
   to fill the page with a ready made year of eighteen entries, grouped by
   month from January to December. To build your own instead, use the
   entry form: pick a month, pick a theme (work, money, health, people,
   learning, wins, hard parts), write a line or two about what happened,
   and save. The entry appears under its month straight away.
2. **Add or remove entries freely.** Every entry has a Remove button.
   Your entries are stored under a private book id held in your browser,
   so they are still there when you come back in the same browser.
3. **Write the review.** Click "Write my review". The app first counts
   your entries in code (totals, busiest month, longest streak, biggest
   theme), then writes the review from those figures: a headline, the
   story of the year in two short parts, the headline figures and theme
   bars, three highlight moments drawn from your entries, and one honest
   lesson.
4. **Share it.** The green summary card at the bottom condenses the year
   into a few lines. Click "Copy the summary" and paste it anywhere.
5. **Start over whenever you like.** "Back to my year" returns to the
   entries. Clearing your browser storage clears your book; the demo year
   is always one click away.

## The two Netlify primitives are the product

Both primitives the track asks for are load-bearing, not decorative:

- **Netlify Database** stores every entry. There is no review without it:
  the statistics and the narrative are computed from the stored rows, and
  entries persist between visits under a private book id held in the
  visitor's browser. Schema ships as a migration in
  `netlify/database/migrations`, applied automatically on deploy.
- **Netlify AI Gateway** writes the narrative. The review function builds
  a prompt from the computed statistics and the stored entries, then calls
  a model through the gateway using the official OpenAI SDK with no stored
  keys, because Netlify injects the credentials at runtime.

The statistics are always computed in code from the real entries
(`lib/stats.mjs`). The model never invents numbers; it writes prose around
figures it is given, and the response carries a `source` field so a gateway
review and a local demonstration review are never confused.

## How it is put together

| Part | Where |
| --- | --- |
| Static front end | `public/` (no build step, no framework) |
| Entries API (list, add, remove) | `netlify/functions/entries.mjs` at `/api/entries` |
| Demo year seeding | `netlify/functions/demo.mjs` at `/api/demo` |
| Review generation | `netlify/functions/review.mjs` at `/api/review` |
| Statistics engine | `lib/stats.mjs` |
| Storage layer | `lib/store.mjs` |
| Narrative generation | `lib/ai.mjs` |
| Database schema | `netlify/database/migrations/` |

There are no accounts. Each browser generates a random book id, keeps it
in local storage, and all entries for that id live in one `entries` table
with a `book` column. The demo year lives in a shared read-only book.

## Running it locally

No Netlify account is needed for local work. With no database connection
available, the storage layer falls back to a JSON file in `.local-data`,
and with no gateway variables present, narrative generation falls back to
a clearly labelled local stub that composes a real review from the same
statistics and entries.

```bash
npm install
npm run dev    # http://localhost:8888
npm test       # end-to-end test suite, 34 checks
```

The test suite starts the real server and function handlers and exercises
the whole product over HTTP: page load, demo seeding, entry creation and
deletion, input validation, statistics cross-checked against an
independent recomputation, streak detection, and full review generation.

## Configuration

Nothing is required. Optional environment variables:

| Variable | Effect |
| --- | --- |
| `AI_MODEL` | Model id for the gateway call. Defaults to `gpt-4o-mini`. |
| `LOCAL_STORE` | Set to `1` to force the local JSON store. |
| `AI_STUB` | Set to `1` to force the local narrative stub. |

Never set `OPENAI_API_KEY` or `OPENAI_BASE_URL` on the Netlify site.
Netlify AI Gateway injects both, and setting your own switches the
injection off and routes calls to the provider directly.

## Deploying

See `DEPLOY.md` for the step-by-step runbook.

## Design notes

Editorial annual-review styling: Fraunces for display type, Inter for
interface text, warm paper background, one deep green accent. No emoji,
no clip-art icons, no decorative dashes. British English throughout.
Mobile-first layout with deliberate empty states and error messages that
say what happened and what to do next.
