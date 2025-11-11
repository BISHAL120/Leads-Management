"use client";
import LeadsTable from "../../src/components/LeadsTable";
import UserCards from "../../src/components/UserCards";
import AssignModal from "../../src/components/AssignModal";
import { useQuery } from "@tanstack/react-query";
import { apiLeads, apiUsers } from "../../src/api/client";
import { useState } from "react";
import { buildQuickSelectOptions } from "../../src/lib/distribute";
import { downloadCSV, leadsToCSV } from "../../src/lib/csv";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DownloadIcon, SendIcon } from "lucide-react";

export default function TeamLeaderDashboard() {
  const { data: leaders } = useQuery({ queryKey: ["team_leaders"], queryFn: () => apiUsers({ role: "team_leader" }) });
  const [leaderId, setLeaderId] = useState<string | undefined>(undefined);
  const effectiveLeaderId = leaderId || leaders?.[0]?.id;
  const [selectedWorkers, setSelectedWorkers] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [availableHeld, setAvailableHeld] = useState(0);

  const { data: held } = useQuery({
    queryKey: ["leader-held", effectiveLeaderId],
    queryFn: () => apiLeads({ status: "assigned", assignedTo: effectiveLeaderId!, page: 1, limit: 1 }),
    enabled: !!effectiveLeaderId,
  });

  const quickOpts = buildQuickSelectOptions(held?.total || 0);

  const toggleWorker = (id: string) => {
    setSelectedWorkers((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="p-6 space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Team Leader Dashboard</h1>
        <p className="text-sm text-muted-foreground">Distribute held leads to workers and monitor assignments.</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-3">
            <Label className="text-sm">Team Leader</Label>
            <Select value={effectiveLeaderId || ""} onValueChange={(v) => setLeaderId(v)}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Select a team leader" />
              </SelectTrigger>
              <SelectContent>
                {leaders?.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Leads held (not yet distributed)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{held?.total ?? 0}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-2">
            <Button onClick={() => setModalOpen(true)} disabled={selectedWorkers.length === 0}>
              <SendIcon className="mr-2 h-4 w-4" /> Assign to workers
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                const total = held?.total || 0;
                const { data } = await apiLeads({ status: "assigned", assignedTo: effectiveLeaderId!, page: 1, limit: Math.max(1, total) });
                const csv = leadsToCSV(data);
                downloadCSV("leader_held_leads.csv", csv);
              }}
            >
              <DownloadIcon className="mr-2 h-4 w-4" /> Export CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <UserCards role="worker" managerId={effectiveLeaderId} selectedIds={selectedWorkers} onToggle={toggleWorker} />
          <div className="text-xs text-muted-foreground">Quick select: {quickOpts.join(", ")}</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Leads held by team leader</CardTitle>
        </CardHeader>
        <CardContent>
          <LeadsTable status="assigned" assignedTo={effectiveLeaderId} onLoadedCount={(c) => setAvailableHeld(c)} />
        </CardContent>
      </Card>

      <AssignModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        scope="team_leader"
        assignerId={effectiveLeaderId!}
        assigneeIds={selectedWorkers}
        available={availableHeld}
      />
    </div>
  );
}