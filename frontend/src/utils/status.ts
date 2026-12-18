export function statusBadgeClass(code: number | null): string {
  if (code === 200) return "b-200";
  if (code === 401) return "b-401";
  if (code === 403) return "b-403";
  if (code === 429) return "b-429";
  if (code === 400) return "b-400";
  return "b-500";
}
