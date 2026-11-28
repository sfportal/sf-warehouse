'use strict';
/* Lưu toàn bộ trạng thái vào Supabase PostgreSQL (một dòng JSONB) với ghi bất đồng bộ, có hàng đợi. */
const E = require('./engine'), D = require('./domain'), SEED = require('./seed');

const SQL_STATE = `create table if not exists public.mi_state (
  id smallint primary key default 1 check (id = 1),
  state jsonb not null,
  rev integer not null default 0,
  updated_at timestamptz not null default now()
)`;
const SQL_BACKUPS = `create table if not exists public.mi_state_backups (
  id bigserial primary key,
  label text not null default '',
  state jsonb not null,
  created_at timestamptz not null default now()
)`;

class PgStore {
  constructor(pool) {
    this.pool = pool;
    this.dir = 'supabase';
    this.S = null;
    this.rev = null;
    this.timer = null;
    this.dirty = false;
    this.chain = Promise.resolve();
    this.ready = false;
    this.lastError = null;
  }

  async ensureSchema() {
    if (this.ready) return;
    await this.pool.query(SQL_STATE);
    await this.pool.query('alter table public.mi_state add column if not exists rev integer not null default 0');
    await this.pool.query(SQL_BACKUPS);
    await this.pool.query('alter table public.mi_state enable row level security');
    await this.pool.query('alter table public.mi_state_backups enable row level security');
    for (const t of ['public.mi_state', 'public.mi_state_backups']) {
      await this.pool.query('revoke all on table ' + t + ' from anon, authenticated').catch(() => {});
    }
    await this.pool.query('revoke all on sequence public.mi_state_backups_id_seq from anon, authenticated').catch(() => {});
    this.ready = true;
  }

  async load(opts) {
    opts = opts || {};
    await this.ensureSchema();
    const r = await this.pool.query('select state, rev from public.mi_state where id = 1');
    if (r.rows.length) {
      this.S = r.rows[0].state;
      this.rev = r.rows[0].rev;
      this.migrate(); E.rebuildAll(this.S); return 'loaded';
    }
    this.S = E.emptyState();
    if (opts.sample !== 'none') { SEED.seed(this.S); if (opts.sample === 'big') this.S = SEED.seedBig(this.S); }
    this.S.ver = 3; this.migrate(); E.rebuildAll(this.S); await this.flush(); return 'created';
  }

  migrate() {
    const S = this.S;
    S.ver = 3; D.ensureRoles(S); D.ensureProducts(S); D.ensureLocations(S);
    S.users = S.users || []; S.audit = S.audit || []; S.recalcLogs = S.recalcLogs || [];
  }

  serialize() { return JSON.stringify(Object.assign({}, this.S, { derived: {} })); }

  touch() {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush().catch(() => {});
    }, 150);
  }

  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.S) return Promise.resolve();
    const payload = this.serialize();
    const save = () => this.pool.query(
      'insert into public.mi_state (id, state, rev, updated_at) values (1, $1::jsonb, 1, now()) ' +
      'on conflict (id) do update set state = excluded.state, rev = public.mi_state.rev + 1, updated_at = now() ' +
      'returning rev',
      [payload]
    ).then(r => { this.rev = r.rows[0].rev; this.dirty = false; });
    const p = this.chain.then(save, save);
    this.chain = p.catch(err => {
      this.lastError = err;
      console.error('[supabase] ghi state thất bại:', err.message);
    });
    return p;
  }

  async backup(label) {
    await this.flush();
    const r = await this.pool.query(
      'insert into public.mi_state_backups (label, state) values ($1, $2::jsonb) returning id',
      [label || '', this.serialize()]
    );
    await this.pool.query(
      'delete from public.mi_state_backups where id not in ' +
      '(select id from public.mi_state_backups order by id desc limit 20)'
    );
    return 'supabase:mi_state_backups/' + r.rows[0].id;
  }

  async restore(obj) {
    if (!obj || obj.ver !== 3 || !obj.docs) throw new Error('File sao lưu không hợp lệ (cần ver=3 và docs).');
    await this.backup('truoc-khi-khoi-phuc');
    this.S = obj; this.migrate(); E.rebuildAll(this.S); await this.flush();
  }

  async close() {
    try { await this.flush(); } finally { await this.pool.end(); }
  }
}

function makeSsl() {
  if (process.env.MI_PG_SSL === 'disable') return false;
  if (process.env.MI_PG_SSL === 'insecure') return { rejectUnauthorized: false };
  const fs = require('fs'), path = require('path');
  const caFile = process.env.MI_PG_CA || path.join(__dirname, '..', 'certs', 'prod-ca-2021.crt');
  try { return { ca: fs.readFileSync(caFile, 'utf8'), rejectUnauthorized: true }; }
  catch (e) {
    console.warn('[supabase] không đọc được CA (' + caFile + '), tạm dùng TLS không xác thực chứng chỉ.');
    return { rejectUnauthorized: false };
  }
}

function createPool(connectionString) {
  const { Pool } = require('pg');
  return new Pool({
    connectionString,
    ssl: makeSsl(),
    max: +(process.env.MI_PG_POOL || 3),
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
    application_name: 'mi-backend'
  });
}

module.exports = { PgStore, createPool };
