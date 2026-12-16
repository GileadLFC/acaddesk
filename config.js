/* AcadDesk configuration – edit this file to change limits, prices and the release stage. */
window.ACAD_CONFIG = {
  APP_VERSION: '5.0.0',

  // Stage 1 (web app): false = every feature unlocked, no limits, no footer.
  // Stage 2 (Play Store build): set to true to switch on billing, limits and the licence check.
  PREMIUM_ENFORCED: false,

  FREE_LIMITS: {
    reps: 20,
    facultySchedules: 1,
    departmentSchedules: 1,
    papersPerSession: 30,
    hallsPerPaper: 2,
    voiceCommandsPerMonth: 50
  },

  FOOTER_TEXT: 'Made with AcadDesk',

  // Prices are set per country in Google Play Console (Stage 2); listed here for reference only.
  PRICES: { monthlyUSD: 2.5, yearlyUSD: 18, trialDays: 14 }
};

/* Starter templates offered in the first-run wizard. Everything stays editable afterwards. */
window.ACAD_STARTERS = {
  medical: {
    name: 'Medical / nursing school',
    terms: { faculty: 'Faculty', college: 'College', department: 'Department', level: 'Level', studentId: 'Matric number', posting: 'Posting', rep: 'Class rep', hod: 'HOD' },
    levels: ['100L', '200L', '300L', '400L', '500L', '600L'],
    escalation: ['HOD', 'Dean', 'Director of Quality Assurance']
  },
  commonwealth: {
    name: 'UK / Commonwealth university',
    terms: { faculty: 'Faculty', college: 'College', department: 'Department', level: 'Level', studentId: 'Student ID', posting: 'Semester', rep: 'Course rep', hod: 'Head of Department' },
    levels: ['100L', '200L', '300L', '400L', '500L'],
    escalation: ['Head of Department', 'Dean', 'Director of Quality Assurance']
  },
  us: {
    name: 'US college',
    terms: { faculty: 'School', college: 'College', department: 'Department', level: 'Year', studentId: 'Student ID', posting: 'Semester', rep: 'Class representative', hod: 'Department Chair' },
    levels: ['Year 1', 'Year 2', 'Year 3', 'Year 4'],
    escalation: ['Department Chair', 'Dean', 'Provost Office']
  },
  poly: {
    name: 'Polytechnic / technical college',
    terms: { faculty: 'School', college: 'College', department: 'Department', level: 'Level', studentId: 'Registration number', posting: 'Semester', rep: 'Class rep', hod: 'HOD' },
    levels: ['ND1', 'ND2', 'HND1', 'HND2'],
    escalation: ['HOD', 'Dean', 'Director of Quality Assurance']
  },
  secondary: {
    name: 'Secondary school',
    terms: { faculty: 'Section', college: 'School', department: 'Department', level: 'Class', studentId: 'Admission number', posting: 'Term', rep: 'Class prefect', hod: 'Head of Department' },
    levels: ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'],
    escalation: ['Head of Department', 'Vice Principal (Academics)', 'Principal']
  },
  blank: {
    name: 'Blank – I will set everything up',
    terms: { faculty: 'Faculty', college: 'College', department: 'Department', level: 'Level', studentId: 'Student ID', posting: 'Term', rep: 'Class rep', hod: 'HOD' },
    levels: [],
    escalation: ['HOD', 'Dean', 'Director of Quality Assurance']
  }
};

window.ACAD_DEFAULT_SETTINGS = function (starterKey) {
  const st = window.ACAD_STARTERS[starterKey] || window.ACAD_STARTERS.medical;
  return {
    id: 'main',
    setupDone: false,
    starter: starterKey || 'medical',
    institution: { name: '', college: '', faculty: '', address: '', website: '', logo: '' },
    terms: Object.assign({}, st.terms),
    spelling: 'en-GB',
    lang: 'en',
    dateFormat: 'DD/MM/YYYY',
    time24: false,
    teachingDays: [1, 2, 3, 4, 5],
    dayStart: '08:00',
    dayEnd: '17:00',
    weekStart: 1,
    country: '',
    timeZone: (Intl.DateTimeFormat().resolvedOptions().timeZone) || '',
    session: '',
    postingEnd: '',
    holidays: [],
    sites: [],
    departments: [],
    levels: st.levels.slice(),
    aliases: [],
    hods: [],
    escalation: st.escalation.map((label, i) => ({ label, name: '', title: '', email: '', phone: '', useHodDirectory: i === 0 })),
    template: {
      fields: [
        { label: 'DATE', key: 'date' },
        { label: 'LECTURE TIME', key: 'time' },
        { label: 'VENUE (Block Name and Room Number)', key: 'venue' },
        { label: 'FACULTY', key: 'faculty' },
        { label: 'DEPARTMENT', key: 'department' },
        { label: "LECTURER'S NAME", key: 'lecturer' },
        { label: 'COURSE CODE AND TITLE', key: 'course' },
        { label: 'REMARKS', key: 'remarks' }
      ],
      noMissed: ['No missed lecture', 'No missed lectures', 'Nil', 'None', 'All lectures held', 'No missed class']
    },
    ncr: {
      title: 'Standard Non-Conformance Logging & Escalation Template',
      refFormat: 'QA/NCR/{YYYY}/{SEQ}',
      seq: 0,
      grouping: 'lecture',
      targetMode: 'postingEnd', // 'postingEnd' or 'days'
      fallbackDays: 14,
      correctiveActions: ['Missed lecture to be rescheduled', 'Lecturer to explain absence in writing', 'Makeup class to be arranged with the class rep'],
      labels: {
        facultyDept: 'Faculty/Department', dateIdentified: 'Date Identified', nonConformance: 'Non-Conformance',
        evidence: 'Evidence/Reference', responsible: 'Responsible Person/Unit', corrective: 'Corrective Action Required',
        target: 'Target Completion Date', escalation: 'Escalation Level', status: 'Status', verification: 'Verification & Closure'
      },
      statuses: ['Open', 'In Progress', 'Closed'],
      hidden: [],
      extra: []
    },
    officer: { name: '', title: 'Quality Assurance Officer' },
    report: { extraSheets: true, highlight: false },
    halls: [],
    reminders: { reportDueDay: 1, examLeadDays: 3, makeupDays: 14 },
    accessibility: { textSize: 'normal', contrast: false, underline: false, reduceMotion: false },
    lock: { enabled: false, idleMinutes: 5 },
    currentTerm: '',
    termStart: '',
    termHistory: [],
    modules: { contacts: false },
    contacts: { deadlineDay: 5, remindDay: 5, remindTime: '12:00' },
    templates: {},
    premium: false,
    reminderMessage: 'Good day. Please send this week\'s missed-lecture report for your class using the format below, or reply "No missed lecture".',
    voiceLocale: 'en-GB',
    lastBackup: null,
    createdAt: new Date().toISOString()
  };
};
