import React from 'react';
import { useOutletContext } from 'react-router-dom';
import GoogleAccountConnection from '../../../components/settings/GoogleAccountConnection';

interface AdminDashboardContextType {
    admin: any;
}

const AdminIntegrations: React.FC = () => {
    const { admin } = useOutletContext<AdminDashboardContextType>();

    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200 shadow-sm">
                <h1 className="text-3xl font-semibold text-gray-900">Integrations</h1>
                <p className="text-gray-600">Connect external services and manage integrations</p>
            </div>

            <div className="flex-1 overflow-auto px-8 py-6 space-y-6">
                {/* Google Account Integration */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-2">Email & Calendar Integration</h2>
                    <p className="text-sm text-gray-600 mb-4">
                        Connect your Google account to send interview invitations and schedule calendar events with Google Meet links.
                    </p>
                    <GoogleAccountConnection />
                </div>

                {/* Future integrations placeholder */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-2">More Integrations Coming Soon</h2>
                    <p className="text-sm text-gray-600">
                        Additional integrations will be available in future updates.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default AdminIntegrations;
