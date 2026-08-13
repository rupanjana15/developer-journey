"use client";

import { useEffect, useMemo, useState } from "react";
import ThemeToggle from "../../theme-toggle";
import EditableGoal from "../../editable-goal";

type Item = { id: number; title: string; completed: boolean; sourceUrl?: string };
type Project = { id: number; title: string; completed: boolean };
type Level = { id: number; title: string; color: string; miniProject: string; items: Item[]; projects: Project[] };
type Topic = { id: number; name: string; description: string; color: string; estimatedHours: number; links: { id: number; label: string; url: string; kind: string }[]; levels: Level[] };

export default function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [topicId, setTopicId] = useState<number | null>(null);
  const [openLevels, setOpenLevels] = useState<Set<number>>(new Set());
  const [showLevelForm, setShowLevelForm] = useState(false);
  const [addingGoalTo, setAddingGoalTo] = useState<number | null>(null);
  const [addingProjectTo, setAddingProjectTo] = useState<number | null>(null);

  async function load(id = topicId) {
    if (!id) return;
    const response = await fetch("/api/journey", { cache: "no-store" });
    const data = await response.json();
    const found = data.topics.find((entry: Topic) => entry.id === id) ?? null;
    setTopic(found);
    setOpenLevels((current) => current.size ? current : new Set(found?.levels?.slice(0, 2).map((level: Level) => level.id)));
  }

  useEffect(() => { params.then(({ id }) => { const parsed = Number(id); setTopicId(parsed); load(parsed); }); }, [params]);

  async function toggle(item: Item) {
    await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "toggleRoadmapItem", itemId: item.id, completed: !item.completed }) });
    await load();
  }

  async function mutate(payload: Record<string, unknown>) {
    await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    await load();
  }

  const progress = useMemo(() => {
    const items = topic?.levels?.flatMap((level) => [...level.items, ...level.projects]) ?? [];
    const complete = items.filter((item) => item.completed).length;
    return { complete, total: items.length, percent: items.length ? Math.round(complete / items.length * 100) : 0 };
  }, [topic]);

  if (!topic) return <main className="loading"><div className="pulse">Opening roadmap…</div></main>;

  return <main className="roadmap-page">
    <header className="roadmap-hero">
      <div className="roadmap-nav"><a href="/" className="back-link">← Dashboard</a><ThemeToggle /></div>
      <div className="roadmap-title"><span style={{ background: topic.color }}>{topic.name.slice(0, 2).toUpperCase()}</span><div><p className="eyebrow">DEEP-DIVE ROADMAP</p><h1>{topic.name}</h1><p>{topic.description}</p></div></div>
      <div className="roadmap-score"><strong>{progress.percent}%</strong><span>{progress.complete} of {progress.total} goals complete</span><div className="bar"><i style={{ width: `${progress.percent}%`, background: topic.color }} /></div><div className="topic-settings"><label>Study plan <input type="number" min="0" defaultValue={topic.estimatedHours || 0} onBlur={(event) => mutate({ action: "topicHours", topicId: topic.id, estimatedHours: Number(event.target.value) })} /> hours</label><button onClick={async () => { if (confirm(`Delete ${topic.name} and all its roadmap data?`)) { await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "deleteTopic", topicId: topic.id }) }); window.location.href = "/"; } }}>Delete area</button></div></div>
    </header>

    <div className="roadmap-layout">
      <aside className="level-nav"><p className="eyebrow">LEVELS</p>{topic.levels.map((level, index) => { const all = [...level.items, ...level.projects]; const done = all.filter(i => i.completed).length; return <a href={`#level-${level.id}`} key={level.id}><span style={{ background: level.color }}>{index + 1}</span><div><strong>{level.title.replace(/^Level \d+ – /, "")}</strong><small>{done}/{all.length} complete</small></div></a>; })}</aside>
      <section className="level-stack">
        <div className="roadmap-tools"><div><p className="eyebrow">CUSTOMIZE</p><strong>Grow this roadmap as you learn.</strong></div><button className="primary" onClick={() => setShowLevelForm((value) => !value)}>＋ Add level</button></div>
        {showLevelForm && <form className="roadmap-add-form" onSubmit={async (event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); await mutate({ action: "addRoadmapLevel", topicId: topic.id, ...values }); setShowLevelForm(false); }}><input name="title" required placeholder="Level 14 – Architecture" /><input name="miniProject" required placeholder="Mini project" /><input name="firstGoal" placeholder="First goal (optional)" /><label>Color <input name="color" type="color" defaultValue={topic.color} /></label><button className="primary">Save level</button></form>}
        {topic.levels.length === 0 ? <div className="empty-roadmap"><h2>This deep dive is ready to be planned.</h2><p>Spring Boot has been fully mapped. More technology roadmaps can be added in the same structure.</p></div> : topic.levels.map((level, index) => {
          const expanded = openLevels.has(level.id);
          const allLevelWork = [...level.items, ...level.projects];
          const completed = allLevelWork.filter((item) => item.completed).length;
          return <article className="level-card" id={`level-${level.id}`} key={level.id} style={{ "--level-color": level.color } as React.CSSProperties}>
            <button className="level-header" onClick={() => setOpenLevels((current) => { const next = new Set(current); next.has(level.id) ? next.delete(level.id) : next.add(level.id); return next; })}>
              <span className="level-number">{index + 1}</span><div><small>{index === topic.levels.length - 1 ? "STRETCH MILESTONES" : `STAGE ${index + 1}`}</small><h2>{level.title}</h2></div><div className="level-progress"><strong>{completed}/{allLevelWork.length}</strong><span>{expanded ? "−" : "+"}</span></div>
            </button>
            {expanded && <div className="level-body"><div><div className="roadmap-checklist">{level.items.map((item) => { const platform = problemPlatform(item.sourceUrl); return <div className={`roadmap-item ${item.completed ? "complete" : ""}`} key={item.id}><input aria-label={`Mark ${item.title} complete`} type="checkbox" checked={item.completed} onChange={() => toggle(item)} /><EditableGoal title={item.title} completed={item.completed} onSave={(title) => mutate({ action: "editRoadmapItem", itemId: item.id, title })} />{item.sourceUrl && <a className={`problem-link ${platform.className}`} href={item.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Open ${item.title} on ${platform.label}`}>{platform.label} ↗</a>}</div>; })}</div>{addingGoalTo === level.id ? <form className="goal-add-form" onSubmit={async (event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); await mutate({ action: "addRoadmapItem", levelId: level.id, ...values }); setAddingGoalTo(null); }}><input autoFocus name="title" required placeholder="New goal for this level…" /><button className="primary">Add</button><button type="button" className="ghost" onClick={() => setAddingGoalTo(null)}>Cancel</button></form> : <button className="add-goal" onClick={() => setAddingGoalTo(level.id)}>＋ Add goal to this level</button>}</div><div><div className="mini-project"><small>MINI PROJECTS</small><div className="project-list">{level.projects.length === 0 && <p>No mini-projects yet.</p>}{level.projects.map((project) => <div key={project.id} className={project.completed ? "project-complete" : ""}><label><input type="checkbox" checked={project.completed} onChange={() => mutate({ action: "toggleLevelProject", projectId: project.id, completed: !project.completed })} /><span>{project.title}</span></label><button aria-label={`Delete ${project.title}`} onClick={() => mutate({ action: "deleteLevelProject", projectId: project.id })}>×</button></div>)}</div>{addingProjectTo === level.id ? <form className="project-add-form" onSubmit={async (event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); await mutate({ action: "addLevelProject", levelId: level.id, ...values }); setAddingProjectTo(null); }}><input autoFocus name="title" required placeholder="New mini-project…" /><button>Add</button></form> : <button className="project-add" onClick={() => setAddingProjectTo(level.id)}>＋ Add mini-project</button>}</div><button className="delete-level" onClick={async () => { if (confirm(`Delete ${level.title} and all goals and projects inside it?`)) await mutate({ action: "deleteRoadmapLevel", levelId: level.id }); }}>Delete this level</button></div></div>}
          </article>;
        })}
      </section>
    </div>
  </main>;
}

function problemPlatform(sourceUrl?: string) {
  if (!sourceUrl) return { label: "Solve", className: "" };
  try {
    const host = new URL(sourceUrl).hostname.replace(/^www\./, "");
    if (host === "leetcode.com") return { label: "LeetCode", className: "leetcode-link" };
    if (host.endsWith("geeksforgeeks.org")) return { label: "GFG", className: "gfg-link" };
  } catch {
    // The source URL is already validated while importing; this is a safe UI fallback.
  }
  return { label: "Solve", className: "" };
}
