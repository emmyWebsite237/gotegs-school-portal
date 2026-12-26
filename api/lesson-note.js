import fs from 'fs';
import path from 'path';
import { createHmac, timingSafeEqual } from 'crypto';
import { confirmStudentSession, readCookie } from './student-login.js';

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
  const fontsAndCss = `\n  <link rel="preconnect" href="https://fonts.googleapis.com" />\n  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n  <link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600;6..72,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />\n  <link rel="stylesheet" href="/assets/css/portal.css" />\n  <link rel="stylesheet" href="/assets/css/gotegs-topic-reader.css" />\n  <style>.portal-nav-svg{width:18px;height:18px;flex-shrink:0}.portal-brand-logo{width:34px;height:34px;object-fit:contain}.portal-logout-btn svg{width:16px;height:16px;flex-shrink:0}body.student-shell-page .page-container,body.student-shell-page .gtr-wrap{margin-left:var(--portal-rail-width,250px)!important;width:calc(100% - var(--portal-rail-width,250px))!important;max-width:none!important;box-sizing:border-box}@media(max-width:960px){body.student-shell-page .page-container,body.student-shell-page .gtr-wrap{margin-left:0!important;width:100%!important;padding-left:1rem!important;padding-right:1rem!important;padding-bottom:5.5rem!important}}</style>\n`;
  // Subject note page -> inject full Topic Hub + Single-Topic Reader
  if (html.includes('note-week-section') || html.includes('id="noteDocument"')) {
    const bodyInject = `\n  <script src="/assets/js/gotegs-topic-reader.js" data-note-key="${relPath}" defer></script>\n`;
    let out = html.includes('</head>') ? html.replace('</head>', fontsAndCss + '</head>') : fontsAndCss + html;
    out = out.includes('</body>') ? out.replace('</body>', bodyInject + '</body>') : out + bodyInject;
    return out;
  }
  // Term listing page -> apply matching warm ivory-paper & forest-green style
  if (html.includes('notes-table')) {
    const termStyle = `\n  <style>body{background:#f7f4ee!important;color:#17201c!important;font-family:'Inter',system-ui,sans-serif!important}.page-container{max-width:980px;margin:1.75rem auto;padding:2rem;background:#fff;border:1px solid #dfd9cc;border-radius:16px;box-shadow:0 8px 24px rgba(20,40,28,.04)}.page-container h1{font-family:'Newsreader',Georgia,serif;color:#14532d;margin:.4rem 0 .6rem}.notes-table{width:100%;border-collapse:collapse;margin-top:1.25rem}.notes-table th{background:#ebf4ee;color:#14532d;text-align:left;padding:.8rem 1rem;border-bottom:2px solid #cce0d4;font-size:.82rem;text-transform:uppercase;letter-spacing:.04em}.notes-table td{padding:.85rem 1rem;border-bottom:1px solid #ece7dc}.btn-note-view{display:inline-flex;align-items:center;gap:.4rem;padding:.45rem .95rem;border-radius:8px;background:#14532d;color:#fff!important;text-decoration:none;font-size:.84rem;font-weight:600}.btn-note-view:hover{background:#1d6b3c}</style>\n`;
    return html.includes('</head>') ? html.replace('</head>', fontsAndCss + termStyle + '</head>') : fontsAndCss + termStyle + html;
  }
  return html;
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
    if (req.method === 'HEAD') {
      return res.status(401).end();
    }
    const wantsJson = String(req.headers?.accept || '').includes('application/json');
    if (wantsJson) {
      return res.status(401).json({ error: 'Authentication required to view lesson notes.' });
    }
    const nextUrl = `/lesson-notes/${relPath}`;
    return res.redirect(302, `/student/index.html?reason=login_required&next=${encodeURIComponent(nextUrl)}`);
  }

  const filePath = resolveNoteFile(relPath);
  if (!filePath) {
    return req.method === 'HEAD' ? res.status(404).end() : res.status(404).send('Lesson note not found.');
  }

  if (req.method === 'HEAD') {
    return res.status(200).end();
  }

  let html = fs.readFileSync(filePath, 'utf8');
  html = injectTopicReader(html, relPath);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
}
