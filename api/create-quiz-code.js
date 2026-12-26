import { createClient } from '@supabase/supabase-js'
import { createHmac, timingSafeEqual } from 'crypto'

function verifyToken(token) {
  try {
    const secret = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!token || !secret) return false;
    const [raw, sig] = String(token).split('.'); if (!raw || !sig) return false;
    const expected = createHmac('sha256', secret).update(raw).digest('base64url');
    if (Buffer.byteLength(sig) !== Buffer.byteLength(expected)) return false;
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
    const p = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    return p.sub === 'gotegs-admin' && Number(p.exp) > Math.floor(Date.now()/1000);
  } catch { return false; }
}

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no O/0/I/1 to avoid confusion
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function cleanQuestion(q, orderIndex) {
  return {
    question: String(q?.question || '').trim(),
    option_a: String(q?.option_a || '').trim(),
    option_b: String(q?.option_b || '').trim(),
    option_c: q?.option_c ? String(q.option_c).trim() : null,
    option_d: q?.option_d ? String(q.option_d).trim() : null,
    correct_option: ['a', 'b', 'c', 'd'].includes(q?.correct_option) ? q.correct_option : null,
    explanation: q?.explanation ? String(q.explanation).trim() : null,
    order_index: orderIndex,
  };
}

function validateQuizPayload(body) {
  const title = String(body?.title || '').trim();
  const subject = String(body?.subject || '').trim();
  const questions = Array.isArray(body?.questions) ? body.questions : [];
  if (!title || !questions.length) return 'A title and at least one question are required.';
  if (!subject) return 'A subject is required.';
  for (const q of questions) {
    if (!String(q?.question || '').trim() || !String(q?.option_a || '').trim() || !String(q?.option_b || '').trim() || !['a','b','c','d'].includes(q?.correct_option)) {
      return 'Every question needs text, options A and B, and a valid correct answer.';
    }
  }
  return null;
}

async function handleListQuizCodes(req, res) {
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel's Environment Variables." });
    }
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!verifyToken(token)) return res.status(401).json({ error: 'Admin session expired. Log in again.' });
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const id = req.query?.id ? String(req.query.id) : '';

    if (req.method === 'GET') {
      if (id) {
        const { data: quiz, error: quizError } = await supabase.from('quiz_codes').select('*').eq('id', id).maybeSingle();
        if (quizError) throw quizError;
        if (!quiz) return res.status(404).json({ error: 'Quiz test not found.' });
        const { data: questions, error: qError } = await supabase
          .from('quiz_code_questions')
          .select('id, question, option_a, option_b, option_c, option_d, correct_option, explanation, order_index')
          .eq('quiz_code_id', quiz.id)
          .order('order_index', { ascending: true });
        if (qError) throw qError;
        return res.status(200).json({ quiz, questions: questions || [] });
      }
      const { data: quizzes, error } = await supabase.from('quiz_codes').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      const withCounts = await Promise.all((quizzes || []).map(async (q) => {
        const { count } = await supabase.from('quiz_code_attempts').select('*', { count: 'exact', head: true }).eq('quiz_code_id', q.id);
        const { count: questionCount } = await supabase.from('quiz_code_questions').select('*', { count: 'exact', head: true }).eq('quiz_code_id', q.id);
        return { ...q, attempt_count: count || 0, question_count: questionCount || 0 };
      }));
      return res.status(200).json({ quizzes: withCounts });
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      const errorMessage = validateQuizPayload(body);
      if (errorMessage) return res.status(400).json({ error: errorMessage });
      const targetId = String(body.id || id || '');
      if (!targetId) return res.status(400).json({ error: 'Missing quiz test ID.' });
      const { data: existing, error: existingError } = await supabase.from('quiz_codes').select('id, code').eq('id', targetId).maybeSingle();
      if (existingError) throw existingError;
      if (!existing) return res.status(404).json({ error: 'Quiz test not found.' });

      const isLibrary = body.library_visible !== false;
      const cleanSubject = String(body.subject || '').trim() || 'General Practice';
      let storedClass = String(body.class_restriction || '').trim() || null;
      let storedAttempts = Number(body.attempts_allowed) || 1;
      let storedSeconds = body.time_limit_seconds == null || body.time_limit_seconds === '' ? null : Number(body.time_limit_seconds);
      let storedMinutes = body.time_limit_minutes == null || body.time_limit_minutes === '' ? null : Number(body.time_limit_minutes);
      if (isLibrary) {
        storedClass = null;
        storedAttempts = null;
        if (cleanSubject.toLowerCase() !== 'mathematics') {
          storedSeconds = body.questions.length * 15;
          storedMinutes = Math.ceil(storedSeconds / 60);
        } else if (storedSeconds == null && storedMinutes != null) {
          storedSeconds = storedMinutes * 60;
        }
      }
      const { data: quiz, error: updateError } = await supabase
        .from('quiz_codes')
        .update({
          title: String(body.title).trim(), subject: cleanSubject, class_restriction: storedClass,
          time_limit_minutes: storedMinutes, time_limit_seconds: storedSeconds, attempts_allowed: storedAttempts,
          show_answers_after: body.show_answers_after !== false, expires_at: body.expires_at || null, library_visible: isLibrary,
        })
        .eq('id', targetId).select().single();
      if (updateError) throw updateError;
      const { error: deleteQuestionsError } = await supabase.from('quiz_code_questions').delete().eq('quiz_code_id', targetId);
      if (deleteQuestionsError) throw deleteQuestionsError;
      const rows = body.questions.map(cleanQuestion).map((q, index) => ({ quiz_code_id: targetId, ...q, order_index: index }));
      const { error: insertQuestionsError } = await supabase.from('quiz_code_questions').insert(rows);
      if (insertQuestionsError) throw insertQuestionsError;
      return res.status(200).json({ quiz, code: existing.code });
    }

    if (req.method === 'DELETE') {
      const targetId = String(id || req.body?.id || '');
      if (!targetId) return res.status(400).json({ error: 'Missing quiz test ID.' });
      const { data: existing, error: existingError } = await supabase.from('quiz_codes').select('id, code, title').eq('id', targetId).maybeSingle();
      if (existingError) throw existingError;
      if (!existing) return res.status(404).json({ error: 'Quiz test not found.' });
      const { error: attemptsError } = await supabase.from('quiz_code_attempts').delete().eq('quiz_code_id', targetId);
      if (attemptsError) throw attemptsError;
      const { error: questionsError } = await supabase.from('quiz_code_questions').delete().eq('quiz_code_id', targetId);
      if (questionsError) throw questionsError;
      const { error: quizError } = await supabase.from('quiz_codes').delete().eq('id', targetId);
      if (quizError) throw quizError;
      return res.status(200).json({ deleted: true, code: existing.code, title: existing.title });
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('list-quiz-codes error:', err);
    return res.status(500).json({ error: 'Server error: ' + (err?.message || 'Unknown error') });
  }
}

export default async function handler(req, res) {
  if (String(req.query?.action || '') === 'list' || req.method === 'GET' || req.method === 'PUT' || req.method === 'DELETE') {
    return handleListQuizCodes(req, res);
  }
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: "Method not allowed." });
    }

    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel's Environment Variables." });
    }

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!verifyToken(token)) return res.status(401).json({ error: 'Admin session expired. Log in again.' });
    const {
      title, subject, class_restriction, time_limit_minutes, time_limit_seconds, attempts_allowed,
      show_answers_after, expires_at, library_visible, questions,
    } = req.body || {};

    if (!title || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ error: "A title and at least one question are required." });
    }

    for (const q of questions) {
      if (!q.question || !q.option_a || !q.option_b || !q.correct_option) {
        return res.status(400).json({ error: "Every question needs text, at least options A and B, and a correct answer selected." });
      }
    }

    // Generate a unique code, retrying on the rare collision
    let code = randomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: existing } = await supabase.from('quiz_codes').select('id').eq('code', code).maybeSingle();
      if (!existing) break;
      code = randomCode();
    }

    const isLibrary = library_visible !== false;
    const cleanSubject = String(subject || '').trim() || 'General Practice';
    let storedClass = class_restriction || null;
    let storedAttempts = Number(attempts_allowed) || 1;
    let storedSeconds = time_limit_seconds == null || time_limit_seconds === '' ? null : Number(time_limit_seconds);
    let storedMinutes = time_limit_minutes == null || time_limit_minutes === '' ? null : Number(time_limit_minutes);

    if (isLibrary) {
      // Practice-library quizzes are open to every class and can be repeated without limit.
      storedClass = null;
      storedAttempts = null;
      if (cleanSubject.toLowerCase() !== 'mathematics') {
        storedSeconds = questions.length * 15;
        storedMinutes = Math.ceil(storedSeconds / 60);
      } else if (storedSeconds == null && storedMinutes != null) {
        storedSeconds = storedMinutes * 60;
      }
    }

    const { data: quiz, error: quizError } = await supabase
      .from('quiz_codes')
      .insert({
        code,
        title,
        subject: cleanSubject,
        class_restriction: storedClass,
        time_limit_minutes: storedMinutes,
        time_limit_seconds: storedSeconds,
        attempts_allowed: storedAttempts,
        show_answers_after: show_answers_after !== false,
        expires_at: expires_at || null,
        library_visible: isLibrary,
      })
      .select()
      .single();

    if (quizError) throw quizError;

    const rows = questions.map((q, i) => ({
      quiz_code_id: quiz.id,
      question: q.question,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c || null,
      option_d: q.option_d || null,
      correct_option: q.correct_option,
      explanation: q.explanation ? String(q.explanation).trim() : null,
      order_index: i,
    }));

    const { error: qError } = await supabase.from('quiz_code_questions').insert(rows);
    if (qError) throw qError;

    return res.status(200).json({ code });
  } catch (err) {
    console.error("create-quiz-code error:", err);
    return res.status(500).json({ error: "Server error: " + err.message });
  }
}
