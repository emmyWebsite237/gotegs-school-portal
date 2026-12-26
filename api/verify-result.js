import { createClient } from '@supabase/supabase-js';

function safeStudent(student, table) {
  if (!student) return null;
  return { ...student, section: table, dept: table === 'jss_students' ? null : student.dept ?? null };
}

async function handleVerifyTestimonial(req, res) {
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel's Environment Variables." });
    }
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { student_id, pin } = req.query;
    if (!student_id || !pin) return res.status(400).json({ error: "Missing Student ID or PIN." });
    const { data: record, error } = await supabase.from('testimonials').select('*').eq('student_id', student_id).eq('pin', pin).single();
    if (error || !record) return res.status(404).json({ error: "No testimonial record found. Please verify ID and PIN." });
    if (record.is_paid !== true) return res.status(403).json({ error: "Testimonial not available yet. Please contact the school administration." });
    if (record.check_count >= 3) return res.status(403).json({ error: "Trial attempts exhausted (3/3). Please contact Go-Tegs Admin." });
    await supabase.from('testimonials').update({ check_count: (record.check_count || 0) + 1 }).eq('id', record.id);
    return res.status(200).json({
      full_name: record.full_name, dob: record.dob, last_class: record.last_class, dept: record.dept,
      admission_date: record.admission_date, leaving_date: record.leaving_date, conduct: record.conduct,
      character_remark: record.character_remark, extracurricular: record.extracurricular,
      position_held: record.position_held, principal_remark: record.principal_remark, is_paid: record.is_paid,
    });
  } catch (err) {
    console.error("verify-testimonial error:", err);
    return res.status(500).json({ error: "Server error: " + err.message });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (String(req.query?.type || '') === 'testimonial') {
    return handleVerifyTestimonial(req, res);
  }
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Server misconfigured: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel's Environment Variables." });
    }
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { student_id, pin } = req.query || {};
    if (!student_id || !pin) return res.status(400).json({ error: 'Your signed-in student session and result PIN are required.' });

    const [jss, sss] = await Promise.all([
      supabase.from('jss_students').select('*').eq('student_id', student_id).eq('pin', pin).maybeSingle(),
      supabase.from('sss_students').select('*').eq('student_id', student_id).eq('pin', pin).maybeSingle()
    ]);
    if (jss.error) throw jss.error;
    if (sss.error) throw sss.error;

    const matches = [];
    if (jss.data) matches.push(safeStudent(jss.data, 'jss_students'));
    if (sss.data) matches.push(safeStudent(sss.data, 'sss_students'));
    if (matches.length === 0) return res.status(404).json({ error: 'That PIN does not match the signed-in student account.' });
    if (matches.length > 1) return res.status(409).json({ error: 'More than one student record matches this ID and PIN. Please contact the school administration.' });

    const student = matches[0];
    const tableName = student.section;
    const currentCount = Number(student.check_count || 0);
    if (currentCount >= 3) return res.status(403).json({ error: 'Trial attempts exhausted (3/3). Please contact Go-Tegs Admin.' });

    if (student.can_check_result !== true) {
      const { error: countError } = await supabase.from(tableName).update({ check_count: currentCount + 1 }).eq('id', student.id);
      if (countError) console.error('Could not increment denied result check:', countError);
      return res.status(403).json({ error: `Result checking is currently disabled for this student. Attempt ${currentCount + 1}/3 has been recorded.` });
    }

    const nextCount = currentCount + 1;
    const { error: countError } = await supabase.from(tableName).update({ check_count: nextCount }).eq('id', student.id);
    if (countError) console.error('Could not increment result check:', countError);

    const { data: settings, error: settingsError } = await supabase
      .from('admin_portal').select('year,active_term,result_template,result_season').order('id', { ascending: true }).limit(1).maybeSingle();
    if (settingsError) throw settingsError;
    const currentYear = settings?.year || '';
    const currentTerm = settings?.active_term || 'First Term';
    const resultTemplate = settings?.result_template || 'heritage';
    const resultSeason = settings?.result_season || 'christmas';

    const SECTION_SUBJECTS = {
      jss_students: [
        'english', 'maths', 'basic_science', 'basic_tech', 'bus_stud', 'agric', 'social_stud',
        'home_econs', 'sec_edu', 'civic', 'crs', 'french', 'yoruba', 'music', 'dic', 'history', 'cmp', 'phe', 'cca', 'lit'
      ],
      sss_students: [
        'maths', 'english', 'civic', 'physics', 'chem', 'bio', 'fmath', 'dp', 'econs', 'govt', 'finacc', 'comme', 'agric',
        'crs', 'catering_c_p', 'digital_tech', 'yoruba', 'dic', 'lit_in_eng'
      ]
    };

    const extraBases = [];
    const seen = new Set(SECTION_SUBJECTS[tableName] || []);
    for (const key of Object.keys(student)) {
      if (key.endsWith('_mtt') || key.endsWith('_exam')) {
        const base = key.replace(/_(mtt|exam)$/, '');
        if (!seen.has(base)) {
          seen.add(base);
          extraBases.push(base);
        }
      }
    }

    const orderedBases = [...(SECTION_SUBJECTS[tableName] || []), ...extraBases];
    const hasScore = v => v !== null && v !== undefined && v !== '';
    const scores = orderedBases
      .map(base => {
        const mttValue = student[`${base}_mtt`];
        const examValue = student[`${base}_exam`];
        if (!hasScore(mttValue) && !hasScore(examValue)) return null;
        const mtt = hasScore(mttValue) ? Number(mttValue) : null;
        const exam = hasScore(examValue) ? Number(examValue) : null;
        return { subject: base, mtt, exam, total: (mtt ?? 0) + (exam ?? 0) };
      })
      .filter(Boolean);

    return res.status(200).json({
      full_name: student.full_name,
      dob: student.dob,
      class: student.class,
      dept: student.dept || null,
      section: tableName,
      year: currentYear,
      term: currentTerm,
      result_template: resultTemplate,
      result_season: resultSeason,
      opened: student.opened ?? 0,
      present: student.present ?? 0,
      teacher_remark: student.teacher_remark || 'No comment provided.',
      principal_remark: student.principal_remark || '',
      scores,
      check_count: nextCount
    });
  } catch (err) {
    console.error('verify-result error:', err);
    return res.status(500).json({ error: 'Server error: ' + err.message });
  }
}
