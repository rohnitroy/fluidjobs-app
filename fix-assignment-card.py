with open('FluidJobs.ai/src/components/new-dashboard/PipelineBoard.tsx', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Line 2716 (0-indexed: 2715) is the Assignment stage action area
# Replace lines 2716-2718 (the empty action area)
target_line = 2715  # 0-indexed

# Verify
print(f"Line {target_line+1}: {lines[target_line].rstrip()}")
print(f"Line {target_line+2}: {lines[target_line+1].rstrip()}")
print(f"Line {target_line+3}: {lines[target_line+2].rstrip()}")

new_action = '''                              {/* Action area — Score popup + Test link for Assignment stage */}
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                {assignmentScore === null ? (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setBoardScoreCandidate(candidate); setBoardPendingScore(''); setShowBoardScorePopup(true); }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 transition-colors"
                                  >
                                    <FileText className="w-3 h-3" />
                                    Add Score
                                  </button>
                                ) : (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setBoardScoreCandidate(candidate); setBoardPendingScore(String(assignmentScore)); setShowBoardScorePopup(true); }}
                                    className="text-[10px] text-blue-600 hover:underline"
                                  >
                                    Edit Score
                                  </button>
                                )}
                                <button
                                  onClick={(e) => { e.stopPropagation(); setBoardTestLinkCandidate(candidate); setShowBoardTestLink(true); }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 transition-colors"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                                  Send Test
                                </button>
                              </div>

'''

# Replace lines 2716, 2717, 2718 (the comment + 2 empty lines)
new_lines = lines[:target_line] + [new_action] + lines[target_line+3:]

with open('FluidJobs.ai/src/components/new-dashboard/PipelineBoard.tsx', 'w', encoding='utf-8') as f:
    f.writelines(new_lines)

print(f"\nDone! File now has {len(new_lines)} lines")
