"use client";
import { useQuery } from "@tanstack/react-query";
import { apiLeads, apiUsers } from "../api/client";
import { User } from "../types";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Props = {
  role: "manager" | "team_leader" | "worker";
  managerId?: string; // when listing workers
  teamLevel?: string; // when filtering leaders by level
  selectedIds: string[];
  onToggle: (userId: string) => void;
};

function AssignedCount({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["assignedCount", userId],
    queryFn: () => apiLeads({ assignedTo: userId, limit: 1 }),
  });
  return <span className="text-xs text-zinc-600">{data?.total ?? 0} leads</span>;
}

export default function UserCards({ role, managerId, teamLevel, selectedIds, onToggle }: Props) {
  const { data } = useQuery({
    queryKey: ["users", role, managerId, teamLevel],
    queryFn: () => apiUsers({ role, managerId, teamLevel }),
  });
  const users = data || [];
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {users.map((u: User) => {
        const selected = selectedIds.includes(u.id);
        return (
          <Card
            key={u.id}
            onClick={() => onToggle(u.id)}
            className={`cursor-pointer transition-colors ${selected ? "border-primary" : "hover:bg-muted"}`}
          >
            <CardHeader className="space-y-1">
              <CardTitle className="text-base flex items-center gap-2">
                {u.name}
                {u.teamLevel && <Badge variant="outline" className="capitalize">{u.teamLevel}</Badge>}
                {u.teamId && role !== 'manager' && (
                  <Badge variant="secondary">Team {u.teamId.slice(0, 4)}</Badge>
                )}
                {selected && <Badge variant="default">Selected</Badge>}
              </CardTitle>
              <CardDescription className="text-xs">{u.email}</CardDescription>
              <AssignedCount userId={u.id} />
            </CardHeader>
          </Card>
        );
      })}
    </div>
  );
}