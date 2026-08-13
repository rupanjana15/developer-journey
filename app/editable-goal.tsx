"use client";

import { KeyboardEvent, useEffect, useRef, useState } from "react";

export default function EditableGoal({ title, completed = false, onSave }: { title: string; completed?: boolean; onSave: (title: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setValue(title), [title]);
  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);

  async function save() {
    const next = value.trim();
    setEditing(false);
    if (!next) { setValue(title); return; }
    if (next !== title) await onSave(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") { event.preventDefault(); void save(); }
    if (event.key === "Escape") { setValue(title); setEditing(false); }
  }

  if (editing) return <input ref={inputRef} className="inline-goal-input" value={value} maxLength={180} onChange={(event) => setValue(event.target.value)} onBlur={() => void save()} onKeyDown={handleKeyDown} aria-label="Edit goal title" />;

  return <button className={`inline-goal-title ${completed ? "completed" : ""}`} type="button" onClick={() => setEditing(true)} title="Click to edit">{title}</button>;
}
