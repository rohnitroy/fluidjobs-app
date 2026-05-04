import React from 'react';
import { useOutletContext } from 'react-router-dom';
import AdminDashboardView from '../../../components/dashboard/AdminDashboardView';
import { DateFilterDropdown } from '../../../components/DateFilterDropdown';

// Define the context type based on what AdminDashboard will provide
interface AdminDashboardContextType {
    handleTabChange: (tab: string) => void;
    handleAccountsUpdate: (accounts: any[]) => void;
    handleStatsUpdate: (stats: any) => void;
    dashboardDateRange: { start: string; end: string };
    setDashboardDateRange: (range: { start: string; end: string }) => void;
    admin: any;
}

const AdminOverview: React.FC = () => {
    const {
        handleTabChange,
        handleAccountsUpdate,
        handleStatsUpdate,
        dashboardDateRange,
        setDashboardDateRange,
        admin
    } = useOutletContext<AdminDashboardContextType>();

    return (
        <AdminDashboardView
            onTabChange={handleTabChange}
            onAccountsUpdate={handleAccountsUpdate}
            onStatsUpdate={handleStatsUpdate}
            dashboardDateRange={dashboardDateRange}
        />
    );
};

export default AdminOverview;
