"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import ThemeToggle from "./theme-toggle";
import EditableGoal from "./editable-goal";

type Link = { id: number; label: string; url: string; kind: string };
type Task = { id: number; title: string; completed: boolean };
type RoadmapWork = { id: number; completed: boolean };
type RoadmapLevel = { id: number; items: RoadmapWork[]; projects: RoadmapWork[] };
type Topic = { id: number; name: string; description: string; color: string; estimatedHours: number; tasks: Task[]; links: Link[]; levels: RoadmapLevel[] };
type Profile = { name: string; headline: string; github: string; linkedin: string; leetcode: string; currentStreak: number };
type Activity = { day: string; completions: number };
type JourneyData = { profile: Profile; topics: Topic[]; activities: Activity[] };

const emptyData: JourneyData = { profile: { name: "Developer", headline: "Building one concept at a time", github: "", linkedin: "", leetcode: "", currentStreak: 1 }, topics: [], activities: [] };

export default function Home() {
  const [data, setData] = useState<JourneyData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showTopicForm, setShowTopicForm] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  async function refresh() {
    const response = await fetch("/api/journey", { cache: "no-store" });
    const next = await response.json() as JourneyData;
    setData(next); setLoading(false);
    setSelectedId((current) => current ?? next.topics[0]?.id ?? null);
  }

  useEffect(() => { refresh(); }, []);

  async function mutate(payload: Record<string, unknown>) {
    await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    await refresh();
  }

  const selected = data.topics.find((topic) => topic.id === selectedId) ?? data.topics[0];
  const stats = useMemo(() => {
    const goals = data.topics.flatMap((topic) => [...topic.tasks, ...topic.levels.flatMap((level) => [...level.items, ...level.projects])]);
    return { completed: goals.filter((goal) => goal.completed).length, total: goals.length, links: data.topics.reduce((sum, topic) => sum + topic.links.length, 0) };
  }, [data]);
  const progressByTopic = useMemo(() => new Map(data.topics.map((topic) => [topic.id, calculateTopicProgress(topic)])), [data.topics]);
  const streak = useMemo(() => calculateStreak(data.activities), [data.activities]);

  if (loading) return <main className="loading"><div className="pulse">Loading your journey…</div></main>;

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">D</span><div><strong>DevJourney</strong><small>Personal roadmap</small></div></div>
        <nav>
          <a className="active" href="#overview"><span>⌂</span> Overview</a>
          <a href="#roadmap"><span>◇</span> Roadmap</a>
          <a href="#evidence"><span>↗</span> Evidence</a>
        </nav>
        <div className="social-links">
          {data.profile.github && <a target="_blank" href={normalizeProfileUrl(data.profile.github, "github")}><span>GH</span>GitHub<b>↗</b></a>}
          {data.profile.linkedin ? <a target="_blank" href={normalizeProfileUrl(data.profile.linkedin, "linkedin")}><span>in</span>LinkedIn<b>↗</b></a> : <button onClick={() => setShowProfile(true)}><span>in</span>LinkedIn<b>＋</b></button>}
          {data.profile.leetcode ? <a target="_blank" href={normalizeProfileUrl(data.profile.leetcode, "leetcode")}><span>LC</span>LeetCode<b>↗</b></a> : <button onClick={() => setShowProfile(true)}><span>LC</span>LeetCode<b>＋</b></button>}
        </div>
        <ActivityCalendar activities={data.activities} streak={streak} />
        <div className="profile-card">
          <div className="avatar">{data.profile.name.slice(0, 1).toUpperCase()}</div>
          <div><strong>{data.profile.name}</strong><small>{data.profile.headline}</small></div>
          <button aria-label="Edit profile" onClick={() => setShowProfile(true)}>•••</button>
        </div>
      </aside>

      <section className="content">
        <header className="topbar" id="overview">
          <div><p className="eyebrow">YOUR DEVELOPMENT JOURNEY</p><h1>Keep moving forward.</h1><p>Turn every concept, problem, and project into visible progress.</p></div>
          <div className="top-actions">
            <ThemeToggle />
            {data.profile.github && <a className="ghost" target="_blank" href={normalizeProfileUrl(data.profile.github, "github")}>GitHub ↗</a>}
            {data.profile.linkedin && <a className="ghost" target="_blank" href={normalizeProfileUrl(data.profile.linkedin, "linkedin")}>LinkedIn ↗</a>}
            {data.profile.leetcode && <a className="ghost" target="_blank" href={normalizeProfileUrl(data.profile.leetcode, "leetcode")}>LeetCode ↗</a>}
            <button className="primary" onClick={() => setShowTopicForm(true)}>＋ Add area</button>
          </div>
        </header>

        <section className="metric-grid">
          <article className="metric hero-metric"><span className="metric-icon">🔥</span><div><small>LEARNING STREAK</small><strong>{streak} days</strong><p>Finish one goal to keep it alive.</p></div></article>
          <article className="metric"><small>GOALS COMPLETED</small><strong>{stats.completed}<i> / {stats.total}</i></strong><div className="bar"><span style={{ width: `${stats.total ? stats.completed / stats.total * 100 : 0}%` }} /></div></article>
          <article className="metric"><small>AREAS IN PROGRESS</small><strong>{data.topics.filter((topic) => (progressByTopic.get(topic.id)?.percent ?? 0) < 100).length}</strong><p>Across your roadmap</p></article>
          <article className="metric"><small>PROOF OF WORK</small><strong>{stats.links}</strong><p>Repos, problems & notes</p></article>
        </section>

        <section className="section" id="roadmap">
          <div className="section-heading"><div><p className="eyebrow">ROADMAP</p><h2>Your learning areas</h2></div><span>{data.topics.length} active tracks</span></div>
          <div className="topic-grid">
            {data.topics.map((topic) => {
              const progress = progressByTopic.get(topic.id) ?? { percent: 0, completedLevels: 0, totalLevels: 0 };
              return (
              <div className="topic-wrap" key={topic.id}>
              <a href={`/topic/${topic.id}`} className={`topic-card ${selected?.id === topic.id ? "selected" : ""}`} onMouseEnter={() => setSelectedId(topic.id)}>
                <span className="topic-symbol" style={{ background: topic.color }}>{topic.name.slice(0, 2).toUpperCase()}</span>
                <div className="topic-copy"><strong>{topic.name}</strong><p>{topic.description}</p><div className="topic-meta"><span>{progress.totalLevels ? `${progress.completedLevels} of ${progress.totalLevels} levels complete` : "No levels completed yet"}</span><b>{progress.percent}%</b></div><div className="bar" aria-label={`${topic.name} ${progress.percent}% complete`}><span style={{ width: `${progress.percent}%`, background: topic.color }} /></div></div>
              </a>
              <button className="delete-topic" aria-label={`Delete ${topic.name}`} onClick={async () => { if (confirm(`Delete ${topic.name} and all of its goals?`)) { await mutate({ action: "deleteTopic", topicId: topic.id }); if (selectedId === topic.id) setSelectedId(null); } }}>×</button>
              </div>
              );
            })}
          </div>
        </section>

        {selected && <section className="detail-grid" id="evidence">
          <article className="panel">
            <div className="panel-heading"><div><p className="eyebrow">CURRENT FOCUS</p><h2>{selected.name}</h2></div><span className="calculated-progress">{progressByTopic.get(selected.id)?.percent ?? 0}% complete</span></div>
            <div className="task-list">
              {selected.tasks.map((task) => <div className="editable-goal" key={task.id}><input aria-label={`Mark ${task.title} complete`} type="checkbox" checked={task.completed} onChange={() => mutate({ action: "toggleTask", taskId: task.id, completed: !task.completed })} /><EditableGoal title={task.title} completed={task.completed} onSave={(title) => mutate({ action: "editTask", taskId: task.id, title })} /></div>)}
            </div>
            <TaskForm topicId={selected.id} onAdd={mutate} />
          </article>
          <article className="panel evidence-panel">
            <div className="panel-heading"><div><p className="eyebrow">PROOF OF WORK</p><h2>Links & notes</h2></div></div>
            <div className="link-list">
              {selected.links.length === 0 ? <p className="empty">Add a repository, LeetCode problem, article, documentation page, or personal note.</p> : selected.links.map((link) => <a key={link.id} href={link.url} target="_blank"><span>{kindIcon(link.kind)}</span><div><strong>{link.label}</strong><small>{link.kind}</small></div><b>↗</b></a>)}
            </div>
            <LinkForm topicId={selected.id} onAdd={mutate} />
          </article>
        </section>}
      </section>

      {showTopicForm && <Modal title="Add a learning area" onClose={() => setShowTopicForm(false)}><TopicForm onAdd={async (payload) => { await mutate(payload); setShowTopicForm(false); }} /></Modal>}
      {showProfile && <Modal title="Your developer profile" onClose={() => setShowProfile(false)}><ProfileForm profile={data.profile} onSave={async (payload) => { await mutate(payload); setShowProfile(false); }} /></Modal>}
    </main>
  );
}

function TaskForm({ topicId, onAdd }: { topicId: number; onAdd: (payload: Record<string, unknown>) => Promise<void> }) {
  const [title, setTitle] = useState("");
  return <form className="inline-form" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; await onAdd({ action: "addTask", topicId, title }); setTitle(""); }}><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add the next goal…" /><button>＋</button></form>;
}

function LinkForm({ topicId, onAdd }: { topicId: number; onAdd: (payload: Record<string, unknown>) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="add-link" onClick={() => setOpen(true)}>＋ Add evidence</button>;
  return <form className="stack-form" onSubmit={async (e) => { e.preventDefault(); const values = Object.fromEntries(new FormData(e.currentTarget)); await onAdd({ action: "addLink", topicId, ...values }); setOpen(false); }}><input name="label" required placeholder="Label, e.g. Spring Security notes" /><input name="url" type="url" required placeholder="https://…" /><select name="kind"><option>GitHub</option><option>LeetCode</option><option>Documentation</option><option>Article</option><option>Personal</option></select><div><button className="primary">Save link</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Cancel</button></div></form>;
}

function TopicForm({ onAdd }: { onAdd: (payload: Record<string, unknown>) => Promise<void> }) {
  return <form className="stack-form" onSubmit={(e) => { e.preventDefault(); const values = Object.fromEntries(new FormData(e.currentTarget)); onAdd({ action: "addTopic", ...values }); }}><label>Technology or area<input name="name" required placeholder="Docker" /></label><label>Short purpose<textarea name="description" required placeholder="Containers, images, networking and deployment" /></label><label>Planned study time (hours)<input name="estimatedHours" type="number" min="0" placeholder="40" /></label><label>Track color<input name="color" type="color" defaultValue="#e86f3c" /></label><button className="primary">Create learning area</button></form>;
}

function ProfileForm({ profile, onSave }: { profile: Profile; onSave: (payload: Record<string, unknown>) => Promise<void> }) {
  return <form className="stack-form" onSubmit={(e) => { e.preventDefault(); onSave({ action: "profile", ...Object.fromEntries(new FormData(e.currentTarget)) }); }}><label>Name<input name="name" defaultValue={profile.name} /></label><label>Headline<input name="headline" defaultValue={profile.headline} /></label><label>GitHub username or URL<input name="github" defaultValue={profile.github} placeholder="github.com/username" /></label><label>LinkedIn username or URL<input name="linkedin" defaultValue={profile.linkedin} placeholder="linkedin.com/in/username" /></label><label>LeetCode username or URL<input name="leetcode" defaultValue={profile.leetcode} placeholder="leetcode.com/u/username" /></label><button className="primary">Save profile</button></form>;
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) { return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal" onMouseDown={(e) => e.stopPropagation()}><div className="modal-title"><h2>{title}</h2><button aria-label="Close" onClick={onClose}>×</button></div>{children}</div></div>; }
function kindIcon(kind: string) { return kind === "GitHub" ? "GH" : kind === "LeetCode" ? "LC" : kind === "Personal" ? "✎" : "↗"; }
function normalizeProfileUrl(value: string, site: "github" | "linkedin" | "leetcode") { if (/^https?:\/\//.test(value)) return value; const clean = value.replace(/^@/, "").replace(/^.*\//, ""); return site === "github" ? `https://github.com/${clean}` : site === "linkedin" ? `https://linkedin.com/in/${clean}` : `https://leetcode.com/u/${clean}`; }

function ActivityCalendar({ activities, streak }: { activities: Activity[]; streak: number }) {
  const now = new Date(); const year = now.getFullYear(); const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay(); const days = new Date(year, month + 1, 0).getDate();
  const active = new Set(activities.map((entry) => entry.day));
  const cells = [...Array(firstDay).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
  return <section className="mini-calendar"><div className="calendar-title"><div><strong>{now.toLocaleDateString("en", { month: "long" })}</strong><small>{year}</small></div><span>🔥 {streak}</span></div><div className="weekdays">{"SMTWTFS".split("").map((day, index) => <b key={`${day}-${index}`}>{day}</b>)}</div><div className="calendar-days">{cells.map((day, index) => day ? <span key={day} className={active.has(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`) ? "active-day" : day === now.getDate() ? "today" : ""}>{active.has(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`) ? "🔥" : day}</span> : <i key={`blank-${index}`} />)}</div></section>;
}

function calculateStreak(activities: Activity[]) {
  const active = new Set(activities.map((entry) => entry.day)); let streak = 0; const cursor = new Date();
  if (!active.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1);
  while (active.has(cursor.toISOString().slice(0, 10))) { streak++; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}

function calculateTopicProgress(topic: Topic) {
  const levels = topic.levels ?? [];
  const work = levels.flatMap((level) => [...level.items, ...level.projects]);
  const fallbackWork = topic.tasks;
  const trackedWork = work.length ? work : fallbackWork;
  const completed = trackedWork.filter((goal) => goal.completed).length;
  const completedLevels = levels.filter((level) => {
    const levelWork = [...level.items, ...level.projects];
    return levelWork.length > 0 && levelWork.every((goal) => goal.completed);
  }).length;
  return {
    completedLevels,
    totalLevels: levels.length,
    percent: trackedWork.length ? Math.round(completed / trackedWork.length * 100) : 0,
  };
}
