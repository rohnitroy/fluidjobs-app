/**
 * Keeps approvals whose date falls within the range (YYYY-MM-DD, local time, both days included).
 * Pending items go by the day they were submitted, decided items by the day they were decided.
 */
export const inDateRange = (items: any[], { start, end }: { start: string; end: string }) => {
  if (!start || !end) return items;
  return items.filter(item => {
    const date = item.status === 'pending' ? item.created_at : item.approved_at || item.created_at;
    const day = new Date(date).toLocaleDateString('en-CA');
    return day >= start && day <= end;
  });
};
