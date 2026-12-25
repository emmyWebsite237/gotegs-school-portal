import fs from 'fs';
import path from 'path';
import { createHmac, timingSafeEqual } from 'crypto';
import { confirmStudentSession } from './student-session.js';
import { readCookie } from './student-login.js';

function verifyAdminCookie(req) {
  try {
    const token = readCookie(req, 'gotegs_admin_session') || String(req.headers?.['x-admin-token'] || '');
    if (!token) return false;
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
    const secret = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return false;
    const expected = createHmac('sha256', secret).update(parts[0]).digest('base64url');
    const a = Buffer.from(parts[1]);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    return payload?.sub === 'gotegs-admin' && Number.isFinite(payload.exp) && payload.exp > now;
  } catch {
    return false;
  }
}

function sanitizeNotePath(rawPath) {
  const cleaned = String(rawPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || cleaned.includes('\0')) return null;
  if (!/^[a-z0-9/_-]+\.html$/i.test(cleaned)) return null;
  return cleaned;
}

function resolveNoteFile(relPath) {
  const roots = [
    path.join(process.cwd(), 'protected-notes'),
    path.join(process.cwd(), 'lesson-notes'),
  ];
  for (const root of roots) {
    const full = path.resolve(root, relPath);
    if (!full.startsWith(root + path.sep)) continue;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  }
  return null;
}

function injectTopicReader(html, relPath) {
  // Only inject the separated single-topic reader on subject lesson note pages (not term index listings)
  if (!html.includes('note-week-section') && !html.includes('id="noteDocument"')) {
    return html;
  }
  const headInject = `\n  <link rel="preconnect" href="https://fonts.googleapis.com" />\n  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n  <link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600;6..72,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />\n  <link rel="stylesheet" href="/assets/css/gotegs-topic-reader.css" />\n`;
  const bodyInject = `\n  <script src="/assets/js/gotegs-topic-reader.js" data-note-key="${relPath}" defer></script>\n`;
  let out = html.includes('</head>') ? html.replace('</head>', headInject + '</head>') : headInject + html;
  out = out.includes('</body>') ? out.replace('</body>', bodyInject + '</body>') : out + bodyInject;
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const rawPath = String(req.query?.path || '').trim() || 'index.html';
  const relPath = sanitizeNotePath(rawPath.endsWith('/') ? rawPath + 'index.html' : rawPath);

  if (!relPath) {
    return res.status(400).send('Invalid lesson note path.');
  }

  // Strictly verify an active confirmed server session (student in Supabase OR signed admin cookie)
  const student = await confirmStudentSession(req);
  const isAdmin = !student && verifyAdminCookie(req);

  if (!student && !isAdmin) {
    const wantsJson = String(req.headers?.accept || '').includes('application/json');
    if (wantsJson) {
      return res.status(401).json({ error: 'Authentication required to view lesson notes.' });
    }
    const nextUrl = `/lesson-notes/${relPath}`;
    return res.redirect(302, `/student/index.html?reason=login_required&next=${encodeURIComponent(nextUrl)}`);
  }

  const filePath = resolveNoteFile(relPath);
  if (!filePath) {
    return res.status(404).send('Lesson note not found.');
  }

  let html = fs.readFileSync(filePath, 'utf8');
  html = injectTopicReader(html, relPath);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
}
