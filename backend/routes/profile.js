const express = require('express');
const pool = require('../config/database');
const { authenticateToken } = require('./auth');
const { upload, uploadToLocal } = require('../config/storage');
const { analyzeResumeForJobs } = require('../utils/resumeAnalyzer');
const path = require('path');
const router = express.Router();

// Upload profile image
router.post('/upload-profile-image', authenticateToken, upload.single('profileImage'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const candidateId = req.user.candidateId;
    if (!candidateId) {
      return res.status(400).json({ error: 'Invalid user token' });
    }
    const publicUrl = await uploadToLocal(req.file, 'profile-images');
    const result = await pool.query(
      'UPDATE candidates SET profile_image_url = $1, updated_at = CURRENT_TIMESTAMP WHERE candidate_id = $2 RETURNING profile_image_url',
      [publicUrl, candidateId]
    );
    res.json({ success: true, fileUrl: publicUrl });
  } catch (error) {
    console.error('Profile image upload error:', error.message);
    res.status(500).json({ error: 'Upload failed', details: error.message });
  }
});

// Upload cover image
router.post('/upload-cover-image', authenticateToken, upload.single('coverImage'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const candidateId = req.user.candidateId;

    await pool.query(
      'UPDATE candidates SET cover_image_url = $1, updated_at = CURRENT_TIMESTAMP WHERE candidate_id = $2',
      [fileUrl, candidateId]
    );

    res.json({ success: true, fileUrl });
  } catch (error) {
    console.error('Cover image upload error:', error);
    res.status(500).json({ error: 'Failed to upload cover image' });
  }
});

// Upload resume
router.post('/upload-resume', authenticateToken, upload.single('resume'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const candidateId = req.user.candidateId;
    if (!candidateId) {
      return res.status(400).json({ error: 'Invalid user token' });
    }
    const publicUrl = await uploadToLocal(req.file, 'resumes');
    const result = await pool.query('SELECT resume_files FROM candidates WHERE candidate_id = $1', [candidateId]);
    const currentResumes = result.rows[0]?.resume_files || [];
    const newResume = {
      id: Date.now().toString(),
      name: req.file.originalname,
      url: publicUrl,
      uploadedAt: new Date().toISOString()
    };
    const updatedResumes = [...currentResumes, newResume];
    await pool.query(
      'UPDATE candidates SET resume_files = $1, updated_at = CURRENT_TIMESTAMP WHERE candidate_id = $2',
      [JSON.stringify(updatedResumes), candidateId]
    );
    // Analyze resume and match with jobs (non-blocking)
    try {
      const jobsResult = await pool.query("SELECT * FROM jobs_enhanced WHERE LOWER(status) IN ('published', 'active')");
      const jobs = jobsResult.rows;
      if (jobs.length > 0) {
        const resumeFilePath = path.join(__dirname, '..', publicUrl.replace(/^\//, ''));
        const analysisResult = await analyzeResumeForJobs(resumeFilePath, jobs);
        for (const match of analysisResult.matches) {
          await pool.query(
            'INSERT INTO job_matches (candidate_id, job_id, match_score, matched_keywords) VALUES ($1, $2, $3, $4) ON CONFLICT (candidate_id, job_id) DO UPDATE SET match_score = $3, matched_keywords = $4',
            [candidateId, match.jobId, match.score, JSON.stringify(match.matchedKeywords)]
          );
        }
      }
    } catch (analysisError) {
      console.error('Resume analysis error:', analysisError.message);
    }
    res.json({ success: true, fileUrl: publicUrl, resume: newResume });
  } catch (error) {
    console.error('Resume upload error:', error.message);
    res.status(500).json({ error: 'Failed to upload resume', details: error.message });
  }
});

// Get user profile with files
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const candidateId = req.user.candidateId;
    if (!candidateId) {
      // Non-candidate users (Admin, Recruiter, HR) — return empty profile gracefully
      return res.json({ success: true, profile: null, isAdminUser: true });
    }
    const result = await pool.query('SELECT * FROM candidates WHERE candidate_id = $1', [candidateId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    const profile = result.rows[0];
    const responseData = {
      ...profile,
      phone: profile.phone_number || '',
      phone_number: profile.phone_number || '',
      gender: profile.gender || '',
      marital_status: profile.marital_status || '',
      city: profile.city || profile.location || '',
      location: profile.city || profile.location || '',
      current_company: profile.current_company || '',
      notice_period: profile.notice_period || '',
      work_mode: profile.work_mode || '',
      last_company: profile.last_company || '',
      work_status: profile.work_status || '',
      resume_files: Array.isArray(profile.resume_files) ? profile.resume_files : [],
      documents: Array.isArray(profile.documents) ? profile.documents : [],
      roll_no: profile.roll_no || '',
      first_name: profile.first_name || '',
      middle_name: profile.middle_name || '',
      last_name: profile.last_name || '',
      course: profile.course || '',
      primary_specialization: profile.primary_specialization || '',
      date_of_birth: profile.date_of_birth || '',
      blood_group: profile.blood_group || '',
      medical_history: profile.medical_history || '',
      disability: profile.disability || '',
      known_languages: profile.known_languages || '',
      dream_company: profile.dream_company || '',
      created_at: profile.created_at
    };
    res.json(responseData);
  } catch (error) {
    console.error('Get profile error:', error.message);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// Update user profile
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const candidateId = req.user.candidateId;
    const { fullName, phone, email, gender, maritalStatus, workStatus, currentCompany, noticePeriod, currentCTC, lastCompany, previousCTC, city, workMode, college, joiningDate, leavingDate } = req.body;

    if (!candidateId) {
      return res.status(400).json({ error: 'Invalid user token - missing candidateId' });
    }

    const checkResult = await pool.query('SELECT candidate_id FROM candidates WHERE candidate_id = $1', [candidateId]);
    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Candidate not found in database' });
    }

    const fullNameValue = fullName?.trim() || null;
    const phoneValue = phone?.trim() || null;
    const emailValue = email?.trim() || null;
    const genderValue = gender?.trim() || null;
    const maritalStatusValue = maritalStatus?.trim() || null;
    const workStatusValue = workStatus?.trim() || null;
    const currentCompanyValue = currentCompany?.trim() || null;
    const noticePeriodValue = noticePeriod?.trim() || null;
    const lastCompanyValue = lastCompany?.trim() || null;
    const cityValue = city?.trim() || null;
    const workModeValue = workMode?.trim() || null;
    const collegeValue = college?.trim() || null;
    const joiningDateValue = joiningDate?.trim() || null;
    const leavingDateValue = leavingDate?.trim() || null;
    const currentCTCNumeric = currentCTC ? parseFloat(currentCTC) : null;
    const previousCTCNumeric = previousCTC ? parseFloat(previousCTC) : null;

    const result = await pool.query(
      `UPDATE candidates SET 
        full_name = $1, phone_number = $2, email = $3, gender = $4, marital_status = $5, 
        work_status = $6, current_company = $7, notice_period = $8, current_ctc = $9, 
        last_company = $10, previous_ctc = $11, city = $12, location = $12, work_mode = $13,
        college = $14, joining_date = $15, leaving_date = $16, updated_at = CURRENT_TIMESTAMP 
      WHERE candidate_id = $17 RETURNING *`,
      [fullNameValue, phoneValue, emailValue, genderValue, maritalStatusValue, workStatusValue, currentCompanyValue, noticePeriodValue, currentCTCNumeric, lastCompanyValue, previousCTCNumeric, cityValue, workModeValue, collegeValue, joiningDateValue, leavingDateValue, candidateId]
    );

    res.json({ success: true, message: 'Profile saved successfully', profile: result.rows[0] });
  } catch (error) {
    console.error('Profile update error:', error.message);
    res.status(500).json({ error: 'Failed to update profile', details: error.message });
  }
});

// Update basic details
router.put('/basic-details', authenticateToken, async (req, res) => {
  try {
    const candidateId = req.user.candidateId;
    const {
      rollNo,
      firstName,
      middleName,
      lastName,
      course,
      primarySpecialization,
      gender,
      dateOfBirth,
      bloodGroup,
      maritalStatus,
      medicalHistory,
      disability,
      knownLanguages,
      dreamCompany
    } = req.body;

    if (!candidateId) {
      return res.status(400).json({ error: 'Invalid user token' });
    }

    // Convert empty strings to NULL
    const rollNoValue = rollNo?.trim() || null;
    const firstNameValue = firstName?.trim() || null;
    const middleNameValue = middleName?.trim() || null;
    const lastNameValue = lastName?.trim() || null;
    const courseValue = course?.trim() || null;
    const primarySpecializationValue = primarySpecialization?.trim() || null;
    const genderValue = (gender && gender !== 'Select') ? gender.trim() : null;
    const dateOfBirthValue = dateOfBirth?.trim() || null;
    const bloodGroupValue = (bloodGroup && bloodGroup !== 'Select') ? bloodGroup.trim() : null;
    const maritalStatusValue = (maritalStatus && maritalStatus !== 'Select') ? maritalStatus.trim() : null;
    const medicalHistoryValue = medicalHistory?.trim() || null;
    const disabilityValue = (disability && disability !== 'Select') ? disability.trim() : null;
    const knownLanguagesValue = knownLanguages?.trim() || null;
    const dreamCompanyValue = dreamCompany?.trim() || null;

    // Update full_name from first, middle, last names
    const fullNameParts = [firstNameValue, middleNameValue, lastNameValue].filter(Boolean);
    const fullNameValue = fullNameParts.length > 0 ? fullNameParts.join(' ') : null;

    const result = await pool.query(
      `UPDATE candidates SET 
        roll_no = $1,
        first_name = $2,
        middle_name = $3,
        last_name = $4,
        full_name = $5,
        course = $6,
        primary_specialization = $7,
        gender = $8,
        date_of_birth = $9,
        blood_group = $10,
        marital_status = $11,
        medical_history = $12,
        disability = $13,
        known_languages = $14,
        dream_company = $15,
        updated_at = CURRENT_TIMESTAMP
      WHERE candidate_id = $16
      RETURNING *`,
      [
        rollNoValue,
        firstNameValue,
        middleNameValue,
        lastNameValue,
        fullNameValue,
        courseValue,
        primarySpecializationValue,
        genderValue,
        dateOfBirthValue,
        bloodGroupValue,
        maritalStatusValue,
        medicalHistoryValue,
        disabilityValue,
        knownLanguagesValue,
        dreamCompanyValue,
        candidateId
      ]
    );

    console.log('SUCCESS: Basic details updated');
    console.log('=== BASIC DETAILS UPDATE END ===\n');

    res.json({ success: true, message: 'Basic details saved successfully', data: result.rows[0] });
  } catch (error) {
    console.log('ERROR in basic details update:', error.message);
    console.log('=== BASIC DETAILS UPDATE END (ERROR) ===\n');
    res.status(500).json({ error: 'Failed to update basic details', details: error.message });
  }
});

// Delete resume
router.delete('/delete-resume/:resumeId', authenticateToken, async (req, res) => {
  try {
    const candidateId = req.user.candidateId;
    const { resumeId } = req.params;

    const result = await pool.query('SELECT resume_files FROM candidates WHERE candidate_id = $1', [candidateId]);
    const currentResumes = result.rows[0]?.resume_files || [];

    const updatedResumes = currentResumes.filter(r => r.id !== resumeId);

    await pool.query(
      'UPDATE candidates SET resume_files = $1, updated_at = CURRENT_TIMESTAMP WHERE candidate_id = $2',
      [JSON.stringify(updatedResumes), candidateId]
    );

    res.json({ success: true, message: 'Resume deleted successfully' });
  } catch (error) {
    console.error('Error deleting resume:', error);
    res.status(500).json({ error: 'Failed to delete resume' });
  }
});

// Manually trigger resume analysis
router.post('/analyze-resume', authenticateToken, async (req, res) => {
  try {
    const candidateId = req.user.candidateId;

    // Get candidate's latest resume
    const result = await pool.query('SELECT resume_files FROM candidates WHERE candidate_id = $1', [candidateId]);
    const resumes = result.rows[0]?.resume_files || [];

    if (resumes.length === 0) {
      return res.status(400).json({ error: 'No resume found. Please upload a resume first.' });
    }

    const latestResume = resumes[resumes.length - 1];
    const resumeFilePath = path.join(__dirname, '..', latestResume.url.replace(/^\//, ''));

    // Get all published jobs
    const jobsResult = await pool.query("SELECT * FROM jobs_enhanced WHERE LOWER(status) IN ('published', 'active')");
    const jobs = jobsResult.rows;

    if (jobs.length === 0) {
      return res.json({ success: true, message: 'No jobs available to match against', matches: [] });
    }

    // Analyze resume
    const analysisResult = await analyzeResumeForJobs(resumeFilePath, jobs);

    // Store matches
    for (const match of analysisResult.matches) {
      await pool.query(
        'INSERT INTO job_matches (candidate_id, job_id, match_score, matched_keywords) VALUES ($1, $2, $3, $4) ON CONFLICT (candidate_id, job_id) DO UPDATE SET match_score = $3, matched_keywords = $4',
        [candidateId, match.jobId, match.score, JSON.stringify(match.matchedKeywords)]
      );
    }

    res.json({
      success: true,
      message: `Found ${analysisResult.matches.length} job matches`,
      matchCount: analysisResult.matches.length,
      resumeKeywords: analysisResult.resumeKeywords.slice(0, 20)
    });
  } catch (error) {
    console.error('Error analyzing resume:', error);
    res.status(500).json({ error: 'Failed to analyze resume' });
  }
});

// Get matched jobs for candidate
router.get('/matched-jobs', authenticateToken, async (req, res) => {
  try {
    const candidateId = req.user.candidateId;

    const result = await pool.query(`
      SELECT 
        jm.match_score,
        jm.matched_keywords,
        j.*
      FROM job_matches jm
      JOIN jobs_enhanced j ON jm.job_id = j.job_id
      WHERE jm.candidate_id = $1
      ORDER BY jm.match_score DESC
    `, [candidateId]);

    res.json({ success: true, matches: result.rows });
  } catch (error) {
    console.error('Error fetching matched jobs:', error);
    res.status(500).json({ error: 'Failed to fetch matched jobs' });
  }
});

module.exports = router;