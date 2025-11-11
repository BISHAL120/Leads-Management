import { v4 as uuidv4 } from 'uuid';
import { Lead, TeamLevel, User } from '../types';

const STORAGE_KEYS = {
  users: 'mock-users',
  leads: 'mock-leads',
  activity: 'mock-activity',
};

const firstNames = ['Alex', 'Jamie', 'Taylor', 'Jordan', 'Sam', 'Casey', 'Morgan', 'Avery', 'Riley', 'Quinn'];
const lastNames = ['Smith', 'Johnson', 'Brown', 'Davis', 'Miller', 'Wilson', 'Moore', 'Taylor', 'Anderson', 'Thomas'];
const sources = ['web', 'facebook', 'google_ads', 'referral', 'event'];

function randomName(): string {
  const f = firstNames[Math.floor(Math.random() * firstNames.length)];
  const l = lastNames[Math.floor(Math.random() * lastNames.length)];
  return `${f} ${l}`;
}

function randomEmail(name: string): string {
  const base = name.toLowerCase().replace(/\s+/g, '.');
  return `${base}@example.com`;
}

function randomPhone(): string {
  const digits = Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('');
  return `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function seedUsers(): User[] {
  const existing = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.users) : null;
  if (existing) {
    return JSON.parse(existing);
  }
  const admin: User = {
    id: uuidv4(),
    name: 'Admin One',
    email: 'admin@example.com',
    role: 'admin',
  };
  const levels: TeamLevel[] = ['silver', 'gold', 'platinum'];
  const managers: User[] = levels.map((lvl) => ({
    id: uuidv4(),
    name: `${lvl[0].toUpperCase() + lvl.slice(1)} Manager`,
    email: `${lvl}@manager@example.com`,
    role: 'manager',
    teamLevel: lvl,
  }));
  // Create teams and team leaders under each manager, then workers under each team
  const teamLeaders: User[] = managers.flatMap((m) => {
    const teamsPerManager = 3;
    return Array.from({ length: teamsPerManager }, (_, t) => {
      const teamId = uuidv4();
      return {
        id: uuidv4(),
        name: `${m.teamLevel![0].toUpperCase() + m.teamLevel!.slice(1)} Team ${t + 1} Leader`,
        email: `${m.teamLevel}.team${t + 1}.leader@example.com`,
        role: 'team_leader',
        managerId: m.id,
        teamId,
        teamLevel: m.teamLevel,
      } as User;
    });
  });

  const workers: User[] = teamLeaders.flatMap((leader) =>
    Array.from({ length: 5 }, (_, w) => ({
      id: uuidv4(),
      name: `${leader.teamLevel![0].toUpperCase() + leader.teamLevel!.slice(1)} Worker ${w + 1} (Team ${leader.teamId!.slice(0, 4)})`,
      email: `${leader.teamLevel}.team${leader.teamId!.slice(0, 4)}.${w + 1}@worker.example.com`,
      role: 'worker',
      managerId: leader.id, // immediate supervisor is the team leader
      teamId: leader.teamId,
      teamLevel: leader.teamLevel,
    }))
  );

  const users = [admin, ...managers, ...teamLeaders, ...workers];
  if (typeof window !== 'undefined') sessionStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
  return users;
}

export function seedLeads(users: User[]): Lead[] {
  const existing = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.leads) : null;
  if (existing) {
    return JSON.parse(existing);
  }
  const admin = users.find((u) => u.role === 'admin')!;
  const managers = users.filter((u) => u.role === 'manager');
  const leaders = users.filter((u) => u.role === 'team_leader');
  const workers = users.filter((u) => u.role === 'worker');

  const total = 2000;
  const assignedCount = Math.floor(total * 0.2);
  const newCount = total - assignedCount;

  const createdAtBase = Date.now() - 1000 * 60 * 60 * 24 * 30; // last 30 days

  const leads: Lead[] = [];

  for (let i = 0; i < newCount; i++) {
    const name = randomName();
    const l: Lead = {
      id: uuidv4(),
      name,
      email: Math.random() < 0.7 ? randomEmail(name) : undefined,
      phone: Math.random() < 0.7 ? randomPhone() : undefined,
      source: sources[Math.floor(Math.random() * sources.length)],
      status: 'new',
      createdAt: new Date(createdAtBase + i * 1000).toISOString(),
      assignedChain: [],
      notes: [],
      assignmentHistory: [],
    };
    leads.push(l);
  }

  for (let i = 0; i < assignedCount; i++) {
    const name = randomName();
    // randomly assign across managers, team leaders, or workers
    const r = Math.random();
    const manager = managers[Math.floor(Math.random() * managers.length)];
    const leaderPool = leaders.filter((l) => l.managerId === manager.id && l.teamLevel === manager.teamLevel);
    const leader = leaderPool[Math.floor(Math.random() * leaderPool.length)];
    const workerPool = workers.filter((w) => w.managerId === leader.id && w.teamId === leader.teamId && w.teamLevel === leader.teamLevel);
    const worker = workerPool[Math.floor(Math.random() * workerPool.length)];

    let assignedTo: string | undefined;
    let chain: string[] = [];
    let status: Lead['status'] = 'assigned';
    if (r < 0.33) {
      // manager-held
      assignedTo = manager.id;
      chain = [admin.id, manager.id];
      status = 'assigned';
    } else if (r < 0.66) {
      // leader-held
      assignedTo = leader.id;
      chain = [admin.id, manager.id, leader.id];
      status = 'assigned';
    } else {
      // worker in-progress
      assignedTo = worker.id;
      chain = [admin.id, manager.id, leader.id, worker.id];
      status = 'in_progress';
    }
    const l: Lead = {
      id: uuidv4(),
      name,
      email: Math.random() < 0.7 ? randomEmail(name) : undefined,
      phone: Math.random() < 0.7 ? randomPhone() : undefined,
      source: sources[Math.floor(Math.random() * sources.length)],
      status,
      assignedTo,
      assignedChain: chain,
      createdAt: new Date(createdAtBase + (newCount + i) * 1000).toISOString(),
      notes: [],
      assignmentHistory: [
        {
          at: new Date().toISOString(),
          fromUserId: admin.id,
          toUserId: assignedTo,
          count: 1,
        },
      ],
    };
    leads.push(l);
  }

  leads.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  if (typeof window !== 'undefined') sessionStorage.setItem(STORAGE_KEYS.leads, JSON.stringify(leads));
  return leads;
}

export function saveLeads(leads: Lead[]) {
  if (typeof window !== 'undefined') sessionStorage.setItem(STORAGE_KEYS.leads, JSON.stringify(leads));
}

export function loadUsers(): User[] {
  const raw = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.users) : null;
  return raw ? JSON.parse(raw) : seedUsers();
}

export function loadLeads(): Lead[] {
  const raw = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.leads) : null;
  return raw ? JSON.parse(raw) : seedLeads(loadUsers());
}

export function recordActivity(event: { at: string; message: string }) {
  const raw = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.activity) : null;
  let activity: { at: string; message: string }[] = [];
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        activity = parsed.filter(
          (x): x is { at: string; message: string } =>
            typeof x === 'object' && x !== null && typeof (x).at === 'string' && typeof (x).message === 'string'
        );
      }
    } catch {
      // ignore parse errors and fall back to empty list
    }
  }
  activity.push(event);
  if (typeof window !== 'undefined') sessionStorage.setItem(STORAGE_KEYS.activity, JSON.stringify(activity));
}

export function loadActivity(): { at: string; message: string }[] {
  const raw = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.activity) : null;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (x): x is { at: string; message: string } =>
          typeof x === 'object' && x !== null && typeof (x).at === 'string' && typeof (x).message === 'string'
      );
    }
  } catch {
    // ignore parse errors
  }
  return [];
}