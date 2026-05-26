import React, { useState, useRef, useCallback } from 'react';
import { Upload, FileText, AlertCircle, CheckCircle, Download, X, Eye, Table } from 'lucide-react';
import * as XLSX from 'xlsx';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
const getToken = () =>
  sessionStorage.getItem('fluidjobs_token') ||
  localStorage.getItem('superadmin_token') ||
  localStorage.getItem('token') || '';

interface PreviewRow { [key: string]: string }

// All importable candidate fields (excludes auto-generated: candidate_id, resume_score, source, created_at)
const TEMPLATE_HEADERS = [
  'full_name',
  'email',
  'phone_number',
  'gender',
  'marital_status',
  'current_company',
  'previous_company',
  'currently_employed',
  'notice_period',
  'current_ctc',
  'expected_ctc',
  'location',
  'experience_years',
  'job_title',
  'last_working_day',
  'joining_date',
  'mode_of_job',
  'skills',
  'linkedin_url',
  'resume_link',
];

const SAMPLE_ROWS = [
  [
    'John Doe', 'john.doe@email.com', '+91 9876543210', 'Male', 'Single',
    'Tech Corp', 'Old Corp', 'Yes', '30 Days', '800000', '1200000',
    'Location 1', '3.5', 'Software Engineer', '', '2024-03-01',
    'Hybrid', 'React,Node.js,TypeScript', 'https://linkedin.com/in/johndoe', '',
  ],
  [
    'Jane Smith', 'jane.smith@email.com', '+91 9876543211', 'Female', 'Married',
    '', 'EPAM Systems', 'No', '', '1200000', '1500000',
    'Location 2', '5.2', 'Senior Developer', '2024-02-28', '2024-04-01',
    'Remote', 'Python,Django,AWS', '', '',
  ],
];

const BulkImportSection: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    processed: number; duplicates: number; errors: string[]; total: number;
  } | null>(null);
  const [statusType, setStatusType] = useState<'idle' | 'success' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [previewHeaders, setPreviewHeaders] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseFileForPreview = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const ext = file.name.split('.').pop()?.toLowerCase();
      let rows: PreviewRow[] = [];

      if (ext === 'csv') {
        const text = new TextDecoder().decode(buffer);
        const lines = text.split('\n').filter(l => l.trim());
        if (lines.length < 2) return;
        const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
        rows = lines.slice(1, 6).map(line => {
          const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
          const row: PreviewRow = {};
          headers.forEach((h, i) => { row[h] = vals[i] || ''; });
          return row;
        });
        setPreviewHeaders(headers);
      } else {
        const wb = XLSX.read(buffer, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json<PreviewRow>(ws, { defval: '' });
        rows = data.slice(0, 5) as PreviewRow[];
        setPreviewHeaders(rows.length > 0 ? Object.keys(rows[0]) : []);
      }

      setPreviewRows(rows);
      setShowPreview(true);
    } catch {
      // preview is optional, don't block
    }
  };

  const handleFileSelect = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(ext || '')) {
      setStatusType('error');
      setStatusMessage('Please select a CSV or Excel (.xlsx, .xls) file.');
      return;
    }
    setSelectedFile(file);
    setStatusType('idle');
    setStatusMessage('');
    setImportResult(null);
    parseFileForPreview(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  }, []);

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);

  const clearFile = () => {
    setSelectedFile(null);
    setPreviewRows([]);
    setPreviewHeaders([]);
    setShowPreview(false);
    setImportResult(null);
    setStatusType('idle');
    setStatusMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleStartImport = async () => {
    if (!selectedFile) return;
    setIsImporting(true);
    setImportResult(null);
    setStatusType('idle');
    setStatusMessage('Uploading and processing...');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const response = await fetch(`${API_URL}/api/bulk-import/candidates`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        setStatusType('error');
        setStatusMessage(data.error || 'Import failed. Please check your file.');
        setIsImporting(false);
        return;
      }

      // Show result FIRST, then clear the file — order matters
      const result = {
        processed: data.processed ?? 0,
        duplicates: data.duplicates ?? 0,
        errors: data.errors || [],
        total: data.total ?? 0,
      };
      setImportResult(result);
      setStatusType(result.processed > 0 ? 'success' : result.errors.length > 0 ? 'error' : 'idle');
      setStatusMessage(
        result.processed > 0
          ? `✓ ${result.processed} candidate${result.processed !== 1 ? 's' : ''} imported successfully!` +
            (result.duplicates > 0 ? ` ${result.duplicates} duplicate${result.duplicates !== 1 ? 's' : ''} skipped.` : '') +
            (result.errors.length > 0 ? ` ${result.errors.length} row${result.errors.length !== 1 ? 's' : ''} had errors.` : '')
          : result.duplicates > 0 && result.errors.length === 0
          ? `All ${result.duplicates} candidates already exist — no new records added.`
          : `Import finished — 0 candidates added. Check errors below.`
      );

      // Clear file selection but keep result visible
      setSelectedFile(null);
      setPreviewRows([]);
      setPreviewHeaders([]);
      setShowPreview(false);
      if (fileInputRef.current) fileInputRef.current.value = '';

      // Notify manage candidates page to refresh
      window.dispatchEvent(new CustomEvent('bulkImportComplete', {
        detail: { processed: result.processed, total: result.total }
      }));

    } catch (err) {
      setStatusType('error');
      setStatusMessage('Network error — could not reach the server. Please try again.');
    } finally {
      setIsImporting(false);
    }
  };

  const downloadTemplate = (format: 'csv' | 'xlsx') => {
    if (format === 'csv') {
      const rows = [TEMPLATE_HEADERS.join(','), ...SAMPLE_ROWS.map(r => r.join(','))];
      const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'candidates_template.csv'; a.click();
      URL.revokeObjectURL(url);
    } else {
      const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...SAMPLE_ROWS]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Candidates');
      XLSX.writeFile(wb, 'candidates_template.xlsx');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Header */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Bulk Import Candidates</h1>
            <p className="text-sm text-gray-500 mt-0.5">Upload CSV or Excel files to create multiple candidate profiles at once</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => downloadTemplate('csv')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              CSV Template
            </button>
            <button
              onClick={() => downloadTemplate('xlsx')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Excel Template
            </button>
          </div>
        </div>

        {/* Drop Zone */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !selectedFile && fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer
            ${isDragging ? 'border-blue-400 bg-blue-50' : selectedFile ? 'border-green-300 bg-green-50' : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleInputChange}
            className="hidden"
          />

          {selectedFile ? (
            <div className="flex items-center justify-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
                <FileText className="w-5 h-5 text-green-600" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-gray-900">{selectedFile.name}</p>
                <p className="text-xs text-gray-500">{(selectedFile.size / 1024).toFixed(1)} KB · {previewRows.length > 0 ? `${previewRows.length} rows previewed` : 'Ready to import'}</p>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); clearFile(); }}
                className="ml-2 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div>
              <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <Upload className="w-6 h-6 text-gray-400" />
              </div>
              <p className="text-sm font-medium text-gray-700 mb-1">Drop your file here or click to browse</p>
              <p className="text-xs text-gray-400">Supports CSV, XLSX, XLS · Max 10MB</p>
            </div>
          )}
        </div>

        {/* Field info */}
        <div className="mt-3 bg-gray-50 rounded-lg p-3 text-xs text-gray-600">
          <span className="font-medium text-gray-700">Required:</span> full_name, email &nbsp;·&nbsp;
          <span className="font-medium text-gray-700">All other fields are optional</span> — phone_number, gender, marital_status, current_company, previous_company, currently_employed, notice_period, current_ctc, expected_ctc, location, experience_years, job_title, last_working_day, joining_date, mode_of_job, skills, linkedin_url, resume_link. Unmapped fields stay empty and can be filled later via candidate edit.
        </div>

        {/* Status */}
        {statusMessage && (
          <div className={`mt-3 flex items-start gap-2 p-3 rounded-lg text-sm border
            ${statusType === 'success' ? 'bg-green-50 text-green-800 border-green-200' :
              statusType === 'error' ? 'bg-red-50 text-red-800 border-red-200' :
              'bg-blue-50 text-blue-800 border-blue-200'}`}
          >
            {statusType === 'success' && <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
            {statusType === 'error' && <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Import Result Detail */}
        {importResult && (
          <div className="mt-3 grid grid-cols-3 gap-3">
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-green-700">{importResult.processed}</div>
              <div className="text-xs text-green-600 mt-0.5">Added</div>
            </div>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-yellow-700">{importResult.duplicates}</div>
              <div className="text-xs text-yellow-600 mt-0.5">Duplicates Skipped</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-red-700">{importResult.errors.length}</div>
              <div className="text-xs text-red-600 mt-0.5">Errors</div>
            </div>
          </div>
        )}

        {/* Error list */}
        {importResult && importResult.errors.length > 0 && (
          <div className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 max-h-32 overflow-y-auto">
            <p className="text-xs font-medium text-red-700 mb-1">Row errors:</p>
            {importResult.errors.slice(0, 10).map((e, i) => (
              <p key={i} className="text-xs text-red-600">{e}</p>
            ))}
            {importResult.errors.length > 10 && (
              <p className="text-xs text-red-500 mt-1">...and {importResult.errors.length - 10} more</p>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={handleStartImport}
            disabled={!selectedFile || isImporting}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors
              ${!selectedFile || isImporting
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : 'bg-blue-600 text-white hover:bg-blue-700'}`}
          >
            {isImporting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Importing...
              </span>
            ) : 'Start Import'}
          </button>
          {selectedFile && previewRows.length > 0 && (
            <button
              onClick={() => setShowPreview(v => !v)}
              className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              <Eye className="w-4 h-4" />
              {showPreview ? 'Hide' : 'Preview'}
            </button>
          )}
        </div>
      </div>

      {/* Preview Table */}
      {showPreview && previewRows.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
            <Table className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-700">File Preview (first {previewRows.length} rows)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gray-50">
                  {previewHeaders.map(h => (
                    <th key={h} className="px-3 py-2 text-left font-medium text-gray-500 whitespace-nowrap border-b border-gray-100">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, i) => (
                  <tr key={i} className="border-b border-gray-50 hover:bg-gray-50">
                    {previewHeaders.map(h => (
                      <td key={h} className="px-3 py-2 text-gray-700 whitespace-nowrap max-w-[160px] truncate">
                        {row[h] || <span className="text-gray-300">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default BulkImportSection;
