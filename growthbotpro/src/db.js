const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');

const FILE = path.join(__dirname, '../data/db.json');

function load() {
  try {
    if (!fs.existsSync(FILE)) {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      const empty = { users: [], logs: [] };
      fs.writeFileSync(FILE, JSON.stringify(empty, null, 2));
      return empty;
    }
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (e) {
    console.error('DB load error:', e);
    return { users: [], logs: [] };
  }
}

function save(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

// ── Users ─────────────────────────────────────────────────

function getUsers() {
  return load().users;
}

function getUserById(id) {
  return load().users.find(u => u.id === id) || null;
}

function getUserByEmail(email) {
  return load().users.find(u => u.email === email.toLowerCase()) || null;
}

async function createUser(email, password) {
  const data = load();
  if (data.users.find(u => u.email === email.toLowerCase())) {
    return { error: 'Email already registered' };
  }
  const hashed = await bcrypt.hash(password, 10);
  const user = {
    id: uuid(),
    email: email.toLowerCase(),
    password: hashed,
    discordId: '',
    servers: [],
    active: true,
    createdAt: new Date().toISOString()
  };
  data.users.push(user);
  save(data);
  return user;
}

async function verifyPassword(email, password) {
  const user = getUserByEmail(email);
  if (!user) return null;
  const match = await bcrypt.compare(password, user.password);
  return match ? user : null;
}

function updateUser(id, updates) {
  const data = load();
  const idx = data.users.findIndex(u => u.id === id);
  if (idx === -1) return null;
  data.users[idx] = { ...data.users[idx], ...updates };
  save(data);
  return data.users[idx];
}

function deleteUser(id) {
  const data = load();
  data.users = data.users.filter(u => u.id !== id);
  save(data);
}

// ── Servers (per user) ────────────────────────────────────

function addServerToUser(userId, guildId, name) {
  const data = load();
  const user = data.users.find(u => u.id === userId);
  if (!user) return { error: 'User not found' };
  if (user.servers.find(s => s.guildId === guildId)) {
    return { error: 'Server already added' };
  }
  const server = { guildId, name, active: true, addedAt: new Date().toISOString() };
  user.servers.push(server);
  save(data);
  return server;
}

function removeServerFromUser(userId, guildId) {
  const data = load();
  const user = data.users.find(u => u.id === userId);
  if (!user) return;
  user.servers = user.servers.filter(s => s.guildId !== guildId);
  save(data);
}

function toggleUserServer(userId, guildId) {
  const data = load();
  const user = data.users.find(u => u.id === userId);
  if (!user) return null;
  const server = user.servers.find(s => s.guildId === guildId);
  if (server) server.active = !server.active;
  save(data);
  return server;
}

// Find ALL active users watching a specific guild
function getUsersWatchingGuild(guildId) {
  return load().users.filter(u =>
    u.active &&
    u.discordId &&
    u.servers.some(s => s.guildId === guildId && s.active)
  );
}

// ── Logs ──────────────────────────────────────────────────

function addLog(entry) {
  const data = load();
  data.logs.unshift({ ...entry, timestamp: new Date().toISOString() });
  if (data.logs.length > 1000) data.logs = data.logs.slice(0, 1000);
  save(data);
}

function getLogs(userId = null, limit = 100) {
  const logs = load().logs;
  if (userId) return logs.filter(l => l.userId === userId).slice(0, limit);
  return logs.slice(0, limit);
}

// ── Stats ─────────────────────────────────────────────────

function getAdminStats() {
  const data = load();
  const today = new Date().toDateString();
  return {
    totalUsers: data.users.length,
    activeUsers: data.users.filter(u => u.active).length,
    totalServers: data.users.reduce((sum, u) => sum + u.servers.length, 0),
    totalJoins: data.logs.length,
    todayJoins: data.logs.filter(l => new Date(l.timestamp).toDateString() === today).length
  };
}

function getUserStats(userId) {
  const user = getUserById(userId);
  if (!user) return null;
  const logs = getLogs(userId, 1000);
  const today = new Date().toDateString();
  return {
    totalServers: user.servers.length,
    activeServers: user.servers.filter(s => s.active).length,
    totalJoins: logs.length,
    todayJoins: logs.filter(l => new Date(l.timestamp).toDateString() === today).length
  };
}

module.exports = {
  getUsers, getUserById, getUserByEmail,
  createUser, verifyPassword, updateUser, deleteUser,
  addServerToUser, removeServerFromUser, toggleUserServer,
  getUsersWatchingGuild,
  addLog, getLogs,
  getAdminStats, getUserStats
};
