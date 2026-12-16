/* AcadDesk – voice and typed commands for the lecture schedules (rule-based, no AI, works offline). */
(function (root) {
  'use strict';
  const U = root.AcadUtil, SC = root.AcadSchedule;

  const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };

  function clean(text) {
    let s = U.cleanText(text).trim().replace(/[.!?]+$/, '');
    s = s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/gi, (m) => String(WORDNUM[m.toLowerCase()]));
    s = s.replace(/\b(\d{1,2})\s*[.]\s*(\d{2})\b/g, '$1:$2'); // 9.30 -> 9:30
    return s;
  }

  function findDept(name, ctx) {
    const list = SC.deptList(ctx.settings, ctx.posting);
    const n = U.norm(name).replace(/\b(department|dept|schedule|timetable)\b/g, '').trim();
    if (!n) return null;
    return list.find((d) => U.norm(d) === n) || list.find((d) => U.similarity(d, n) >= 0.6) || null;
  }

  function weekByNumber(p, n) { return SC.weekList(p).find((w) => !w.isBreak && w.n === n); }

  // "Thursday week 3", "Thursday 1st October", "Friday" (inside the week on screen), "15/10/2026"
  function resolveDate(text, ctx) {
    const p = ctx.posting;
    const s = text.toLowerCase();
    const wm = /\bweek\s*(\d{1,2})\b/.exec(s);
    const wd = U.DAYS.findIndex((d) => new RegExp('\\b' + d.slice(0, 3) + '[a-z]*\\b').test(s));
    const refYear = U.fromISO(p.startDate).getFullYear();
    const explicit = U.parseDate(s.replace(/\bweek\s*\d+\b/, ''), { dateFormat: ctx.settings.dateFormat, refYear });
    if (explicit && /\d/.test(s.replace(/\bweek\s*\d+\b/, ''))) {
      // a date written without a year that falls before the posting starts belongs to the next year
      if (explicit < p.startDate && !/\d{4}/.test(s)) return U.toISO(new Date(U.fromISO(explicit).setFullYear(refYear + 1)));
      return explicit;
    }
    const week = wm ? weekByNumber(p, +wm[1]) : (ctx.weekN ? weekByNumber(p, ctx.weekN) : null);
    if (wd >= 0 && week) return SC.weekDates(p, week).find((d) => U.fromISO(d).getDay() === wd) || null;
    return null;
  }

  function findSlot(p, text) {
    const m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\b/i.exec(text);
    if (!m) return null;
    let h = +m[1]; const min = m[2] ? +m[2] : 0;
    if (m[3] && /p/i.test(m[3]) && h < 12) h += 12;
    else if (!m[3] && h < 7) h += 12;
    const t = U.pad(h) + ':' + U.pad(min);
    return p.slots.find((s) => s.start === t) || p.slots.find((s) => !s.fixed && U.toMinutes(s.start) <= U.toMinutes(t) && U.toMinutes(s.end) > U.toMinutes(t)) || null;
  }

  function change(summary, apply) { return { ok: true, change: { summary, apply } }; }
  function fail(msg) { return { ok: false, error: msg }; }

  /*
   * ctx: { posting, settings, view: 'faculty'|'department'|'week'|'pattern', dept, weekN }
   * returns { ok, error, nav, undo, change: { summary: [{label, before, after}], apply(posting) } }
   */
  function parse(text, ctx) {
    const raw = clean(text);
    const s = raw.toLowerCase();
    const p = ctx.posting, st = ctx.settings;
    if (!s) return fail('Say or type a command.');
    if (/^(undo|undo that|go back)$/.test(s)) return { ok: true, undo: true };

    let m = /^(?:switch|go|open|show)(?: to)? (.+)$/.exec(s);
    if (m) {
      if (/faculty/.test(m[1])) return { ok: true, nav: { view: 'faculty' } };
      const wk = /^week (\d+)$/.exec(m[1].trim());
      if (wk) return { ok: true, nav: { view: 'week', weekN: +wk[1] } };
      const d = findDept(m[1], ctx);
      return d ? { ok: true, nav: { view: 'department', dept: d } } : fail('No department called "' + m[1] + '" in this posting.');
    }

    m = /^(?:mark|make|set) (.+?) (?:as )?(?:a )?public holiday$/.exec(s);
    if (m) {
      const iso = resolveDate(m[1], ctx);
      if (!iso) return fail('Which date? For example: "Mark Thursday 1st October public holiday".');
      return change([{ label: 'Public holiday', before: U.dayName(iso) + ' ' + U.formatDate(iso, st.dateFormat), after: 'All slots show PUBLIC HOLIDAY' }],
        (pp) => { if (!pp.holidays.some((h) => h.date === iso)) pp.holidays.push({ date: iso, name: 'Public holiday' }); });
    }

    m = /^(?:remove|cancel|delete) (?:the )?public holiday (?:on )?(.+)$/.exec(s) || /^(.+?) is not a public holiday$/.exec(s);
    if (m) {
      const iso = resolveDate(m[1], ctx);
      if (!iso) return fail('Which date?');
      return change([{ label: 'Remove public holiday', before: U.formatDate(iso, st.dateFormat), after: 'Normal day' }], (pp) => { pp.holidays = pp.holidays.filter((h) => h.date !== iso); });
    }

    m = /^(?:(?:in )?week (\d+),? )?replace (.+?) with (.+?)(?: (?:in|for) week (\d+))?$/.exec(s);
    if (m) {
      const wkN = +(m[1] || m[4] || 0);
      const from = raw.match(/replace (.+?) with/i)[1].trim();
      const to = raw.replace(/ (?:in|for) week \d+$/i, '').match(/ with (.+)$/i)[1].trim();
      const depts = ctx.dept ? [ctx.dept] : Object.keys(p.entries || {});
      const week = wkN ? weekByNumber(p, wkN) : null;
      if (wkN && !week) return fail('Week ' + wkN + ' is not in this posting.');
      const dates = week ? new Set(SC.weekDates(p, week)) : null;
      const hits = [];
      depts.forEach((d) => Object.keys((p.entries || {})[d] || {}).forEach((k) => {
        const e = p.entries[d][k];
        if (dates && !dates.has(k.split('|')[0])) return;
        if (e.lecturer && U.similarity(e.lecturer, from) >= 0.5) hits.push({ d, k, before: e.lecturer });
      }));
      if (!hits.length) return fail('No slots with "' + from + '"' + (wkN ? ' in week ' + wkN : '') + '.');
      return change(hits.map((h) => ({ label: h.d + ' ' + U.formatDate(h.k.split('|')[0], st.dateFormat) + ' ' + SC.slotLabel(p.slots.find((x) => x.id === h.k.split('|')[1]) || {}), before: h.before, after: to })),
        (pp) => hits.forEach((h) => { if (pp.entries[h.d][h.k]) pp.entries[h.d][h.k].lecturer = to; }));
    }

    m = /^move (.+?) from (.+?) to (.+)$/.exec(s);
    if (m) {
      const dept = findDept(m[1], ctx);
      if (!dept) return fail('No department called "' + m[1] + '".');
      const a = resolveDate(m[2], ctx), b = resolveDate(m[3], ctx);
      if (!a || !b) return fail('Give both days, for example: "Move Chemical Pathology from Friday week 3 to Monday week 4".');
      const slots = p.slots.filter((sl) => !sl.fixed && SC.cellAt(p, a, sl, st).depts.some((d) => U.norm(d) === U.norm(dept)));
      if (!slots.length) return fail(dept + ' has no slots on ' + U.formatDate(a, st.dateFormat) + '.');
      return change([{ label: dept, before: U.dayName(a) + ' ' + U.formatDate(a, st.dateFormat), after: U.dayName(b) + ' ' + U.formatDate(b, st.dateFormat) + ' (' + slots.length + ' slots)' }], (pp) => {
        pp.exceptions[a] = pp.exceptions[a] || {}; pp.exceptions[b] = pp.exceptions[b] || {};
        slots.forEach((sl) => {
          const c = SC.cellAt(pp, a, sl, st);
          pp.exceptions[b][sl.id] = { text: c.text, lecturer: c.lecturer || '' };
          pp.exceptions[a][sl.id] = { text: ' ', lecturer: '' };
          Object.keys(pp.entries || {}).forEach((d) => { const ka = a + '|' + sl.id, kb = b + '|' + sl.id; if (pp.entries[d][ka]) { pp.entries[d][kb] = pp.entries[d][ka]; delete pp.entries[d][ka]; } });
        });
      });
    }

    // "Thursday week 3, 9:30 slot, topic Hyponatraemia, lecturer Dr Nabilah"
    m = /\btopic\b|\blecturer\b/.exec(s);
    if (m) {
      const head = raw.split(/\b(?:topic|lecturer)\b/i)[0];
      const iso = resolveDate(head, ctx);
      const slot = findSlot(p, head.replace(/\bweek\s*\d+/i, '').replace(/\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i, ''));
      if (!iso) return fail('Which day? For example: "Thursday week 3, 9:30 slot, topic …".');
      if (!slot) return fail('Which time slot? For example: "9:30 slot".');
      const topic = (raw.match(/\btopic\b[:,]?\s*(.+?)(?:,?\s*\blecturer\b|$)/i) || [])[1];
      const lect = (raw.match(/\blecturer\b[:,]?\s*(.+?)(?:,?\s*\btopic\b|$)/i) || [])[1];
      const c = SC.cellAt(p, iso, slot, st);
      const dept = ctx.dept && SC.ownsSlot(c, ctx.dept) ? ctx.dept : (c.depts.length === 1 && SC.ownsSlot(c, c.depts[0]) ? c.depts[0] : null);
      if (!dept) return fail('That slot is not a single department\'s lecture (' + (c.text || c.kind) + ').');
      const before = SC.entry(p, dept, iso, slot) || {};
      const after = { topic: topic != null ? topic.trim().replace(/[,;]$/, '') : before.topic || '', lecturer: lect != null ? lect.trim().replace(/[,;]$/, '') : before.lecturer || '', venue: before.venue || '' };
      const label = dept + ', ' + U.dayName(iso) + ' ' + U.formatDate(iso, st.dateFormat) + ', ' + SC.slotLabel(slot);
      const sum = [];
      if (topic != null) sum.push({ label: label + ' – topic', before: before.topic || '(empty)', after: after.topic });
      if (lect != null) sum.push({ label: label + ' – lecturer', before: before.lecturer || '(empty)', after: after.lecturer });
      return change(sum, (pp) => SC.setEntry(pp, dept, iso, slot, after));
    }

    // "Tuesday week 2, 2 pm, set to Haematology practical (every week)"
    m = /^(.+?)\b(?:set to|change to|subject|becomes)\b\s*(.+?)(\s+every week)?$/.exec(s);
    if (m) {
      const iso = resolveDate(m[1], ctx);
      const slot = findSlot(p, m[1].replace(/\bweek\s*\d+/, ''));
      const text = raw.match(/\b(?:set to|change to|subject|becomes)\b\s*(.+?)(\s+every week)?$/i)[1].trim();
      if (!iso || !slot) return fail('Give the day and time, for example: "Tuesday week 2, 2 pm, set to Haematology".');
      if (slot.fixed) return fail(SC.slotLabel(slot) + ' is fixed as ' + slot.fixed + '.');
      const before = SC.cellAt(p, iso, slot, st).text || '(empty)';
      if (m[3]) {
        const wd = U.fromISO(iso).getDay();
        return change([{ label: 'Every ' + U.dayName(iso) + ', ' + SC.slotLabel(slot), before, after: text }], (pp) => { pp.pattern[wd] = pp.pattern[wd] || {}; pp.pattern[wd][slot.id] = { text, lecturer: '' }; });
      }
      return change([{ label: U.dayName(iso) + ' ' + U.formatDate(iso, st.dateFormat) + ', ' + SC.slotLabel(slot), before, after: text }], (pp) => { pp.exceptions[iso] = pp.exceptions[iso] || {}; pp.exceptions[iso][slot.id] = { text, lecturer: '' }; });
    }

    return fail('Command not understood. Tap "Examples" to see what you can say.');
  }

  const EXAMPLES = [
    'Thursday week 3, 9:30 slot, topic Hyponatraemia, lecturer Dr Nabilah',
    'Week 4, replace Dr Jamila with Prof Nwegbu',
    'Mark Thursday 1st October public holiday',
    'Move Chemical Pathology from Friday week 2 to Monday week 3',
    'Tuesday week 2, 2 pm, set to Haematology practical',
    'Tuesday week 2, 2 pm, set to Haematology practical every week',
    'Switch to Chemical Pathology department schedule',
    'Switch to faculty schedule',
    'Undo'
  ];

  root.AcadCommands = { parse, EXAMPLES, clean };
})(typeof window !== 'undefined' ? window : globalThis);
