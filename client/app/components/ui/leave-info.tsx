import { useState } from "react";
import { Settings } from "lucide-react";

import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { LeaveSettingsDialog } from "~/components/ui/leave-settings-dialog";

export interface LeaveStats {
  totalDays: number;
  usedDays: number;
  remainingDays: number;
}

interface LeaveInfoProps {
  year: number;
  stats: LeaveStats;
  targetWorkHours: number;
  onSaveSettings: (input: {
    leaveDays: number;
    targetWorkHours: number;
  }) => Promise<void>;
}

const formatLeaveDays = (days: number): string => {
  const safe = Math.max(0, days);
  if (Number.isInteger(safe)) return `${safe}일`;
  return `${safe.toFixed(1)}일`;
};

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-md border bg-muted/20 px-3 py-2 text-muted-foreground">
      <span>{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

export function LeaveInfo({
  year,
  stats,
  targetWorkHours,
  onSaveSettings,
}: LeaveInfoProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setSettingsOpen(true)}
              aria-label="연간 설정"
            >
              <Settings className="size-3.5" />
            </Button>
            <h3 className="text-sm font-semibold text-gray-800">휴가 정보</h3>
          </div>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
            {year}년
          </span>
        </div>
        <div className="space-y-2 text-sm">
          <StatRow label="총 연차" value={formatLeaveDays(stats.totalDays)} />
          <StatRow label="사용 연차" value={formatLeaveDays(stats.usedDays)} />
          <StatRow
            label="잔여 연차"
            value={formatLeaveDays(stats.remainingDays)}
          />
        </div>
      </Card>

      <LeaveSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        year={year}
        leaveDays={stats.totalDays}
        targetWorkHours={targetWorkHours}
        onSave={onSaveSettings}
      />
    </>
  );
}
