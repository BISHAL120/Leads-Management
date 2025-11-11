import { Lead } from '../types';

export function leadsToCSV(leads: Lead[]): string {
  const headers = ['id', 'name', 'email', 'phone', 'source', 'status', 'assignedTo', 'createdAt'];
  const rows = leads.map((l) => [l.id, l.name, l.email || '', l.phone || '', l.source || '', l.status, l.assignedTo || '', l.createdAt]);
  const lines = [headers.join(','), ...rows.map((r) => r.map((v) => String(v).replace(/"/g, '""')).join(','))];
  return lines.join('\n');
}

export function downloadCSV(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}