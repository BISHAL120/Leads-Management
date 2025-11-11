export type Role = 'admin' | 'manager' | 'team_leader' | 'worker';
export type TeamLevel = 'silver' | 'gold' | 'platinum';

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  managerId?: string; // immediate supervisor: manager for team leaders, team leader for workers
  teamId?: string; // team membership for team leaders and workers
  teamLevel?: TeamLevel; // required for managers/team leaders/workers
  avatarUrl?: string;
};

export type AssignmentEvent = {
  at: string; // ISO timestamp
  fromUserId: string;
  toUserId: string;
  count: number;
};

export type Lead = {
  id: string; // uuid
  name: string;
  email?: string;
  phone?: string;
  source?: string;
  status: 'new' | 'assigned' | 'in_progress' | 'closed';
  assignedTo?: string; // userId
  assignedChain?: string[]; // [adminId, managerId, teamLeaderId?, workerId?]
  createdAt: string;
  notes?: string[];
  assignmentHistory?: AssignmentEvent[];
};

export type Paginated<T> = {
  data: T[];
  page: number;
  total: number;
  totalPages: number;
};