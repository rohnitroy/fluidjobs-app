/**
 * Fills a LOCAL backend with demo data through the real API, the same way the
 * screens do: one client account, jobs at different approval states, candidates
 * imported and moved through the hiring pipeline, and items waiting for approval.
 *
 * Needs the backend running locally and the test logins from create-test-users.js.
 *   cd backend && node scripts/seed-demo-data.js
 */
const API = process.env.SEED_API_URL || 'http://localhost:8000';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(API)) {
  console.error(`Refusing to seed ${API}: only a backend on this machine is allowed.`);
  process.exit(1);
}
const PASSWORD = process.env.TEST_USER_PASSWORD || 'Local@12345';
const ACCOUNT_NAME = 'Northwind Technologies';

async function call(method, path, token, body, isForm) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${typeof data === 'string' ? data.slice(0, 200) : JSON.stringify(data).slice(0, 300)}`);
  return data;
}

async function login(role) {
  const email = `${role.toLowerCase()}@test.fluidjobs.local`;
  if (role === 'SuperAdmin') {
    const d = await call('POST', '/api/superadmin/login', null, { email, password: PASSWORD });
    return { token: d.token, user: d.admin };
  }
  const d = await call('POST', '/api/auth/admin/login', null, { email, password: PASSWORD });
  return { token: d.token, user: d.user };
}

const STAGES = ['Screening', 'HM Review', 'CV Shortlist', 'Assessment', 'L1 Technical', 'L2 Technical', 'HR Round'];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const JOBS = [
  { job_title: 'Senior Frontend Engineer', job_domain: 'Engineering', job_type: 'Full-time', locations: ['Bengaluru'], mode_of_job: 'Hybrid',
    min_experience: 4, max_experience: 8, min_salary: 1800000, max_salary: 3000000, skills: ['React', 'TypeScript', 'Tailwind CSS', 'Testing'],
    job_description: 'Own the candidate and recruiter experience across our web app. You will build accessible, fast interfaces in React and TypeScript and work closely with design and product.',
    no_of_openings: 2, approve: true },
  { job_title: 'Backend Engineer (Node.js)', job_domain: 'Engineering', job_type: 'Full-time', locations: ['Pune', 'Remote'], mode_of_job: 'Remote',
    min_experience: 2, max_experience: 5, min_salary: 1200000, max_salary: 2200000, skills: ['Node.js', 'PostgreSQL', 'REST APIs', 'Docker'],
    job_description: 'Design and ship reliable APIs that power hiring pipelines, scheduling and analytics. Experience with PostgreSQL and production Node.js services is expected.',
    no_of_openings: 3, approve: true },
  { job_title: 'Product Designer', job_domain: 'Design', job_type: 'Full-time', locations: ['Bengaluru'], mode_of_job: 'Onsite',
    min_experience: 3, max_experience: 6, min_salary: 1500000, max_salary: 2400000, skills: ['Figma', 'User Research', 'Design Systems', 'Prototyping'],
    job_description: 'Shape end-to-end product flows for recruiters and hiring managers, from research to polished UI, and help grow our design system.',
    no_of_openings: 1, approve: true },
  { job_title: 'Data Analyst', job_domain: 'Analytics', job_type: 'Full-time', locations: ['Hyderabad'], mode_of_job: 'Hybrid',
    min_experience: 1, max_experience: 3, min_salary: 800000, max_salary: 1400000, skills: ['SQL', 'Python', 'Power BI', 'Statistics'],
    job_description: 'Turn hiring data into clear dashboards and insights for leadership. Strong SQL and a feel for storytelling with data.',
    no_of_openings: 1, approve: false },
];

const CANDIDATES = [
  ['Aarav Mehta', 'Infosys', 'Frontend Developer', 5, 'Bengaluru', 1600000, 2400000, '30 days'],
  ['Diya Sharma', 'Flipkart', 'UI Engineer', 6, 'Bengaluru', 2200000, 3000000, '60 days'],
  ['Kabir Rao', 'Swiggy', 'Software Engineer', 4, 'Bengaluru', 1500000, 2100000, '30 days'],
  ['Ananya Iyer', 'Razorpay', 'Frontend Engineer', 7, 'Chennai', 2600000, 3200000, '90 days'],
  ['Rohan Gupta', 'TCS', 'Backend Developer', 3, 'Pune', 900000, 1400000, '30 days'],
  ['Meera Nair', 'Zoho', 'Software Engineer', 4, 'Chennai', 1300000, 1900000, '45 days'],
  ['Vikram Singh', 'Paytm', 'Node.js Developer', 2, 'Noida', 1000000, 1500000, 'Immediate'],
  ['Ishita Banerjee', 'Freshworks', 'Backend Engineer', 5, 'Pune', 1800000, 2300000, '60 days'],
  ['Arjun Reddy', 'Wipro', 'API Developer', 3, 'Hyderabad', 1100000, 1600000, '30 days'],
  ['Sneha Kulkarni', 'CRED', 'Product Designer', 4, 'Bengaluru', 1700000, 2300000, '30 days'],
  ['Neel Joshi', 'Myntra', 'UX Designer', 3, 'Bengaluru', 1400000, 1900000, '45 days'],
  ['Tara Menon', 'PhonePe', 'Senior Designer', 6, 'Bengaluru', 2300000, 2800000, '60 days'],
];

// Where each candidate ends up: [job index, candidate index, final stage]
const PLACEMENTS = [
  [0, 0, 'L1 Technical'], [0, 1, 'HR Round'], [0, 2, 'Screening'], [0, 3, 'HM Review'],
  [1, 4, 'CV Shortlist'], [1, 5, 'L2 Technical'], [1, 6, 'Screening'], [1, 7, 'Assessment'], [1, 8, 'Rejected'],
  [2, 9, 'HM Review'], [2, 10, 'Screening'], [2, 11, 'L1 Technical'],
];

async function main() {
  const sa = await login('SuperAdmin');
  const staff = {};
  for (const role of ['Admin', 'HR', 'Recruiter', 'Sales', 'Interviewer']) staff[role] = await login(role);
  console.log('Logged in as all six roles');

  const accounts = await call('GET', '/api/superadmin/accounts', sa.token);
  const list = Array.isArray(accounts) ? accounts : accounts.accounts || [];
  if (list.some((a) => (a.account_name || a.name) === ACCOUNT_NAME)) {
    console.log(`"${ACCOUNT_NAME}" already exists. Rebuild the local database to seed again.`);
    return;
  }

  const account = await call('POST', '/api/superadmin/accounts', sa.token, {
    name: ACCOUNT_NAME, status: 'Active', locations: 'Bengaluru, Pune, Hyderabad',
    assignedUsers: Object.values(staff).map((s) => s.user.id),
  });
  const accountId = account.accountId || account.account_id || account.id || account.account?.account_id;
  console.log('Created account', ACCOUNT_NAME, accountId);

  const team = {
    [staff.Recruiter.user.id]: ['Screening', 'HM Review', 'CV Shortlist'].map(slug),
    [staff.Interviewer.user.id]: ['Assessment', 'L1 Technical', 'L2 Technical'].map(slug),
    [staff.HR.user.id]: ['HR Round'].map(slug),
  };
  const today = new Date();
  const close = new Date(today.getTime() + 45 * 864e5);
  const jobIds = [];
  for (const j of JOBS) {
    const { approve, ...fields } = j;
    const created = await call('POST', '/api/jobs-enhanced/create', staff.Admin.token, {
      ...fields, show_salary_to_candidate: true, education: 'Graduate', education_qualifications: ['Graduate'],
      selected_image: null, registration_opening_date: today.toISOString().slice(0, 10),
      registration_closing_date: close.toISOString().slice(0, 10), job_close_days: 45,
      account_id: accountId, created_by_user_id: staff.Admin.user.id,
      interview_stages: STAGES.map((name, i) => ({ id: slug(name), name, type: 'standard', order: i + 1 })),
      team_assignments: team,
    });
    jobIds.push(created.jobId);
    if (approve) await call('POST', `/api/superadmin/approve-job/${created.jobId}`, sa.token, {});
    console.log(`Created job "${j.job_title}" (${approve ? 'approved' : 'waiting for approval'})`);
  }

  const header = 'full_name,email,phone,current_company,job_title,experience_years,location,current_ctc,expected_ctc,notice_period,gender';
  const rows = CANDIDATES.map(([name, company, title, exp, city, ctc, ectc, notice], i) => {
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`;
    const phone = `98${String(45000000 + i * 1371).padStart(8, '0')}`;
    return [name, email, phone, company, title, exp, city, ctc, ectc, notice, i % 2 ? 'Female' : 'Male'].join(',');
  });
  const form = new FormData();
  form.append('file', new Blob([[header, ...rows].join('\n')], { type: 'text/csv' }), 'demo-candidates.csv');
  const imported = await call('POST', '/api/bulk-import/candidates', staff.Admin.token, form, true);
  const candidateIds = imported.importedIds || [];
  console.log(`Imported ${candidateIds.length} candidates`);
  if (candidateIds.length !== CANDIDATES.length) throw new Error('Not every candidate was imported: ' + JSON.stringify(imported).slice(0, 400));

  for (let jobIndex = 0; jobIndex < 3; jobIndex++) {
    const ids = PLACEMENTS.filter((p) => p[0] === jobIndex).map((p) => candidateIds[p[1]]);
    await call('POST', '/api/bulk-import/add-to-job', staff.Admin.token, { candidateIds: ids, jobId: jobIds[jobIndex] });
  }
  console.log('Added candidates to the three approved jobs');

  // The Admin assigns the Recruiter, who then moves each candidate (the app only lets the assigned recruiter do that).
  const rec = staff.Recruiter.user;
  for (const [jobIndex, candIndex] of PLACEMENTS) {
    await call('POST', '/api/pipeline-stages/assign-recruiter', staff.Admin.token, {
      jobId: jobIds[jobIndex], candidateId: candidateIds[candIndex],
      recruiterId: rec.id, recruiterName: rec.name, recruiterRole: rec.role, assignmentMethod: 'admin',
    });
  }
  console.log(`Assigned ${rec.name} as recruiter`);

  for (const [jobIndex, candIndex, finalStage] of PLACEMENTS) {
    const path = finalStage === 'Rejected' ? ['Screening', 'Rejected'] : STAGES.slice(0, STAGES.indexOf(finalStage) + 1);
    for (const stage of path) {
      await call('POST', '/api/pipeline-stages/update', staff.Recruiter.token, {
        jobId: jobIds[jobIndex], candidateId: candidateIds[candIndex], newStage: stage,
        reason: stage === 'Rejected' ? 'Skills do not match the role' : `Moved to ${stage}`,
        updatedBy: rec.name, assignmentScore: ['Assessment', 'L1 Technical', 'L2 Technical'].includes(stage) ? 7 : undefined,
      });
    }
  }
  console.log('Moved candidates through the pipeline');

  const restricted = CANDIDATES[6][0];
  await call('POST', '/api/candidate-restrictions/restrict', staff.Admin.token, {
    candidateId: candidateIds[6], candidateName: restricted, userId: staff.Admin.user.id,
    userName: staff.Admin.user.name, userRole: 'Admin', reason: 'Duplicate profile submitted through two vendors',
  });
  console.log('Requested a candidate restriction (waiting for SuperAdmin approval)');

  console.log('\nDemo data ready.');
}

main().catch((error) => {
  console.error('Seeding failed:', error.message);
  process.exit(1);
});
