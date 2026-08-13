# DevJourney

DevJourney is a personal developer-learning tracker for planning skills, breaking large technologies into levels, recording progress, and keeping proof of work in one place. It currently includes detailed roadmaps for Java, Spring Boot, Angular, and Git/GitHub, while allowing new learning areas, levels, goals, mini-projects, and links to be added from the interface.

The application stores its data in a local Cloudflare D1 database during development. When hosted through Sites, the same `DB` binding connects the application to its hosted D1 database.

## Main features

- Dashboard for all learning areas and their progress.
- Homepage progress bars calculated automatically from completed roadmap goals and levels.
- Deep-dive roadmaps divided into customizable levels.
- Add, complete, and delete mini-projects.
- Add goals and entire roadmap levels from the website.
- Edit existing dashboard and deep-dive goals without resetting their progress or links.
- Delete learning areas and roadmap levels.
- Planned study-time estimate for each learning area.
- Calendar with a fire marker only on dates containing a currently completed goal or mini-project.
- Consecutive-day learning streak calculated from completion dates.
- Topic-specific proof-of-work links for GitHub, LeetCode, documentation, articles, and personal notes.
- Profile links for GitHub, LinkedIn, and LeetCode.
- Persistent data that survives page refreshes and development-server restarts.
- A complete 450 DSA problem tracker, grouped into 15 categories with direct source links.
- Persistent day and night themes with automatic system-preference detection.

## Technology stack

| Technology | Purpose in this project |
| --- | --- |
| TypeScript | Provides typed application, API, database-schema, and configuration code. |
| React 19 | Builds the interactive dashboard, forms, modals, checklists, calendar, and deep-dive views. |
| Next.js 16 App Router | Defines pages, layouts, metadata, dynamic topic routes, and the `/api/journey` route. |
| vinext | Compiles the Next.js-style application for the Vite and Cloudflare Workers runtime. |
| Vite 8 | Runs the local development server and creates the production bundle. |
| Cloudflare Workers | Hosts the server-rendered application and handles requests at runtime. |
| Cloudflare D1 | Stores profile data, topics, goals, roadmap levels, projects, links, and completion dates in SQLite-compatible tables. |
| Drizzle ORM | Defines the database schema in TypeScript and provides migration tooling. The current API uses D1 prepared SQL statements directly. |
| Wrangler / Miniflare | Emulates Cloudflare bindings and D1 locally during development. |
| CSS | Implements the complete responsive visual system in `app/globals.css`; no UI-component library is required. |
| ESLint | Checks TypeScript and React source for common code-quality problems. |
| Node.js test runner | Provides the project test command without adding another testing framework. |
| OpenAI Sites configuration | Declares the logical D1 binding used when packaging and hosting the application. |

The project declares Tailwind CSS tooling, but the current interface is written with regular CSS rather than Tailwind utility classes. R2 storage is disabled because the site does not currently upload files.

## How the application works

```text
Browser
  -> React dashboard or /topic/[id] roadmap
  -> GET/POST /api/journey
  -> Cloudflare D1 binding named DB
  -> SQLite-compatible tables
  -> JSON response
  -> React refreshes the displayed state
```

The dashboard requests all journey data with `GET /api/journey`. User actions send `POST /api/journey` with an `action` value such as `addTopic`, `toggleRoadmapItem`, or `profile`. After a mutation succeeds, the relevant page requests the latest data again.

The API also initializes missing tables and seeds the built-in roadmaps. Marker tables ensure that initial roadmap levels and mini-projects are seeded only once. Deleted built-in topics are recorded so they are not recreated on a later request.

## Project structure

```text
developer-journey/
├── app/
│   ├── api/journey/route.ts   # Database setup, seeding, reads, and mutations
│   ├── topic/[id]/page.tsx    # Deep-dive roadmap screen
│   ├── page.tsx               # Main dashboard and activity calendar
│   ├── layout.tsx             # Global metadata, fonts, and page shell
│   ├── globals.css            # Responsive design and component styles
│   └── chatgpt-auth.ts        # Optional, currently unused sign-in helpers
├── db/
│   ├── schema.ts              # Drizzle table definitions
│   ├── roadmap-data.ts        # Java, Angular, and Git/GitHub seed roadmaps
│   └── index.ts               # Drizzle D1 helper
├── drizzle/                   # Versioned SQL migrations and metadata
├── worker/index.ts            # Cloudflare Worker entry point
├── build/sites-vite-plugin.ts # Sites build integration
├── tests/                     # Node-based rendering tests
├── .openai/hosting.json       # Logical Sites storage bindings
├── drizzle.config.ts          # Migration generator configuration
├── vite.config.ts             # vinext, Vite, Workers, and local D1 setup
└── package.json               # Dependencies and development commands
```

More detail is available in:

- [Architecture and request flow](docs/ARCHITECTURE.md)
- [Database and API reference](docs/DATA.md)
- [Development and future maintenance](docs/DEVELOPMENT.md)

## Local setup

### Requirements

- Node.js `22.13.0` or newer
- npm

### Start the application

```bash
npm install
npm run dev
```

Open the local URL printed by the development server. The port can change when another application is already using the default port.

### Validate a production build

```bash
npm run build
```

### Other commands

```bash
npm run lint
npm run db:generate
npm test
```

- `lint` checks the source code.
- `db:generate` creates a new SQL migration after a schema change.
- `test` builds the app and runs the Node test suite. The tests directory originated from the starter and should be updated whenever the rendered application behavior changes.

## Data persistence

During local development, Wrangler/Miniflare keeps D1 state in the project’s local runtime data. Do not treat generated local runtime folders as source code or commit them to Git.

The database is persistent, but it is not the same database in every environment:

- Local development uses the local emulated D1 database.
- A hosted Sites deployment uses the hosted D1 database attached to the `DB` binding.
- Git stores the application code and migrations, not the contents of your personal database.

## Authentication and privacy

The current application is a single-profile tracker and does not require authentication. `app/chatgpt-auth.ts` contains optional platform helpers, but none of the current pages call them.

Before making the site publicly writable, add authentication and associate records with a user identity. Without that change, all visitors to one hosted instance would share the same profile and journey data.

## Important implementation rules

1. Keep the D1 binding name as `DB` unless all configuration and runtime references are changed together.
2. Add a migration whenever `db/schema.ts` changes.
3. Update both the schema and the setup compatibility logic in `app/api/journey/route.ts` when introducing a new column.
4. Use parameterized D1 statements (`?` plus `.bind(...)`) for user-provided values.
5. Preserve `completed_on` behavior: a fire day exists only while at least one item completed on that date remains checked.
6. Deleting a level must remove its goals, mini-projects, and seed marker.
7. Deleting a built-in topic must record its name in `deleted_topics` so seeding does not restore it.
8. Run `npm run build` after meaningful changes.

## Future improvements

- Add real per-user authentication and ownership columns.
- Split the large journey route into validation, service, repository, and seeding modules.
- Replace loose API request bodies with a validated discriminated union.
- Add foreign keys and cascading deletes to the schema.
- Add edit and delete actions for individual goals and evidence links.
- Support ordering levels, goals, projects, and topics with drag-and-drop controls.
- Add database export/import and backups.
- Add monthly calendar navigation and learning analytics.
- Add automated API and browser tests for all mutations.
- Add accessible status announcements and improved keyboard handling for modals.
- Deploy a protected hosted version once authentication and data ownership are ready.

## License

This is currently a private personal project. Add a license before inviting external reuse or contributions.

## Third-party roadmap attribution

The “450 DSA” roadmap is imported from the public [450 DSA Cracker](https://450dsa.com/) dataset and links each problem to its original practice page. Problems linked to LeetCode show a dedicated **LeetCode** button; GeeksforGeeks problems show **GFG**; other sources show **Solve**. The source project is maintained at [AsishRaju/450-DSA](https://github.com/AsishRaju/450-DSA), and its README credits the underlying DSA Cracker Sheet to Love Babbar. DevJourney stores completion state locally; it does not copy third-party solutions or explanations.
