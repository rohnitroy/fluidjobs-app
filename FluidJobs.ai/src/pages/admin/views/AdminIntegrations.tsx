import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Mail, Calendar, Video, CheckCircle, RefreshCw, Settings as SettingsIcon, X, Info, Sparkles } from 'lucide-react';
import GoogleAccountConnection from '../../../components/settings/GoogleAccountConnection';

interface AdminDashboardContextType {
    admin: any;
}

const AdminIntegrations: React.FC = () => {
    const { admin } = useOutletContext<AdminDashboardContextType>();
    const [showInfoBanner, setShowInfoBanner] = useState(true);

    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full bg-gray-50">
            {/* Scrollable Content */}
            <div className="flex-1 overflow-auto">
                <div className="w-full max-w-[1440px] mx-auto px-6 py-6 space-y-6">
                    {/* Header Section */}
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-2xl font-semibold text-gray-900">Integrations</h1>
                            <p className="text-sm text-gray-600 mt-1">Connect external services and manage integrations</p>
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

                    {/* Info Banner */}
                    {showInfoBanner && (
                        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5">
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex items-start gap-3 flex-1">
                                    <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
                                        <Sparkles className="w-5 h-5 text-blue-600" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-semibold text-gray-900 mb-1">Streamline Your Workflow</h3>
                                        <p className="text-sm text-gray-600">
                                            Connect your tools to automate tasks like sending emails, scheduling interviews and generating Google Meet links.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowInfoBanner(false)}
                                    className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Main Integration Card */}
                    <div className="bg-white rounded-[20px] border border-gray-200 shadow-sm overflow-hidden">
                        {/* Section Header */}
                        <div className="px-6 py-5 border-b border-gray-100">
                            <h2 className="text-lg font-semibold text-gray-900">Connected Integrations</h2>
                            <p className="text-sm text-gray-600 mt-1">Manage and configure your connected accounts</p>
                        </div>

                        {/* Integration Content - Using GoogleAccountConnection component */}
                        <div className="p-6">
                            <GoogleAccountConnection />
                        </div>
                    </div>

                    {/* Coming Soon Card */}
                    <div className="bg-white rounded-[18px] border border-gray-200 p-6">
                        <div className="flex items-center justify-between gap-6">
                            <div className="flex items-start gap-4 flex-1">
                                <div className="w-12 h-12 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl flex items-center justify-center flex-shrink-0">
                                    <Sparkles className="w-6 h-6 text-blue-600" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-900 mb-1">More Integrations Coming Soon</h3>
                                    <p className="text-sm text-gray-600">
                                        We're working on adding more integrations to help you streamline your hiring workflow.
                                    </p>
                                </div>
                            </div>
                            {/* Decorative illustration placeholder */}
                            <div className="hidden lg:block w-32 h-32 bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 rounded-2xl flex-shrink-0 relative overflow-hidden">
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <div className="w-20 h-20 bg-white/60 backdrop-blur-sm rounded-full flex items-center justify-center">
                                        <Sparkles className="w-10 h-10 text-blue-400" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminIntegrations;
