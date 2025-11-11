import { http, HttpResponse } from 'msw';
import { distributeEvenly } from '../lib/distribute';
import { Lead, Paginated, User } from '../types';
import { loadLeads, loadUsers, saveLeads, recordActivity } from './data';

const API_BASE = '/api';

function paginate<T>(items: T[], page = 1, limit = 20): Paginated<T> {
  const p = Math.max(1, Number(page));
  const l = Math.max(1, Number(limit));
  const start = (p - 1) * l;
  const data = items.slice(start, start + l);
  const total = items.length;
  const totalPages = Math.ceil(total / l);
  return { data, page: p, total, totalPages };
}

export const handlers = [

  // Users listing with optional role, managerId, teamLevel, and teamId filters
  http.get(`${API_BASE}/users`, ({ request }) => {
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const managerId = url.searchParams.get('managerId');
    const teamLevel = url.searchParams.get('teamLevel');
    const teamId = url.searchParams.get('teamId');
    let users = loadUsers();
    if (role) users = users.filter((u) => u.role === role);
    if (managerId) users = users.filter((u) => u.managerId === managerId);
    if (teamLevel) users = users.filter((u) => u.teamLevel === teamLevel);
    if (teamId) users = users.filter((u) => u.teamId === teamId);
    return HttpResponse.json(users, { status: 200 });
  }),

  // Leads listing with pagination, filters, sorting, search
  http.get(`${API_BASE}/leads`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || '1');
    const limit = Number(url.searchParams.get('limit') || '20');
    const status = url.searchParams.get('status');
    const source = url.searchParams.get('source');
    const assignedTo = url.searchParams.get('assignedTo');
    const search = url.searchParams.get('search')?.toLowerCase();
    const sortBy = url.searchParams.get('sortBy') || 'createdAt';
    const sortDir = url.searchParams.get('sortDir') || 'asc';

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

    return HttpResponse.json(paginate(leads, page, limit), { status: 200 });
  }),

  // Update lead status/notes
  http.patch(`${API_BASE}/leads/:id`, async ({ params, request }) => {
    const idParam = (params as Record<string, unknown>).id;
    const id = typeof idParam === 'string' ? idParam : String(idParam ?? '');
    let bodyUnknown: unknown;
    try {
      bodyUnknown = await request.json();
    } catch {
      bodyUnknown = {};
    }
    const body = bodyUnknown as Partial<{ status: Lead['status']; note: string }>;
    const leads = loadLeads();
    const lead = leads.find((l) => l.id === id);
    if (!lead) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
    if (body.status) lead.status = body.status;
    if (body.note) {
      lead.notes = lead.notes || [];
      lead.notes.push(body.note);
    }
    saveLeads(leads);
    return HttpResponse.json({ ok: true, lead }, { status: 200 });
  }),

  // Assignments: body { assignerId, assigneeIds, count?, scope?, autoDistribute? }
  http.post(`${API_BASE}/assignments`, async ({ request }) => {
    const body = await request.json();
    const { assignerId, assigneeIds, count, autoDistribute, scope } = body as {
      assignerId: string;
      assigneeIds: string[];
      count?: number;
      autoDistribute?: boolean;
      scope?: 'admin' | 'manager';
    };

    const users = loadUsers();
    const leads = loadLeads();

    // Validation based on team level and roles
    const assigner = users.find((u) => u.id === assignerId);
    const assignees = assigneeIds.map((id) => users.find((u) => u.id === id)).filter(Boolean) as User[];
    if (!assigner) return HttpResponse.json({ ok: false, assigned: 0, distribution: [], warning: 'Invalid assigner.' }, { status: 200 });
    if (scope === 'admin') {
      const invalid = assignees.find((u) => u.role !== 'manager' || !u.teamLevel);
      if (invalid) {
        return HttpResponse.json({ ok: false, assigned: 0, distribution: [], warning: 'Admin can only assign to managers with a team level.' }, { status: 200 });
      }
    } else if (scope === 'manager') {
      if (assigner.role !== 'manager' || !assigner.teamLevel) {
        return HttpResponse.json({ ok: false, assigned: 0, distribution: [], warning: 'Assigning manager must have a valid team level.' }, { status: 200 });
      }
      const invalid = assignees.find((u) => u.role !== 'team_leader' || u.teamLevel !== assigner.teamLevel);
      if (invalid) {
        return HttpResponse.json({ ok: false, assigned: 0, distribution: [], warning: 'Managers can only assign to team leaders in their team level.' }, { status: 200 });
      }
    } else if (scope === 'team_leader') {
      if (assigner.role !== 'team_leader' || !assigner.teamLevel || !assigner.teamId) {
        return HttpResponse.json({ ok: false, assigned: 0, distribution: [], warning: 'Assigning team leader must have a valid team and level.' }, { status: 200 });
      }
      const invalid = assignees.find((u) => u.role !== 'worker' || u.managerId !== assigner.id || u.teamId !== assigner.teamId || u.teamLevel !== assigner.teamLevel);
      if (invalid) {
        return HttpResponse.json({ ok: false, assigned: 0, distribution: [], warning: 'Team leaders can only assign to workers in their team.' }, { status: 200 });
      }
    }

    // Determine pool based on scope
    let pool: Lead[] = [];
    if (scope === 'admin') {
      pool = leads.filter((l) => !l.assignedTo && l.status === 'new');
    } else if (scope === 'manager') {
      // manager assigning to team leaders: pool is manager-held leads not yet distributed
      const managerId = assignerId;
      pool = leads.filter((l) => l.status === 'assigned' && l.assignedTo === managerId);
    } else if (scope === 'team_leader') {
      // team leader assigning to workers: pool is team-leader-held leads not yet distributed
      const leaderId = assignerId;
      pool = leads.filter((l) => l.status === 'assigned' && l.assignedTo === leaderId);
    }

    const available = pool.length;
    const N = typeof count === 'number' && count > 0 ? Math.min(count, available) : available;
    const M = assigneeIds.length;

    const distribution = autoDistribute ? distributeEvenly(N, M) : (() => {
      // manual assign: put all into first assignee
      return [N, ...new Array(M - 1).fill(0)];
    })();

    // FIFO by createdAt
    pool.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    let offset = 0;
    const now = new Date().toISOString();
    const adminId = users.find((u) => u.role === 'admin')?.id;

    assigneeIds.forEach((assigneeId, i) => {
      const take = distribution[i] || 0;
      const slice = pool.slice(offset, offset + take);
      slice.forEach((l) => {
        if (scope === 'admin') {
          l.assignedTo = assigneeId; // manager
          l.assignedChain = [adminId!, assigneeId];
          l.status = 'assigned';
        } else if (scope === 'manager') {
          // manager to team leader
          l.assignedTo = assigneeId; // team leader
          const managerId = assignerId;
          l.assignedChain = [adminId!, managerId, assigneeId];
          l.status = 'assigned';
        } else if (scope === 'team_leader') {
          // team leader to worker
          const managerId = users.find((u) => u.role === 'manager' && u.id === users.find((u) => u.id === assignerId)?.managerId)?.id
            || l.assignedChain?.[1];
          l.assignedTo = assigneeId; // worker
          l.assignedChain = [adminId!, managerId!, assignerId, assigneeId];
          l.status = 'in_progress';
        }
        l.assignmentHistory = l.assignmentHistory || [];
        l.assignmentHistory.push({ at: now, fromUserId: assignerId, toUserId: assigneeId, count: 1 });
      });
      offset += take;
    });

    saveLeads(leads);

    recordActivity({
      at: now,
      message: `${scope} ${assignerId} assigned ${N} lead(s) across ${M} assignee(s)`,
    });

    const warning = count && count > available ? `Requested ${count}, only ${available} available.` : undefined;
    return HttpResponse.json({ ok: true, assigned: N, distribution, warning }, { status: 200 });
  }),
];