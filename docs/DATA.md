# Database and API Reference

## Database binding

The application expects a D1 binding named `DB`. It is declared in `.openai/hosting.json`, configured for local emulation in `vite.config.ts`, and accessed from `cloudflare:workers` in the API.

## Tables

### `profiles`

Stores the single current profile.

| Column | Meaning |
| --- | --- |
| `id` | Primary key; the application uses row `1`. |
| `name` | Display name. |
| `headline` | Short developer-profile description. |
| `github` | GitHub username or URL. |
| `linkedin` | LinkedIn username or URL. |
| `leetcode` | LeetCode username or URL. |
| `current_streak` | Legacy stored field; the visible streak is calculated from completion data. |

### `topics`

Stores learning areas such as Java, Spring Boot, Angular, and Git/GitHub.

| Column | Meaning |
| --- | --- |
| `id` | Auto-incrementing topic identifier. |
| `name` | Topic name. |
| `description` | Short scope description. |
| `color` | UI accent color. |
| `progress` | Manually controlled dashboard percentage. |
| `position` | Display order. |
| `estimated_hours` | Planned study time. |

### `tasks`

Stores quick dashboard goals belonging to a topic.

| Column | Meaning |
| --- | --- |
| `topic_id` | Parent topic. |
| `title` | Goal text. |
| `completed` | Boolean stored as an integer. |
| `completed_on` | `YYYY-MM-DD` completion date, or null. |

### `links`

Stores topic-specific evidence and notes.

| Column | Meaning |
| --- | --- |
| `topic_id` | Parent topic. |
| `label` | Human-readable link title. |
| `url` | Destination URL. |
| `kind` | GitHub, LeetCode, Documentation, Article, or Personal. |

### `roadmap_levels`

Stores the stages within a deep-dive roadmap.

| Column | Meaning |
| --- | --- |
| `topic_id` | Parent topic. |
| `title` | Level/stage title. |
| `color` | Level accent color. |
| `mini_project` | Original seed mini-project text retained for compatibility. |
| `position` | Order within the topic. |

### `roadmap_items`

Stores checklist goals within a roadmap level.

| Column | Meaning |
| --- | --- |
| `level_id` | Parent level. |
| `title` | Goal text. |
| `completed` | Completion state. |
| `position` | Order within the level. |
| `completed_on` | Completion date used for activity. |

### `level_projects`

Stores editable mini-projects within a level.

| Column | Meaning |
| --- | --- |
| `level_id` | Parent level. |
| `title` | Project title. |
| `completed` | Completion state. |
| `completed_on` | Completion date used for activity. |
| `position` | Order within the level. |

### Marker and compatibility tables

- `deleted_topics` records deleted built-in topic names to prevent reseeding.
- `roadmap_seeded` records which built-in roadmaps were initialized.
- `level_projects_seeded` records which levels had their original mini-project migrated into editable projects.
- `activity_days` remains in the schema for compatibility, but current activity is derived directly from completed records.

## Relationships

```text
topics
├── tasks
├── links
└── roadmap_levels
    ├── roadmap_items
    └── level_projects
```

Relationships are currently enforced by application logic rather than declared database foreign keys. Delete actions must therefore remove child records explicitly.

## GET `/api/journey`

Returns the entire application state:

```json
{
  "profile": {},
  "activities": [{ "day": "2026-08-04", "completions": 2 }],
  "topics": [
    {
      "tasks": [],
      "links": [],
      "levels": [
        { "items": [], "projects": [] }
      ]
    }
  ]
}
```

The endpoint currently returns all data because the application has one profile and no authentication.

## POST `/api/journey`

The request body must contain an `action`. Supported actions are:

| Action | Result |
| --- | --- |
| `addTopic` | Creates a learning area. |
| `progress` | Updates the topic’s manual dashboard progress. |
| `addTask` | Adds a quick goal. |
| `toggleTask` | Completes/uncompletes a quick goal and records/clears its date. |
| `toggleRoadmapItem` | Completes/uncompletes a roadmap goal. |
| `topicHours` | Updates planned study hours. |
| `addRoadmapLevel` | Creates a level, optionally with its first goal. |
| `addRoadmapItem` | Adds a goal to a level. |
| `addLevelProject` | Adds an editable mini-project. |
| `toggleLevelProject` | Completes/uncompletes a mini-project. |
| `deleteLevelProject` | Deletes one mini-project. |
| `deleteRoadmapLevel` | Deletes a level and its child data. |
| `deleteTopic` | Deletes a topic and its child data and prevents built-in reseeding. |
| `addLink` | Adds topic evidence. |
| `profile` | Updates the single profile. |

User-provided text is length-limited and passed to parameterized SQL statements. Future work should also validate required fields, URLs, numeric identifiers, allowed link kinds, and request shapes before database access.

## Schema changes and migrations

1. Edit `db/schema.ts`.
2. Run `npm run db:generate`.
3. Inspect the generated SQL under `drizzle/`.
4. Update setup compatibility logic in `app/api/journey/route.ts` when existing databases need an added column or migration fallback.
5. Run `npm run build` and relevant tests.
6. Commit the schema and migration together.

Never edit an already deployed migration to represent a new database change. Add a new migration instead.

## Backup considerations

Pushing to GitHub does not back up D1 contents. Before relying on the tracker for long-term records, add a JSON export/import feature or a scheduled D1 backup process. Do not commit personal database files or exports containing private information to a public repository.
