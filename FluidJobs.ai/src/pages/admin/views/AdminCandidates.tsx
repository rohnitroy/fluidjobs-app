import React from 'react';
import CandidatesWrapper from '../../../components/admin/CandidatesWrapper';
import { useParams } from 'react-router-dom';

const AdminCandidates: React.FC = () => {
    const { candidateId } = useParams<{ candidateId: string }>();
    
    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full">
            {/* Header - Only show when NOT viewing a specific candidate */}
            {!candidateId && (
                <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-4">
                    <h1 className="text-xl font-bold text-gray-900">Manage Candidates</h1>
                    <p className="text-xs text-gray-500 mt-0.5">View and manage all candidate applications</p>
                </div>
            )}
            
            <div className="flex-1 overflow-hidden">
                <CandidatesWrapper />
            </div>
        </div>
    );
};

export default AdminCandidates;
