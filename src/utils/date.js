/** '2026-12-26' as '26 Dec 2026' */
export const formatDate = (date) => (date
  ? new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : '');
