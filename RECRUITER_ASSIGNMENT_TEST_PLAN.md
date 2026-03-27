# Enhanced Recruiter Assignment System - Test Plan

## Phase 1: Database Migration Testing

### Step 1.1: Run Migration
```bash
psql -d fluidjobs -f database/migrations/035_enhanced_recruiter_tracking.sql
```

### Step 1.2: Verify Migration
```bash
psql -d fluidjobs -f backend/test-migration.sql
```

### Expected Results:
- ✓ All three tables created successfully
- ✓ All indexes created
- ✓ New columns added to candidate_stage_history
- ✓ No errors in migration

---

## Phase 2: Backend API Testing

### Step 2.1: Start Backend Server
```bash
cd backend
npm start
```

### Step 2.2: Update Test Credentials
Edit `backend/test-recruiter-api.js` and update:
- TEST_USER credentials (admin email/password)
- TEST_DATA (valid jobId, candidateId, recruiterId)

### Step 2.3: Run API Tests
```bash
node backend/test-recruiter-api.js
```

### Expected Results:
- ✅ Login successful
- ✅ Recruiter assigned successfully
- ✅ Current recruiter retrieved
- ✅ Recruiter history retrieved
- ✅ Access check completed
- ✅ Stage updated successfully
- ✅ Stage assignments retrieved

---

## Phase 3: Manual API Testing (Postman/cURL)

### Test 3.1: Assign Recruiter
```bash
POST /api/pipeline-stages/assign-recruiter
{
  "jobId": 1,
  "candidateId": "candidate-123",
  "recruiterId": 2,
  "recruiterName": "John Doe",
  "recruiterRole": "Recruiter",
  "assignmentMethod": "admin"
}
```

### Test 3.2: Check Access
```bash
POST /api/pipeline-stages/check-access
{
  "jobId": 1,
  "candidateId": "candidate-123",
  "currentStage": "Applied"
}
```

### Test 3.3: Update Stage with Recruiter
```bash
POST /api/pipeline-stages/update
{
  "jobId": 1,
  "candidateId": "candidate-123",
  "newStage": "Screening",
  "reason": "Moving to screening",
  "updatedBy": "Admin",
  "newRecruiterId": 2,
  "newRecruiterName": "John Doe",
  "recruiterAssignmentMethod": "admin"
}
```

---

## Phase 4: Frontend Integration (Next Phase)

### Components to Update:
1. ✅ PipelineBoard.tsx - Access control & card display
2. ✅ CandidateProfile.tsx - Timeline enhancements
3. ✅ StageJumpModals.tsx - Enhanced with stage user selection
4. ✅ types.ts - New type definitions

### Features to Implement:
- [ ] Access control checks before stage moves
- [ ] Recruiter assignment UI
- [ ] Stage user selection in modals
- [ ] Recruiter badge display on cards
- [ ] Timeline showing recruiter changes
- [ ] Edit stage assignments functionality

---

## Test Scenarios

### Scenario 1: Self-Assignment by Recruiter
1. Recruiter logs in
2. Views Applied stage candidates
3. Self-assigns to a candidate
4. Moves candidate to Screening
5. Verify "Self-assigned" badge appears

### Scenario 2: Admin Assignment
1. Admin logs in
2. Assigns recruiter to candidate
3. Verify "Assigned by Admin" badge appears
4. Check recruiter history shows admin assignment

### Scenario 3: Access Control - No Recruiter
1. Try to move candidate from Applied without recruiter
2. Should fail with error message
3. Assign recruiter
4. Move should succeed

### Scenario 4: Access Control - Stage Responsibility
1. HR user assigned to Screening stage
2. Can move candidates in Screening
3. Cannot move candidates in other stages (unless recruiter)

### Scenario 5: Recruiter Change
1. Candidate has Recruiter A assigned
2. Admin changes to Recruiter B
3. Timeline shows recruiter change
4. History table records both recruiters

### Scenario 6: Stage User Assignment
1. Move candidate to L1 Technical
2. Multiple interviewers assigned to L1
3. Select specific interviewer(s)
4. Verify assignment tracked in database
5. Card shows assigned interviewer names

---

## Validation Checklist

### Database
- [ ] Migration runs without errors
- [ ] All tables created
- [ ] All indexes created
- [ ] Foreign keys working
- [ ] Data types correct

### Backend API
- [ ] All endpoints respond correctly
- [ ] Access control logic works
- [ ] Recruiter assignment tracked
- [ ] Stage user assignments tracked
- [ ] History entries complete
- [ ] Error handling works

### Business Logic
- [ ] Cannot move from Applied without recruiter
- [ ] Recruiter has full access to their candidates
- [ ] Stage responsibility gives stage-specific access
- [ ] Sales role has no access
- [ [ ] Admin/SuperAdmin always have access
- [ ] Multiple users can be assigned to a stage
- [ ] Recruiter changes tracked in timeline

---

## Rollback Plan

If issues occur:
1. Stop backend server
2. Rollback migration:
```sql
DROP TABLE IF EXISTS candidate_stage_user_assignments CASCADE;
DROP TABLE IF EXISTS candidate_recruiter_history CASCADE;
ALTER TABLE candidate_stage_history 
  DROP COLUMN IF EXISTS assigned_recruiter_id,
  DROP COLUMN IF EXISTS assigned_recruiter_name,
  DROP COLUMN IF EXISTS recruiter_assignment_method,
  DROP COLUMN IF EXISTS stage_assigned_users,
  DROP COLUMN IF EXISTS previous_recruiter_id,
  DROP COLUMN IF EXISTS previous_recruiter_name,
  DROP COLUMN IF EXISTS is_recruiter_change;
```
3. Restore previous version of pipelineStages.js from git

---

## Next Steps After Backend Testing

1. Update TypeScript types
2. Implement frontend access control
3. Add recruiter assignment UI
4. Enhance timeline display
5. Add stage user selection
6. Test end-to-end workflows
7. Deploy to staging
8. User acceptance testing
9. Deploy to production
