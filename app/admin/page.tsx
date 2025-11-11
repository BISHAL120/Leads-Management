"use client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { DownloadIcon, UserPlus } from "lucide-react";
import { useState } from "react";
import { apiLeads, apiUsers } from "../../src/api/client";
import AssignModal from "../../src/components/AssignModal";
import LeadsTable from "../../src/components/LeadsTable";
import UserCards from "../../src/components/UserCards";
import { downloadCSV, leadsToCSV } from "../../src/lib/csv";
import { buildQuickSelectOptions } from "../../src/lib/distribute";
import MiniChartCard from "@/components/analyticsCard";

export default function AdminDashboard() {
  const { data: admins } = useQuery({
    queryKey: ["admins"],
    queryFn: () => apiUsers({ role: "admin" }),
  });
  const adminId = admins?.[0]?.id;
  const [search, setSearch] = useState("");
  const [selectedManagers, setSelectedManagers] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [availableUnassigned, setAvailableUnassigned] = useState(0);

  const { data: totals } = useQuery({
    queryKey: ["leads-total"],
    queryFn: () => apiLeads({ page: 1, limit: 1 }),
  });
  const { data: unassigned } = useQuery({
    queryKey: ["leads-unassigned"],
    queryFn: () => apiLeads({ status: "new", page: 1, limit: 1 }),
  });
  const { data: assigned } = useQuery({
    queryKey: ["leads-assigned"],
    queryFn: () => apiLeads({ status: "assigned", page: 1, limit: 1 }),
  });

  const quickOpts = buildQuickSelectOptions(unassigned?.total || 0);

  const toggleManager = (id: string) => {
    setSelectedManagers((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="p-2 lg:p-6 space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Manage managers, view totals, and assign or export leads.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <MiniChartCard
          title="Total Leads"
          value={totals?.total ?? 0}
          change="+12% vs last hour"
          bars={[800, 300, 200, 500, 100]}
          barMax={1000}
        />
        <MiniChartCard
          title="Unassigned Leads"
          value={unassigned?.total ?? 0}
          change="+12% vs last hour"
          bars={[800, 300, 200, 500, 100]}
          barMax={1000}
        />
        <MiniChartCard
          title="Assigned Leads"
          value={assigned?.total ?? 0}
          change="+12% vs last hour"
          bars={[800, 300, 200, 500, 100]}
          barMax={1000}
        />
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or phone"
              className="md:max-w-md"
            />
            <div className="flex flex-wrap gap-2 md:ml-auto">
              <Button
                onClick={() => setModalOpen(true)}
                disabled={selectedManagers.length === 0}
                className="w-full md:w-auto"
              >
                <UserPlus className="mr-2 h-4 w-4" /> Assign to managers
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  const total = unassigned?.total || 0;
                  const { data } = await apiLeads({
                    status: "new",
                    search,
                    page: 1,
                    limit: Math.max(1, total),
                  });
                  const csv = leadsToCSV(data);
                  downloadCSV("unassigned_leads.csv", csv);
                }}
                className="w-full md:w-auto"
              >
                <DownloadIcon className="mr-2 h-4 w-4" /> Export CSV
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Managers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <UserCards
            role="manager"
            selectedIds={selectedManagers}
            onToggle={toggleManager}
          />
          <p className="text-xs text-muted-foreground">
            Quick select: {quickOpts.join(", ")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Leads</CardTitle>
        </CardHeader>
        <CardContent>
          <LeadsTable
            status="new"
            search={search}
            onLoadedCount={(c) => setAvailableUnassigned(c)}
          />
        </CardContent>
      </Card>

      <AssignModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        scope="admin"
        assignerId={adminId || "admin"}
        assigneeIds={selectedManagers}
        available={availableUnassigned}
      />
    </div>
  );
}
