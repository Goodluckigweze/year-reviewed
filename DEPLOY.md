# DEPLOY.md: Year, Reviewed go-live runbook

Everything in this list happens in a browser (Netlify and GitHub) or a
terminal with the Netlify CLI. Work top to bottom; each step depends on
the ones before it. The deadline for the live submission is
**2026-12-14, 23:59 Pacific Time** (Netlify Unwrapped, Track 2).

## Before you start

- A Netlify account. A new account is fine; the challenge rules allow a
  free plan. Note that Netlify now runs accounts on monthly credits, and
  both Netlify Database and AI Gateway draw on them. Demo-scale usage of
  this app is tiny, but confirm the account shows a starting credit
  balance before relying on it.
- A GitHub account, to host the code repo (the recommended deploy route).
- The project folder: `~/workspace/netlify-unwrapped`.

## Step 1. Push the project to GitHub

Create a new repository (suggested name: `year-reviewed`) and push the
project folder to it. `package.json`, `package-lock.json`, `netlify.toml`
and `netlify/database/migrations/` must all be included. `node_modules/`
and `.local-data/` are already covered by `.gitignore` and must not be
committed.

Why Git: Netlify's build installs the dependencies from `package.json`.
That install is what bundles the functions, and the presence of
`@netlify/database` in the dependencies is what makes Netlify provision
the database. Drag-and-drop deploys skip this and are not recommended.

## Step 2. Create the site from the repo

1. In Netlify, choose **Add new site**, then **Import an existing project**.
2. Connect GitHub and pick the `year-reviewed` repository.
3. Build settings should be read from `netlify.toml` automatically:
   publish directory `public`, functions directory `netlify/functions`,
   no build command. If the form asks, leave the build command empty.
4. Choose **Deploy site**.

## Step 3. Let the first production deploy finish

This deploy does three jobs at once:

- installs dependencies and bundles the three functions,
- provisions Netlify Database and applies the migration in
  `netlify/database/migrations` (the `entries` table),
- activates Netlify AI Gateway for the site. The gateway does not work
  before the first production deploy, so do not test reviews before
  this step completes.

Wait for the deploy to show **Published**.

## Step 4. Confirm Netlify Database

1. Open the site in the Netlify dashboard and find the database section
   (labelled **Data** or **Database**, under the site's extensions or
   storage area).
2. Confirm a database exists for the site and that the `entries` table
   is present.
3. If the table is missing, do not stop: the app runs
   `CREATE TABLE IF NOT EXISTS` on first use as a safety net. Carry on
   to Step 6 and let the verification prove the table works.

## Step 5. Confirm AI Gateway

1. In the site dashboard, open the **AI Gateway** section (under site
   configuration or extensions).
2. Confirm the gateway is enabled for the site and that the account has
   AI credits available.
3. Do **not** add `OPENAI_API_KEY`, `OPENAI_BASE_URL` or any provider
   key as environment variables. Netlify injects them at runtime;
   setting your own disables the injection.
4. No other environment variables are required. Optional: set `AI_MODEL`
   only if reviews fail and the gateway's model list in the dashboard
   shows `gpt-4o-mini` is unavailable; pick a listed chat model instead.

## Step 6. Verify the live site (acceptance checklist)

Open the production URL and check each item:

- [ ] The page loads with full styling (serif headlines, green accents).
- [ ] Click **Load the demo year**. Eighteen entries appear, grouped by
      month from January to December.
- [ ] Click **Write my review**. Within a few seconds the review renders:
      headline, two story paragraphs, six headline figures, theme bars,
      three highlight cards, the lesson, and the green summary card.
- [ ] The yellow "Demonstration mode" note is **absent**. Its absence
      proves the narrative came from AI Gateway. If it appears, the
      gateway variables were not injected; revisit Step 5 and redeploy.
- [ ] Click **Back to my year**, add a test entry, then reload the page.
      The entry is still there. That proves Database writes persist.
- [ ] Remove the test entry with its **Remove** button.
- [ ] Click **Copy the summary** on the review and paste it somewhere to
      confirm the share text works.
- [ ] Open the site on a phone-sized screen and confirm the layout
      stacks cleanly.

## Step 7. Submit to the challenge

On the Netlify Unwrapped challenge page, submit the live production URL
as a **Track 2** entry before **2026-12-14, 23:59 Pacific Time**.
Keep the site live and unchanged in substance after submitting; judges
will visit it.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Review fails with "could not be written" | Gateway not active yet, no AI credits, or model unavailable | Confirm Step 5, check credit balance, redeploy once, or set `AI_MODEL` to another listed model |
| Review shows the "Demonstration mode" note | Gateway variables missing, so the app used the local stub | Check Step 5; make sure no manual `OPENAI_` variables are set; redeploy |
| Entries fail with a generic error | Database not provisioned | Confirm `@netlify/database` is in `package.json` dependencies and trigger a fresh deploy |
| Entries vanish between visits | Visitor used a different browser | Expected: the book id lives in that browser's local storage |
| Review request times out | Slow model response | Retry once; if it repeats, set `AI_MODEL` to a faster listed model |

## What only a live deploy can prove

Local testing (34 automated checks, all passing) proves the interface,
storage behaviour, statistics and narrative pipeline against the local
fallbacks. These four things can only be proven live, and Step 6 covers
each of them: real Database provisioning and persistence, real AI Gateway
injection and model output, function bundling with dependencies, and
public access at the production URL.
