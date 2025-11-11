"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { apiLeads, apiUsers } from "../../src/api/client";
import type { Lead } from "../../src/types";

async function updateLead(id: string, payload: { status?: Lead["status"]; note?: string }) {
  // Prefer local sessionStorage-backed update in production or when MSW is not ready
  if (process.env.NODE_ENV === "production" || !window.__mswReady) {
    const { loadLeads, saveLeads } = await import("../../src/mocks/data");
    const leads = loadLeads();
    const lead = leads.find((l) => l.id === id);
    if (!lead) throw new Error("Lead not found");
    if (payload.status) lead.status = payload.status;
    if (payload.note) {
      lead.notes = lead.notes || [];
      lead.notes.push(payload.note);
    }
    saveLeads(leads);
    return { ok: true, lead };
  }
  const res = await fetch(`/api/leads/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Update failed");
  return res.json();
}

export default function WorkerDashboard() {
  const { data: workers } = useQuery({ queryKey: ["workers"], queryFn: () => apiUsers({ role: "worker" }) });
  const [workerId, setWorkerId] = useState<string | undefined>(undefined);
  const effectiveWorkerId = workerId || workers?.[0]?.id;
  const [statusFilter, setStatusFilter] = useState<Lead["status"] | "">("");
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["worker-leads", effectiveWorkerId, statusFilter],
    queryFn: () => apiLeads({ assignedTo: effectiveWorkerId!, status: statusFilter || undefined }),
    enabled: !!effectiveWorkerId,
  });

  const mutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Lead["status"] }) => updateLead(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["worker-leads", effectiveWorkerId, statusFilter] }),
  });

  return (
      <div className="p-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Worker Dashboard</h1>
          <p className="text-sm text-muted-foreground">Filter your assigned leads and update their status.</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="flex items-center gap-2">
                <Label className="text-sm">Worker</Label>
                <Select value={effectiveWorkerId || ""} onValueChange={(v) => setWorkerId(v)}>
                  <SelectTrigger className="w-64">
                    <SelectValue placeholder="Select worker" />
                  </SelectTrigger>
                  <SelectContent>
                    {workers?.map((w) => (
                      <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2 md:ml-auto">
                <Label className="text-sm">Status</Label>
                <Select
                  value={statusFilter || ""}
                  onValueChange={(v) => setStatusFilter(v === "__all__" ? "" : (v as Lead["status"])) }
                >
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All</SelectItem>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="assigned">Assigned</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Assigned Leads</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading && (
                    <TableRow><TableCell colSpan={5} className="p-4">Loading…</TableCell></TableRow>
                  )}
                  {data?.data.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.name}</TableCell>
                      <TableCell>{l.email || "—"}</TableCell>
                      <TableCell>{l.phone || "—"}</TableCell>
                      <TableCell>{l.status}</TableCell>
                      <TableCell>
                        <Select value={l.status} onValueChange={(v) => mutation.mutate({ id: l.id, status: v as Lead["status"] })}>
                          <SelectTrigger className="w-40">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="new">New</SelectItem>
                            <SelectItem value="assigned">Assigned</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="closed">Closed</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
  );
}