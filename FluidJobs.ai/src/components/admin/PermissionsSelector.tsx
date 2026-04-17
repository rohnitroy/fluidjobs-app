import React from 'react';

export interface PermissionItem {
  name: string;
  description: string;
  category: string;
  has_permission: boolean;
  source?: string;
}

// Human-readable module labels
const CATEGORY_LABELS: Record<string, string> = {
  job_management:      'Jobs',
  candidate_management:'Candidates',
  pipeline:            'Pipeline',
  interviews:          'Interviews',
  invitations:         'Invitations & Import',
  user_management:     'Users',
  account_management:  'Accounts',
  approval_management: 'Approvals',
  reports:             'Reports & Analytics',
  system_management:   'System',
  dashboard:           'Dashboard',
};

interface PermissionsSelectorProps {
  permissions: PermissionItem[];
  onChange: (name: string, granted: boolean) => void;
  /** Optional label shown above the panel */
  title?: string;
  /** Show preset buttons (Standard / Read-Only) */
  showPresets?: boolean;
  onSetStandard?: () => void;
  onSetReadOnly?: () => void;
}

const PermissionsSelector: React.FC<PermissionsSelectorProps> = ({
  permissions,
  onChange,
  title,
  showPresets = false,
  onSetStandard,
  onSetReadOnly,
}) => {
  // Group by category
  const grouped = permissions.reduce<Record<string, PermissionItem[]>>((acc, p) => {
    const cat = p.category || 'other';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});

  const categoryOrder = [
    'dashboard', 'job_management', 'candidate_management', 'pipeline',
    'interviews', 'invitations', 'user_management', 'account_management',
    'approval_management', 'reports', 'system_management',
  ];

  const sortedCategories = [
    ...categoryOrder.filter(c => grouped[c]),
    ...Object.keys(grouped).filter(c => !categoryOrder.includes(c)),
  ];

  if (permissions.length === 0) return null;

  return (
    <div className="flex flex-col h-full">
      {(title || showPresets) && (
        <div className="flex items-center justify-between mb-3 flex-shrink-0">
          {title && <h4 className="text-sm font-semibold text-gray-800">{title}</h4>}
          {showPresets && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onSetStandard}
                title="Reset to role default permissions"
                className="px-3 py-1 text-xs bg-blue-100 text-blue-700 hover:bg-blue-200 rounded-md font-medium transition"
              >
                Standard
              </button>
              <button
                type="button"
                onClick={onSetReadOnly}
                title="Set only view/read permissions"
                className="px-3 py-1 text-xs bg-gray-100 text-gray-600 hover:bg-gray-200 rounded-md font-medium transition"
              >
                Read-Only
              </button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-y-auto flex-1 space-y-3 pr-1">
        {sortedCategories.map(cat => (
          <div key={cat} className="bg-white rounded-lg border border-gray-100 overflow-hidden">
            <div className="px-3 py-2 bg-gray-50 border-b border-gray-100">
              <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                {CATEGORY_LABELS[cat] || cat.replace(/_/g, ' ')}
              </span>
            </div>
            <div className="divide-y divide-gray-50">
              {grouped[cat].map(perm => (
                <label
                  key={perm.name}
                  className="flex items-center justify-between px-3 py-2.5 hover:bg-gray-50 cursor-pointer transition"
                >
                  <div className="flex-1 min-w-0 mr-3">
                    <span className="text-sm text-gray-800">{perm.description}</span>
                    {perm.source === 'custom' && (
                      <span className="ml-2 text-xs text-blue-500">custom</span>
                    )}
                  </div>
                  <input
                    type="checkbox"
                    checked={perm.has_permission}
                    onChange={e => onChange(perm.name, e.target.checked)}
                    className="w-4 h-4 accent-blue-600 flex-shrink-0 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PermissionsSelector;
