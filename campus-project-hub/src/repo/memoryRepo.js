'use strict';
// In-memory repository: used by the automated tests and by `npm run dev` (no database needed).
// It implements exactly the same async interface as mysqlRepo.js.
function createMemoryRepo() {
  const users = []; const teams = []; const members = []; const mail = [];
  const settings = {}; const evidence = []; const marks = []; const photos = new Map(); const resets = [];
  let uid = 1; let tid = 1; let mailId = 1;
  const clone = (o) => (o == null ? o : structuredClone(o));
  const now = () => new Date().toISOString();
  const view = (t) => ({
    ...t,
    members: members.filter((m) => m.teamId === t.id).map((m) => {
      const u = users.find((x) => x.id === m.userId);
      return { id: u.id, name: u.name, email: u.email, githubUsername: u.githubUsername || null };
    }),
  });
  return {
    async addUser(u) {
      if (users.some((x) => x.email === u.email)) throw Object.assign(new Error('duplicate'), { code: 'DUP' });
      const row = { status: 'pending', mustChangePassword: false, githubUsername: null, approvedBy: null, approvedAt: null, createdAt: now(), ...u, id: uid++ };
      users.push(row);
      return clone(row);
    },
    async findUserByEmail(email) { return clone(users.find((u) => u.email === email)); },
    async findUserById(id) { return clone(users.find((u) => u.id === id)); },
    async findUserByGithub(name) { return clone(users.find((u) => u.githubUsername && u.githubUsername.toLowerCase() === String(name).toLowerCase())); },
    async listUsers({ role, status } = {}) {
      return users.filter((u) => (!role || u.role === role) && (!status || u.status === status)).map(clone);
    },
    async updateUser(id, fields) { Object.assign(users.find((u) => u.id === id), fields); return clone(users.find((u) => u.id === id)); },

    async createTeam({ title, abstract, domain, createdBy, memberIds, similarityNote, section, method }) {
      for (const userId of memberIds) if (members.some((m) => m.userId === userId)) throw Object.assign(new Error('duplicate'), { code: 'DUP' });
      const id = tid++;
      const seq = teams.filter((t) => t.section === section).length + 1;
      const row = { id, teamCode: section ? `CH-${section}-${String(seq).padStart(3, '0')}` : null, section: section || null, method: method || null,
        repoUrl: null, title, abstract, domain, status: 'pending', similarityNote: similarityNote || null,
        reviewNote: null, createdBy, reviewedBy: null, guideId: null, createdAt: now() };
      teams.push(row);
      for (const userId of memberIds) members.push({ teamId: id, userId });
      return clone(view(row));
    },
    async getTeam(id) { const t = teams.find((x) => x.id === id); return t ? clone(view(t)) : null; },
    async getTeamByCode(code) { const t = teams.find((x) => x.teamCode === code); return t ? clone(view(t)) : null; },
    async listTeams({ status, guideId } = {}) {
      return teams.filter((t) => (!status || t.status === status) && (!guideId || t.guideId === guideId)).map((t) => clone(view(t)));
    },
    async teamOfStudent(userId) {
      const m = members.find((x) => x.userId === userId);
      return m ? clone(view(teams.find((t) => t.id === m.teamId))) : null;
    },
    async updateTeam(id, fields) { Object.assign(teams.find((t) => t.id === id), fields); return this.getTeam(id); },
    async removeMembers(teamId) {
      for (let i = members.length - 1; i >= 0; i--) if (members[i].teamId === teamId) members.splice(i, 1);
    },

    async getSettings() { return clone(settings); },
    async setSetting(k, v) { settings[k] = clone(v); },

    async getEvidence(teamId, reviewId) { return clone(evidence.find((e) => e.teamId === teamId && e.reviewId === reviewId)) || null; },
    async saveEvidence({ teamId, reviewId, data, status = 'draft', verifiedBy = null, verifiedAt = null }) {
      let e = evidence.find((x) => x.teamId === teamId && x.reviewId === reviewId);
      if (!e) { e = { teamId, reviewId }; evidence.push(e); }
      Object.assign(e, { data: clone(data), status, verifiedBy, verifiedAt, updatedAt: now() });
    },
    async listEvidence() { return evidence.map(clone); },

    async getMarks(teamId, reviewId) { return clone(marks.find((m) => m.teamId === teamId && m.reviewId === reviewId)) || null; },
    async saveMarks({ teamId, reviewId, marks: value, breakdown, remarks, enteredBy }) {
      let m = marks.find((x) => x.teamId === teamId && x.reviewId === reviewId);
      if (!m) { m = { teamId, reviewId }; marks.push(m); }
      Object.assign(m, { marks: value, breakdown: clone(breakdown) || null, remarks: remarks || null, enteredBy, enteredAt: now() });
    },
    async listMarks() { return marks.map(clone); },

    async setPhoto(userId, mime, buf) { photos.set(userId, { mime, data: Buffer.from(buf) }); },
    async getPhoto(userId) { const p = photos.get(userId); return p ? { mime: p.mime, data: p.data } : null; },
    async deletePhoto(userId) { photos.delete(userId); },
    async photoIds() { return [...photos.keys()]; },

    async addReset({ userId, tokenHash, expiresAt }) {
      for (let i = resets.length - 1; i >= 0; i--) if (resets[i].userId === userId) resets.splice(i, 1);
      resets.push({ userId, tokenHash, expiresAt });
    },
    async findReset(tokenHash) { return clone(resets.find((r) => r.tokenHash === tokenHash)) || null; },
    async deleteResets(userId) { for (let i = resets.length - 1; i >= 0; i--) if (resets[i].userId === userId) resets.splice(i, 1); },

    async addMail({ to, subject, body, sent, error }) {
      mail.push({ id: mailId++, to, subject, body, sent: !!sent, error: error || null, createdAt: now() });
    },
    async listMail(limit = 100) { return mail.slice(-limit).reverse().map(clone); },
  };
}
module.exports = { createMemoryRepo };
