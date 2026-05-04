import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { FileText, Download, Search, MoreVertical } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface AuditLog {
  id: number;
  user_name: string;
  user_role: string;
  action_type: string;
  action_description: string;
  created_at: string;
  metadata?: any;
}

const AuditLogsView: React.FC = () => {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditDateFilter, setAuditDateFilter] = useState<'all' | 'this-week' | 'this-month' | 'last-month' | 'custom'>('all');
  const [auditDateDropdownOpen, setAuditDateDropdownOpen] = useState(false);
  const [auditCustomFrom, setAuditCustomFrom] = useState('');
  const [auditCustomTo, setAuditCustomTo] = useState('');

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    try {
      const response = await axios.get<{ logs: AuditLog[] }>(`${API_BASE}/api/superadmin/audit-logs`);
      setAuditLogs(response.data.logs);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
    }
  };

  const handleExportXLS = async () => {
    try {
      const response = await axios.get<{ logs: AuditLog[] }>(`${API_BASE}/api/superadmin/audit-logs/export`);
      const logs = response.data.logs;
      const header = 'Date,Time,User,Role,Action,Description\n';
      const rows = logs.map((log: AuditLog) => {
        const d = new Date(log.created_at);
        const date = d.toLocaleDateString('en-IN');
        const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        const desc = (log.action_description || '').replace(/,/g, ';').replace(/\n/g, ' ');
        return `${date},${time},${log.user_name || 'System'},${log.user_role || ''},${log.action_type},${desc}`;
      }).join('\n');
      const blob = new Blob([header + rows], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = window.URL.createObjectURL(blob);
      a.download = `audit-logs-${new Date().toISOString().slice(0,10)}.csv`;
      a.click();
    } catch (e) { console.error(e); }
  };

  const handleExportPDF = async () => {
    try {
      const response = await axios.get<{ logs: AuditLog[] }>(`${API_BASE}/api/superadmin/audit-logs/export`);
      const logs = response.data.logs;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const brandBlue: [number,number,number] = [66, 133, 244];
      const darkBlue: [number,number,number] = [30, 64, 175];

      // Header bar
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, pageWidth, 22, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.line(0, 22, pageWidth, 22);
      
      // Logo
      try {
        const logoUrl = `${window.location.origin}/images/FLuid Live Icon light theme.png`;
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image(); i.crossOrigin = 'anonymous';
          i.onload = () => resolve(i); i.onerror = reject; i.src = logoUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        const logoH = 10; const logoW = (img.naturalWidth / img.naturalHeight) * logoH;
        doc.addImage(canvas.toDataURL('image/png'), 'PNG', 10, (22 - logoH) / 2, logoW, logoH);
      } catch {}
      
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8);
      doc.text('AUDIT LOG REPORT', pageWidth - 10, 13, { align: 'right' });
      
      // Accent line
      doc.setDrawColor(...darkBlue);
      doc.setLineWidth(0.5);
      doc.line(0, 20, pageWidth, 20);
      
      // Info row
      doc.setFillColor(248, 250, 252);
      doc.rect(0, 22, pageWidth, 14, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Fluid.live — Audit Logs', 10, 31);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`Generated: ${new Date().toLocaleString('en-IN')}  ·  Total: ${logs.length} entries`, pageWidth - 10, 31, { align: 'right' });

      // Table
      const rows = logs.map((log: AuditLog) => {
        const d = new Date(log.created_at);
        return [
          d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          log.user_name || 'System',
          log.user_role || '—',
          log.action_type || '—',
          (log.action_description || '').slice(0, 80)
        ];
      });
      
      autoTable(doc, {
        head: [['Date', 'Time', 'User', 'Role', 'Action', 'Description']],
        body: rows,
        startY: 38,
        styles: { fontSize: 8, cellPadding: { top: 3, bottom: 3, left: 4, right: 4 } },
        headStyles: { fillColor: darkBlue, textColor: [255,255,255], fontStyle: 'bold', fontSize: 8 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 28 }, 1: { cellWidth: 20 }, 2: { cellWidth: 35 },
          3: { cellWidth: 28 }, 4: { cellWidth: 38 }, 5: { cellWidth: 'auto' }
        },
        margin: { left: 10, right: 10 },
        tableLineColor: [226, 232, 240], tableLineWidth: 0.2,
      });
      
      // Footer
      const totalPages = (doc as any).internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFillColor(...brandBlue);
        doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
        doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(255,255,255);
        doc.text(`© ${new Date().getFullYear()} Fluid.live — Confidential`, 10, pageHeight - 4.5);
        doc.text(`Page ${p} of ${totalPages}`, pageWidth - 10, pageHeight - 4.5, { align: 'right' });
      }
      
      doc.save(`audit-logs-${new Date().toISOString().slice(0,10)}.pdf`);
    } catch (e) { console.error(e); }
  };

  // Filter logs
  const now = new Date();
  const filtered = auditLogs.filter(log => {
    const matchSearch = !auditSearch ||
      log.user_name?.toLowerCase().includes(auditSearch.toLowerCase()) ||
      log.action_description?.toLowerCase().includes(auditSearch.toLowerCase()) ||
      log.action_type?.toLowerCase().includes(auditSearch.toLowerCase());
    if (!matchSearch) return false;
    if (auditDateFilter === 'all') return true;
    const logDate = new Date(log.created_at);
    if (auditDateFilter === 'this-week') {
      const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);
      return logDate >= weekAgo;
    }
    if (auditDateFilter === 'this-month') {
      return logDate.getMonth() === now.getMonth() && logDate.getFullYear() === now.getFullYear();
    }
    if (auditDateFilter === 'last-month') {
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return logDate.getMonth() === lm.getMonth() && logDate.getFullYear() === lm.getFullYear();
    }
    if (auditDateFilter === 'custom' && auditCustomFrom && auditCustomTo) {
      return logDate >= new Date(auditCustomFrom) && logDate <= new Date(auditCustomTo + 'T23:59:59');
    }
    return true;
  });

  const ACTION_COLORS: Record<string, { bg: string; text: string; icon: string }> = {
    LOGIN: { bg: 'bg-[#DCFCE7]', text: 'text-[#166534]', icon: '✓' },
    LOGOUT: { bg: 'bg-gray-100', text: 'text-gray-600', icon: '→' },
    LOGIN_FAILED: { bg: 'bg-[#FEE2E2]', text: 'text-[#991B1B]', icon: '✕' },
    USER_DELETED: { bg: 'bg-[#FEE2E2]', text: 'text-[#991B1B]', icon: '✕' },
    ACCOUNT_DEACTIVATED: { bg: 'bg-[#FED7AA]', text: 'text-[#9A3412]', icon: '⚠' },
    ACCOUNTS_TRANSFERRED: { bg: 'bg-[#DBEAFE]', text: 'text-[#1E40AF]', icon: '⇄' },
    PASSWORD_RESET: { bg: 'bg-[#E9D5FF]', text: 'text-[#6B21A8]', icon: '🔑' },
    PASSWORD_CHANGED: { bg: 'bg-[#E9D5FF]', text: 'text-[#6B21A8]', icon: '🔑' },
  };

  return (
    <div className="flex flex-col h-full">
      {/* Modern Header Section */}
      <div className="flex-shrink-0 bg-white px-6 py-6 border-b border-gray-100">
        <div className="max-w-[1280px] mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {/* Icon Container */}
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center flex-shrink-0">
                <FileText className="w-5 h-5 text-[#2563EB]" />
              </div>
              <div>
                <h1 className="text-[24px] font-semibold text-gray-900">Audit Logs</h1>
                <p className="text-[14px] text-[#6B7280] mt-0.5">Track all system activity and user actions</p>
              </div>
            </div>
            {/* Export buttons */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleExportXLS}
                className="flex items-center gap-2 px-4 py-2.5 bg-white border border-[#E5E7EB] text-gray-700 rounded-[10px] hover:bg-gray-50 hover:border-gray-300 text-[14px] font-medium transition-all duration-200"
              >
                <Download size={16} />
                Export XLS
              </button>
              <button
                onClick={handleExportPDF}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] text-white rounded-[10px] hover:bg-[#1D4ED8] text-[14px] font-medium transition-all duration-200 shadow-sm"
              >
                <Download size={16} />
                Export PDF
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto bg-[#F8FAFC]">
        <div className="max-w-[1280px] mx-auto px-6 py-6">
          {/* Modern Filter Bar */}
          <div className="flex items-center gap-3 mb-5">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search by user, action, or description..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="w-full h-11 pl-11 pr-4 border border-[#E5E7EB] rounded-[12px] text-[14px] bg-[#F9FAFB] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] focus:bg-white outline-none transition-all"
              />
            </div>

            {/* Date filter custom dropdown */}
            <div className="relative">
              <button
                onClick={() => setAuditDateDropdownOpen(o => !o)}
                className="flex items-center gap-2 h-11 px-4 bg-white border border-[#E5E7EB] rounded-[12px] text-[14px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all min-w-[160px] justify-between"
              >
                <span>
                  {auditDateFilter === 'all' ? 'All Time' :
                   auditDateFilter === 'this-week' ? 'This Week' :
                   auditDateFilter === 'this-month' ? 'This Month' :
                   auditDateFilter === 'last-month' ? 'Last Month' : 'Custom Range'}
                </span>
                <svg className={`w-4 h-4 text-gray-400 transition-transform ${auditDateDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </button>
              {auditDateDropdownOpen && (
                <div className="absolute z-50 top-full left-0 mt-1.5 w-56 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                  {[
                    { value: 'all', label: 'All Time' },
                    { value: 'this-week', label: 'This Week' },
                    { value: 'this-month', label: 'This Month' },
                    { value: 'last-month', label: 'Last Month' },
                    { value: 'custom', label: 'Custom Range' },
                  ].map(opt => (
                    <button key={opt.value} onClick={() => { setAuditDateFilter(opt.value as any); setAuditDateDropdownOpen(false); }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${auditDateFilter === opt.value ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-gray-700 hover:bg-gray-50'}`}>
                      {opt.label}
                    </button>
                  ))}
                  {auditDateFilter === 'custom' && (
                    <div className="px-4 py-3 border-t border-gray-100 space-y-2">
                      <input type="date" value={auditCustomFrom} onChange={e => setAuditCustomFrom(e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500" />
                      <input type="date" value={auditCustomTo} onChange={e => setAuditCustomTo(e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500" />
                    </div>
                  )}
                </div>
              )}
            </div>

            {(auditSearch || auditDateFilter !== 'all') && (
              <button onClick={() => { setAuditSearch(''); setAuditDateFilter('all'); setAuditCustomFrom(''); setAuditCustomTo(''); }}
                className="text-[12px] font-semibold text-blue-600 hover:text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 transition-colors">
                Clear
              </button>
            )}
          </div>

          {/* Modern Card-Style Log Rows */}
          <div className="space-y-3">
            {filtered.length === 0 ? (
              <div className="bg-white rounded-[14px] p-16 text-center shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                  <FileText className="w-8 h-8 text-gray-400" />
                </div>
                <p className="text-[14px] text-gray-400">No logs match your filters</p>
              </div>
            ) : (
              filtered.slice(0, 50).map((log) => {
                const d = new Date(log.created_at);
                const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
                const actionStyle = ACTION_COLORS[log.action_type] || { bg: 'bg-[#DBEAFE]', text: 'text-[#1E40AF]', icon: '•' };

                return (
                  <div 
                    key={log.id} 
                    className="bg-white rounded-[14px] p-4 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <div className="flex items-center gap-4">
                      {/* Date & Time Block */}
                      <div className="flex-shrink-0 w-24">
                        <div className="flex items-center gap-1.5 text-gray-400 mb-0.5">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                        <p className="text-[14px] font-semibold text-gray-900">{dateStr}</p>
                        <p className="text-[12px] text-[#6B7280]">{timeStr}</p>
                      </div>

                      {/* User Block with Avatar */}
                      <div className="flex items-center gap-3 flex-shrink-0 w-48">
                        <div className="w-8 h-8 rounded-full bg-[#DBEAFE] flex items-center justify-center text-[14px] font-semibold text-[#1E40AF]">
                          {(log.user_name || 'S').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-gray-900 truncate">{log.user_name || 'System'}</p>
                          {log.user_role && <p className="text-[12px] text-[#6B7280]">{log.user_role}</p>}
                        </div>
                      </div>

                      {/* Action Status Badge */}
                      <div className="flex-shrink-0">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold ${actionStyle.bg} ${actionStyle.text}`}>
                          <span>{actionStyle.icon}</span>
                          {log.action_type?.replace(/_/g, ' ')}
                        </span>
                      </div>

                      {/* Description */}
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] text-[#374151] truncate" title={log.action_description}>
                          {log.action_description || '—'}
                        </p>
                      </div>

                      {/* Action Menu */}
                      <button className="flex-shrink-0 p-1.5 hover:bg-[#F3F4F6] rounded-md transition-colors">
                        <MoreVertical className="w-4 h-4 text-gray-400" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Info */}
          <div className="mt-6 flex items-center justify-between text-[12px] text-gray-400">
            <span>Showing up to 50 entries</span>
            <span>{auditLogs.length} total logs</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuditLogsView;
