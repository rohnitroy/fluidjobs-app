import React from 'react';
import CandidatesWrapper from '../../../components/admin/CandidatesWrapper';

const AdminCandidates: React.FC = () => {
    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full">
            {/* Header */}
            <div className="flex-shrink-0 bg-white border-b border-gray-200 px-8 py-6">
                <h1 className="text-2xl font-bold text-gray-900">Manage Candidates</h1>
                <p className="text-sm text-gray-500 mt-1">View and manage all candidate applications</p>
            </div>
            
            <div className="flex-1 overflow-hidden">
                <CandidatesWrapper />
            </div>
        </div>
    );
};

export default AdminCandidates;
