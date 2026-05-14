import React from 'react';
import { useOutletContext } from 'react-router-dom';
import { Info, Sparkles } from 'lucide-react';
import GoogleAccountConnection from '../../../components/settings/GoogleAccountConnection';
import BoxesLoader from '../../../components/animations/BoxesLoader';

interface AdminDashboardContextType {
    admin: any;
}

const AdminIntegrations: React.FC = () => {
    const { admin } = useOutletContext<AdminDashboardContextType>();

    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full bg-gray-50">
            {/* Scrollable Content */}
            <div className="flex-1 overflow-auto">
                <div className="w-full max-w-[1440px] mx-auto px-6 py-4 space-y-4">
                    {/* Header Section */}
                    <div className="flex items-center justify-between mb-1">
                        <div>
                            <h1 className="text-2xl font-semibold text-gray-900">Integrations</h1>
                            <p className="text-sm text-gray-600 mt-0.5">Connect external services and manage integrations</p>
                        </div>
                        <a
                            href="#"
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors"
                            onClick={(e) => e.preventDefault()}
                        >
                            <Info className="w-4 h-4" />
                            How Integrations Work
                        </a>
                    </div>

                    {/* Main Integration Card */}
                    <div className="bg-white rounded-[20px] border border-gray-200 shadow-sm overflow-hidden">
                        {/* Section Header */}
                        <div className="px-6 py-4 border-b border-gray-100">
                            <h2 className="text-lg font-semibold text-gray-900">Connected Integrations</h2>
                            <p className="text-sm text-gray-600 mt-0.5">Manage and configure your connected accounts</p>
                        </div>

                        {/* Integration Content - Using GoogleAccountConnection component */}
                        <div className="p-5">
                            <GoogleAccountConnection />
                        </div>
                    </div>

                    {/* Coming Soon Card */}
                    <div className="bg-white rounded-[18px] border border-gray-200 p-5">
                        <div className="flex items-center justify-between gap-6">
                            <div className="flex items-start gap-4 flex-1">
                                <div className="w-12 h-12 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl flex items-center justify-center flex-shrink-0">
                                    <Sparkles className="w-6 h-6 text-blue-600" />
                                </div>
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900 mb-0.5">More Integrations Coming Soon</h3>
                                    <p className="text-sm text-gray-600">
                                        Additional integrations will be available in future updates.
                                    </p>
                                </div>
                            </div>
                            {/* 3D Animation Container with Background and Shadow */}
                            <div className="flex items-center justify-center w-36 h-28 flex-shrink-0 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 shadow-sm">
                                <BoxesLoader />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminIntegrations;
