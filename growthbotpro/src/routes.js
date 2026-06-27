const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./db');

const router = express.Router();

const sessionMiddleware = session({
  secret: process.env.SESSION_SECRET || 'secret_change_this',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
});

function requireUser(req, res, next) {
  if (req.session?.userId) return next();
  res.redirect('/login');
}
function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) return next();
  res.status(403).json({ error: 'Admin only' });
}
function requireUserApi(req, res, next) {
  if (req.session?.userId) return next();
  res.status(401).json({ error: 'Not logged in' });
}

// ── Pages ─────────────────────────────────────────────────

router.get('/', requireUser, (req, res) => {
  if (req.session.isAdmin) return res.redirect('/admin');
  res.sendFile(path.join(__dirname, '../public/client/dashboard.html'));
});

router.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/shared/login.html'));
});

router.get('/signup', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/shared/signup.html'));
});

router.get('/admin', (req, res) => {
  if (!req.session.isAdmin) return res.redirect('/login');
  res.sendFile(path.join(__dirname, '../public/admin/dashboard.html'));
});

// ── Auth Routes ───────────────────────────────────────────

router.post('/api/signup', express.json(), async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const result = await db.createUser(email, password);
  if (result.error) return res.status(400).json({ error: result.error });

  req.session.userId = result.id;
  req.session.isAdmin = false;
  res.json({ success: true });
});

router.post('/api/login', express.json(), async (req, res) => {
  const { email, password } = req.body;

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@growthbot.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';

  if (email.toLowerCase() === adminEmail.toLowerCase() && password === adminPassword) {
    req.session.isAdmin = true;
    req.session.userId = 'admin';
    return res.json({ success: true, isAdmin: true });
  }

  const user = await db.verifyPassword(email, password);
  if (!user) return res.status(401).json({ error: 'Wrong email or password' });
  if (!user.active) return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });

  req.session.userId = user.id;
  req.session.isAdmin = false;
  res.json({ success: true, isAdmin: false });
});

router.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// ── Client API ────────────────────────────────────────────

router.get('/api/me', requireUserApi, (req, res) => {
  const user = db.getUserById(req.session.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { password, ...safe } = user;
  res.json(safe);
});

router.post('/api/me/discord', requireUserApi, express.json(), (req, res) => {
  const { discordId } = req.body;
  if (!discordId) return res.status(400).json({ error: 'Discord ID required' });
  const user = db.updateUser(req.session.userId, { discordId: discordId.trim() });
  res.json({ success: true, discordId: user.discordId });
});

router.get('/api/me/servers', requireUserApi, (req, res) => {
  const user = db.getUserById(req.session.userId);
  res.json(user?.servers || []);
});

router.post('/api/me/servers', requireUserApi, express.json(), (req, res) => {
  const { guildId, name } = req.body;
  if (!guildId || !name) return res.status(400).json({ error: 'Server ID and Name required' });
  const result = db.addServerToUser(req.session.userId, guildId.trim(), name.trim());
  if (result.error) return res.status(400).json({ error: result.error });
  res.json({ success: true, server: result });
});

router.delete('/api/me/servers/:guildId', requireUserApi, (req, res) => {
  db.removeServerFromUser(req.session.userId, req.params.guildId);
  res.json({ success: true });
});

router.patch('/api/me/servers/:guildId/toggle', requireUserApi, (req, res) => {
  const server = db.toggleUserServer(req.session.userId, req.params.guildId);
  res.json({ success: true, server });
});

router.get('/api/me/logs', requireUserApi, (req, res) => {
  const logs = db.getLogs(req.session.userId);
  res.json(logs);
});

router.get('/api/me/stats', requireUserApi, (req, res) => {
  const stats = db.getUserStats(req.session.userId);
  res.json(stats);
});

// ── Admin API ─────────────────────────────────────────────

router.get('/api/admin/users', requireAdmin, (req, res) => {
  const users = db.getUsers().map(({ password, ...u }) => u);
  res.json(users);
});

router.patch('/api/admin/users/:id/toggle', requireAdmin, (req, res) => {
  const user = db.getUserById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const updated = db.updateUser(req.params.id, { active: !user.active });
  res.json({ success: true, active: updated.active });
});

router.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  db.deleteUser(req.params.id);
  res.json({ success: true });
});

router.get('/api/admin/stats', requireAdmin, (req, res) => {
  res.json(db.getAdminStats());
});

router.get('/api/admin/logs', requireAdmin, (req, res) => {
  res.json(db.getLogs(null, 200));
});

module.exports = { router, sessionMiddleware };
