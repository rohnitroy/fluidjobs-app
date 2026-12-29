export enum InterviewStage {
  APPLIED = 'Applied',
  SCREENING = 'Screening',
  CV_SHORTLIST = 'CV Shortlist',
  CV_SHORTLISTED = 'CV Shortlisted',
  HM_REVIEW = 'HM Review',
  ASSIGNMENT = 'Assignment',
  ASSIGNMENT_RESULT = 'Assignment Result',
  L1 = 'L1 Technical',
  L1_TECHNICAL = 'L1 Technical',
  L2 = 'L2 Technical',
  L2_TECHNICAL = 'L2 Technical',
  L3 = 'L3 Technical',
  L3_TECHNICAL = 'L3 Technical',
  L4 = 'L4 Technical',
  L4_TECHNICAL = 'L4 Technical',
  HR_ROUND = 'HR Round',
  MANAGEMENT_ROUND = 'Management Round',
  OFFER_EXTENDED = 'Offer Extended',
  SELECTED = 'Selected',
  JOINED = 'Joined',
  REJECTED = 'Rejected',
  DROPPED = 'Dropped',
  NO_SHOW = 'No Show',
  ON_HOLD = 'On Hold'
}

export enum CandidateStatus {
  ACTIVE = 'Active',
  ON_HOLD = 'On Hold',
  REJECTED = 'Rejected',
  DROPPED = 'Dropped',
  NO_SHOW = 'No Show'
}

export enum UserRole {
  SUPERADMIN = 'superadmin',
  ADMIN = 'admin',
  HR = 'hr',
  HIRING_MANAGER = 'hiring_manager',
  RECRUITER = 'recruiter'
}

export interface StageTransition {
  id: string;
  candidateId: string;
  fromStage: string;
  toStage: string;
  timestamp: Date;
  userId: string;
  userName: string;
  reason?: string;
  approvals?: Approval[];
  // Enhanced recruiter tracking
  recruiterId?: number;
  recruiterName?: string;
  recruiterAssignmentMethod?: 'self' | 'admin' | 'system';
  recruiterChanged?: boolean;
  newRecruiterId?: number;
  newRecruiterName?: string;
  // Stage user assignments
  assignees?: string[];
  assignmentScore?: number;
}

export interface Approval {
  userId: string;
  userName: string;
  decision: 'Approve' | 'Reject' | 'On Hold';
  feedback?: string;
  timestamp: Date;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  requiredApprovals?: string[];
}

export interface CandidatePermissions {
  canView: boolean;
  canEdit: boolean;
  canMove: boolean;
  canRestrict: boolean;
  allowedStages: string[];
}

export interface InterviewLevel {
  interviewer: string;
  date: string;
  feedbackDate: string;
  status: 'Pending' | 'Scheduled' | 'Cleared' | 'Rejected' | 'On Hold';
  score?: number;
}

export interface Candidate {
  // Required fields
  id: string;
  jobId: string; // Now required
  name: string;
  email: string;
  phone: string;
  currentStage: string;
  status: CandidateStatus;
  hiringManagerId: string; // Now required
  hiringManager?: string; // Display name for hiring manager

  // Audit fields
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  version: number;

  // Profile fields
  jobTitle: string;
  department: string;
  source: string;
  appliedDate: string;
  lastUpdateDate: string;
  experience: string;
  location: string;
  accountName?: string; // Added for Manage Candidates view

  // Status tracking
  isOnHold?: boolean;
  onHoldReason?: string;
  isRestricted?: boolean;
  applications?: { jobId: number; jobTitle: string; stage: string }[]; // every job applied to, newest first
  restrictionReason?: string;

  // HM Review specific fields
  hmReview?: {
    reviewStatus: 'Pending Review' | 'Reviewed' | 'Changes Requested';
    hmDecision?: 'Approve' | 'Reject' | 'On Hold';
    hmFeedback?: string;
    reviewedBy?: string;
    reviewedOn?: string;
  };

  // CV Tracking
  cvStatusRecruiter: 'Pending' | 'Shortlisted' | 'Rejected';
  cvStatusHM: 'Pending' | 'Shortlisted' | 'Rejected';

  // Assignment
  assignmentDate?: string;
  assignmentStatus?: 'Pending' | 'Sent' | 'Submitted' | 'Evaluated';
  assignmentScore?: number;

  // Interview Levels
  interviews: {
    l1: InterviewLevel;
    l2: InterviewLevel;
    l3: InterviewLevel;
    l4: InterviewLevel;
    hr: InterviewLevel;
    management: InterviewLevel;
  };

  // Finance/Offer
  ctc: {
    current: number;
    expected: number;
    currency: string;
  };
  noticePeriod: string;
  offerReleaseDate?: string;
  offerAcceptDate?: string;
  offerDeclineDate?: string;

  // Joining
  joiningDate?: string;
  joiningAging?: number;

  // History and tracking
  stageHistory: StageTransition[];
  comments: string[];
  resumeUrl?: string;

  // Additional fields
  applicationDate?: string;
  gender?: string;
  position?: string;
  experienceYears?: number;
  currentlyEmployed?: string;
  currentlyWorking?: string; // Yes/No from application form
  currentCompany?: string;
  previousCompany?: string; // Newly added
  lastWorkingDay?: string; // Newly added
  lastCompany?: string; // For non-working candidates
  lastCTC?: string; // Last CTC for non-working candidates
  currentSalary?: string;
  expectedSalary?: string;
  maritalStatus?: string;
  workMode?: string; // Work from Office/Work from Home/Hybrid
  jobProfile?: string; // For general applications
  referredBy?: string; // For referral tracking
  resumeScore?: number;
  skills?: string[];
  matchedSkills?: string[];
  missingSkills?: string[];
  aiSummary?: string;
  linkedinUrl?: string | null;
  modeOfJob?: string; // Work mode in previous company
  ipLocation?: string | null; // Detected location from IP at time of application
  ipAddress?: string | null; // IP address at time of application
  candidateJobStatuses?: { job_id: number, job_title: string, status: string }[];

  // Permissions (computed at runtime)
  permissions?: CandidatePermissions;
}

export interface JobStage {
  id: string; // Unique identifier for the stage
  name: string; // Display name
  type: 'standard' | 'custom';
  isMandatory: boolean; // Locked stages cannot be removed
  remarksRequired: boolean; // Toggle for mandatory remarks
  color?: string; // For visual distinction
  order: number; // For sorting
}

export interface Job {
  id: string;
  title: string;
  department: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'Closed' | 'Draft';
  openings: number;
  filled: number;
  location: string;
  stages?: JobStage[]; // Added stages configuration
}

export interface Stats {
  totalCandidates: number;
  activeApplications: number;
  hiresThisMonth: number;
  rejectedApplications: number;
  avgTimeToHire: number;
}

export interface AuditFlag {
  type: 'moved_without_feedback' | 'low_score_advanced' | 'aging_exceeds_sla' |
  'no_hiring_manager' | 'skipped_stage' | 'assignment_without_result';
  severity: 'critical' | 'warning';
  message: string;
  details?: string;
}

// Recruiter assignment information
export interface RecruiterAssignment {
  recruiterId: number;
  recruiterName: string;
  recruiterRole: string;
  assignmentMethod: 'self' | 'admin' | 'system';
  assignedAt: string;
  assignedByUserId?: number;
  assignedByName?: string;
  previousRecruiterId?: number;
  previousRecruiterName?: string;
  isChange: boolean;
  stageAtAssignment: string;
}

// Stage user assignment information
export interface StageUserAssignment {
  id: number;
  candidateId: string;
  jobId: number;
  stageName: string;
  assignedUserIds: number[];
  assignedUserNames: string[];
  assignedByUserId?: number;
  assignedByName?: string;
  assignedAt: string;
  stageEnteredAt?: string;
  stageExitedAt?: string;
  isActive: boolean;
}

// Current recruiter info for a candidate
export interface CurrentRecruiter {
  recruiterId: number;
  recruiterName: string;
  assignmentMethod: 'self' | 'admin' | 'system';
}

// Access control result
export interface AccessControlResult {
  canAct: boolean;
  reason: 'assigned_recruiter' | 'stage_responsibility' | 'no_access' | 'error';
}

export interface PipelineCandidate extends Candidate {
  stage: string;
  aging: number;
  interviewer: string | null;
  interviewNote: string | null;
  // Recruiter assignment — populated from job_candidate_assignments
  assignedRecruiters?: { recruiterId: number; recruiterName: string }[];
  // Enhanced recruiter tracking
  currentRecruiter?: CurrentRecruiter;
  recruiterHistory?: RecruiterAssignment[];
  stageAssignments?: StageUserAssignment[];
  // Stage-specific assigned users (for current stage)
  stageAssignedUsers?: { userId: number; userName: string }[];
}