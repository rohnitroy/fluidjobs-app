with open('FluidJobs.ai/src/components/new-dashboard/PipelineBoard.tsx', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find the end of the filter bar (line before "Minimal Enterprise Audit Table")
filter_start = None
table_start = None

for i, line in enumerate(lines):
    if '/* Intelligent Filters Bar */' in line:
        filter_start = i
    if '/* Minimal Enterprise Audit Table */' in line:
        table_start = i
        break

print(f"Filter: {filter_start+1} to {table_start} (replacing lines {filter_start+1}-{table_start})")

# New filter bar content (replaces lines filter_start to table_start-1)
new_filter = '''          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-xl border border-gray-200">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px] relative">
                  <input
                    type="text"
                    placeholder="Search candidates..."
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <Search className="absolute left-3 top-2.5 text-gray-400 w-4 h-4" />
                </div>
                <select
                  className="bg-white border border-gray-200 text-gray-700 text-sm font-medium rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 min-w-[140px]"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                >
                  <option value="">All Stages</option>
                  {ALL_STAGES.map(stage => (
                    <option key={stage} value={stage}>{stage}</option>
                  ))}
                </select>
                <select
                  className="bg-white border border-gray-200 text-gray-700 text-sm font-medium rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 min-w-[160px]"
                  value={auditFilters.size === 1 ? Array.from(auditFilters)[0] : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAuditFilters(val ? new Set([val]) : new Set());
                  }}
                >
                  <option value="">All Candidates</option>
                  <optgroup label="Issues">
                    <option value="critical">Critical Issues</option>
                    <option value="missing-feedback">Missing Feedback</option>
                    <option value="assignment-gap">Unassigned</option>
                    <option value="no-owner">No Owner</option>
                  </optgroup>
                  <optgroup label="Aging">
                    <option value="aging-7">Aging &gt; 7 days</option>
                    <option value="sla-exceeded">SLA Exceeded</option>
                  </optgroup>
                  <optgroup label="Status">
                    <option value="on-hold">On Hold</option>
                    <option value="rejected">Rejected</option>
                    <option value="healthy">Healthy Only</option>
                  </optgroup>
                </select>
                {(searchQuery || stageFilter || auditFilters.size > 0) && (
                  <button
                    onClick={() => { setSearchQuery(''); setStageFilter(''); setAuditFilters(new Set()); setAgingFilter(null); }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 px-2 py-1.5 rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap"
                  >
                    Clear {auditFilters.size > 0 ? `(${auditFilters.size})` : ''}
                  </button>
                )}
              </div>
              {auditFilters.size > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {Array.from(auditFilters).map(f => (
                    <span key={f} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-medium">
                      {f.replace(/-/g, ' ')}
                      <button onClick={() => toggleAuditFilter(f)} className="hover:text-blue-900 ml-0.5">×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

'''

# Build new file
new_lines = lines[:filter_start] + [new_filter] + lines[table_start:]

with open('FluidJobs.ai/src/components/new-dashboard/PipelineBoard.tsx', 'w', encoding='utf-8') as f:
    f.writelines(new_lines)

print("Done! Replaced filter bar.")
print(f"New file has {len(new_lines)} lines (was {len(lines)})")
