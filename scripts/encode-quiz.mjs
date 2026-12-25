// Encode plaintext quiz JSON into GitHub-stored obfuscated .vault files
// NEVER stores quizzes in Supabase. Answers are hashed into FNV-1a tokens
// and the entire payload is deflated + XOR-masked + base64 encoded.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const VAULT_KEY = process.env.QUIZ_VAULT_KEY || 'gotegs-github-quiz-vault-v1-2026';

export function computeAnswerToken(quizId, questionId, optionIndex) {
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

export function xorBuffer(buf, key = VAULT_KEY) {
  const keyBuf = Buffer.from(key, 'utf8');
  const out = Buffer.alloc(buf.length);
  for (let i = 0; i < buf.length; i++) {
    out[i] = buf[i] ^ keyBuf[i % keyBuf.length] ^ ((i * 31) & 0xff);
  }
  return out;
}

export function encodeQuizPayload(quizObj) {
  const quizId = String(quizObj.id || '').trim();
  const questions = (quizObj.questions || []).map((q, idx) => {
    const qId = String(q.id || `${quizId}-q${idx + 1}`);
    const ansIdx = Number(q.correctIndex);
    return {
      id: qId,
      question: String(q.question || '').trim(),
      options: (q.options || []).map(o => String(o)),
      answerToken: computeAnswerToken(quizId, qId, ansIdx),
      explanation: String(q.explanation || '').trim(),
    };
  });
  const packed = {
    v: 1,
    id: quizId,
    title: String(quizObj.title || ''),
    subject: String(quizObj.subject || ''),
    class: String(quizObj.class || ''),
    term: String(quizObj.term || ''),
    timeLimitMinutes: Number(quizObj.timeLimitMinutes || 20),
    questions,
  };
  const deflated = zlib.deflateSync(Buffer.from(JSON.stringify(packed), 'utf8'));
  const masked = xorBuffer(deflated);
  return `GTQV1.${masked.toString('base64')}`;
}

export function decodeQuizPayload(encodedText) {
  const clean = String(encodedText || '').trim();
  if (!clean.startsWith('GTQV1.')) throw new Error('Invalid vault quiz envelope.');
  const masked = Buffer.from(clean.slice(6), 'base64');
  const deflated = xorBuffer(masked);
  return JSON.parse(zlib.inflateSync(deflated).toString('utf8'));
}

// CLI usage: node scripts/encode-quiz.mjs <input.json> <output.vault>
if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , inFile, outFile] = process.argv;
  if (!inFile || !outFile) {
    console.error('Usage: node scripts/encode-quiz.mjs <input.json> <output.vault>');
    process.exit(1);
  }
  const obj = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  const encoded = encodeQuizPayload(obj);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, encoded, 'utf8');
  console.log(`Encoded ${obj.questions?.length || 0} questions -> ${outFile} (${encoded.length} bytes)`);
}
