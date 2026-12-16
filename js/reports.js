/* AcadDesk – weekly QA report (data rows + Excel workbook). Needs XLSX (xlsx-js-style) for the workbook. */
(function (root) {
  'use strict';
  const U = root.AcadUtil;

  function classLabel(x) {
    return [x.level, x.programme || x.department].filter(Boolean).join(' ');
  }

  function levelRange(levels) {
    const list = Array.from(new Set(levels.filter(Boolean))).sort((a, b) => U.levelSortKey(a) - U.levelSortKey(b));
    if (!list.length) return '';
    if (list.length === 1) return list[0];
    if (list.every((l) => /^\d+L$/i.test(l))) return list[0] + '-' + list[list.length - 1];
    return list.join(', ');
  }

  function joinAnd(parts) {
    if (parts.length <= 1) return parts.join('');
    return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }

  function teachingDates(weekStart, settings) {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const iso = U.addDays(weekStart, i);
      if ((settings.teachingDays || [1, 2, 3, 4, 5]).includes(U.fromISO(iso).getDay())) out.push(iso);
    }
    return out;
  }

  /*
   * ctx: { settings, weekStart, lectures, reps, statuses, ncrs, schedule }
   * Returns one row per teaching day in the layout of the sample weekly report.
   */
  function buildWeeklyRows(ctx) {
    const s = ctx.settings;
    const reps = ctx.reps.filter((r) => !r.archived);
    const days = teachingDates(ctx.weekStart, s);
    const holidayMap = {};
    (s.holidays || []).forEach((h) => { holidayMap[h.date] = h.name || 'Public holiday'; });
    const use24 = !!s.time24;
    const venue = (s.sites && s.sites.length) ? s.sites.join(', ') : Array.from(new Set(ctx.lectures.map((l) => l.venue).filter(Boolean))).join(', ');
    const level = levelRange(reps.map((r) => r.level));
    const department = Array.from(new Set(reps.map((r) => r.department).filter(Boolean))).join(', ');
    const notSubmitted = reps.filter((r) => (ctx.statuses || {})[r.id] === 'notsubmitted' || !(ctx.statuses || {})[r.id] || (ctx.statuses || {})[r.id] === 'pending');
    const noReportText = notSubmitted.length ? 'No report received from ' + joinAnd(notSubmitted.map((r) => classLabel(r))) : '';
    const ncrById = {};
    (ctx.ncrs || []).forEach((n) => { ncrById[n.id] = n; });

    return days.map((iso, i) => {
      const row = {
        sn: i + 1, date: iso, time: U.displayRange(s.dayStart, s.dayEnd, use24), venue, level, department,
        lecturer: 'All', course: '', remarks: '', hasMissed: false, holiday: !!holidayMap[iso]
      };
      if (holidayMap[iso]) {
        row.course = holidayMap[iso];
        row.remarks = holidayMap[iso];
        return row;
      }
      const dayLecs = ctx.lectures.filter((l) => l.date === iso).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      if (!dayLecs.length) {
        row.course = 'All scheduled lectures took place as expected';
        row.remarks = 'All scheduled lectures took place as expected';
      } else {
        row.hasMissed = true;
        const parts = dayLecs.map((l) => (l.course || 'a lecture') + ' affecting ' + classLabel(l) + ' class' + (l.start ? ' (' + U.displayTime(l.start, use24) + ')' : ''));
        row.course = 'All scheduled lectures took place as expected except for ' + joinAnd(parts);
        const allShared = dayLecs.every((l) => l.ncrId && ncrById[l.ncrId] && ncrById[l.ncrId].sharedAt);
        const plural = dayLecs.length > 1;
        row.remarks = allShared
          ? 'HOD notified on the missed lecture' + (plural ? 's' : '') + ' for rescheduling'
          : 'Missed lecture' + (plural ? 's' : '') + ' noted; HOD to be notified';
      }
      if (noReportText) row.remarks += '. ' + noReportText;
      return row;
    });
  }

  function fileName(weekStart, settings) {
    const days = teachingDates(weekStart, settings);
    const from = days[0] || weekStart, to = days[days.length - 1] || U.addDays(weekStart, 4);
    return 'Weekly QA report of ' + U.rangeLabel(from, to) + '.xlsx';
  }

  function statusLabel(st) {
    return { nomissed: 'No missed lecture', missed: 'Missed lectures reported', notsubmitted: 'Not submitted', pending: 'Pending' }[st] || 'Pending';
  }

  /* ---------- Excel workbook ---------- */

  const BORDER = { top: { style: 'thin', color: { rgb: '000000' } }, bottom: { style: 'thin', color: { rgb: '000000' } }, left: { style: 'thin', color: { rgb: '000000' } }, right: { style: 'thin', color: { rgb: '000000' } } };
  const HEAD = { font: { bold: true, name: 'Calibri', sz: 11 }, alignment: { wrapText: true, vertical: 'center', horizontal: 'center' }, border: BORDER };
  const CELL = { font: { name: 'Calibri', sz: 11 }, alignment: { wrapText: true, vertical: 'top' }, border: BORDER };

  function styledSheet(XLSX, header, rows, widths, opts) {
    opts = opts || {};
    const aoa = [header].concat(rows);
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const ref = XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[ref]) ws[ref] = { t: 's', v: '' };
        const st = JSON.parse(JSON.stringify(R === 0 ? HEAD : CELL));
        if (R > 0 && opts.highlightRows && opts.highlightRows.includes(R - 1)) st.fill = { patternType: 'solid', fgColor: { rgb: 'FFF2CC' } };
        if (R > 0 && ws[ref].t === 'd') { ws[ref].z = opts.dateFormat || 'dd/mm/yyyy'; st.alignment.horizontal = 'left'; }
        ws[ref].s = st;
      }
    }
    ws['!cols'] = widths.map((w) => ({ wch: w }));
    return ws;
  }

  function excelDateFormat(fmt) {
    return { 'MM/DD/YYYY': 'mm/dd/yyyy', 'YYYY-MM-DD': 'yyyy-mm-dd', 'DD.MM.YYYY': 'dd.mm.yyyy' }[fmt] || 'dd/mm/yyyy';
  }

  function buildWorkbook(rows, ctx) {
    const XLSX = root.XLSX;
    const s = ctx.settings;
    const wb = XLSX.utils.book_new();
    const dfmt = excelDateFormat(s.dateFormat);
    const main = rows.map((r) => [r.sn, U.fromISO(r.date), r.time, r.venue, r.level, r.department, r.lecturer, r.course, r.remarks]);
    const hl = (s.report && s.report.highlight) ? rows.map((r, i) => (r.hasMissed ? i : -1)).filter((i) => i >= 0) : [];
    XLSX.utils.book_append_sheet(wb, styledSheet(XLSX,
      ['S.No', 'DATE', 'LECTURE TIME', 'VENUE (Block Name & Room no)', 'LEVEL', 'DEPARTMENT', 'LECTURER NAME', 'COURSE CODE & NAME', 'REMARKS'],
      main, [6, 14, 16, 34, 13, 34, 14, 40, 36], { highlightRows: hl, dateFormat: dfmt }), 'QA report');

    if (!s.report || s.report.extraSheets !== false) {
      const use24 = !!s.time24;
      const repById = {}; ctx.reps.forEach((r) => { repById[r.id] = r; });
      const ncrById = {}; (ctx.ncrs || []).forEach((n) => { ncrById[n.id] = n; });
      const det = ctx.lectures.slice().sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))).map((l, i) => {
        const n = l.ncrId && ncrById[l.ncrId];
        return [i + 1, U.fromISO(l.date), U.displayRange(l.start, l.end, use24) || l.timeText || '', l.venue || '', l.faculty || '', l.department || '', l.level || '',
          l.programme || '', l.lecturer || '', l.course || '', l.remarks || '', (repById[l.repId] || {}).name || '',
          n ? n.ref : '', n ? n.status : '', l.makeupDate ? U.fromISO(l.makeupDate) : '', l.makeupStatus || ''];
      });
      XLSX.utils.book_append_sheet(wb, styledSheet(XLSX,
        ['S.No', 'DATE', 'LECTURE TIME', 'VENUE', 'FACULTY', 'DEPARTMENT', 'LEVEL', 'PROGRAMME', 'LECTURER NAME', 'COURSE CODE & NAME', 'REMARKS', 'CLASS REP', 'NCR REF', 'NCR STATUS', 'MAKEUP DATE', 'MAKEUP STATUS'],
        det, [6, 13, 16, 24, 22, 20, 8, 16, 22, 26, 26, 20, 18, 12, 13, 14], { dateFormat: dfmt }), 'Missed lectures');

      const reps = ctx.reps.filter((r) => !r.archived).sort((a, b) => U.levelSortKey(a.level) - U.levelSortKey(b.level) || (a.department || '').localeCompare(b.department || ''));
      const cov = reps.map((r, i) => {
        const st = (ctx.statuses || {})[r.id] || 'pending';
        const count = ctx.lectures.filter((l) => l.repId === r.id).length;
        return [i + 1, r.level || '', r.department || '', r.faculty || '', r.name || '', statusLabel(st === 'pending' ? 'notsubmitted' : st), count];
      });
      XLSX.utils.book_append_sheet(wb, styledSheet(XLSX,
        ['S.No', 'LEVEL', 'DEPARTMENT / PROGRAMME', 'FACULTY', 'CLASS REP', 'STATUS', 'MISSED LECTURES'],
        cov, [6, 10, 26, 24, 22, 26, 10]), 'Class coverage');

      const sum = summarise(ctx);
      XLSX.utils.book_append_sheet(wb, styledSheet(XLSX, ['ITEM', 'VALUE'], sum, [48, 30]), 'Summary');
    }
    return wb;
  }

  function summarise(ctx) {
    const reps = ctx.reps.filter((r) => !r.archived);
    const st = ctx.statuses || {};
    const count = (k) => reps.filter((r) => (st[r.id] || 'pending') === k).length;
    const rows = [
      ['Week', (function () { const d = teachingDates(ctx.weekStart, ctx.settings); return U.rangeLabel(d[0] || ctx.weekStart, d[d.length - 1] || U.addDays(ctx.weekStart, 4)); })()],
      ['Classes in register', reps.length],
      ['Classes that reported', count('nomissed') + count('missed')],
      ['Classes with no missed lecture', count('nomissed')],
      ['Classes reporting missed lectures', count('missed')],
      ['Classes that did not submit', count('notsubmitted') + count('pending')],
      ['Total missed lectures', ctx.lectures.length]
    ];
    const group = (key) => {
      const m = {};
      ctx.lectures.forEach((l) => { const k = (key === 'class' ? classLabel(l) : l[key]) || 'Not stated'; m[k] = (m[k] || 0) + 1; });
      return Object.keys(m).sort().map((k) => [k, m[k]]);
    };
    group('department').forEach(([k, v]) => rows.push(['Missed lectures – department: ' + k, v]));
    group('level').forEach(([k, v]) => rows.push(['Missed lectures – level: ' + k, v]));
    group('lecturer').forEach(([k, v]) => rows.push(['Missed lectures – lecturer: ' + k, v]));
    const sched = (ctx.schedule || []).filter((x) => x.date >= ctx.weekStart && x.date <= U.addDays(ctx.weekStart, 6));
    rows.push(['Scheduled lectures this week (from imported schedule)', sched.length || 'No schedule imported']);
    if (sched.length) rows.push(['Percentage of scheduled lectures missed', (Math.round((ctx.lectures.length / sched.length) * 1000) / 10) + '%']);
    return rows;
  }

  async function workbookBlob(rows, ctx) {
    const wb = buildWorkbook(rows, ctx);
    const out = root.XLSX.write(wb, { bookType: 'xlsx', type: 'array', cellStyles: true });
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  root.AcadReports = { buildWeeklyRows, buildWorkbook, workbookBlob, fileName, classLabel, levelRange, teachingDates, statusLabel, summarise };
})(typeof window !== 'undefined' ? window : globalThis);
