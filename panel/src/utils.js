export function timeAgo(dateStr) {
  if (!dateStr) return '-';
  const str = typeof dateStr === 'string' && !/[Z+]/.test(dateStr) && !/\d{2}:\d{2}$/.test(dateStr.replace(/\.\d+$/, ''))
    ? dateStr + 'Z' : dateStr;
  const diff = Date.now() - new Date(str).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 0) return 'just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
