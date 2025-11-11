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

export default function ManagerDashboard() {
  const { data: managers } = useQuery({ queryKey: ["managers"], queryFn: () => apiUsers({ role: "manager" }) });
  const [managerId, setManagerId] = useState<string | undefined>(undefined);
  const effectiveManagerId = managerId || managers?.[0]?.id;
  const effectiveManager = (managers || []).find((m) => m.id === effectiveManagerId);
  const effectiveLevel = effectiveManager?.teamLevel;
  const [selectedLeaders, setSelectedLeaders] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [availableHeld, setAvailableHeld] = useState(0);

  const { data: held } = useQuery({
    queryKey: ["manager-held", effectiveManagerId],
    queryFn: () => apiLeads({ status: "assigned", assignedTo: effectiveManagerId!, page: 1, limit: 1 }),
    enabled: !!effectiveManagerId,
  });

  const quickOpts = buildQuickSelectOptions(held?.total || 0);

  const toggleLeader = (id: string) => {
    setSelectedLeaders((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
      <div className="p-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Manager Dashboard</h1>
          <p className="text-sm text-muted-foreground">Distribute held leads to team leaders and monitor assignments.</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Label className="text-sm">Manager</Label>
              <Select value={effectiveManagerId || ""} onValueChange={(v) => setManagerId(v)}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Select a manager" />
                </SelectTrigger>
                <SelectContent>
                  {managers?.map((m) => (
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
              <Button onClick={() => setModalOpen(true)} disabled={selectedLeaders.length === 0}>
                <SendIcon className="mr-2 h-4 w-4" /> Assign to team leaders
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  const total = held?.total || 0;
                  const { data } = await apiLeads({ status: "assigned", assignedTo: effectiveManagerId!, page: 1, limit: Math.max(1, total) });
                  const csv = leadsToCSV(data);
                  downloadCSV("manager_held_leads.csv", csv);
                }}
              >
                <DownloadIcon className="mr-2 h-4 w-4" /> Export CSV
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Leaders {effectiveLevel ? `(Level: ${effectiveLevel})` : ""}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <UserCards role="team_leader" teamLevel={effectiveLevel} selectedIds={selectedLeaders} onToggle={toggleLeader} />
            <div className="text-xs text-muted-foreground">Quick select: {quickOpts.join(", ")}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leads held by manager</CardTitle>
          </CardHeader>
          <CardContent>
            <LeadsTable status="assigned" assignedTo={effectiveManagerId} onLoadedCount={(c) => setAvailableHeld(c)} />
          </CardContent>
        </Card>

        <AssignModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          scope="manager"
          assignerId={effectiveManagerId!}
          assigneeIds={selectedLeaders}
          available={availableHeld}
        />
      </div>
  );
}