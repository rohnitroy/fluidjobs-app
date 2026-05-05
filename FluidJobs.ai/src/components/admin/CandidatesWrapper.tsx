import React, { useEffect, useState } from 'react';
import CandidateTracker from '../new-dashboard/CandidateTracker';
import CandidateProfile from '../new-dashboard/CandidateProfile';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Candidate } from '../new-dashboard/types';
import { CandidateService } from '../../services/candidateService';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
const getToken = () =>
    sessionStorage.getItem('fluidjobs_token') ||
    localStorage.getItem('superadmin_token') ||
    localStorage.getItem('token') || '';

const CandidatesWrapper: React.FC<{ isSuperAdmin?: boolean; onCandidateView?: (viewing: boolean) => void }> = ({ isSuperAdmin = false, onCandidateView }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { candidateId } = useParams<{ candidateId: string }>();
    const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
    const [activeJobId, setActiveJobId] = useState<string | undefined>(undefined);
    const [loading, setLoading] = useState(false);

    // Notify parent when viewing a candidate
    useEffect(() => {
        if (onCandidateView) {
            onCandidateView(!!candidateId);
        }
    }, [candidateId, onCandidateView]);

    // Derive the base candidates path from the current URL
    const basePath = location.pathname.includes('/candidates/')
        ? location.pathname.substring(0, location.pathname.lastIndexOf('/candidates/') + '/candidates'.length)
        : location.pathname.replace(/\/$/, '');

    useEffect(() => {
        const fetchCandidate = async () => {
            if (!candidateId) {
                setSelectedCandidate(null);
                setActiveJobId(undefined);
                return;
            }

            setLoading(true);
            try {
                // 1. Fetch basic candidate data
                const candidate = await CandidateService.getCandidateById(candidateId);
                if (!candidate) {
                    setSelectedCandidate(null);
                    return;
                }

                // 2. Fetch pipeline stages for this candidate across all jobs
                const res = await fetch(
                    `${API_URL}/api/pipeline-stages/by-candidate/${candidateId}`,
                    { headers: { Authorization: `Bearer ${getToken()}` } }
                );

                if (res.ok) {
                    const data = await res.json();
                    if (data.success && data.stages && data.stages.length > 0) {
                        // Use the most recently updated pipeline stage
                        const latestStage = data.stages[0];
                        // Merge stageHistory and currentStage into the candidate object
                        const enriched: Candidate = {
                            ...candidate,
                            jobId: String(latestStage.job_id),
                            currentStage: latestStage.current_stage || candidate.currentStage,
                            stageHistory: latestStage.stage_history || [],
                        } as any;
                        setSelectedCandidate(enriched);
                        setActiveJobId(String(latestStage.job_id));
                    } else {
                        setSelectedCandidate(candidate);
                    }
                } else {
                    setSelectedCandidate(candidate);
                }
            } catch (err) {
                console.error('Error fetching candidate:', err);
                setSelectedCandidate(null);
            } finally {
                setLoading(false);
            }
        };

        fetchCandidate();
    }, [candidateId]);

    useEffect(() => {
        const handleOpenCandidateProfile = (event: CustomEvent) => {
            const { candidateId: evtCandidateId } = event.detail;
            if (evtCandidateId) {
                navigate(`${basePath}/${evtCandidateId}`);
            }
        };

        window.addEventListener('openCandidateProfile', handleOpenCandidateProfile as EventListener);
        return () => {
            window.removeEventListener('openCandidateProfile', handleOpenCandidateProfile as EventListener);
        };
    }, [navigate, basePath]);

    const handleAddCandidate = () => {
        const dashboardRoot = basePath.substring(0, basePath.lastIndexOf('/candidates'));
        navigate(`${dashboardRoot}/create-candidate`);
    };

    const handleViewProfile = (id: string) => {
        navigate(`${basePath}/${id}`);
    };

    const handleBack = () => {
        navigate(basePath);
    };

    if (candidateId) {
        if (loading) {
            return (
                <div className="flex items-center justify-center h-full">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
            );
        }

        if (!selectedCandidate) {
            return (
                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                    <p>Candidate not found.</p>
                    <button
                        onClick={handleBack}
                        className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                        Back to Candidates
                    </button>
                </div>
            );
        }

        return (
            <div className="h-full flex flex-col bg-gray-50 overflow-y-auto">
                <CandidateProfile
                    candidate={selectedCandidate}
                    onBack={handleBack}
                    onStageUpdate={async () => { }}
                    onCandidateUpdate={(updated) => setSelectedCandidate(updated)}
                    onDirtyChange={() => { }}
                    jobId={activeJobId}
                />
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            <div className="flex-1 overflow-auto p-4">
                <CandidateTracker
                    onAddCandidate={handleAddCandidate}
                    onViewProfile={handleViewProfile}
                />
            </div>
        </div>
    );
};

export default CandidatesWrapper;


