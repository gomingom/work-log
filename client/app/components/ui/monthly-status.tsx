import { format } from "date-fns";
import { Card } from "~/components/ui/card";

export interface MonthlyStats {
  targetWorkMinutes: number;
  goalWorkMinutes: number;
  workedMinutes: number;
  ratio: number;
  /** 목표근무시간 − 누적근무시간 (음수면 목표 초과) */
  overtimeMinutes: number;
  /** 초과근무 + 연차(8h/일) + 코어타임연차(4h/일) 보정 */
  extendedOvertimeMinutes: number;
}

interface MonthlyStatusProps {
  currentMonth: Date;
  stats: MonthlyStats;
}

const formatMinutesToHourText = (
  minutes: number,
  options?: { allowNegative?: boolean },
): string => {
  const rounded = Math.round(minutes);
  const safeMinutes = options?.allowNegative ? rounded : Math.max(0, rounded);
  const isNegative = safeMinutes < 0;
  const absMinutes = Math.abs(safeMinutes);
  const hour = Math.floor(absMinutes / 60);
  const minute = absMinutes % 60;

  let text: string;
  if (hour === 0 && minute > 0) {
    text = `${minute}분`;
  } else if (minute === 0) {
    text = `${hour}시간`;
  } else {
    text = `${hour}시간 ${String(minute).padStart(2, "0")}분`;
  }
  return isNegative ? `-${text}` : text;
};

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-md border bg-muted/20 px-3 py-2 text-muted-foreground">
      <span>{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

export function MonthlyStatus({ currentMonth, stats }: MonthlyStatusProps) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between border-b pb-3">
        <h3 className="text-sm font-semibold text-gray-800">월간 통계</h3>
        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
          {format(currentMonth, "MM월")}
        </span>
      </div>
      <div className="space-y-2 text-sm">
        <StatRow
          label="기준근무시간"
          value={formatMinutesToHourText(stats.targetWorkMinutes)}
        />
        <StatRow
          label="목표근무시간"
          value={formatMinutesToHourText(stats.goalWorkMinutes)}
        />
        <StatRow
          label="근무시간"
          value={formatMinutesToHourText(stats.workedMinutes)}
        />
        <StatRow label="달성율" value={`${stats.ratio.toFixed(1)}%`} />
        <StatRow
          label="초과근무시간"
          value={formatMinutesToHourText(stats.overtimeMinutes, {
            allowNegative: true,
          })}
        />
        <StatRow
          label="연장근무시간"
          value={formatMinutesToHourText(stats.extendedOvertimeMinutes, {
            allowNegative: true,
          })}
        />
      </div>
    </Card>
  );
}
