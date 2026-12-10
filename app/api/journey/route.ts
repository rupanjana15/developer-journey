import { env } from "cloudflare:workers";
import { NextRequest, NextResponse } from "next/server";
import { additionalRoadmaps } from "@/db/roadmap-data";

async function setup() {
  const db = env.DB;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS profiles (id INTEGER PRIMARY KEY, name TEXT NOT NULL, headline TEXT NOT NULL, github TEXT NOT NULL, leetcode TEXT NOT NULL, current_streak INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT NOT NULL, color TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, topic_id INTEGER NOT NULL, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS links (id INTEGER PRIMARY KEY AUTOINCREMENT, topic_id INTEGER NOT NULL, label TEXT NOT NULL, url TEXT NOT NULL, kind TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS roadmap_levels (id INTEGER PRIMARY KEY AUTOINCREMENT, topic_id INTEGER NOT NULL, title TEXT NOT NULL, color TEXT NOT NULL, mini_project TEXT NOT NULL, position INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS roadmap_items (id INTEGER PRIMARY KEY AUTOINCREMENT, level_id INTEGER NOT NULL, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS activity_days (day TEXT PRIMARY KEY, completions INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS deleted_topics (name TEXT PRIMARY KEY)"),
    db.prepare("CREATE TABLE IF NOT EXISTS roadmap_seeded (topic_name TEXT PRIMARY KEY)"),
    db.prepare("CREATE TABLE IF NOT EXISTS level_projects (id INTEGER PRIMARY KEY AUTOINCREMENT, level_id INTEGER NOT NULL, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, completed_on TEXT, position INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS level_projects_seeded (level_id INTEGER PRIMARY KEY)"),
  ]);
  const topicColumns = await db.prepare("PRAGMA table_info(topics)").all<{ name: string }>();
  if (!topicColumns.results.some((column) => column.name === "estimated_hours")) {
    await db.prepare("ALTER TABLE topics ADD COLUMN estimated_hours INTEGER NOT NULL DEFAULT 0").run();
  }
  const profileColumns = await db.prepare("PRAGMA table_info(profiles)").all<{ name: string }>();
  if (!profileColumns.results.some((column) => column.name === "linkedin")) await db.prepare("ALTER TABLE profiles ADD COLUMN linkedin TEXT NOT NULL DEFAULT ''").run();
  const taskColumns = await db.prepare("PRAGMA table_info(tasks)").all<{ name: string }>();
  if (!taskColumns.results.some((column) => column.name === "completed_on")) await db.prepare("ALTER TABLE tasks ADD COLUMN completed_on TEXT").run();
  const itemColumns = await db.prepare("PRAGMA table_info(roadmap_items)").all<{ name: string }>();
  if (!itemColumns.results.some((column) => column.name === "completed_on")) await db.prepare("ALTER TABLE roadmap_items ADD COLUMN completed_on TEXT").run();
  if (!itemColumns.results.some((column) => column.name === "source_url")) await db.prepare("ALTER TABLE roadmap_items ADD COLUMN source_url TEXT NOT NULL DEFAULT ''").run();
  const profile = await db.prepare("SELECT id FROM profiles WHERE id = 1").first();
  if (!profile) await db.prepare("INSERT INTO profiles (id, name, headline, github, leetcode, current_streak) VALUES (1, ?, ?, '', '', 1)").bind("Developer", "Building one concept at a time").run();
  const count = await db.prepare("SELECT COUNT(*) AS count FROM topics").first<{ count: number }>();
  if (!count?.count) {
    await db.batch([
      db.prepare("INSERT INTO topics (name, description, color, progress, position) VALUES (?, ?, ?, ?, ?)").bind("Java", "Core language, collections, streams and concurrency", "#e76f3f", 28, 1),
      db.prepare("INSERT INTO topics (name, description, color, progress, position) VALUES (?, ?, ?, ?, ?)").bind("Spring Boot", "APIs, persistence, security and production services", "#79a84b", 12, 2),
      db.prepare("INSERT INTO topics (name, description, color, progress, position) VALUES (?, ?, ?, ?, ?)").bind("Angular", "Components, RxJS, state and frontend architecture", "#d04c64", 8, 3),
    ]);
    const seeded = await db.prepare("SELECT id, name FROM topics ORDER BY position").all<{ id: number; name: string }>();
    const defaults: Record<string, string[]> = {
      Java: ["Master collections and generics", "Practice streams and lambdas", "Build a multithreaded mini-project"],
      "Spring Boot": ["Create a REST API", "Connect a relational database", "Add authentication and tests"],
      Angular: ["Understand components and services", "Practice RxJS operators", "Build a dashboard interface"],
    };
    const statements = seeded.results.flatMap((topic) => (defaults[topic.name] || []).map((title) => db.prepare("INSERT INTO tasks (topic_id, title, completed) VALUES (?, ?, 0)").bind(topic.id, title)));
    if (statements.length) await db.batch(statements);
  }
  await seedSpringBootRoadmap();
  await seedAdditionalRoadmaps();
  await seed450DsaRoadmap();
  await seedLevelProjects();
}

const dsa450Source = "https://raw.githubusercontent.com/AsishRaju/450-DSA/master/450DSA.json";
const dsa450Colors = ["#e76f3f", "#d8ae39", "#46a66a", "#4b83c3", "#8a64c7", "#cf4d50", "#8b5b42", "#333b38", "#d47335", "#37869e"];

async function seed450DsaRoadmap() {
  const db = env.DB;
  const deleted = await db.prepare("SELECT name FROM deleted_topics WHERE name = '450 DSA'").first();
  if (deleted) return;

  let topic = await db.prepare("SELECT id FROM topics WHERE name = '450 DSA' LIMIT 1").first<{ id: number }>();
  if (!topic) {
    const result = await db.prepare("INSERT INTO topics (name, description, color, progress, position, estimated_hours) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(position), 0) + 1 FROM topics), 180)")
      .bind("450 DSA", "448 interview-preparation problems grouped by data-structure and algorithm topic", "#6f58c9").run();
    topic = { id: Number(result.meta.last_row_id) };
  }

  const seeded = await db.prepare("SELECT topic_name FROM roadmap_seeded WHERE topic_name = '450 DSA'").first();
  if (seeded) return;

  const existing = await db.prepare("SELECT COUNT(*) AS count FROM roadmap_levels WHERE topic_id = ?").bind(topic.id).first<{ count: number }>();
  if (existing?.count) {
    await db.prepare("INSERT OR IGNORE INTO roadmap_seeded (topic_name) VALUES ('450 DSA')").run();
    return;
  }

  try {
    const response = await fetch(dsa450Source);
    if (!response.ok) throw new Error(`450 DSA source returned ${response.status}`);
    const source = await response.text();
    const parsed = JSON.parse(source.replace(/^\uFEFF/, "")) as { Sheet1?: Array<Record<string, string>> };
    const groups = new Map<string, Array<{ title: string; url: string }>>();
    for (const row of parsed.Sheet1 ?? []) {
      const category = String(row["Topic:"] || "Other").trim();
      const title = String(row["Problem: "] || "").trim();
      const url = String(row.URL || "").trim();
      if (!title) continue;
      const problems = groups.get(category) ?? [];
      problems.push({ title, url: /^https?:\/\//.test(url) ? url : "" });
      groups.set(category, problems);
    }

    let levelPosition = 1;
    for (const [category, problems] of groups) {
      const result = await db.prepare("INSERT INTO roadmap_levels (topic_id, title, color, mini_project, position) VALUES (?, ?, ?, ?, ?)")
        .bind(topic.id, category, dsa450Colors[(levelPosition - 1) % dsa450Colors.length], `Complete all ${problems.length} ${category} problems`, levelPosition).run();
      const levelId = Number(result.meta.last_row_id);
      await db.batch(problems.map((problem, index) => db.prepare("INSERT INTO roadmap_items (level_id, title, completed, position, source_url) VALUES (?, ?, 0, ?, ?)").bind(levelId, problem.title, index + 1, problem.url)));
      levelPosition++;
    }

    await db.batch([
      db.prepare("INSERT INTO links (topic_id, label, url, kind) VALUES (?, ?, ?, ?)").bind(topic.id, "450 DSA Cracker", "https://450dsa.com/", "Documentation"),
      db.prepare("INSERT INTO links (topic_id, label, url, kind) VALUES (?, ?, ?, ?)").bind(topic.id, "450 DSA source and credits", "https://github.com/AsishRaju/450-DSA", "GitHub"),
      db.prepare("INSERT OR IGNORE INTO roadmap_seeded (topic_name) VALUES ('450 DSA')"),
    ]);
  } catch (error) {
    console.error("Unable to seed the 450 DSA roadmap", error);
  }
}

async function seedLevelProjects() {
  const db = env.DB;
  const levels = await db.prepare("SELECT id, mini_project AS miniProject FROM roadmap_levels").all<{ id: number; miniProject: string }>();
  for (const level of levels.results) {
    const seeded = await db.prepare("SELECT level_id FROM level_projects_seeded WHERE level_id = ?").bind(level.id).first();
    if (seeded) continue;
    const existing = await db.prepare("SELECT COUNT(*) AS count FROM level_projects WHERE level_id = ?").bind(level.id).first<{ count: number }>();
    if (!existing?.count && level.miniProject) await db.prepare("INSERT INTO level_projects (level_id, title, completed, position) VALUES (?, ?, 0, 1)").bind(level.id, level.miniProject).run();
    await db.prepare("INSERT OR IGNORE INTO level_projects_seeded (level_id) VALUES (?)").bind(level.id).run();
  }
}

const springBootLevels = [
  ["Level 1 – Foundation", "#46a66a", "Notes API (GET endpoint)", ["Understand what Spring and Spring Boot are", "Install Java, Maven, IntelliJ/VS Code", "Generate first project using Spring Initializr", "Run Hello Spring Boot", "Understand project structure", "Learn Maven basics (pom.xml)", "Understand dependency management", "Learn application.properties vs application.yml", "Learn Spring Boot auto-configuration", "Build a simple REST API"]],
  ["Level 2 – REST APIs", "#d8ae39", "Student Management API", ["HTTP methods (GET, POST, PUT, DELETE)", "RequestBody", "PathVariable", "RequestParam", "ResponseEntity", "HTTP Status Codes", "JSON Serialization", "DTOs"]],
  ["Level 3 – Dependency Injection", "#e8833e", "Calculator Service using DI", ["IoC Container", "Bean Lifecycle", "@Component", "@Service", "@Repository", "@Controller", "Constructor Injection", "@Configuration", "@Bean"]],
  ["Level 4 – Spring Data JPA", "#4b83c3", "Employee Management System", ["Connect MySQL/PostgreSQL", "Configure datasource", "Entity", "Table Mapping", "Primary Keys", "Repositories", "CRUD Operations", "Derived Queries", "JPQL", "Pagination", "Sorting"]],
  ["Level 5 – Validation & Exception Handling", "#8a64c7", "Book Store API", ["Bean Validation", "Valid", "Custom Exceptions", "Global Exception Handler", "Error Responses"]],
  ["Level 6 – Advanced REST", "#cf4d50", "Resume Upload API", ["File Upload", "File Download", "Multipart Requests", "CORS", "Swagger/OpenAPI", "API Documentation"]],
  ["Level 7 – Spring Security", "#8b5b42", "Secure Notes API", ["Authentication", "Authorization", "BCrypt Password Encoding", "JWT", "Security Filters", "Role-based Access"]],
  ["Level 8 – Testing", "#333b38", "Test Student API", ["JUnit 5", "Mockito", "Unit Tests", "Integration Tests", "MockMvc"]],
  ["Level 9 – Production Ready", "#d47335", "Production-ready Inventory API", ["Profiles", "Logging", "Environment Variables", "Configuration Management", "Spring Boot Actuator", "Health Checks"]],
  ["Level 10 – Microservices Basics", "#37869e", "User Service + Product Service", ["Spring Cloud Overview", "Eureka", "API Gateway", "OpenFeign", "Config Server", "Dockerize Spring Boot"]],
  ["Bonus Goals", "#c7952c", "Portfolio-worthy Spring Boot project", ["Deploy to Railway/Render", "Deploy with Docker", "Connect React frontend", "Add Authentication", "Write README for every project", "Push every project to GitHub", "Build one complete CRUD application from scratch without a tutorial", "Solve 20 Spring Boot interview questions", "Learn Spring Boot best practices", "Build a portfolio-worthy Spring Boot project"]],
] as const;

async function seedSpringBootRoadmap() {
  const db = env.DB;
  const topic = await db.prepare("SELECT id FROM topics WHERE name = 'Spring Boot' LIMIT 1").first<{ id: number }>();
  if (!topic) return;
  const seeded = await db.prepare("SELECT topic_name FROM roadmap_seeded WHERE topic_name = 'Spring Boot'").first();
  if (seeded) return;
  const existing = await db.prepare("SELECT COUNT(*) AS count FROM roadmap_levels WHERE topic_id = ?").bind(topic.id).first<{ count: number }>();
  if (existing?.count) { await db.prepare("INSERT OR IGNORE INTO roadmap_seeded (topic_name) VALUES ('Spring Boot')").run(); return; }
  for (let index = 0; index < springBootLevels.length; index++) {
    const [title, color, miniProject, items] = springBootLevels[index];
    const result = await db.prepare("INSERT INTO roadmap_levels (topic_id, title, color, mini_project, position) VALUES (?, ?, ?, ?, ?)").bind(topic.id, title, color, miniProject, index + 1).run();
    const levelId = Number(result.meta.last_row_id);
    await db.batch(items.map((item, itemIndex) => db.prepare("INSERT INTO roadmap_items (level_id, title, completed, position) VALUES (?, ?, 0, ?)").bind(levelId, item, itemIndex + 1)));
  }
  await db.prepare("INSERT OR IGNORE INTO roadmap_seeded (topic_name) VALUES ('Spring Boot')").run();
}

async function seedAdditionalRoadmaps() {
  const db = env.DB;
  const gitTopic = await db.prepare("SELECT id FROM topics WHERE name = 'Git & GitHub' LIMIT 1").first();
  const gitDeleted = await db.prepare("SELECT name FROM deleted_topics WHERE name = 'Git & GitHub'").first();
  if (!gitTopic && !gitDeleted) {
    await db.prepare("INSERT INTO topics (name, description, color, progress, position) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(position), 0) + 1 FROM topics))").bind("Git & GitHub", "Version control, collaboration, professional repositories and automation", "#333b38").run();
  }
  for (const [topicName, levels] of Object.entries(additionalRoadmaps)) {
    const deleted = await db.prepare("SELECT name FROM deleted_topics WHERE name = ?").bind(topicName).first();
    if (deleted) continue;
    const topic = await db.prepare("SELECT id FROM topics WHERE name = ? LIMIT 1").bind(topicName).first<{ id: number }>();
    if (!topic) continue;
    const seeded = await db.prepare("SELECT topic_name FROM roadmap_seeded WHERE topic_name = ?").bind(topicName).first();
    if (seeded) continue;
    const existing = await db.prepare("SELECT COUNT(*) AS count FROM roadmap_levels WHERE topic_id = ?").bind(topic.id).first<{ count: number }>();
    if (existing?.count) { await db.prepare("INSERT OR IGNORE INTO roadmap_seeded (topic_name) VALUES (?)").bind(topicName).run(); continue; }
    for (let index = 0; index < levels.length; index++) {
      const [title, color, miniProject, items] = levels[index];
      const result = await db.prepare("INSERT INTO roadmap_levels (topic_id, title, color, mini_project, position) VALUES (?, ?, ?, ?, ?)").bind(topic.id, title, color, miniProject, index + 1).run();
      const levelId = Number(result.meta.last_row_id);
      await db.batch(items.map((item, itemIndex) => db.prepare("INSERT INTO roadmap_items (level_id, title, completed, position) VALUES (?, ?, 0, ?)").bind(levelId, item, itemIndex + 1)));
    }
    await db.prepare("INSERT OR IGNORE INTO roadmap_seeded (topic_name) VALUES (?)").bind(topicName).run();
  }
}

// Links are rendered as <a href>, so only http(s) URLs may be stored (blocks javascript:/data: URLs).
// A bare host such as "github.com/me/repo" is accepted and upgraded to https.
function normalizeLinkUrl(raw: string): string | null {
  const value = raw.trim().slice(0, 500);
  if (!value) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[^/\s:]+:\d+/.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? candidate : null;
  } catch {
    return null;
  }
}

// Trimmed, length-capped text from a request field; "" when missing, so callers can reject blanks
// instead of storing the string "undefined".
function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET() {
  await setup();
  const db = env.DB;
  const profile = await db.prepare("SELECT name, headline, github, linkedin, leetcode, current_streak AS currentStreak FROM profiles WHERE id = 1").first();
  const topicRows = await db.prepare("SELECT id, name, description, color, progress, estimated_hours AS estimatedHours FROM topics ORDER BY position, id").all();
  const taskRows = await db.prepare("SELECT id, topic_id AS topicId, title, completed FROM tasks ORDER BY id").all();
  const linkRows = await db.prepare("SELECT id, topic_id AS topicId, label, url, kind FROM links ORDER BY id DESC").all();
  const levelRows = await db.prepare("SELECT id, topic_id AS topicId, title, color, mini_project AS miniProject, position FROM roadmap_levels ORDER BY position").all();
  const itemRows = await db.prepare("SELECT id, level_id AS levelId, title, completed, position, source_url AS sourceUrl FROM roadmap_items ORDER BY position").all();
  const projectRows = await db.prepare("SELECT id, level_id AS levelId, title, completed, completed_on AS completedOn, position FROM level_projects ORDER BY position").all();
  const activityRows = await db.prepare("SELECT completed_on AS day, COUNT(*) AS completions FROM (SELECT completed_on FROM tasks WHERE completed = 1 AND completed_on IS NOT NULL UNION ALL SELECT completed_on FROM roadmap_items WHERE completed = 1 AND completed_on IS NOT NULL UNION ALL SELECT completed_on FROM level_projects WHERE completed = 1 AND completed_on IS NOT NULL) GROUP BY completed_on ORDER BY completed_on DESC LIMIT 120").all();
  return NextResponse.json({ profile, activities: activityRows.results, topics: topicRows.results.map((topic: any) => ({ ...topic, tasks: taskRows.results.filter((task: any) => task.topicId === topic.id).map((task: any) => ({ ...task, completed: Boolean(task.completed) })), links: linkRows.results.filter((link: any) => link.topicId === topic.id), levels: levelRows.results.filter((level: any) => level.topicId === topic.id).map((level: any) => ({ ...level, items: itemRows.results.filter((item: any) => item.levelId === level.id).map((item: any) => ({ ...item, completed: Boolean(item.completed) })), projects: projectRows.results.filter((project: any) => project.levelId === level.id).map((project: any) => ({ ...project, completed: Boolean(project.completed) })) })) })) });
}

export async function POST(request: NextRequest) {
  await setup();
  const db = env.DB;
  const body = await request.json() as Record<string, any>;
  switch (body.action) {
    case "addTopic": {
      const name = cleanText(body.name, 80);
      if (!name) return NextResponse.json({ error: "Topic name is required" }, { status: 400 });
      await db.prepare("INSERT INTO topics (name, description, color, progress, position, estimated_hours) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(position), 0) + 1 FROM topics), ?)").bind(name, cleanText(body.description, 240), String(body.color || "#e76f3f"), Math.max(0, Number(body.estimatedHours) || 0)).run();
      break;
    }
    case "progress": await db.prepare("UPDATE topics SET progress = ? WHERE id = ?").bind(Math.min(100, Math.max(0, Number(body.progress))), Number(body.topicId)).run(); break;
    case "addTask": {
      const title = cleanText(body.title, 180);
      if (!title) return NextResponse.json({ error: "Goal title is required" }, { status: 400 });
      await db.prepare("INSERT INTO tasks (topic_id, title, completed) VALUES (?, ?, 0)").bind(Number(body.topicId), title).run();
      break;
    }
    case "editTask": {
      const title = String(body.title || "").trim().slice(0, 180);
      if (!title) return NextResponse.json({ error: "Goal title is required" }, { status: 400 });
      await db.prepare("UPDATE tasks SET title = ? WHERE id = ?").bind(title, Number(body.taskId)).run();
      break;
    }
    case "toggleTask": await db.prepare("UPDATE tasks SET completed = ?, completed_on = ? WHERE id = ?").bind(body.completed ? 1 : 0, body.completed ? new Date().toISOString().slice(0, 10) : null, Number(body.taskId)).run(); break;
    case "toggleRoadmapItem": await db.prepare("UPDATE roadmap_items SET completed = ?, completed_on = ? WHERE id = ?").bind(body.completed ? 1 : 0, body.completed ? new Date().toISOString().slice(0, 10) : null, Number(body.itemId)).run(); break;
    case "editRoadmapItem": {
      const title = String(body.title || "").trim().slice(0, 180);
      if (!title) return NextResponse.json({ error: "Goal title is required" }, { status: 400 });
      await db.prepare("UPDATE roadmap_items SET title = ? WHERE id = ?").bind(title, Number(body.itemId)).run();
      break;
    }
    case "topicHours": await db.prepare("UPDATE topics SET estimated_hours = ? WHERE id = ?").bind(Math.max(0, Number(body.estimatedHours) || 0), Number(body.topicId)).run(); break;
    case "addRoadmapLevel": {
      const levelTitle = cleanText(body.title, 120);
      if (!levelTitle) return NextResponse.json({ error: "Level title is required" }, { status: 400 });
      const result = await db.prepare("INSERT INTO roadmap_levels (topic_id, title, color, mini_project, position) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM roadmap_levels WHERE topic_id = ?))").bind(Number(body.topicId), levelTitle, String(body.color || "#4b83c3"), String(body.miniProject || "Personal milestone").slice(0, 180), Number(body.topicId)).run();
      if (body.firstGoal) await db.prepare("INSERT INTO roadmap_items (level_id, title, completed, position) VALUES (?, ?, 0, 1)").bind(Number(result.meta.last_row_id), String(body.firstGoal).slice(0, 180)).run();
      break;
    }
    case "addRoadmapItem": {
      const title = cleanText(body.title, 180);
      if (!title) return NextResponse.json({ error: "Goal title is required" }, { status: 400 });
      await db.prepare("INSERT INTO roadmap_items (level_id, title, completed, position) VALUES (?, ?, 0, (SELECT COALESCE(MAX(position), 0) + 1 FROM roadmap_items WHERE level_id = ?))").bind(Number(body.levelId), title, Number(body.levelId)).run();
      break;
    }
    case "addLevelProject": {
      const title = cleanText(body.title, 180);
      if (!title) return NextResponse.json({ error: "Project title is required" }, { status: 400 });
      await db.prepare("INSERT INTO level_projects (level_id, title, completed, position) VALUES (?, ?, 0, (SELECT COALESCE(MAX(position), 0) + 1 FROM level_projects WHERE level_id = ?))").bind(Number(body.levelId), title, Number(body.levelId)).run();
      break;
    }
    case "toggleLevelProject": await db.prepare("UPDATE level_projects SET completed = ?, completed_on = ? WHERE id = ?").bind(body.completed ? 1 : 0, body.completed ? new Date().toISOString().slice(0, 10) : null, Number(body.projectId)).run(); break;
    case "deleteLevelProject": await db.prepare("DELETE FROM level_projects WHERE id = ?").bind(Number(body.projectId)).run(); break;
    case "deleteRoadmapLevel": await db.batch([db.prepare("DELETE FROM roadmap_items WHERE level_id = ?").bind(Number(body.levelId)), db.prepare("DELETE FROM level_projects WHERE level_id = ?").bind(Number(body.levelId)), db.prepare("DELETE FROM level_projects_seeded WHERE level_id = ?").bind(Number(body.levelId)), db.prepare("DELETE FROM roadmap_levels WHERE id = ?").bind(Number(body.levelId))]); break;
    case "deleteTopic": {
      const topic = await db.prepare("SELECT name FROM topics WHERE id = ?").bind(Number(body.topicId)).first<{ name: string }>();
      const levelIds = await db.prepare("SELECT id FROM roadmap_levels WHERE topic_id = ?").bind(Number(body.topicId)).all<{ id: number }>();
      const deletes = levelIds.results.map((level) => db.prepare("DELETE FROM roadmap_items WHERE level_id = ?").bind(level.id));
      if (deletes.length) await db.batch(deletes);
      const projectDeletes = levelIds.results.flatMap((level) => [db.prepare("DELETE FROM level_projects WHERE level_id = ?").bind(level.id), db.prepare("DELETE FROM level_projects_seeded WHERE level_id = ?").bind(level.id)]);
      if (projectDeletes.length) await db.batch(projectDeletes);
      await db.batch([
        ...(topic ? [db.prepare("INSERT OR IGNORE INTO deleted_topics (name) VALUES (?)").bind(topic.name)] : []),
        db.prepare("DELETE FROM roadmap_levels WHERE topic_id = ?").bind(Number(body.topicId)),
        db.prepare("DELETE FROM tasks WHERE topic_id = ?").bind(Number(body.topicId)),
        db.prepare("DELETE FROM links WHERE topic_id = ?").bind(Number(body.topicId)),
        db.prepare("DELETE FROM topics WHERE id = ?").bind(Number(body.topicId)),
      ]);
      break;
    }
    case "addLink": {
      const label = String(body.label || "").trim().slice(0, 120);
      const url = normalizeLinkUrl(String(body.url || ""));
      if (!label || !url) return NextResponse.json({ error: "A label and a valid http(s) URL are required" }, { status: 400 });
      await db.prepare("INSERT INTO links (topic_id, label, url, kind) VALUES (?, ?, ?, ?)").bind(Number(body.topicId), label, url, String(body.kind).slice(0, 40)).run();
      break;
    }
    case "profile": await db.prepare("UPDATE profiles SET name = ?, headline = ?, github = ?, linkedin = ?, leetcode = ?, current_streak = ? WHERE id = 1").bind(String(body.name).slice(0, 80), String(body.headline).slice(0, 160), String(body.github).slice(0, 240), String(body.linkedin).slice(0, 240), String(body.leetcode).slice(0, 240), Math.max(0, Number(body.currentStreak) || 0)).run(); break;
    default: return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
