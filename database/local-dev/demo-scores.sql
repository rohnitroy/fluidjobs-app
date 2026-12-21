-- Sample AI match scores for the 12 demo candidates (local demo only).
-- Run after seed-demo-data.js. Safe to re-run.
-- Writes both places the UI reads from: job_applications (jsonb) and ai_data (text[]).

WITH s(name, score, skills, matched, missing, summary) AS (VALUES
  ('Aarav Mehta',     88, '{React,TypeScript,"Tailwind CSS",Jest,Redux,Next.js}', '{React,TypeScript,"Tailwind CSS",Testing}', '{}',
   'Six years building React and TypeScript apps, led a design-system migration to Tailwind. Strong testing habits with Jest and Playwright.'),
  ('Diya Sharma',     76, '{React,JavaScript,"Tailwind CSS",Testing,Vite}',       '{React,"Tailwind CSS",Testing}',            '{TypeScript}',
   'Solid React engineer with good UI polish. Mostly JavaScript so far; TypeScript experience is limited.'),
  ('Kabir Rao',       61, '{Vue.js,JavaScript,CSS,Testing}',                      '{Testing}',                                 '{React,TypeScript}',
   'Experienced front-end developer, but in Vue rather than React. Would need ramp-up on the React and TypeScript stack.'),
  ('Ananya Iyer',     42, '{HTML,CSS,jQuery,WordPress}',                          '{}',                                        '{React,TypeScript,Testing}',
   'Background is mainly WordPress and jQuery sites. Little evidence of modern React or TypeScript work.'),
  ('Rohan Gupta',     91, '{Node.js,PostgreSQL,"REST APIs",Docker,Redis,AWS}',    '{Node.js,PostgreSQL,"REST APIs",Docker}',   '{}',
   'Seven years of Node.js back-end work, designed REST APIs on PostgreSQL and runs services in Docker on AWS.'),
  ('Meera Nair',      82, '{Node.js,"REST APIs",Docker,MongoDB,Kubernetes}',      '{Node.js,"REST APIs",Docker}',              '{PostgreSQL}',
   'Strong Node.js and container experience. Databases have been MongoDB rather than PostgreSQL.'),
  ('Vikram Singh',    69, '{Node.js,PostgreSQL,Express}',                         '{Node.js,PostgreSQL}',                      '{Docker,"REST APIs"}',
   'Comfortable with Node.js and PostgreSQL. Limited exposure to Docker and API design at scale.'),
  ('Ishita Banerjee', 57, '{Python,Django,PostgreSQL,"REST APIs"}',               '{PostgreSQL,"REST APIs"}',                  '{Node.js,Docker}',
   'Good back-end fundamentals in Python and Django. Has not worked with Node.js.'),
  ('Arjun Reddy',     38, '{Java,"Spring Boot",MySQL}',                           '{}',                                        '{Node.js,PostgreSQL,Docker}',
   'Java and Spring Boot developer. Skills do not line up well with a Node.js role.'),
  ('Sneha Kulkarni',  86, '{Figma,"User Research","Design Systems",Prototyping,"Usability Testing"}', '{Figma,"User Research","Design Systems",Prototyping}', '{}',
   'Product designer with end-to-end ownership: research, design systems in Figma and high-fidelity prototypes.'),
  ('Neel Joshi',      73, '{Figma,Prototyping,"Visual Design",Illustration}',     '{Figma,Prototyping}',                       '{"User Research"}',
   'Strong visual and prototyping skills. Less experience running user research.'),
  ('Tara Menon',      49, '{"Adobe XD",Photoshop,"Graphic Design"}',              '{}',                                        '{Figma,"Design Systems"}',
   'Graphic design background moving into product design. Early in Figma and design-system work.')
),
x AS (
  SELECT ja.application_id, ja.candidate_id, ja.job_id, s.*
  FROM s
  JOIN candidates c ON c.full_name = s.name
  JOIN job_applications ja ON ja.candidate_id = c.candidate_id
),
upd AS (
  UPDATE job_applications ja
     SET resume_score     = x.score,
         extracted_skills = to_jsonb(x.skills::text[]),
         matched_skills   = to_jsonb(x.matched::text[]),
         missing_skills   = to_jsonb(x.missing::text[]),
         ai_summary       = x.summary
    FROM x
   WHERE ja.application_id = x.application_id
  RETURNING 1
)
INSERT INTO ai_data (candidate_id, job_id, resume_score, skills, matched_skills, missing_skills, analysis_summary, updated_at)
SELECT candidate_id, job_id, score, skills::text[], matched::text[], missing::text[], summary, NOW() FROM x
ON CONFLICT (candidate_id) DO UPDATE
   SET job_id = EXCLUDED.job_id, resume_score = EXCLUDED.resume_score, skills = EXCLUDED.skills,
       matched_skills = EXCLUDED.matched_skills, missing_skills = EXCLUDED.missing_skills,
       analysis_summary = EXCLUDED.analysis_summary, updated_at = NOW();
