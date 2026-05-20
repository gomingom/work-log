import { format } from "date-fns";
import { Cell, Label, Pie, PieChart, Tooltip } from "recharts";
import { Card } from "~/components/ui/card";

export interface AnnualPieSegment {
  name: string;
  value: number;
  minutes?: number;
  fill: string;
  segmentKind: "month" | "projected" | "filler";
}

export interface AnnualPieChartData {
  segments: AnnualPieSegment[];
  /** 연간 목표 근무시간(시간) — 사용자 설정값 */
  targetWorkHours: number;
  progressPercent: number;
  /** 미래 달 조회 시: 누적 실근무 + 예상(계획) 근무 기준 달성율 */
  projectedProgressPercent?: number;
  exceedsTarget: boolean;
}

interface AnnualPieChartProps {
  currentYear: Date;
  data: AnnualPieChartData;
}

/** 월별·예상 조각 사이 간격(도) */
const PIE_SEGMENT_PADDING_ANGLE = 2;
const PIE_SEGMENT_STROKE = "hsl(var(--card))";

const formatMinutesToHourText = (minutes: number): string => {
  const safeMinutes = Math.max(0, Math.round(minutes));
  const hour = Math.floor(safeMinutes / 60);
  const minute = safeMinutes % 60;
  if (minute === 0) return `${hour}시간`;
  return `${hour}시간 ${String(minute).padStart(2, "0")}분`;
};

const formatTargetHours = (hours: number): string =>
  `${Math.max(0, Math.trunc(hours)).toLocaleString("ko-KR")}h`;

export function AnnualPieChart({ currentYear, data }: AnnualPieChartProps) {
  const showProjected =
    data.projectedProgressPercent !== undefined &&
    data.projectedProgressPercent !== data.progressPercent;
  const targetHoursLabel = formatTargetHours(data.targetWorkHours);

  return (
    <Card className="h-full p-4">
      <div className="mb-4 flex items-center justify-between border-b pb-3">
        <h3 className="text-sm font-semibold text-gray-800">연간 진행도</h3>
        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
          {format(currentYear, "yyyy")}
        </span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <div className="h-52 w-full">
          <PieChart width={240} height={200}>
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload as AnnualPieSegment | undefined;
                if (!row) return null;

                const monthMinutes =
                  row.segmentKind === "month" || row.segmentKind === "projected"
                    ? (row.minutes ?? row.value)
                    : null;

                return (
                  <div className="min-w-36 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
                    <div className="font-semibold text-foreground">
                      {row.name}
                    </div>
                    {row.segmentKind === "month" ||
                    row.segmentKind === "projected" ? (
                      <div className="mt-0.5 text-muted-foreground">
                        {row.segmentKind === "projected" ? (
                          <>
                            예상 근무시간{" "}
                            {formatMinutesToHourText(monthMinutes ?? 0)}
                          </>
                        ) : data.exceedsTarget ? (
                          <>
                            비중 {Math.floor(row.value)}% · 근무시간{" "}
                            {formatMinutesToHourText(monthMinutes ?? 0)}
                          </>
                        ) : (
                          <>
                            근무시간{" "}
                            {formatMinutesToHourText(monthMinutes ?? 0)}
                          </>
                        )}
                      </div>
                    ) : row.name === "잔여 시간" ? (
                      <div className="mt-0.5 text-muted-foreground">
                        목표 {targetHoursLabel}까지{" "}
                        {formatMinutesToHourText(row.value)} 남음
                      </div>
                    ) : row.name === "목표 대비 미기록" ? (
                      <div className="mt-0.5 text-muted-foreground">
                        아직 기록된 근무가 없습니다
                      </div>
                    ) : null}
                  </div>
                );
              }}
            />
            <Pie
              data={data.segments}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={78}
              paddingAngle={PIE_SEGMENT_PADDING_ANGLE}
              stroke={PIE_SEGMENT_STROKE}
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
            >
              {data.segments.map((entry) => (
                <Cell
                  key={`${entry.segmentKind}-${entry.name}`}
                  fill={entry.fill}
                />
              ))}
              <Label
                content={({ viewBox }) => {
                  if (!viewBox || !("cx" in viewBox) || !("cy" in viewBox)) {
                    return null;
                  }

                  const cy = viewBox.cy ?? 0;
                  const labelOffset = showProjected ? -10 : 0;

                  return (
                    <text
                      x={viewBox.cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      <tspan
                        x={viewBox.cx}
                        y={cy + labelOffset}
                        className="fill-foreground text-3xl font-bold"
                      >
                        {data.progressPercent}%
                      </tspan>
                      {showProjected ? (
                        <tspan
                          x={viewBox.cx}
                          y={cy + 18}
                          className="fill-muted-foreground text-xs"
                        >
                          예상 {data.projectedProgressPercent}%
                        </tspan>
                      ) : null}
                    </text>
                  );
                }}
              />
            </Pie>
          </PieChart>
        </div>
        <div className="flex flex-col items-center gap-0.3">
          <p className="text-sm text-muted-foreground">
            목표 {data.targetWorkHours.toLocaleString("ko-KR")}시간 대비 누적
            근무율
          </p>
          <p className="text-sm text-muted-foreground">
            {showProjected
              ? "회색은 오늘 이후 예상 근무시간"
              : "월별 색으로 실근무 비중 표시"}
          </p>
        </div>
      </div>
    </Card>
  );
}
