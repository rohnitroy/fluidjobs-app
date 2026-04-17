content = open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx', 'r', encoding='utf-8').read()

# 1. Add TZ detection after BACKEND_URL line
old = "const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';"
new = old + "\n\nconst TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;\nconst TZ_LABEL = TZ.includes('Calcutta') || TZ.includes('Kolkata') ? 'IST' : (TZ.split('/').pop()?.replace('_', ' ') || TZ);"
content = content.replace(old, new, 1)

# 2. Add timezone label to Time field label
old2 = '                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Time *</label>'
new2 = '                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Time * <span className="font-normal text-gray-400">({TZ_LABEL})</span></label>'
content = content.replace(old2, new2, 1)

# 3. Replace duration dropdown with quick-select buttons
old3 = """              {/* Duration */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Duration</label>
                <CustomDropdown value={form.duration} options={durationOptions} onChange={v => setForm(p => ({ ...p, duration: v }))}
                  placeholder="Duration" disabled={loading} icon={<Clock className="w-4 h-4" />} />
              </div>"""
new3 = """              {/* Duration quick-select */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Duration</label>
                <div className="flex gap-2 flex-wrap">
                  {[{v:'30',l:'30 min'},{v:'45',l:'45 min'},{v:'60',l:'1 hr'},{v:'90',l:'1.5 hr'},{v:'120',l:'2 hr'}].map(d => (
                    <button key={d.v} type="button" disabled={loading}
                      onClick={() => setForm(p => ({ ...p, duration: d.v }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${form.duration === d.v ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300 hover:text-blue-600'} disabled:opacity-50`}>
                      {d.l}
                    </button>
                  ))}
                </div>
              </div>"""
content = content.replace(old3, new3, 1)

# 4. Update notes placeholder
content = content.replace(
    'placeholder="Preparation notes, topics to cover..."',
    'placeholder="Topics to evaluate:\n\u2022 Technical skills  \u2022 Problem solving  \u2022 Communication"',
    1
)

# 5. Update CTA button label
content = content.replace("'Schedule Interview'", "'Schedule & Send Invite'", 1)

# 6. Add summary preview before error block
summary_block = """              {/* Summary preview */}
              {(form.date || form.time || form.interviewerName) && (
                <div className="p-3.5 bg-blue-50 border border-blue-100 rounded-xl">
                  <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-2">Interview Summary</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-700">
                    <span className="text-gray-400">Candidate</span><span className="font-medium truncate">{candidate.name}</span>
                    <span className="text-gray-400">Round</span><span className="font-medium">{interviewStage}</span>
                    {form.date && <><span className="text-gray-400">Date</span><span className="font-medium">{new Date(form.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></>}
                    {form.time && <><span className="text-gray-400">Time</span><span className="font-medium">{timeOptions.find(t => t.value === form.time)?.label} {TZ_LABEL}</span></>}
                    <span className="text-gray-400">Duration</span><span className="font-medium">{{30:'30 min',45:'45 min',60:'1 hour',90:'1.5 hours',120:'2 hours'}[parseInt(form.duration)] || form.duration + ' min'}</span>
                    {form.interviewerName && <><span className="text-gray-400">Interviewer</span><span className="font-medium truncate">{form.interviewerName}</span></>}
                  </div>
                </div>
              )}

              """
content = content.replace("              {/* Error */}", summary_block + "              {/* Error */}", 1)

open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx', 'w', encoding='utf-8').write(content)
print('Done, lines:', len(content.splitlines()))
