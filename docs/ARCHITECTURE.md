# Architecture

## Overview

DevJourney is a full-stack React application using the Next.js App Router programming model and compiled by vinext for Cloudflare Workers. It intentionally keeps the architecture small: two user-facing routes share one JSON API, and the API reads and writes one D1 database.

## Runtime layers

### Presentation layer

`app/page.tsx` is the dashboard. It manages:

- profile display and editing;
- GitHub, LinkedIn, and LeetCode links;
- the activity calendar and streak;
- learning-area cards;
- quick goals and progress;
- proof-of-work links;
- forms for new topics, tasks, links, and profile details.

`app/topic/[id]/page.tsx` is the deep-dive route. The `[id]` path segment identifies the topic. This page manages:

- total roadmap completion;
- study-time estimates;
- expandable roadmap levels;
- goals and mini-projects;
- adding and deleting levels;
- adding goals and mini-projects;
- deleting an entire learning area.

Both pages are client components because they use React state, effects, browser events, forms, confirmation dialogs, and follow-up API requests.

### API layer

`app/api/journey/route.ts` exposes two methods:

- `GET` initializes the database when necessary, reads the complete journey, groups related rows, and returns one JSON document.
- `POST` receives an action-based command, performs one mutation, and returns `{ "ok": true }`.

The action-based API keeps the frontend simple, but a larger future version should split actions into separate routes or validated service functions.

### Persistence layer

Cloudflare D1 is a serverless SQLite-compatible database. The application receives it through the Cloudflare Worker environment as `env.DB`. Queries use D1 prepared statements and bound values.

`db/schema.ts` is the typed Drizzle representation of the database. `drizzle/` contains the SQL migration history. `db/index.ts` exposes a Drizzle client, although the main journey API currently executes prepared D1 SQL directly.

### Build and hosting layer

- `vinext` translates the Next.js-style application into Vite/Workers-compatible output.
- Vite runs local development and production compilation.
- `@cloudflare/vite-plugin` supplies local Worker and D1 behavior.
- `worker/index.ts` is the Worker entry point and delegates normal application requests to vinext.
- `.openai/hosting.json` declares `DB` as the logical D1 binding for Sites.

## Request flow

### Initial dashboard load

1. The browser renders the dashboard client component.
2. `useEffect` calls `GET /api/journey` with caching disabled.
3. The API creates missing tables/columns and runs idempotent seeding.
4. The API reads the profile, topics, tasks, links, levels, goals, projects, and completion dates.
5. Related records are grouped into nested topics and levels.
6. React stores the JSON response and renders the dashboard.

### Mutation flow

1. The user submits a form or toggles a checkbox.
2. The client sends `POST /api/journey` with an `action` and its parameters.
3. The API executes the matching prepared SQL statement.
4. The client reloads journey data.
5. React renders the database’s latest state.

This refetch-after-write approach is easy to reason about and ensures the UI reflects stored data. Optimistic updates could be added later if latency becomes noticeable.

## Seeding strategy

Initial content comes from two locations:

- Spring Boot levels are defined in `app/api/journey/route.ts`.
- Java, Angular, and Git/GitHub levels are defined in `db/roadmap-data.ts`.

The `roadmap_seeded` table prevents duplicate roadmap creation. The `level_projects_seeded` table prevents a level’s original mini-project from being repeatedly inserted. `deleted_topics` ensures a user-deleted built-in topic is not recreated by future setup calls.

Seeding is idempotent: running it repeatedly should not change an already initialized roadmap.

## Activity and streak rules

When a task, roadmap goal, or mini-project is checked, the API stores today’s date in `completed_on`. Unchecking it clears the date.

The API builds activity history from all currently completed records with a non-null completion date. Therefore:

- visiting or editing the website does not create activity;
- completing something creates activity for that date;
- unchecking the last remaining completion for a date removes the fire marker;
- multiple completions on one date count as one active streak day.

The browser calculates the current consecutive streak. If today is not active, it begins checking from yesterday, allowing a still-valid streak to display before today’s work is completed.

## Styling

All application styling is in `app/globals.css`. The site uses custom CSS variables, responsive grid/flex layouts, modal styles, roadmap cards, progress bars, and calendar states. Geist and Geist Mono are loaded through `next/font` in `app/layout.tsx`.

## Authentication boundary

`app/chatgpt-auth.ts` is optional hosting-platform infrastructure. It is not imported by the current dashboard, topic route, or API. The deployed application is therefore not user-isolated unless hosting access controls restrict who can open it.

For multi-user support, authentication alone is insufficient. Every user-owned table must also contain an owner identifier, and every read/write query must enforce that identifier.
