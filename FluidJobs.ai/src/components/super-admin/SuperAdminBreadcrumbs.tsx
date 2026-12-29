import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

const SuperAdminBreadcrumbs: React.FC = () => {
    const location = useLocation();
    const pathnames = location.pathname.split('/').filter((x) => x);

    // Map path segments to readable names
    const routeNameMap: { [key: string]: string } = {
        'superadmin': 'Home',
        'overview': 'Dashboard',
        'jobs': 'Jobs',
        'new': 'New',
        'candidates': 'Candidates',
        'invite': 'Send Invitation',
        'import': 'Bulk Import',
        'accounts': 'Accounts',
        'approvals': 'Approvals',
        'users': 'User Management',
        'settings': 'Settings',
        'policies': 'AI Policies',
        'audit-logs': 'Audit Logs',
        'profile': 'Profile Settings',
        'dashboard': 'Job Dashboard',
        'published': 'Published',
        'unpublished': 'Unpublished',
        'pending': 'Pending',
        'closed': 'Closed',
        'all': 'All Jobs',
        'approved': 'Approved',
        'declined': 'Declined',
        'hiring-pipeline': 'Hiring Pipeline',
        'interview-analytics': 'Recruiter Analytics',
        'executive-summary': 'Executive Summary',
        'candidate-tracker': 'Candidate Tracker',
        'recruiters': 'Recruiters Performance',
        'verification-calls': 'Verification Calls',
    };

    if (pathnames.length === 0) return null;

    return (
        <nav className="flex items-center text-sm text-gray-500 mb-0 bg-white px-4 py-3 rounded-lg border border-gray-100" aria-label="Breadcrumb">
            <Link to="/superadmin/overview" className="flex items-center hover:text-blue-600 transition-colors cursor-pointer">
                <Home size={16} className="mr-1" />
                <span className="sr-only">Home</span>
            </Link>

            {pathnames.map((value, index) => {
                const last = index === pathnames.length - 1;
                const to = `/${pathnames.slice(0, index + 1).join('/')}`;
                let displayName = routeNameMap[value] || value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, ' ');
                let isHidden = false;

                // Handle dynamic segments (IDs) and contextual names
                if (index > 0) {
                    const prevSegment = pathnames[index - 1];
                    if (value === 'new') {
                        // Contextual "new" based on parent
                        if (prevSegment === 'jobs') displayName = 'Create Job';
                        else if (prevSegment === 'candidates') displayName = 'Create Candidate';
                        else if (prevSegment === 'users') displayName = 'Create User';
                        else if (prevSegment === 'accounts') displayName = 'Create Account';
                        else displayName = 'New';
                    } else if (prevSegment === 'candidates' && /^\d+$/.test(value)) {
                        displayName = 'Candidate Profile';
                    } else if (prevSegment === 'candidate-tracker' && /^\d+$/.test(value)) {
                        displayName = 'Candidate Details';
                    } else if (prevSegment === 'jobs' && /^\d+$/.test(value)) {
                        displayName = 'Job Details';
                    } else if (value === 'dashboard' && prevSegment !== 'superadmin') {
                        displayName = 'Job Dashboard';
                    } else if (prevSegment === 'dashboard') {
                        // Value might be a view name or ID-Slug
                        const match = value.match(/^\d+-(.+)$/);
                        if (match) {
                            displayName = match[1].split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
                        }
                    }
                }

                if (isHidden) return null;

                return (
                    <React.Fragment key={to}>
                        <ChevronRight size={16} className="mx-2 text-gray-400" />
                        {last ? (
                            <span className="font-medium text-gray-900" aria-current="page">
                                {displayName}
                            </span>
                        ) : (
                            <Link to={to} className="hover:text-blue-600 transition-colors">
                                {displayName}
                            </Link>
                        )}
                    </React.Fragment>
                );
            })}
        </nav>
    );
};

export default SuperAdminBreadcrumbs;
