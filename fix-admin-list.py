with open('backend/routes/jobApplications.js', 'r', encoding='utf-8') as f:
    content = f.read()

# The recruiter subquery to add to each SELECT
recruiter_col = """            -- Recruiter assignment (latest per candidate across all jobs)
            (SELECT u2.name FROM job_candidate_assignments jca2
             JOIN users u2 ON u2.id = jca2.assigned_recruiter_id
             WHERE jca2.candidate_id = c.candidate_id
             ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_name,
            (SELECT jca2.assigned_recruiter_id FROM job_candidate_assignments jca2
             WHERE jca2.candidate_id = c.candidate_id
             ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_id"""

# Add recruiter columns to all 4 query variants
# They all end with c.current_ctc::text as current_ctc (or resume_path)
# We'll add after current_ctc in each

old1 = """            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc
          FROM candidates c
          INNER JOIN job_applications ja ON ja.candidate_id = c.candidate_id AND ja.job_id = $1
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY c.candidate_id, ja.applied_at DESC
        `;
        params.push(filterJobId);"""

new1 = """            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
""" + recruiter_col + """
          FROM candidates c
          INNER JOIN job_applications ja ON ja.candidate_id = c.candidate_id AND ja.job_id = $1
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY c.candidate_id, ja.applied_at DESC
        `;
        params.push(filterJobId);"""

old2 = """            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
            COALESCE(ja.resume_path, c.resume_link) as resume_path
          FROM candidates c
          LEFT JOIN job_applications ja ON ja.candidate_id = c.candidate_id
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY c.candidate_id, ja.applied_at DESC NULLS LAST
        `;
      }
    } else {"""

new2 = """            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
""" + recruiter_col + """
          FROM candidates c
          LEFT JOIN job_applications ja ON ja.candidate_id = c.candidate_id
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY c.candidate_id, ja.applied_at DESC NULLS LAST
        `;
      }
    } else {"""

if old1 in content:
    content = content.replace(old1, new1, 1)
    print("Replaced query 1 (SuperAdmin with jobId)")
else:
    print("ERROR: query 1 not found")

if old2 in content:
    content = content.replace(old2, new2, 1)
    print("Replaced query 2 (SuperAdmin no jobId)")
else:
    print("ERROR: query 2 not found")

with open('backend/routes/jobApplications.js', 'w', encoding='utf-8') as f:
    f.write(content)
print("Done")
