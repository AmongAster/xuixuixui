import pg from 'pg';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

export async function dbPing() {
  const r = await pool.query('select 1 as ok');
  return r.rows?.[0]?.ok === 1;
}

export async function migrate() {
  // минимальные таблицы без ORM
  await pool.query(`
    create table if not exists users (
      id text primary key,
      email text unique not null,
      password_hash text not null,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists video_jobs (
      id text primary key,
      user_id text references users(id) on delete set null,
      status text not null,
      prompt text,
      language text,
      duration_sec int,
      story text,
      url text,
      error text,
      created_at timestamptz not null default now(),
      started_at timestamptz,
      finished_at timestamptz
    );
  `);
}

