# Development and Future Maintenance

## Environment

DevJourney requires Node.js `>=22.13.0` and npm. Install dependencies with `npm install`, then start the development server with `npm run dev`.

The server prints the exact local URL. Do not assume it will always use port 3000; Vite selects another available port when necessary.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts vinext/Vite with local Cloudflare bindings and hot reload. |
| `npm run build` | Creates the Cloudflare Worker-compatible production output. |
| `npm run start` | Starts the built application locally. |
| `npm run lint` | Runs ESLint. |
| `npm run db:generate` | Generates a Drizzle SQL migration. |
| `npm test` | Builds and runs Node tests. |

## Adding a new feature safely

1. Identify whether the change is UI-only, data-backed, or both.
2. For UI-only work, update the relevant page and `app/globals.css`.
3. For persistent data, update `db/schema.ts`, generate a migration, and add API behavior.
4. Keep database access on the server; never import `cloudflare:workers` into client components.
5. Add or update tests for the new behavior.
6. Run the production build.
7. Review `git diff` before committing.

## Adding another built-in roadmap

1. Ensure a matching topic exists or add it during seed setup.
2. Add the level definitions to `db/roadmap-data.ts` or move all built-in roadmaps into a dedicated seed module.
3. Ensure the seeding code checks `deleted_topics` and `roadmap_seeded`.
4. Give every level a title, color, mini-project, ordered position, and ordered goal list.
5. Verify an initialized database does not receive duplicates.
6. Verify a newly initialized database receives the complete roadmap.

## Adding a new mutation

The current pattern is:

```ts
await fetch("/api/journey", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ action: "exampleAction", value }),
});
```

Add a matching server-side action to the POST switch. Use a prepared statement, bind values, validate identifiers and input, and return an appropriate error for invalid requests.

For a major expansion, replace the switch with:

- request schemas and validation;
- action-specific service functions;
- database repository functions;
- consistent typed success/error responses.

## Completion-date behavior

Completion dates are part of product logic, not just audit metadata. Any new completable record should:

- write today’s `YYYY-MM-DD` date when checked;
- clear that value when unchecked;
- participate in the activity query if it should count toward the streak.

Do not record activity for page visits, edits, or form opens.

## Deletion behavior

Until foreign-key cascades are introduced, deletion code must explicitly remove all children. When adding a child table, update the delete-level or delete-topic logic as appropriate.

Destructive UI actions should have a confirmation when they remove a collection of records. Individual mini-project deletion is currently immediate and could be improved with undo or confirmation.

## Local database troubleshooting

If data appears missing, first confirm that the same project directory and development command are being used. Local D1 state belongs to the local Wrangler/Miniflare environment and is separate from hosted D1.

If a schema error appears:

1. inspect the newest migration;
2. compare `db/schema.ts` with the SQL created in API setup;
3. check the actual local table columns;
4. avoid deleting local state until important data has been exported.

## Tests

The current `tests/rendered-html.test.mjs` came from the starter template and still describes the disposable starter preview. It should be replaced with project-specific tests. Until then, `npm run build` is the reliable compilation check, while `npm test` may fail because its assertions no longer match DevJourney.

Recommended test coverage:

- initial seed is idempotent;
- add and delete a topic;
- add and delete a level;
- add, complete, and delete a mini-project;
- completion dates and fire markers;
- streak calculations across day boundaries;
- profile URL normalization;
- deleting built-in topics prevents reseeding;
- invalid API actions and values return useful errors;
- responsive dashboard and roadmap navigation.

## Security checklist before public release

- Require authentication for all write actions.
- Add an owner/user ID to profile and journey records.
- Filter every query by the authenticated owner.
- Validate request bodies server-side.
- Enforce allowed URL protocols and link kinds.
- Add CSRF/origin protections appropriate to the hosting environment.
- Rate-limit mutations if the site is publicly accessible.
- Keep secrets in hosted runtime configuration, never in Git.
- Create backups or export functionality.

## Suggested refactoring roadmap

### Short term

- Replace starter tests.
- Add edit/delete for goals and links.
- Improve API errors and loading states.
- Add data export.

### Medium term

- Separate seed data from route code.
- Add request validation and typed API contracts.
- Add foreign keys with cascading deletes.
- Add reorder controls and analytics.

### Long term

- Add user authentication and data ownership.
- Add hosted backup/restore.
- Connect GitHub and LeetCode APIs for optional verified activity.
- Add calendar navigation, weekly goals, reminders, and progress reports.

## Git workflow

Use SSH for this repository’s remote. A typical change flow is:

```bash
git status
git add README.md docs/
git commit -m "Document DevJourney architecture and stack"
git push
```

Always inspect the staged diff before committing, particularly when database exports or local runtime files exist.
