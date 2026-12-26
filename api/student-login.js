import { createClient } from '@supabase/supabase-js';
import { createHmac, timingSafeEqual } from 'crypto';

const BUCKET = 'student-profile-pics';
const COOKIE_NAME = 'gotegs_session';
const SESSION_TTL_SECONDS = 5 * 60 * 60; // 5 hours

function sessionSecret() {
  const s = process.env.STUDENT_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error('Session secret is not configured.');
  return s;
}

export function signStudentSession(payload) {
  const now = Math.floor(Date.now() / 1000);
  const body = {
    sub: String(payload.student_id || '').trim(),
    sec: payload.section === 'sss_students' ? 'sss_students' : 'jss_students',
    cls: String(payload.class || '').trim(),
    dept: payload.dept ? String(payload.dept).trim() : null,
    name: String(payload.full_name || '').trim(),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const raw = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = createHmac('sha256', sessionSecret()).update(raw).digest('base64url');
  return `${raw}.${sig}`;
}

export function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`
  );
}

export function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
  );
}

export function readCookie(req, name) {
  const header = String(req.headers?.cookie || '');
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function verifySignedToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [raw, sig] = parts;
    const expected = createHmac('sha256', sessionSecret()).update(raw).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!payload?.sub || !payload?.sec) return null;
    if (!Number.isFinite(payload.exp) || payload.exp <= now) return null;
    if (!Number.isFinite(payload.iat) || payload.iat > now + 60) return null;
    return payload;
  } catch {
    return null;
  }
}

async function getProfilePathAndUrl(supabase, table, studentId, pin) {
  const q = await supabase.from(table).select('profile_pic_path').eq('student_id', studentId).eq('pin', pin).maybeSingle();
  if (q.error) {
    if (String(q.error.message || '').toLowerCase().includes('profile_pic_path')) return { path: null, url: null };
    throw q.error;
  }
  const path = q.data?.profile_pic_path || null;
  if (!path) return { path: null, url: null };
  const signed = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 24 * 7);
  return { path, url: signed.error ? null : (signed.data?.signedUrl || null) };
}

export async function confirmStudentSession(req) {
  const token = readCookie(req, COOKIE_NAME);
  if (!token) return null;
  const payload = verifySignedToken(token);
  if (!payload) return null;
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const table = payload.sec === 'sss_students' ? 'sss_students' : 'jss_students';
  const selectCols = table === 'sss_students' ? 'student_id, full_name, class, dept' : 'student_id, full_name, class';
  const { data, error } = await supabase
    .from(table)
    .select(selectCols)
    .eq('student_id', payload.sub)
    .maybeSingle();

  if (error || !data) return null;
  return {
    student_id: data.student_id,
    full_name: data.full_name,
    class: data.class,
    dept: data.dept || null,
    section: table,
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (String(req.query?.mode || '') === 'session') {
    if (req.method === 'POST' || req.method === 'DELETE') {
      clearSessionCookie(res);
      return res.status(200).json({ authenticated: false, logged_out: true });
    }
    const student = await confirmStudentSession(req);
    if (!student) {
      return res.status(401).json({ authenticated: false, error: 'Active student session required.' });
    }
    return res.status(200).json({ authenticated: true, student });
  }
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel's Environment Variables." });
    }
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    let studentId = '';
    let pin = '';
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      studentId = String(body.student_id || '').trim();
      pin = String(body.pin || '').trim();
    } else {
      studentId = String(req.query?.student_id || '').trim();
      pin = String(req.query?.pin || '').trim();
    }
    if (!studentId || !pin) return res.status(400).json({ error: 'Missing Student ID or PIN.' });

    let student = null;
    let section = null;
    const { data: jssMatch, error: jssError } = await supabase
      .from('jss_students')
      .select('full_name,class,student_id')
      .eq('student_id', studentId)
      .eq('pin', pin)
      .maybeSingle();
    if (jssError) throw jssError;
    if (jssMatch) {
      student = jssMatch;
      section = 'jss_students';
    } else {
      const { data: sssMatch, error: sssError } = await supabase
        .from('sss_students')
        .select('full_name,class,dept,student_id')
        .eq('student_id', studentId)
        .eq('pin', pin)
        .maybeSingle();
      if (sssError) throw sssError;
      if (sssMatch) {
        student = sssMatch;
        section = 'sss_students';
      }
    }
    if (!student) return res.status(404).json({ error: 'Student ID or PIN not recognized.' });

    const { data: settings, error: settingsError } = await supabase
      .from('admin_portal')
      .select('year')
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (settingsError || !settings?.year) {
      return res.status(503).json({ error: 'The school year has not been configured by the admin yet.' });
    }

    const token = signStudentSession({
      student_id: student.student_id,
      section,
      class: student.class,
      dept: student.dept || null,
      full_name: student.full_name,
    });
    setSessionCookie(res, token);

    const profile = await getProfilePathAndUrl(supabase, section, studentId, pin);
    return res.status(200).json({
      full_name: student.full_name,
      class: student.class,
      dept: student.dept || null,
      year: settings.year,
      section,
      profile_pic_url: profile.url,
      has_profile_pic: !!profile.path,
      session_verified: true,
    });
  } catch (err) {
    console.error('student-login error:', err);
    return res.status(500).json({ error: 'Server error: ' + err.message });
  }
}
