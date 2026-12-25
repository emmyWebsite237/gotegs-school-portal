// Serves and grades quizzes strictly from GitHub-stored encoded .vault files.
// ZERO quiz questions or answers are ever stored in or queried from Supabase.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { confirmStudentSession } from './student-session.js';

const VAULT_DIR = path.join(process.cwd(), 'quizzes-vault');
const VAULT_KEY = process.env.QUIZ_VAULT_KEY || 'gotegs-github-quiz-vault-v1-2026';

function computeAnswerToken(quizId, questionId, optionIndex) {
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

function xorBuffer(buf) {
  const keyBuf = Buffer.from(VAULT_KEY, 'utf8');
  const out = Buffer.alloc(buf.length);
  for (let i = 0; i < buf.length; i++) {
    out[i] = buf[i] ^ keyBuf[i % keyBuf.length] ^ ((i * 31) & 0xff);
  }
  return out;
}

function decodeVault(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw.startsWith('GTQV1.')) throw new Error('Corrupt vault quiz format.');
  const deflated = xorBuffer(Buffer.from(raw.slice(6), 'base64'));
  return JSON.parse(zlib.inflateSync(deflated).toString('utf8'));
}

function resolveCorrectIndex(quizId, q) {
  for (let i = 0; i < (q.options || []).length; i++) {
    if (computeAnswerToken(quizId, q.id, i) === q.answerToken) return i;
  }
  return -1;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');

  try {
    if (!fs.existsSync(VAULT_DIR)) {
      return res.status(200).json({ quizzes: [] });
    }

    // Require confirmed session for quiz questions & grading; catalog can list titles for signed-in students
    const student = await confirmStudentSession(req);
    const idParam = String(req.query?.id || '').trim().replace(/[^a-z0-9_-]/gi, '');

    if (req.method === 'GET' && !idParam) {
      const indexFile = path.join(VAULT_DIR, 'index.json');
      let list = [];
      if (fs.existsSync(indexFile)) {
        list = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
      }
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
      const quiz = decodeVault(filePath);
      // Never expose answerToken or explanation before submission!
      const safeQuestions = (quiz.questions || []).map(q => ({
        id: q.id,
        question: q.question,
        options: q.options,
      }));
      return res.status(200).json({
        id: quiz.id,
        title: quiz.title,
        subject: quiz.subject,
        class: quiz.class,
        term: quiz.term,
        timeLimitMinutes: quiz.timeLimitMinutes,
        questions: safeQuestions,
        source: 'github-encoded-vault',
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
      const quiz = decodeVault(filePath);
      let score = 0;
      const review = (quiz.questions || []).map(q => {
        const correctIndex = resolveCorrectIndex(quiz.id, q);
        const selected = Object.prototype.hasOwnProperty.call(answers, q.id) ? Number(answers[q.id]) : -1;
        const isCorrect = selected === correctIndex;
        if (isCorrect) score++;
        return {
          id: q.id,
          selected,
          correctIndex,
          isCorrect,
          explanation: q.explanation || '',
        };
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
