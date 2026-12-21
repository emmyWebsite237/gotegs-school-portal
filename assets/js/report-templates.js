/* Go-Tegs Shared Result Report Templates, Borders, Remarks & Season Filtering */
(function (global) {
  const SUBJECT_NAMES = {
    maths: 'Mathematics', english: 'English Language', physics: 'Physics', chem: 'Chemistry',
    bio: 'Biology', fmath: 'Further Mathematics', civic: 'Civic Education', govt: 'Government',
    econs: 'Economics', markt: 'Marketing', dp: 'Data Processing', comme: 'Commerce',
    agric: 'Agricultural Science', crs: 'C.R.S', finacc: 'Financial Accounting', lit: 'Literature',
    philo: 'Philosophy', geo: 'Geography', basic_science: 'Basic Science', basic_tech: 'Basic Technology',
    bus_stud: 'Business Studies', cmp: 'Computer Studies', phe: 'P.H.E', cca: 'C.C.A',
    social_stud: 'Social Studies', home_econs: 'Home Economics', yoruba: 'Yoruba', french: 'French',
    sec_edu: 'Security Education', lit_in_eng: 'Literature in English', music: 'Music', dic: 'Diction',
    history: 'History', catering_c_p: 'Catering and Craft Practice', digital_tech: 'Digital Technology'
  };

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

  const TEMPLATE_OPTIONS = [
    {
      id: 'heritage',
      name: 'Royal Ornate Crest',
      desc: 'Scalloped wave border frame with gold-edged filigree corners and balanced academic table.'
    },
    {
      id: 'modern',
      name: 'Executive Wave Banner',
      desc: 'Curved guilloche border frame with bold top header banner and dark column headers.'
    },
    {
      id: 'prestige',
      name: 'Prestige Laurel Seal',
      desc: 'Braided curved border with laurel leaf corner medallions and rich highlight summary.'
    }
  ];

  const SEASON_OPTIONS = [
    { id: 'christmas', name: 'Christmas Festive Season', badge: "Season's Greetings • End-of-Term Report" },
    { id: 'classic', name: 'Standard Academic Style', badge: 'Official Academic Performance Report' }
  ];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function formatSubjectName(code) {
    if (SUBJECT_NAMES[code]) return SUBJECT_NAMES[code];
    return String(code || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  function gradeInfo(score) {
    const n = Number(score);
    if (n >= 75) return { g: 'A1', c: 'Excellent' };
    if (n >= 70) return { g: 'B2', c: 'V.Good' };
    if (n >= 65) return { g: 'B3', c: 'Good' };
    if (n >= 60) return { g: 'C4', c: 'Credit' };
    if (n >= 55) return { g: 'C5', c: 'Credit' };
    if (n >= 50) return { g: 'C6', c: 'Credit' };
    if (n >= 45) return { g: 'D7', c: 'Pass' };
    if (n >= 40) return { g: 'E8', c: 'Weak' };
    return { g: 'F9', c: 'Poor' };
  }

  function getPrincipalRemark(mean, season) {
    const m = Number(mean || 0);
    const holidayTail = season === 'christmas'
      ? ' Wishing you and your family a joyful Christmas and a bright New Year ahead.'
      : ' Keep preparing steadily for the academic term ahead.';
    if (m >= 85) return `An exceptional and truly exemplary academic record across all areas of study. Keep leading with humility, curiosity, and excellence.${holidayTail}`;
    if (m >= 75) return `An outstanding performance showing strong discipline, consistency, and mastery of class concepts. Keep the Go-Tegs flag flying very high.${holidayTail}`;
    if (m >= 70) return `A very good and commendable result. With continued focus and revision on finer details, even higher distinction is within easy reach.${holidayTail}`;
    if (m >= 65) return `A solid and encouraging performance throughout the term. Maintain good study routines and push further toward distinction grades next term.${holidayTail}`;
    if (m >= 60) return `A good credit-level showing. Greater consistency in daily classwork and timely assignment completion will elevate your scores further.${holidayTail}`;
    if (m >= 55) return `An encouraging effort with clear potential for stronger grades. Dedicate extra study hours to core subjects where marks can improve.${holidayTail}`;
    if (m >= 50) return `A satisfactory pass overall, though your abilities can deliver much stronger results with structured revision and sharper classroom focus.${holidayTail}`;
    if (m >= 45) return `A fair attempt, but closer attention in class and regular practice at home are strongly advised to lift weaker subjects next term.${holidayTail}`;
    if (m >= 40) return `A borderline performance requiring immediate academic reinforcement, consistent homework completion, and guided revision during the break.${holidayTail}`;
    return `Performance is currently below expected class standard. Close parental supervision, structured daily study, and extra coaching are needed for recovery.${holidayTail}`;
  }

  function getTeacherRemarkFallback(mean) {
    const m = Number(mean || 0);
    if (m >= 75) return 'An attentive, hardworking, and well-behaved learner who consistently contributes thoughtfully to classroom discussions and completes assignments accurately.';
    if (m >= 60) return 'Displays good conduct and steady participation in class activities. Continued revision and practice across all subjects will sustain this upward momentum.';
    if (m >= 45) return 'Shows willingness to learn and cooperates respectfully with teachers. More regular review of class notes and prompt homework submission will boost confidence.';
    return 'Needs closer daily guidance with class notes, assignments, and foundational revision to catch up confidently with classmates in the coming term.';
  }

  function getAdvisoryRemark(mean, season) {
    const m = Number(mean || 0);
    if (season === 'christmas') {
      return m >= 60
        ? 'Rest well over the Christmas holiday, stay safe, and briefly review key notes before resumption.'
        : 'Use part of the Christmas break for guided daily reading and core subject revision ahead of resumption.';
    }
    return m >= 60
      ? 'Keep up balanced reading habits, punctual attendance, and active revision for sustained success.'
      : 'Prioritize weak topics early next term and seek prompt clarification from subject teachers.';
  }

  function buildNonStraightBorderSvg(templateId, seasonId) {
    const isXmas = seasonId === 'christmas';
    const primary = isXmas
      ? (templateId === 'prestige' ? '#15803d' : '#991b1b')
      : (templateId === 'prestige' ? '#7a2139' : templateId === 'modern' ? '#1d4ed8' : '#123f80');
    const secondary = isXmas ? '#166534' : '#b45309';
    const gold = '#d97706';

    let topWave = 'M 28 15';
    let bottomWave = 'M 28 1145';
    let dots = '';
    const hStep = 34;
    for (let x = 28; x + hStep <= 824; x += hStep) {
      const mid = x + hStep / 2;
      const nx = x + hStep;
      topWave += ` Q ${mid} 4 ${nx} 15`;
      bottomWave += ` Q ${mid} 1156 ${nx} 1145`;
      dots += `<circle cx="${mid}" cy="16" r="1.5" fill="${gold}"/><circle cx="${mid}" cy="1144" r="1.5" fill="${gold}"/>`;
    }

    let leftWave = 'M 15 28';
    let rightWave = 'M 835 28';
    const vStep = 34;
    for (let y = 28; y + vStep <= 1134; y += vStep) {
      const midY = y + vStep / 2;
      const ny = y + vStep;
      leftWave += ` Q 4 ${midY} 15 ${ny}`;
      rightWave += ` Q 846 ${midY} 835 ${ny}`;
      dots += `<circle cx="16" cy="${midY}" r="1.5" fill="${gold}"/><circle cx="834" cy="${midY}" r="1.5" fill="${gold}"/>`;
    }

    const waveFrame = `
      <svg class="report-frame-svg" viewBox="0 0 850 1160" preserveAspectRatio="none" aria-hidden="true">
        <path d="${topWave}" fill="none" stroke="${primary}" stroke-width="2" stroke-linecap="round" />
        <path d="${bottomWave}" fill="none" stroke="${primary}" stroke-width="2" stroke-linecap="round" />
        <path d="${leftWave}" fill="none" stroke="${primary}" stroke-width="2" stroke-linecap="round" />
        <path d="${rightWave}" fill="none" stroke="${primary}" stroke-width="2" stroke-linecap="round" />
        ${dots}
      </svg>`;

    const cornerOrnament = (posCls) => {
      const holly = isXmas
        ? `<path d="M14 26 C8 16 14 8 24 12 C28 18 22 28 14 26 Z" fill="#166534" opacity="0.9"/>
           <path d="M26 14 C36 8 44 14 38 24 C32 28 22 22 26 14 Z" fill="#15803d" opacity="0.9"/>
           <circle cx="19" cy="19" r="3.2" fill="#dc2626"/>
           <circle cx="24" cy="15" r="2.7" fill="#b91c1c"/>
           <path d="M46 10 L47.5 14 L51.5 14 L48.2 16.5 L49.5 20.5 L46 18 L42.5 20.5 L43.8 16.5 L40.5 14 L44.5 14 Z" fill="#f59e0b"/>`
        : `<circle cx="14" cy="14" r="3.6" fill="${gold}"/>`;
      return `<svg class="report-corner ${posCls}" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M12 40 Q12 12 40 12" fill="none" stroke="${primary}" stroke-width="2" stroke-linecap="round"/>
        ${holly}
      </svg>`;
    };

    return waveFrame +
      cornerOrnament('report-corner--tl') +
      cornerOrnament('report-corner--tr') +
      cornerOrnament('report-corner--bl') +
      cornerOrnament('report-corner--br');
  }

  function normalizeScoresFromInput(studentOrData) {
    if (Array.isArray(studentOrData.scores)) {
      return studentOrData.scores.map(s => {
        const hasMtt = s.mtt !== null && s.mtt !== undefined && s.mtt !== '';
        const hasExam = s.exam !== null && s.exam !== undefined && s.exam !== '';
        const mtt = hasMtt ? Number(s.mtt) : null;
        const exam = hasExam ? Number(s.exam) : null;
        return {
          subject: s.subject,
          mtt,
          exam,
          total: s.total !== undefined && s.total !== null ? Number(s.total) : (mtt ?? 0) + (exam ?? 0)
        };
      });
    }

    const sectionList = SECTION_SUBJECTS[studentOrData.section] || [];
    const seen = new Set(sectionList);
    const extras = [];
    Object.keys(studentOrData).forEach(k => {
      if (k.endsWith('_mtt') || k.endsWith('_exam')) {
        const base = k.replace(/_(mtt|exam)$/, '');
        if (!seen.has(base)) { seen.add(base); extras.push(base); }
      }
    });

    const out = [];
    [...sectionList, ...extras].forEach(base => {
      const m = studentOrData[`${base}_mtt`];
      const e = studentOrData[`${base}_exam`];
      const hasM = m !== null && m !== undefined && m !== '';
      const hasE = e !== null && e !== undefined && e !== '';
      if (!hasM && !hasE) return;
      const mVal = hasM ? Number(m) : null;
      const eVal = hasE ? Number(e) : null;
      out.push({ subject: base, mtt: mVal, exam: eVal, total: (mVal ?? 0) + (eVal ?? 0) });
    });
    return out;
  }

  function renderReportCard(studentData, options = {}) {
    const templateId = TEMPLATE_OPTIONS.some(t => t.id === options.template)
      ? options.template
      : (studentData.result_template || 'heritage');
    const seasonId = SEASON_OPTIONS.some(s => s.id === options.season)
      ? options.season
      : (studentData.result_season || 'christmas');

    const year = options.year ?? studentData.year ?? 'Current School Year';
    const term = options.term ?? studentData.term ?? 'First Term';
    const scores = normalizeScoresFromInput(studentData);

    let total = 0;
    const rowsHtml = scores.map(s => {
      const subTotal = Number(s.total ?? ((s.mtt ?? 0) + (s.exam ?? 0)));
      total += subTotal;
      const info = gradeInfo(subTotal);
      return `<tr>
        <td style="text-align:left; vertical-align:middle;">${esc(formatSubjectName(s.subject))}</td>
        <td style="text-align:center; vertical-align:middle;">${s.mtt === null || s.mtt === undefined || s.mtt === '' ? '—' : esc(s.mtt)}</td>
        <td style="text-align:center; vertical-align:middle;">${s.exam === null || s.exam === undefined || s.exam === '' ? '—' : esc(s.exam)}</td>
        <td style="text-align:center; vertical-align:middle; font-weight:bold;">${esc(subTotal)}</td>
        <td style="text-align:center; vertical-align:middle;">${esc(subTotal)}%</td>
        <td style="text-align:center; vertical-align:middle; font-weight:bold;">${esc(info.g)}</td>
      </tr>`;
    }).join('');

    const count = scores.length;
    const meanNum = count ? total / count : 0;
    const meanStr = count ? meanNum.toFixed(1) : '0.0';
    const opened = Number(studentData.opened || 0);
    const present = Number(studentData.present || 0);
    const absent = Math.max(0, opened - present);

    const teacherText = String(studentData.teacher_remark || '').trim();
    const displayTeacher = teacherText && teacherText !== 'No comment provided.'
      ? teacherText
      : getTeacherRemarkFallback(meanNum);
    const displayPrincipal = String(studentData.principal_remark || '').trim() || getPrincipalRemark(meanNum, seasonId);
    const displayAdvisory = getAdvisoryRemark(meanNum, seasonId);
    const seasonLabel = seasonId === 'christmas' ? "Season's Greetings • Christmas Term Report" : 'Official Academic Performance Report';

    return `<div class="report-card report-card--tpl-${esc(templateId)} report-card--season-${esc(seasonId)}" id="${esc(options.cardId || 'pdfArea')}">
      ${buildNonStraightBorderSvg(templateId, seasonId)}

      <div class="report-header">
        <img class="school-logo" src="/assets/img/logo.png" alt="Go-Tegs logo" />
        <div class="header-text">
          <h1 class="school-name">Go-Tegs International School</h1>
          <div class="motto">Motto: Training the Leaders of Tomorrow</div>
          <div class="address">15, Ayesanmi Street, GloryLand Estate, Powerline Bus Stop, Isheri Olofin, Alimosho, Lagos</div>
          <div class="address">Tel: 08066525319, 08106958638</div>
        </div>
      </div>

      <div style="text-align:center;position:relative;z-index:4;">
        <span class="season-banner">${esc(seasonLabel)}</span>
      </div>
      <div class="report-title">${esc(year || 'Current School Year')}${term ? ' · ' + esc(term) : ''} Report</div>

      <div class="info-grid">
        <div class="info-item"><span class="info-label">Name:</span> ${esc(studentData.full_name || '')}</div>
        <div class="info-item"><span class="info-label">School Opened:</span> ${opened}</div>
        <div class="info-item"><span class="info-label">Date of Birth:</span> ${esc(studentData.dob || '---')}</div>
        <div class="info-item"><span class="info-label">Times Present:</span> ${present}</div>
        <div class="info-item"><span class="info-label">Class:</span> ${esc(studentData.class || '—')}${studentData.dept ? ` (${esc(studentData.dept)})` : ''}</div>
        <div class="info-item"><span class="info-label">Times Absent:</span> ${absent}</div>
      </div>

      <table class="report-table">
        <thead>
          <tr>
            <th>Subject</th>
            <th style="text-align:center;">MTT</th>
            <th style="text-align:center;">Examination</th>
            <th style="text-align:center;">TMB</th>
            <th style="text-align:center;">Percentage</th>
            <th style="text-align:center;">Grade</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center;">No result marks entered yet.</td></tr>'}</tbody>
      </table>

      <p class="report-guide">
        <strong>Guide:</strong> MTT = Mid-Term Test (out of 40) &nbsp;|&nbsp; Examination (out of 60) &nbsp;|&nbsp; TMB = Total Mark Obtained (out of 100)
      </p>

      <div class="bottom-wrap">
        <table class="comments-table">
          <tr><td><strong>Class Teacher's Remark:</strong><br />${esc(displayTeacher)}</td></tr>
          <tr><td><strong>Principal's Remark:</strong><br />${esc(displayPrincipal)}</td></tr>
          <tr><td><strong>Conduct &amp; Term Advisory:</strong><br />${esc(displayAdvisory)}</td></tr>
        </table>
        <table class="summary-table">
          <tr><td>Total Mark Obtainable</td><td style="text-align:center;">${count * 100}</td></tr>
          <tr><td>Total Mark Obtained</td><td style="text-align:center;">${total}</td></tr>
          <tr><td>Mean Percentage</td><td style="text-align:center;">${esc(meanStr)}%</td></tr>
          <tr><td>Overall Grade</td><td style="text-align:center;">${esc(gradeInfo(meanNum).g)}</td></tr>
        </table>
      </div>

      <div class="report-footer">
        <div class="timestamp">
          <div>Generated: ${esc(new Date().toLocaleString())}</div>
          ${seasonId === 'christmas' ? '<div class="season-footer-note">Season\'s Greetings &amp; Best Wishes for the Holidays from Go-Tegs International School</div>' : ''}
        </div>
        <div class="sig-space">
          <img class="sig-img" src="/assets/img/signature.png" alt="Authorized Signature" onerror="this.style.display='none'" />
          <div class="sig-line"></div>
          <strong class="sig-label-main">Signed</strong>
        </div>
      </div>
    </div>`;
  }

  async function waitForCardAssets(rootEl) {
    if (!rootEl) return;
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }
    const imgs = Array.from(rootEl.querySelectorAll('img'));
    await Promise.all(imgs.map(img => {
      if (img.complete && img.naturalWidth > 0) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise(resolve => {
        img.addEventListener('load', () => {
          if (typeof img.decode === 'function') img.decode().then(resolve, resolve);
          else resolve();
        }, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }));
  }

  global.GoTegsReport = {
    TEMPLATE_OPTIONS,
    SEASON_OPTIONS,
    SUBJECT_NAMES,
    SECTION_SUBJECTS,
    gradeInfo,
    getPrincipalRemark,
    getTeacherRemarkFallback,
    renderReportCard,
    waitForCardAssets
  };
})(window);
