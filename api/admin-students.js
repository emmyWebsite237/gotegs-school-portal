import { createClient } from '@supabase/supabase-js';
import { createHmac, timingSafeEqual } from 'crypto';

const SUBJECTS = {
  jss_students: [
    'english','maths','basic_science','basic_tech','bus_stud','agric','social_stud',
    'home_econs','sec_edu','civic','crs','french','yoruba','music','dic','history','cmp','phe','cca','lit'
  ],
  sss_students: [
    'maths','english','civic','physics','chem','bio','fmath','dp','econs','govt','finacc','comme','agric','crs',
    'catering_c_p','digital_tech','yoruba','dic','lit_in_eng'
  ]
};

function verifyToken(token) {
  try {
    const [raw, sig] = String(token || '').replace(/^Bearer\s+/i, '').split('.');
    if (!raw || !sig) return false;
    const secret = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!secret) return false;
    const expected = createHmac('sha256', secret).update(raw).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const payload = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    return payload.sub === 'gotegs-admin' && Number(payload.exp) > Math.floor(Date.now() / 1000);
  } catch { return false; }
}

function body(req) {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body); } catch { return {}; }
}

function tableName(section) {
  return section === 'sss_students' || section === 'jss_students' ? section : null;
}
function cleanText(value, max = 160) { return String(value ?? '').trim().slice(0, max); }
function nullableDate(value) { const t = cleanText(value, 30); return t || null; }
function nullableNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function resultUpdateFrom(incoming, section) {
  const out = {};
  for (const base of (SUBJECTS[section] || [])) {
    const mtt = `${base}_mtt`;
    const exam = `${base}_exam`;
    if (mtt in incoming) out[mtt] = nullableNumber(incoming[mtt]);
    if (exam in incoming) out[exam] = nullableNumber(incoming[exam]);
  }
  if ('opened' in incoming) out.opened = nullableNumber(incoming.opened);
  if ('present' in incoming) out.present = nullableNumber(incoming.present);
  if ('teacher_remark' in incoming) out.teacher_remark = cleanText(incoming.teacher_remark, 1000) || null;
  if ('can_check_result' in incoming) out.can_check_result = Boolean(incoming.can_check_result);
  return out;
}

function normalizeStudent(input, table) {
  const student = input && typeof input === 'object' ? input : {};
  const update = {
    full_name: cleanText(student.full_name),
    student_id: cleanText(student.student_id, 80),
    class: cleanText(student.class, 40),
    pin: cleanText(student.pin, 80),
    dob: nullableDate(student.dob),
    is_paid: 'is_paid' in student ? Boolean(student.is_paid) : true
  };
  if (table === 'sss_students') update.dept = cleanText(student.dept, 80) || null;
  return update;
}

const VALID_TERMS = ['First Term', 'Second Term', 'Third Term'];
const ALL_CLASSES = ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'];

function sectionForClass(className) {
  const cls = cleanText(className, 40).toUpperCase();
  if (cls.startsWith('SSS')) return 'sss_students';
  if (cls.startsWith('JSS')) return 'jss_students';
  return null;
}

function normalizeTerm(value, fallback = 'First Term') {
  const t = cleanText(value, 40);
  return VALID_TERMS.includes(t) ? t : fallback;
}

function sanitizeBroadsheetScores(incomingScores, section) {
  const src = incomingScores && typeof incomingScores === 'object' ? incomingScores : {};
  const clean = {};
  for (const base of (SUBJECTS[section] || [])) {
    const mttKey = `${base}_mtt`;
    const examKey = `${base}_exam`;
    const mttVal = nullableNumber(src[mttKey]);
    const examVal = nullableNumber(src[examKey]);
    if (mttVal !== null) clean[mttKey] = mttVal;
    if (examVal !== null) clean[examKey] = examVal;
  }
  return clean;
}

function extractLiveScores(row, section) {
  const out = {};
  for (const base of (SUBJECTS[section] || [])) {
    const mttKey = `${base}_mtt`;
    const examKey = `${base}_exam`;
    if (row[mttKey] !== null && row[mttKey] !== undefined && row[mttKey] !== '') out[mttKey] = Number(row[mttKey]);
    if (row[examKey] !== null && row[examKey] !== undefined && row[examKey] !== '') out[examKey] = Number(row[examKey]);
  }
  return out;
}

function hasAnyResultData(scores, row) {
  if (Object.keys(scores || {}).length > 0) return true;
  if (row.opened !== null && row.opened !== undefined) return true;
  if (row.present !== null && row.present !== undefined) return true;
  if (cleanText(row.teacher_remark, 1000)) return true;
  return false;
}

function liveColumnsUpdate(scores, opened, present, teacherRemark, section) {
  const update = {
    opened: nullableNumber(opened),
    present: nullableNumber(present),
    teacher_remark: cleanText(teacherRemark, 1000) || null
  };
  for (const base of (SUBJECTS[section] || [])) {
    const mttKey = `${base}_mtt`;
    const examKey = `${base}_exam`;
    update[mttKey] = mttKey in scores ? nullableNumber(scores[mttKey]) : null;
    update[examKey] = examKey in scores ? nullableNumber(scores[examKey]) : null;
  }
  return update;
}

async function getPortalSettings(supabase) {
  const { data, error } = await supabase
    .from('admin_portal')
    .select('id,year,active_term,result_template,result_season')
    .order('id', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return {
    id: data?.id ?? null,
    year: cleanText(data?.year || '', 40),
    active_term: normalizeTerm(data?.active_term, 'First Term'),
    result_template: cleanText(data?.result_template || 'heritage', 30) || 'heritage',
    result_season: cleanText(data?.result_season || 'christmas', 30) || 'christmas'
  };
}

async function snapshotSectionTerm(supabase, section, schoolYear, term) {
  const [{ data: students, error: stErr }, { data: existing, error: exErr }] = await Promise.all([
    supabase.from(section).select('*'),
    supabase.from('student_term_results').select('student_ref').eq('section', section).eq('school_year', schoolYear).eq('term', term)
  ]);
  if (stErr) throw stErr;
  if (exErr) throw exErr;
  const existingRefs = new Set((existing || []).map(r => Number(r.student_ref)));
  const inserts = [];
  for (const row of (students || [])) {
    if (existingRefs.has(Number(row.id))) continue;
    const scores = extractLiveScores(row, section);
    if (!hasAnyResultData(scores, row)) continue;
    inserts.push({
      section,
      student_ref: row.id,
      student_id: row.student_id,
      school_year: schoolYear,
      term,
      scores,
      opened: nullableNumber(row.opened),
      present: nullableNumber(row.present),
      teacher_remark: cleanText(row.teacher_remark, 1000) || null,
      updated_at: new Date().toISOString()
    });
  }
  if (inserts.length) {
    const { error } = await supabase.from('student_term_results').upsert(inserts, { onConflict: 'section,student_ref,school_year,term' });
    if (error) throw error;
  }
}

function decorate(row, section) {
  return { ...row, section, dept: section === 'jss_students' ? null : row.dept ?? null };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: 'Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.' });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
    if (!verifyToken(req.headers.authorization || '')) return res.status(401).json({ error: 'Admin session expired. Log in again.' });

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const input = body(req);
    const action = input.action || 'list';

    if (action === 'broadsheet-load') {
      const settings = await getPortalSettings(supabase);
      const className = cleanText(input.class_name || input.className || 'JSS 1', 40);
      const table = sectionForClass(className);
      if (!table) return res.status(400).json({ error: 'Select a valid class (JSS 1 – SSS 3).' });
      const selectedTerm = normalizeTerm(input.term, settings.active_term);
      const schoolYear = settings.year || 'Current Session';

      const [jssCounts, sssCounts, classRes, termRes] = await Promise.all([
        supabase.from('jss_students').select('class'),
        supabase.from('sss_students').select('class'),
        supabase.from(table).select('*').eq('class', className).order('full_name', { ascending: true }),
        supabase.from('student_term_results')
          .select('*')
          .eq('section', table)
          .eq('school_year', schoolYear)
          .eq('term', selectedTerm)
      ]);
      if (jssCounts.error) throw jssCounts.error;
      if (sssCounts.error) throw sssCounts.error;
      if (classRes.error) throw classRes.error;
      if (termRes.error) throw termRes.error;

      const classCounts = Object.fromEntries(ALL_CLASSES.map(c => [c, 0]));
      for (const r of [...(jssCounts.data || []), ...(sssCounts.data || [])]) {
        if (r.class in classCounts) classCounts[r.class] += 1;
      }

      const termMap = new Map((termRes.data || []).map(tr => [Number(tr.student_ref), tr]));
      const useLiveFallback = selectedTerm === settings.active_term;

      const students = (classRes.data || []).map(row => {
        const saved = termMap.get(Number(row.id));
        const scores = saved
          ? sanitizeBroadsheetScores(saved.scores, table)
          : (useLiveFallback ? extractLiveScores(row, table) : {});
        const opened = saved ? saved.opened : (useLiveFallback ? row.opened : null);
        const present = saved ? saved.present : (useLiveFallback ? row.present : null);
        const teacherRemark = saved ? (saved.teacher_remark || '') : (useLiveFallback ? (row.teacher_remark || '') : '');
        return {
          id: row.id,
          student_id: row.student_id,
          full_name: row.full_name,
          class: row.class,
          dept: table === 'jss_students' ? null : (row.dept || null),
          dob: row.dob || null,
          is_paid: row.is_paid === true,
          can_check_result: row.can_check_result === true,
          check_count: Number(row.check_count || 0),
          opened: opened ?? null,
          present: present ?? null,
          teacher_remark: teacherRemark,
          scores,
          has_saved_term_row: Boolean(saved)
        };
      });

      return res.status(200).json({
        year: settings.year,
        active_term: settings.active_term,
        result_template: settings.result_template,
        result_season: settings.result_season,
        selected_class: className,
        selected_term: selectedTerm,
        section: table,
        subjects: SUBJECTS[table],
        class_counts: classCounts,
        students
      });
    }

    if (action === 'broadsheet-save') {
      const settings = await getPortalSettings(supabase);
      const className = cleanText(input.class_name || input.className || '', 40);
      const table = sectionForClass(className);
      if (!table) return res.status(400).json({ error: 'Valid class name is required.' });
      const selectedTerm = normalizeTerm(input.term, '');
      if (!selectedTerm) return res.status(400).json({ error: 'Valid term is required.' });
      const schoolYear = settings.year || 'Current Session';
      const rows = Array.isArray(input.rows) ? input.rows : [];
      if (!rows.length) return res.status(400).json({ error: 'No broadsheet changes were supplied.' });

      const syncToLive = Boolean(input.sync_to_live) || selectedTerm === settings.active_term;
      const nowIso = new Date().toISOString();
      const termUpserts = [];

      for (const r of rows) {
        if (!r || !r.id) continue;
        const scores = sanitizeBroadsheetScores(r.scores, table);
        const opened = nullableNumber(r.opened);
        const present = nullableNumber(r.present);
        const teacherRemark = cleanText(r.teacher_remark, 1000) || null;

        termUpserts.push({
          section: table,
          student_ref: r.id,
          student_id: cleanText(r.student_id, 80),
          school_year: schoolYear,
          term: selectedTerm,
          scores,
          opened,
          present,
          teacher_remark: teacherRemark,
          updated_at: nowIso
        });

        const studentPatch = {};
        if ('is_paid' in r) studentPatch.is_paid = Boolean(r.is_paid);
        if ('can_check_result' in r) studentPatch.can_check_result = Boolean(r.can_check_result);
        if (syncToLive) {
          Object.assign(studentPatch, liveColumnsUpdate(scores, opened, present, teacherRemark, table));
        }

        if (Object.keys(studentPatch).length) {
          const { error: upErr } = await supabase.from(table).update(studentPatch).eq('id', r.id);
          if (upErr) throw upErr;
        }
      }

      if (termUpserts.length) {
        const { error: upsertErr } = await supabase
          .from('student_term_results')
          .upsert(termUpserts, { onConflict: 'section,student_ref,school_year,term' });
        if (upsertErr) throw upsertErr;
      }

      return res.status(200).json({
        success: true,
        saved_count: termUpserts.length,
        synced_live: syncToLive,
        year: settings.year,
        active_term: settings.active_term,
        selected_term: selectedTerm
      });
    }

    if (action === 'broadsheet-set-term') {
      const targetTerm = normalizeTerm(input.term, '');
      if (!targetTerm) return res.status(400).json({ error: 'Choose First Term, Second Term, or Third Term.' });
      const settings = await getPortalSettings(supabase);
      const schoolYear = settings.year || 'Current Session';

      if (targetTerm !== settings.active_term) {
        await Promise.all([
          snapshotSectionTerm(supabase, 'jss_students', schoolYear, settings.active_term),
          snapshotSectionTerm(supabase, 'sss_students', schoolYear, settings.active_term)
        ]);
      }

      if (settings.id !== null) {
        const { error: setErr } = await supabase
          .from('admin_portal')
          .update({ active_term: targetTerm })
          .eq('id', settings.id);
        if (setErr) throw setErr;
      }

      for (const tableName of ['jss_students', 'sss_students']) {
        const [{ data: students, error: stErr }, { data: termRows, error: trErr }] = await Promise.all([
          supabase.from(tableName).select('id'),
          supabase.from('student_term_results').select('*').eq('section', tableName).eq('school_year', schoolYear).eq('term', targetTerm)
        ]);
        if (stErr) throw stErr;
        if (trErr) throw trErr;

        const map = new Map((termRows || []).map(tr => [Number(tr.student_ref), tr]));
        for (const st of (students || [])) {
          const saved = map.get(Number(st.id));
          const patch = saved
            ? liveColumnsUpdate(sanitizeBroadsheetScores(saved.scores, tableName), saved.opened, saved.present, saved.teacher_remark, tableName)
            : liveColumnsUpdate({}, null, null, null, tableName);
          const { error: uErr } = await supabase.from(tableName).update(patch).eq('id', st.id);
          if (uErr) throw uErr;
        }
      }

      return res.status(200).json({ success: true, year: settings.year, active_term: targetTerm });
    }

    // Admin-only read for the downloadable result archive.
    // This does not touch check_count and never calls the student result-verification path.
    if (action === 'export-results') {
      const [jss, sss, settings] = await Promise.all([
        supabase.from('jss_students').select('*').order('class', { ascending: true }).order('full_name', { ascending: true }),
        supabase.from('sss_students').select('*').order('class', { ascending: true }).order('full_name', { ascending: true }),
        supabase.from('admin_portal').select('year,active_term,result_template,result_season').order('id', { ascending: true }).limit(1).maybeSingle()
      ]);
      if (jss.error) throw jss.error;
      if (sss.error) throw sss.error;
      if (settings.error) throw settings.error;
      const students = [
        ...(jss.data || []).map(row => decorate(row, 'jss_students')),
        ...(sss.data || []).map(row => decorate(row, 'sss_students'))
      ].sort((a, b) => `${a.class || ''}|${a.full_name || ''}`.localeCompare(`${b.class || ''}|${b.full_name || ''}`));
      return res.status(200).json({
        year: settings.data?.year || '',
        term: settings.data?.active_term || 'First Term',
        result_template: settings.data?.result_template || 'heritage',
        result_season: settings.data?.result_season || 'christmas',
        generated_at: new Date().toISOString(),
        count: students.length,
        students
      });
    }

    if (action === 'list') {
      const [jss, sss] = await Promise.all([
        supabase.from('jss_students').select('*').order('full_name'),
        supabase.from('sss_students').select('*').order('full_name')
      ]);
      if (jss.error) throw jss.error;
      if (sss.error) throw sss.error;
      return res.status(200).json({ students: [
        ...(jss.data || []).map(row => decorate(row, 'jss_students')),
        ...(sss.data || []).map(row => decorate(row, 'sss_students'))
      ]});
    }

    const table = tableName(input.section);

    if (action === 'placement-history') {
      const studentId = cleanText(input.student_id || '', 80);
      if (!studentId) return res.status(400).json({ error: 'Student reference is required.' });
      const { data, error } = await supabase
        .from('student_placement_history')
        .select('id,student_id,full_name,from_section,from_class,to_section,to_class,school_year,changed_by,changed_at')
        .eq('student_id', studentId)
        .order('changed_at', { ascending: false });
      if (error) return res.status(400).json({ error: 'Could not load placement history: ' + error.message });
      return res.status(200).json({ history: data || [] });
    }

    if (action === 'promote') {
      const studentId = cleanText(input.student_id || input.student?.student_id || '', 80);
      const fromSection = tableName(input.from_section || input.section);
      const toSection = tableName(input.to_section || input.target_section);
      const toClass = cleanText(input.to_class || '', 40);
      const toDept = cleanText(input.to_dept || '', 80) || null;
      if (!studentId || !fromSection || !toSection || !toClass) {
        return res.status(400).json({ error: 'Student, destination section and destination class are required.' });
      }
      const settings = await supabase
        .from('admin_portal')
        .select('year')
        .order('id', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (settings.error) throw settings.error;
      const { data, error } = await supabase.rpc('admin_move_student', {
        p_student_id: studentId,
        p_from_section: fromSection,
        p_to_section: toSection,
        p_to_class: toClass,
        p_to_dept: toDept,
        p_school_year: settings.data?.year || null,
        p_changed_by: 'admin'
      });
      if (error) return res.status(400).json({ error: 'Could not change student placement: ' + error.message });
      return res.status(200).json({ success: true, placement: data });
    }

    if (action === 'create') {
      if (!table) return res.status(400).json({ error: 'Choose JSS or SSS before adding a student.' });
      const student = normalizeStudent(input.student, table);
      if (!student.full_name || !student.student_id || !student.class || !student.pin) {
        return res.status(400).json({ error: 'Full name, Student ID, Class and PIN are required.' });
      }
      const [jssDup, sssDup] = await Promise.all([
        supabase.from('jss_students').select('id').eq('student_id', student.student_id).maybeSingle(),
        supabase.from('sss_students').select('id').eq('student_id', student.student_id).maybeSingle()
      ]);
      if (jssDup.error || sssDup.error) throw (jssDup.error || sssDup.error);
      if (jssDup.data || sssDup.data) return res.status(409).json({ error: 'That Student ID already exists.' });

      const { data, error } = await supabase.from(table).insert(student).select('*').single();
      if (error) return res.status(400).json({ error: 'Could not add student: ' + error.message });
      return res.status(201).json({ success: true, student: decorate(data, table) });
    }

    if (!table || !input.id) return res.status(400).json({ error: 'Invalid student reference.' });

    if (action === 'get') {
      const { data, error } = await supabase.from(table).select('*').eq('id', input.id).maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Student record not found.' });
      return res.status(200).json({ student: decorate(data, table) });
    }

    if (action === 'set-access') {
      const allowed = Boolean(input.allowed);
      const { data, error } = await supabase.from(table)
        .update({ can_check_result: allowed }).eq('id', input.id)
        .select('id,can_check_result').maybeSingle();
      if (error) return res.status(400).json({ error: 'Could not update result access: ' + error.message });
      if (!data) return res.status(404).json({ error: 'Student record not found.' });
      return res.status(200).json({ success: true, can_check_result: data.can_check_result === true });
    }

    if (action === 'reset-count') {
      const { data, error } = await supabase.from(table)
        .update({ check_count: 0 }).eq('id', input.id)
        .select('id,check_count').maybeSingle();
      if (error) return res.status(400).json({ error: 'Could not reset check count: ' + error.message });
      if (!data) return res.status(404).json({ error: 'Student record not found.' });
      return res.status(200).json({ success: true, check_count: Number(data.check_count || 0) });
    }

    if (action === 'update-result') {
      const incoming = input.data && typeof input.data === 'object' ? input.data : {};
      const update = resultUpdateFrom(incoming, table);
      if (Object.keys(update).length === 0) return res.status(400).json({ error: 'No result fields were supplied.' });
      const { data, error } = await supabase.from(table).update(update).eq('id', input.id).select('*').maybeSingle();
      if (error) return res.status(400).json({ error: 'Could not save result: ' + error.message });
      if (!data) return res.status(404).json({ error: 'Student record not found.' });
      return res.status(200).json({ success: true, student: decorate(data, table) });
    }

    if (action === 'save' || action === 'update') {
      const student = normalizeStudent(input.student || input.data, table);
      if (!student.full_name || !student.student_id || !student.class || !student.pin) {
        return res.status(400).json({ error: 'Full name, Student ID, Class and PIN are required.' });
      }
      const result = input.result && typeof input.result === 'object' ? input.result : {};
      const update = { ...student, ...resultUpdateFrom(result, table) };
      const { data, error } = await supabase.from(table).update(update).eq('id', input.id).select('*').maybeSingle();
      if (error) return res.status(400).json({ error: 'Could not save student and result: ' + error.message });
      if (!data) return res.status(404).json({ error: 'Student record not found.' });
      await supabase.from('student_term_results').update({ student_id: data.student_id }).eq('section', table).eq('student_ref', data.id);
      return res.status(200).json({ success: true, student: decorate(data, table) });
    }

    if (action === 'delete') {
      let existing = await supabase.from(table).select('id,student_id,profile_pic_path').eq('id', input.id).maybeSingle();
      if (existing.error) existing = await supabase.from(table).select('id,student_id').eq('id', input.id).maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) return res.status(404).json({ error: 'Student record not found.' });
      if (existing.data.profile_pic_path) {
        try { await supabase.storage.from('student-profile-pics').remove([existing.data.profile_pic_path]); } catch (_) {}
      }
      const { error: termDelErr } = await supabase
        .from('student_term_results')
        .delete()
        .eq('section', table)
        .eq('student_ref', existing.data.id);
      if (termDelErr) console.error('Could not purge student_term_results:', termDelErr);
      const { error } = await supabase.from(table).delete().eq('id', input.id);
      if (error) return res.status(400).json({ error: 'Could not delete student: ' + error.message });
      return res.status(200).json({ success: true, deleted_id: input.id, section: table });
    }

    return res.status(400).json({ error: 'Unknown admin-students action.' });
  } catch (err) {
    console.error('admin-students error:', err);
    return res.status(500).json({ error: 'Server error: ' + err.message });
  }
}
