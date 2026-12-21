import pg from "pg";

let pool = null;
let ready = false;

export async function initDatabase() {
  if (!process.env.DATABASE_URL) {
    console.warn("DATABASE_URL is not set; persistent history is disabled.");
    return false;
  }
  pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS triada_jobs (
      id UUID PRIMARY KEY,
      task TEXT NOT NULL,
      rounds INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL,
      events JSONB NOT NULL DEFAULT '[]'::jsonb,
      result JSONB,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS triada_jobs_created_at_idx ON triada_jobs (created_at DESC);
  `);
  ready = true;
  console.log("TRIADA persistent history database is ready.");
  return true;
}

export function databaseReady() { return ready; }

export async function saveJob(job) {
  if (!ready) return;
  await pool.query(
    `INSERT INTO triada_jobs (id, task, rounds, status, events, result, error, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, NOW())
     ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status, events=EXCLUDED.events,
       result=EXCLUDED.result, error=EXCLUDED.error, updated_at=NOW()`,
    [job.id, job.task, job.rounds, job.status, JSON.stringify(job.events || []),
     job.result ? JSON.stringify(job.result) : null, job.error || null, job.createdAt]
  );
}

export async function listSavedJobs(limit = 30) {
  if (!ready) return [];
  const { rows } = await pool.query(
    "SELECT id, task, rounds, status, created_at FROM triada_jobs ORDER BY created_at DESC LIMIT $1",
    [Math.min(100, Math.max(1, limit))]
  );
  return rows.map(row => ({ id: row.id, task: row.task, rounds: row.rounds, status: row.status, createdAt: row.created_at }));
}

export async function getSavedJob(id) {
  if (!ready) return null;
  const { rows } = await pool.query(
    "SELECT id, task, rounds, status, events, result, error, created_at FROM triada_jobs WHERE id=$1",
    [id]
  );
  const row = rows[0];
  return row ? { id: row.id, task: row.task, rounds: row.rounds, status: row.status, events: row.events || [], result: row.result, error: row.error, createdAt: row.created_at } : null;
}
