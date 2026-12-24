export interface EditDiff { field: string; old: string; new: string }

/** Keys of an edit request that listExtraEdits describes, or that a reviewer should not see. */
export const EXTRA_EDIT_KEYS = [
  'interviewStages', 'requirements', 'education', 'education_qualifications',
  'selectedImage', 'coverImageId', 'teamAssignments', 'teamNames', 'accountId', 'statusReason'
];

const list = (v: any): string[] =>
  (Array.isArray(v) ? v : []).map((s: any) => (typeof s === 'string' ? s : s?.name || '').trim()).filter(Boolean);

/** Hiring stages, requirements, education, image and team changes, as readable before/after text. */
export const listExtraEdits = (original: any, changes: any): EditDiff[] => {
  const diffs: EditDiff[] = [];
  const add = (field: string, before: string, after: string) => {
    if (before !== after) diffs.push({ field, old: before || 'None', new: after || 'None' });
  };

  if (changes.interviewStages) add('Hiring Stages', list(original.interview_stages).join(', '), list(changes.interviewStages).join(', '));
  if (changes.requirements) add('Requirements', list(original.requirements).join(', '), list(changes.requirements).join(', '));
  if (changes.education_qualifications) {
    const before = list(original.education_qualifications);
    add('Education', (before.length ? before : list([original.education])).join(', '), list(changes.education_qualifications).join(', '));
  }
  if (changes.selectedImage && changes.selectedImage !== original.selected_image) {
    diffs.push({ field: 'Cover Image', old: original.selected_image ? 'Current image' : 'None', new: 'New image' });
  }
  if (changes.teamAssignments) {
    const describe = (team: any) => Object.entries(team || {})
      .filter(([, roles]) => list(roles).length > 0)
      .map(([id, roles]) => `${changes.teamNames?.[id] || `User ${id}`}: ${list(roles).join(', ').replace(/_/g, ' ')}`)
      .join('; ');
    add('Hiring Team', describe(original.team_assignments), describe(changes.teamAssignments));
  }
  return diffs;
};
