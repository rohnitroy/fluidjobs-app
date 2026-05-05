import React, { useState } from 'react';
import CandidatesWrapper from '../../../components/admin/CandidatesWrapper';

const AdminCandidates: React.FC = () => {
    const [isViewingCandidate, setIsViewingCandidate] = useState(false);
    
    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full">
            {/* Header - Only show when NOT viewing a specific candidate */}
            {!isViewingCandidate && (
                <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-4">
                    <h1 className="text-xl font-bold text-gray-900">Manage Candidates</h1>
                    <p className="text-xs text-gray-500 mt-0.5">View and manage all candidate applications</p>
                </div>
            )}
            
            <div className="flex-1 overflow-hidden">
                <CandidatesWrapper onCandidateView={setIsViewingCandidate} />
            </div>
        </div>
    );
};

export default AdminCandidates;
