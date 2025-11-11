import { Paginated, Lead, User } from '../types';

declare global {
  interface Window {
    __mswReady?: boolean;
    __mswSeeded?: boolean;
  }
}

const API = '/api';

function isMSWReady(): boolean {
  return typeof window !== 'undefined' && !!window.__mswReady;
}
function isRemoteEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' && isMSWReady();
}

function paginate<T>(items: T[], page = 1, limit = 20): Paginated<T> {
  const p = Math.max(1, Number(page));
  const l = Math.max(1, Number(limit));
  const start = (p - 1) * l;
  const data = items.slice(start, start + l);
  const total = items.length;
  const totalPages = Math.ceil(total / l);
  return { data, page: p, total, totalPages };
}

export async function apiLogin(payload: { userId?: string; email?: string; password?: string }): Promise<{ user: User }> {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Login failed');
  return res.json();
}

export async function apiUsers(params?: { role?: string; managerId?: string; teamLevel?: string; teamId?: string }): Promise<User[]> {
  if (isRemoteEnabled()) {
    const url = new URL(`${API}/users`, window.location.href);
    if (params?.role) url.searchParams.set('role', params.role);
    if (params?.managerId) url.searchParams.set('managerId', params.managerId);
    if (params?.teamLevel) url.searchParams.set('teamLevel', params.teamLevel);
    if (params?.teamId) url.searchParams.set('teamId', params.teamId);
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error('Failed to load users');
    return res.json();
  }
  const { loadUsers } = await import('../mocks/data');
  let users = loadUsers();
  if (params?.role) users = users.filter((u) => u.role === params.role);
  if (params?.managerId) users = users.filter((u) => u.managerId === params.managerId);
  if (params?.teamLevel) users = users.filter((u) => u.teamLevel === params.teamLevel);
  if (params?.teamId) users = users.filter((u) => u.teamId === params.teamId);
  return users;
}

export async function apiLeads(params?: {
  page?: number;
  limit?: number;
  status?: string;
  source?: string;
  assignedTo?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  search?: string;
}): Promise<Paginated<Lead>> {
  if (isRemoteEnabled()) {
    const url = new URL(`${API}/leads`, window.location.href);
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    });
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error('Failed to load leads');
    return res.json();
  }
  const { loadLeads } = await import('../mocks/data');
  const page = params?.page ?? 1;
  const limit = params?.limit ?? 20;
  const status = params?.status;
  const source = params?.source;
  const assignedTo = params?.assignedTo;
  const search = params?.search?.toLowerCase();
  const sortBy = params?.sortBy ?? 'createdAt';
  const sortDir = params?.sortDir ?? 'asc';

  let leads = loadLeads();
  if (status) leads = leads.filter((l) => l.status === status);
  if (source) leads = leads.filter((l) => l.source === source);
  if (assignedTo) leads = leads.filter((l) => l.assignedTo === assignedTo);
  if (search) {
    leads = leads.filter((l) =>
      l.name.toLowerCase().includes(search) ||
      (l.email && l.email.toLowerCase().includes(search)) ||
      (l.phone && l.phone.toLowerCase().includes(search))
    );
  }

  leads.sort((a, b) => {
    const avRaw: unknown = (a as Record<string, unknown>)[sortBy];
    const bvRaw: unknown = (b as Record<string, unknown>)[sortBy];
    let aVal: number | string;
    let bVal: number | string;
    if (sortBy === 'createdAt') {
      aVal = new Date(a.createdAt).getTime();
      bVal = new Date(b.createdAt).getTime();
    } else {
      aVal = typeof avRaw === 'number' ? avRaw : String(avRaw ?? '');
      bVal = typeof bvRaw === 'number' ? bvRaw : String(bvRaw ?? '');
    }
    const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return sortDir === 'asc' ? cmp : -cmp;
  });

  return paginate(leads, page, limit);
}

export async function apiAssign(payload: {
  assignerId: string;
  assigneeIds: string[];
  count?: number;
  autoDistribute?: boolean;
  scope: 'admin' | 'manager' | 'team_leader';
}): Promise<{ ok: boolean; assigned: number; distribution: number[]; warning?: string }> {
  if (isRemoteEnabled()) {
    const res = await fetch(`${API}/assignments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Assignment failed');
    return res.json();
  }
  const { loadUsers, loadLeads, saveLeads } = await import('../mocks/data');
  const { distributeEvenly } = await import('../lib/distribute');
  const { assignerId, assigneeIds, count, autoDistribute, scope } = payload;

  const users = loadUsers();
  const leads = loadLeads();

  // Validate roles/levels before proceeding
  const assigner = users.find((u) => u.id === assignerId);
  const assignees = assigneeIds.map((id) => users.find((u) => u.id === id)).filter(Boolean) as User[];
  if (!assigner) return { ok: false, assigned: 0, distribution: [], warning: 'Invalid assigner.' };
  if (scope === 'admin') {
    const invalid = assignees.find((u) => u.role !== 'manager' || !u.teamLevel);
    if (invalid) return { ok: false, assigned: 0, distribution: [], warning: 'Admin can only assign to managers with a team level.' };
  } else if (scope === 'manager') {
    if (assigner.role !== 'manager' || !assigner.teamLevel) {
      return { ok: false, assigned: 0, distribution: [], warning: 'Assigning manager must have a valid team level.' };
    }
    const invalid = assignees.find((u) => u.role !== 'team_leader' || u.managerId !== assigner.id || u.teamLevel !== assigner.teamLevel);
    if (invalid) return { ok: false, assigned: 0, distribution: [], warning: 'Managers can only assign to team leaders in their team level.' };
  } else if (scope === 'team_leader') {
    if (assigner.role !== 'team_leader' || !assigner.teamLevel || !assigner.teamId) {
      return { ok: false, assigned: 0, distribution: [], warning: 'Assigning team leader must have a valid team and level.' };
    }
    const invalid = assignees.find((u) => u.role !== 'worker' || u.managerId !== assigner.id || u.teamId !== assigner.teamId || u.teamLevel !== assigner.teamLevel);
    if (invalid) return { ok: false, assigned: 0, distribution: [], warning: 'Team leaders can only assign to workers in their team.' };
  }

  let pool: Lead[] = [];
  if (scope === 'admin') {
    pool = leads.filter((l) => !l.assignedTo && l.status === 'new');
  } else if (scope === 'manager') {
    const managerId = assignerId;
    pool = leads.filter((l) => l.status === 'assigned' && l.assignedTo === managerId);
  } else if (scope === 'team_leader') {
    const leaderId = assignerId;
    pool = leads.filter((l) => l.status === 'assigned' && l.assignedTo === leaderId);
  }

  const available = pool.length;
  const N = typeof count === 'number' && count > 0 ? Math.min(count, available) : available;
  const M = assigneeIds.length;
  const distribution = autoDistribute ? distributeEvenly(N, M) : [N, ...new Array(M - 1).fill(0)];

  pool.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  let offset = 0;
  const now = new Date().toISOString();
  const adminId = users.find((u) => u.role === 'admin')?.id as string;

  assigneeIds.forEach((assigneeId, i) => {
    const take = distribution[i] || 0;
    const slice = pool.slice(offset, offset + take);
    slice.forEach((l) => {
      if (scope === 'admin') {
        l.assignedTo = assigneeId; // manager
        l.assignedChain = [adminId, assigneeId];
        l.status = 'assigned';
      } else if (scope === 'manager') {
        const managerId = assignerId;
        l.assignedTo = assigneeId; // team leader
        l.assignedChain = [adminId, managerId, assigneeId];
        l.status = 'assigned';
      } else if (scope === 'team_leader') {
        const managerId = users.find((u) => u.id === assignerId)?.managerId || l.assignedChain?.[1];
        l.assignedTo = assigneeId; // worker
        l.assignedChain = [adminId, managerId!, assignerId, assigneeId];
        l.status = 'in_progress';
      }
      l.assignmentHistory = l.assignmentHistory || [];
      l.assignmentHistory.push({ at: now, fromUserId: assignerId, toUserId: assigneeId, count: 1 });
    });
    offset += take;
  });

  saveLeads(leads);
  return { ok: true, assigned: N, distribution };
}