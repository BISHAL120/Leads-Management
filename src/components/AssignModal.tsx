"use client";
import { useMemo, useState } from "react";
import { distributeEvenly, buildQuickSelectOptions } from "../lib/distribute";
import { apiAssign } from "../api/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useRouter } from "next/navigation";

type Props = {
  open: boolean;
  onClose: () => void;
  scope: "admin" | "manager" | "team_leader";
  assignerId: string;
  assigneeIds: string[];
  available: number;
};

export default function AssignModal({
  open,
  onClose,
  scope,
  assignerId,
  assigneeIds,
  available,
}: Props) {
  const [count, setCount] = useState<number | "">("");
  const [auto, setAuto] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [refresh, setRefresh] = useState(false);

  const options = useMemo(
    () => buildQuickSelectOptions(available),
    [available]
  );
  const N =
    typeof count === "number" && count > 0
      ? Math.min(count, available)
      : available;
  const M = assigneeIds.length || 1;
  const distribution = auto
    ? distributeEvenly(N, M)
    : [N, ...new Array(Math.max(0, M - 1)).fill(0)];

  const confirm = async () => {
    const { ok, warning } = await apiAssign({
      assignerId,
      assigneeIds,
      count: typeof count === "number" ? count : undefined,
      autoDistribute: auto,
      scope,
    });

    setStatusMsg(
      warning ? warning : ok ? "Assignment completed" : "Assignment failed"
    );
    if (ok) {
      setTimeout(() => {
        onClose();
        setRefresh(!refresh);
      }, 1000);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign Leads</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Input
              type="number"
              placeholder="Count"
              className="w-28"
              value={count as number | ""}
              onChange={(e) =>
                setCount(e.target.value ? Number(e.target.value) : "")
              }
            />
            <Select onValueChange={(v) => setCount(Number(v))}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Quick select…" />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o} value={String(o)}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="ml-auto flex items-center gap-2">
              <Checkbox
                checked={auto}
                onCheckedChange={(v) => setAuto(Boolean(v))}
              />
              <span className="text-sm text-muted-foreground">
                Auto Distribute Evenly
              </span>
            </div>
          </div>
          <Card>
            <CardContent className="pt-4">
              <div className="text-sm font-medium mb-2">Preview</div>
              <ul className="text-sm">
                {assigneeIds.map((id, i) => (
                  <li key={id}>
                    Assignee {i + 1}: {distribution[i] ?? 0}
                  </li>
                ))}
              </ul>
              <div className="text-xs text-muted-foreground mt-2">
                Total to assign: {N} (available {available})
              </div>
            </CardContent>
          </Card>
          {statusMsg && <div className="text-sm">{statusMsg}</div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={confirm}>Confirm</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
