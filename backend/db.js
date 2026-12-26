import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const at = p => fileURLToPath(new URL(p, import.meta.url));
const dbPath = at("./data/timebridge.db");
mkdirSync(dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS capsules (
    id TEXT PRIMARY KEY,
    body TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    meta TEXT,
    created_at TEXT NOT NULL
  );
`);

export const all = () =>
  db.prepare("SELECT body FROM capsules ORDER BY rowid DESC").all().map(r => JSON.parse(r.body));

export const get = id => {
  const row = db.prepare("SELECT body FROM capsules WHERE id = ?").get(id);
  return row ? JSON.parse(row.body) : null;
};

export const put = c =>
  db
    .prepare("INSERT INTO capsules VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body")
    .run(c.id, JSON.stringify(c));

export const remove = id =>
  db.prepare("DELETE FROM capsules WHERE id = ?").run(id).changes > 0;

export const getChatHistory = (limit = 30) =>
  db
    .prepare("SELECT id, role, content, meta, created_at FROM chat_messages ORDER BY id DESC LIMIT ?")
    .all(limit)
    .reverse()
    .map(r => ({
      id: r.id,
      role: r.role,
      content: r.content,
      meta: r.meta ? JSON.parse(r.meta) : null,
      createdAt: r.created_at
    }));

export const addChatMessage = (role, content, meta = null) => {
  const createdAt = new Date().toISOString();
  db.prepare("INSERT INTO chat_messages (role, content, meta, created_at) VALUES (?, ?, ?, ?)")
    .run(role, String(content), meta ? JSON.stringify(meta) : null, createdAt);
  // Keep table bounded so local DB stays tiny
  db.prepare(`
    DELETE FROM chat_messages
    WHERE id NOT IN (SELECT id FROM chat_messages ORDER BY id DESC LIMIT 100)
  `).run();
};

export const clearChatHistory = () =>
  db.prepare("DELETE FROM chat_messages").run();

// One-time import of legacy capsules.json data
const old = at("./data/capsules.json");
if (!all().length && existsSync(old)) {
  try {
    const legacy = JSON.parse(readFileSync(old, "utf8"));
    if (Array.isArray(legacy)) legacy.reverse().forEach(put);
  } catch (err) {
    console.warn("Could not import legacy capsules.json:", err.message);
  }
}
