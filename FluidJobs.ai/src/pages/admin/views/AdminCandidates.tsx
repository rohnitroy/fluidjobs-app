import React from 'react';
import CandidatesWrapper from '../../../components/admin/CandidatesWrapper';
import { useParams } from 'react-router-dom';

const AdminCandidates: React.FC = () => {
    const { candidateId } = useParams<{ candidateId: string }>();
    
    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full">
            {/* Header - Hide with CSS when candidateId exists in URL */}
            <div className={`flex-shrink-0 bg-white border-b border-gray-200 px-8 py-6 transition-all ${candidateId ? 'hidden' : ''}`}>
                <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Manage Candidates</h1>
                <p className="text-[14px] text-[#6B7280]">View and manage all candidate applications</p>
            </div>
            
            <div className="flex-1 overflow-hidden">
                <CandidatesWrapper />
            </div>
        </div>
    );
};

export default AdminCandidates;
