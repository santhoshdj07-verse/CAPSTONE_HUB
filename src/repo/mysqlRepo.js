
'use strict';
const mysql = require('mysql2/promise');

function createMysqlRepo(cfg) {
  const pool = mysql.createPool({
    host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password, database: cfg.database,
    ...(cfg.allowPublicKeyRetrieval ? { allowPublicKeyRetrieval: true } : {}),
    waitForConnections: true, connectionLimit: 10, dateStrings: false, timezone: 'Z',
  });
  const q = async (sql, params = []) => (await pool.execute(sql, params))[0];
  const iso = (d) => (d ? new Date(d).toISOString() : null);
  const wrapDup = (e) => { if (e && e.code === 'ER_DUP_ENTRY') e.code = 'DUP'; return e; };

  const toUser = (r) => r && ({
    id: r.id, name: r.name, email: r.email, role: r.role, passwordHash: r.password_hash, status: r.status,
    mustChangePassword: !!r.must_change_password, githubUsername: r.github_username || null, approvedBy: r.approved_by, approvedAt: iso(r.approved_at), createdAt: iso(r.created_at),
  });
  const toTeam = (r, members) => ({
    id: r.id, teamCode: r.team_code, section: r.section, method: r.method, repoUrl: r.repo_url, title: r.title, abstract: r.abstract, domain: r.domain, status: r.status,
    similarityNote: r.similarity_note, reviewNote: r.review_note, createdBy: r.created_by,
    reviewedBy: r.reviewed_by, guideId: r.guide_id, createdAt: iso(r.created_at), members: members || [],
  });
  const toEvidence = (r) => r && ({ teamId: r.team_id, reviewId: r.review_id, data: JSON.parse(r.data), status: r.status,
    verifiedBy: r.verified_by, verifiedAt: iso(r.verified_at), updatedAt: iso(r.updated_at) });
  const toMarks = (r) => r && ({ teamId: r.team_id, reviewId: r.review_id, marks: Number(r.marks), breakdown: r.breakdown ? JSON.parse(r.breakdown) : null, remarks: r.remarks, enteredBy: r.entered_by, enteredAt: iso(r.entered_at) });
  async function withMembers(rows) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const m = await q(
      `SELECT tm.team_id, u.id, u.name, u.email, u.github_username FROM team_members tm JOIN users u ON u.id = tm.user_id
       WHERE tm.team_id IN (${ids.map(() => '?').join(',')}) ORDER BY u.id`, ids);
    return rows.map((r) => toTeam(r, m.filter((x) => x.team_id === r.id).map((x) => ({ id: x.id, name: x.name, email: x.email, githubUsername: x.github_username || null }))));
  }
  const COLS = { status: 'status', passwordHash: 'password_hash', mustChangePassword: 'must_change_password',
    approvedBy: 'approved_by', approvedAt: 'approved_at', name: 'name', githubUsername: 'github_username' };
  const TCOLS = { status: 'status', reviewNote: 'review_note', reviewedBy: 'reviewed_by', guideId: 'guide_id', repoUrl: 'repo_url' };
  async function update(table, map, id, fields) {
    const keys = Object.keys(fields).filter((k) => map[k]);
    if (!keys.length) return;
    await q(`UPDATE ${table} SET ${keys.map((k) => `${map[k]} = ?`).join(', ')} WHERE id = ?`,
      [...keys.map((k) => (k === 'approvedAt' && fields[k] ? new Date(fields[k]) : fields[k])), id]);
  }

  return {
    pool,
    async addUser(u) {
      try {
        const r = await q(
          'INSERT INTO users (name, email, role, password_hash, status, must_change_password) VALUES (?,?,?,?,?,?)',
          [u.name, u.email, u.role, u.passwordHash, u.status || 'pending', u.mustChangePassword ? 1 : 0]);
        return this.findUserById(r.insertId);
      } catch (e) { throw wrapDup(e); }
    },
    async findUserByEmail(email) { return toUser((await q('SELECT * FROM users WHERE email = ?', [email]))[0]); },
    async findUserById(id) { return toUser((await q('SELECT * FROM users WHERE id = ?', [id]))[0]); },
    async findUserByGithub(name) { return toUser((await q('SELECT * FROM users WHERE github_username = ?', [String(name).toLowerCase()]))[0]); },
    async listUsers({ role, status } = {}) {
      const w = []; const p = [];
      if (role) { w.push('role = ?'); p.push(role); }
      if (status) { w.push('status = ?'); p.push(status); }
      return (await q(`SELECT * FROM users ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id`, p)).map(toUser);
    },
    async updateUser(id, fields) { await update('users', COLS, id, fields); return this.findUserById(id); },

    async createTeam({ title, abstract, domain, createdBy, memberIds, similarityNote, section, method }) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [r] = await conn.execute(
          'INSERT INTO teams (section, method, title, abstract, domain, similarity_note, created_by) VALUES (?,?,?,?,?,?,?)',
          [section || null, method || null, title, abstract, domain, similarityNote || null, createdBy]);
        for (const uidv of memberIds) await conn.execute('INSERT INTO team_members (team_id, user_id) VALUES (?,?)', [r.insertId, uidv]);
        if (section) {   // running number inside the section; rows are never deleted, so a code is never reused
          const [[c]] = await conn.execute('SELECT COUNT(*) AS n FROM teams WHERE section = ? AND id <= ?', [section, r.insertId]);
          await conn.execute('UPDATE teams SET team_code = ? WHERE id = ?', [`CH-${section}-${String(c.n).padStart(3, '0')}`, r.insertId]);
        }
        await conn.commit();
        return this.getTeam(r.insertId);
      } catch (e) { await conn.rollback(); throw wrapDup(e); } finally { conn.release(); }
    },
    async getTeam(id) { return (await withMembers(await q('SELECT * FROM teams WHERE id = ?', [id])))[0] || null; },
    async getTeamByCode(code) { return (await withMembers(await q('SELECT * FROM teams WHERE team_code = ?', [code])))[0] || null; },
    async listTeams({ status, guideId } = {}) {
      const w = []; const p = [];
      if (status) { w.push('status = ?'); p.push(status); }
      if (guideId) { w.push('guide_id = ?'); p.push(guideId); }
      return withMembers(await q(`SELECT * FROM teams ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id`, p));
    },
    async teamOfStudent(userId) {
      const r = await q('SELECT t.* FROM teams t JOIN team_members m ON m.team_id = t.id WHERE m.user_id = ?', [userId]);
      return (await withMembers(r))[0] || null;
    },
    async updateTeam(id, fields) { await update('teams', TCOLS, id, fields); return this.getTeam(id); },
    async removeMembers(teamId) { await q('DELETE FROM team_members WHERE team_id = ?', [teamId]); },

    async getSettings() {
      const out = {};
      for (const r of await q('SELECT k, v FROM settings')) { try { out[r.k] = JSON.parse(r.v); } catch { /* ignore bad row */ } }
      return out;
    },
    async setSetting(k, v) { await q('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [k, JSON.stringify(v)]); },

    async getEvidence(teamId, reviewId) { return toEvidence((await q('SELECT * FROM review_evidence WHERE team_id = ? AND review_id = ?', [teamId, reviewId]))[0]); },
    async saveEvidence({ teamId, reviewId, data, status = 'draft', verifiedBy = null, verifiedAt = null }) {
      await q(`INSERT INTO review_evidence (team_id, review_id, data, status, verified_by, verified_at) VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE data = VALUES(data), status = VALUES(status), verified_by = VALUES(verified_by), verified_at = VALUES(verified_at), updated_at = CURRENT_TIMESTAMP`,
      [teamId, reviewId, JSON.stringify(data), status, verifiedBy, verifiedAt ? new Date(verifiedAt) : null]);
    },
    async listEvidence() { return (await q('SELECT * FROM review_evidence')).map(toEvidence); },

    async getMarks(teamId, reviewId) { return toMarks((await q('SELECT * FROM review_marks WHERE team_id = ? AND review_id = ?', [teamId, reviewId]))[0]); },
    async saveMarks({ teamId, reviewId, marks, breakdown, remarks, enteredBy }) {
      await q(`INSERT INTO review_marks (team_id, review_id, marks, breakdown, remarks, entered_by) VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE marks = VALUES(marks), breakdown = VALUES(breakdown), remarks = VALUES(remarks), entered_by = VALUES(entered_by), entered_at = CURRENT_TIMESTAMP`,
      [teamId, reviewId, marks, breakdown ? JSON.stringify(breakdown) : null, remarks || null, enteredBy]);
    },
    async listMarks() { return (await q('SELECT * FROM review_marks')).map(toMarks); },

    async setPhoto(userId, mime, buf) {
      await q('INSERT INTO user_photos (user_id, mime, data) VALUES (?,?,?) ON DUPLICATE KEY UPDATE mime = VALUES(mime), data = VALUES(data), updated_at = CURRENT_TIMESTAMP', [userId, mime, buf]);
    },
    async getPhoto(userId) { const r = (await q('SELECT mime, data FROM user_photos WHERE user_id = ?', [userId]))[0]; return r ? { mime: r.mime, data: r.data } : null; },
    async deletePhoto(userId) { await q('DELETE FROM user_photos WHERE user_id = ?', [userId]); },
    async photoIds() { return (await q('SELECT user_id FROM user_photos')).map((r) => r.user_id); },

    async addReset({ userId, tokenHash, expiresAt }) {
      await q('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?', [userId, new Date()]);
      await q('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?,?)', [tokenHash, userId, new Date(expiresAt)]);
    },
    async findReset(tokenHash) { const r = (await q('SELECT * FROM password_resets WHERE token_hash = ?', [tokenHash]))[0]; return r ? { userId: r.user_id, expiresAt: iso(r.expires_at) } : null; },
    async deleteResets(userId) { await q('DELETE FROM password_resets WHERE user_id = ?', [userId]); },

    async addMail({ to, subject, body, sent, error }) {
      await q('INSERT INTO outbox (to_email, subject, body, sent, error) VALUES (?,?,?,?,?)', [to, subject, body, sent ? 1 : 0, error || null]);
    },
    async listMail(limit = 100) {
      const n = Math.max(1, Math.min(500, Number(limit) | 0));
      return (await q(`SELECT * FROM outbox ORDER BY id DESC LIMIT ${n}`)).map((r) => ({
        id: r.id, to: r.to_email, subject: r.subject, body: r.body, sent: !!r.sent, error: r.error, createdAt: iso(r.created_at),
      }));
    },
  };
}
// Columns added after Build 1: older databases get them automatically (existing rows are kept).
const NEW_COLUMNS = [
  ['users', 'github_username', 'VARCHAR(39) NULL UNIQUE'],
  ['teams', 'team_code', 'VARCHAR(16) NULL UNIQUE'],
  ['teams', 'section', 'CHAR(1) NULL'],
  ['teams', 'method', "ENUM('git','viva','manual') NULL"],
  ['teams', 'repo_url', 'VARCHAR(200) NULL'],
  ['review_marks', 'breakdown', 'TEXT NULL'],
];
async function ensureColumns(conn, database) {
  for (const [table, col, ddl] of NEW_COLUMNS) {
    const [rows] = await conn.query('SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?', [database, table, col]);
    if (!rows.length) await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${ddl}`);
  }
}
/**
 * Creates the database (if the MySQL user may) and all tables (if missing), so the
 * first start needs no manual SQL. Safe to run on every start: existing data is kept.
 */
async function ensureDatabase(cfg, schemaSql) {
  if (!/^[A-Za-z0-9_]+$/.test(cfg.database)) throw new Error('DB_NAME may contain only letters, digits and _');
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    ...(cfg.allowPublicKeyRetrieval ? { allowPublicKeyRetrieval: true } : {}),
    multipleStatements: true,
  });
  try {
    try { await conn.query(`CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4`); } catch { /* no privilege: database must already exist */ }
    await conn.query(`USE \`${cfg.database}\``);
    await conn.query(schemaSql);
    await ensureColumns(conn, cfg.database);
    // Build 4 renamed the final review FINAL -> R4 (safe to repeat)
    await conn.query("UPDATE review_marks SET review_id = 'R4' WHERE review_id = 'FINAL'");
    await conn.query("UPDATE review_evidence SET review_id = 'R4' WHERE review_id = 'FINAL'");
  } finally { await conn.end(); }
}
module.exports = { createMysqlRepo, ensureDatabase };
