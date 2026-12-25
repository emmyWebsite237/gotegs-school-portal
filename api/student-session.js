import { createClient } from '@supabase/supabase-js';
import { readCookie, verifySignedToken, clearSessionCookie } from './student-login.js';

export async function confirmStudentSession(req) {
  const token = readCookie(req, 'gotegs_session');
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
