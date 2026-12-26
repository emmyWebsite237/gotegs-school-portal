import { createClient } from '@supabase/supabase-js'
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { confirmStudentSession } from './student-login.js';

const VAULT_DIR = path.join(process.cwd(), 'quizzes-vault');
const VAULT_KEY = process.env.QUIZ_VAULT_KEY || 'gotegs-github-quiz-vault-v1-2026';

function computeVaultAnswerToken(quizId, questionId, optionIndex) {
  const salt = `gtv1:${quizId}:${questionId}:${optionIndex}`;
  let h1 = 0x811c9dc5;
  for (let i = 0; i < salt.length; i++) {
    h1 ^= salt.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  let h2 = 0x5a5a5a5a;
  for (let i = salt.length - 1; i >= 0; i--) {
    h2 ^= salt.charCodeAt(i);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `gt_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function xorVaultBuffer(buf) {
  const keyBuf = Buffer.from(VAULT_KEY, 'utf8');
  const out = Buffer.alloc(buf.length);
  for (let i = 0; i < buf.length; i++) {
    out[i] = buf[i] ^ keyBuf[i % keyBuf.length] ^ ((i * 31) & 0xff);
  }
  return out;
}

function decodeVaultFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw.startsWith('GTQV1.')) throw new Error('Corrupt vault quiz format.');
  const deflated = xorVaultBuffer(Buffer.from(raw.slice(6), 'base64'));
  return JSON.parse(zlib.inflateSync(deflated).toString('utf8'));
}

async function handleVaultQuiz(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!fs.existsSync(VAULT_DIR)) return res.status(200).json({ quizzes: [] });
    const student = await confirmStudentSession(req);
    const idParam = String(req.query?.id || '').trim().replace(/[^a-z0-9_-]/gi, '');

    if (req.method === 'GET' && !idParam) {
      const indexFile = path.join(VAULT_DIR, 'index.json');
      const list = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : [];
      if (student && student.class) {
        const clsNorm = student.class.replace(/\s+/g, '').toUpperCase();
        const filtered = list.filter(item => {
          const itemCls = String(item.class || '').replace(/\s+/g, '').toUpperCase();
          return !itemCls || itemCls === 'ALL' || itemCls === clsNorm || (clsNorm.startsWith('SSS') && itemCls === 'SSS') || (clsNorm.startsWith('JSS') && itemCls === 'JSS');
        });
        return res.status(200).json({ quizzes: filtered, source: 'github-encoded-vault' });
      }
      return res.status(200).json({ quizzes: list, source: 'github-encoded-vault' });
    }

    if (!student) {
      return res.status(401).json({ error: 'Please sign in with your Student ID and PIN to access quizzes.' });
    }

    if (req.method === 'GET' && idParam) {
      const filePath = path.join(VAULT_DIR, `${idParam}.vault`);
      if (!filePath.startsWith(VAULT_DIR + path.sep) || !fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'Quiz not found in vault.' });
      }
      const quiz = decodeVaultFile(filePath);
      const safeQuestions = (quiz.questions || []).map(q => ({ id: q.id, question: q.question, options: q.options }));
      return res.status(200).json({
        id: quiz.id, title: quiz.title, subject: quiz.subject, class: quiz.class,
        term: quiz.term, timeLimitMinutes: quiz.timeLimitMinutes, questions: safeQuestions, source: 'github-encoded-vault',
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const quizId = String(body.quiz_id || '').trim().replace(/[^a-z0-9_-]/gi, '');
      const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
      const filePath = path.join(VAULT_DIR, `${quizId}.vault`);
      if (!filePath.startsWith(VAULT_DIR + path.sep) || !fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'Quiz not found in vault.' });
      }
      const quiz = decodeVaultFile(filePath);
      let score = 0;
      const review = (quiz.questions || []).map(q => {
        let correctIndex = -1;
        for (let i = 0; i < (q.options || []).length; i++) {
          if (computeVaultAnswerToken(quiz.id, q.id, i) === q.answerToken) { correctIndex = i; break; }
        }
        const selected = Object.prototype.hasOwnProperty.call(answers, q.id) ? Number(answers[q.id]) : -1;
        const isCorrect = selected === correctIndex;
        if (isCorrect) score++;
        return { id: q.id, selected, correctIndex, isCorrect, explanation: q.explanation || '' };
      });
      const total = review.length;
      const percent = total > 0 ? Math.round((score / total) * 100) : 0;
      return res.status(200).json({ quiz_id: quiz.id, score, total, percent, review });
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('vault-quiz error:', err);
    return res.status(500).json({ error: 'Could not load encoded quiz vault.' });
  }
}

export default async function handler(req, res) {
  if (String(req.query?.vault || '') === '1') {
    return handleVaultQuiz(req, res);
  }
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel's Environment Variables." });
    }

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { code, quiz_id, student_id, class: studentClass, department: studentDepartment, library } = req.query;
    if (!student_id) return res.status(400).json({ error: "Missing student reference." });
    const cleanStudentId = String(student_id).trim();
    const cleanClass = String(studentClass || '').trim();
    const cleanDepartment = String(studentDepartment || '').trim();
    const norm = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    // Class restrictions are prefix-based so an admin can enter J, JS, JSS,
    // S, SS, SSS, or a specific class such as JSS 2. Spaces are ignored for
    // matching (e.g. JSS 2 matches JSS2).
    const classMatchesRestriction = (studentValue, restriction) => {
      const student = norm(studentValue).replace(/\s+/g, '');
      const allowed = norm(restriction).replace(/\s+/g, '');
      return !allowed || student.startsWith(allowed);
    };

    // Student practice library: safe metadata only; answers and codes are never exposed.
    if (String(library || '') === '1') {
      const { data: quizzes, error } = await supabase
        .from('quiz_codes')
        .select('id,title,subject,class_restriction,time_limit_minutes,time_limit_seconds,attempts_allowed,expires_at,created_at,library_visible')
        .eq('library_visible', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const now = new Date();
      const activeQuizzes = (quizzes || []).filter(q => {
        if (q.expires_at && new Date(q.expires_at) < now) return false;
        if (q.library_visible !== true && q.class_restriction && norm(q.class_restriction) !== norm(cleanClass)) return false;
        return true;
      });
      const ids = activeQuizzes.map(q => q.id);
      const attemptsByQuiz = Object.create(null);
      const questionsByQuiz = Object.create(null);
      if (ids.length) {
        const [{ data: attemptRows, error: aErr }, { data: questionRows, error: qErr }] = await Promise.all([
          supabase.from('quiz_code_attempts').select('quiz_code_id').eq('student_id', cleanStudentId).in('quiz_code_id', ids),
          supabase.from('quiz_code_questions').select('quiz_code_id').in('quiz_code_id', ids),
        ]);
        if (aErr) throw aErr;
        if (qErr) throw qErr;
        for (const row of attemptRows || []) attemptsByQuiz[row.quiz_code_id] = (attemptsByQuiz[row.quiz_code_id] || 0) + 1;
        for (const row of questionRows || []) questionsByQuiz[row.quiz_code_id] = (questionsByQuiz[row.quiz_code_id] || 0) + 1;
      }
      const available = [];
      for (const q of activeQuizzes) {
        const count = attemptsByQuiz[q.id] || 0;
        if (q.attempts_allowed != null && count >= Number(q.attempts_allowed)) continue;
        available.push({
          id: q.id,
          title: q.title,
          subject: q.subject || 'General Practice',
          class_restriction: q.class_restriction,
          time_limit_minutes: q.time_limit_minutes,
          time_limit_seconds: q.time_limit_seconds ?? (q.time_limit_minutes != null ? Number(q.time_limit_minutes) * 60 : null),
          attempts_remaining: q.attempts_allowed == null ? null : Number(q.attempts_allowed) - count,
          question_count: Number(questionsByQuiz[q.id] || 0),
          expires_at: q.expires_at,
          created_at: q.created_at,
        });
      }
      return res.status(200).json({ quizzes: available });
    }

    let quizQuery = supabase.from('quiz_codes').select('*');
    if (quiz_id) quizQuery = quizQuery.eq('id', String(quiz_id));
    else if (code) quizQuery = quizQuery.eq('code', String(code).trim().toUpperCase());
    else return res.status(400).json({ error: "Missing quiz code or quiz reference." });

    const { data: quiz, error: quizError } = await quizQuery.maybeSingle();
    if (quizError) throw quizError;
    if (!quiz) return res.status(404).json({ error: "That quiz could not be found." });
    if (quiz_id && quiz.library_visible !== true) return res.status(403).json({ error: "That quiz is not available in the practice library." });
    if (quiz.expires_at && new Date(quiz.expires_at) < new Date()) return res.status(403).json({ error: "This quiz has expired." });
    if (quiz.class_restriction && !classMatchesRestriction(cleanClass, quiz.class_restriction)) return res.status(403).json({ error: `This quiz is only available to classes starting with “${quiz.class_restriction}”.` });
    if (quiz.department_restriction && norm(quiz.department_restriction) !== norm(cleanDepartment)) return res.status(403).json({ error: `This quiz is only available to ${quiz.department_restriction} students.` });

    const { count, error: countError } = await supabase.from('quiz_code_attempts').select('*', { count: 'exact', head: true }).eq('quiz_code_id', quiz.id).eq('student_id', cleanStudentId);
    if (countError) throw countError;
    if (quiz.attempts_allowed != null && count >= quiz.attempts_allowed) return res.status(403).json({ error: `You've used all ${quiz.attempts_allowed} of your attempts for this quiz.` });

    const { data: questions, error: qError } = await supabase
      .from('quiz_code_questions')
      .select('id, question, option_a, option_b, option_c, option_d, order_index')
      .eq('quiz_code_id', quiz.id)
      .order('order_index', { ascending: true });
    if (qError) throw qError;

    return res.status(200).json({
      quiz_id: quiz.id,
      code: code ? String(code).trim().toUpperCase() : null,
      title: quiz.title,
      subject: quiz.subject || 'General Practice',
      class_restriction: quiz.class_restriction,
      department_restriction: quiz.department_restriction,
      time_limit_minutes: quiz.time_limit_minutes,
      time_limit_seconds: quiz.time_limit_seconds ?? (quiz.time_limit_minutes != null ? Number(quiz.time_limit_minutes) * 60 : null),
      attempts_remaining: quiz.attempts_allowed == null ? null : quiz.attempts_allowed - count,
      expires_at: quiz.expires_at,
      questions,
    });
  } catch (err) {
    console.error("quiz-code-fetch error:", err);
    return res.status(500).json({ error: "Server error: " + err.message });
  }
}
