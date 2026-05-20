import { Card } from "~/components/ui/card";
import { AnnualPieChart } from "~/components/ui/annual-pie-chart";
import { LeaveInfo } from "~/components/ui/leave-info";
import { MonthlyStatus } from "~/components/ui/monthly-status";
import {
  differenceInCalendarDays,
  format,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  subMonths,
  addMonths,
  addDays,
  isBefore,
  isSameMonth,
  isAfter,
  startOfDay,
  isWeekend,
  isSunday,
  isSaturday,
} from "date-fns";
import { Button } from "~/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useEffect, useMemo, useCallback } from "react";
import { cn } from "~/lib/utils";
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenu,
  ContextMenuTrigger,
} from "~/components/ui/context-menu";
import type { DateStatus } from "./dateType";
import {
  IosWheelTimePickerDialog,
  coerceToHHmm,
  type TimePickerAnchorRect,
} from "./IosWheelTimePickerDialog";
import { SelectionToolsPanel } from "./SelectionToolsPanel";
import {
  coalesceWorkLogPayloadRows,
  mergeWorkLogRowsIntoMap,
  normalizeWorkLogRow,
  patchWorkLog,
  patchWorkLogsBulk,
  WORKLOG_API_BASE_URL,
  type WorkLogRow,
} from "./worklogApi";
import {
  fetchDefaultUserSettings,
  updateDefaultUserSettings,
} from "./userApi";

export interface WorkLogApiItem {
  date: string;
  status: "workday" | "holiday";
  startTime?: string;
  endTime?: string;
}

export interface CalendarDayItem {
  date: Date;
  formatted: string;
  isCurrentMonth: boolean;
  isPrevMonth: boolean;
  isNextMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  isSunday: boolean;
  isSaturday: boolean;
  status: DateStatus;
  startTime?: string;
  endTime?: string;
}

interface StatusAction {
  key: DateStatus;
  label: string;
  showIf: (day: CalendarDayItem) => boolean;
}
function DayCell({ day }: { day: CalendarDayItem }) {
  return <div>{day.formatted}</div>;
}

const DAILY_TARGET_MINUTES = 8 * 60;
/** 반차일 당일 목표 근무(분) */
const HALF_LEAVE_TARGET_MINUTES = 4 * 60;

const isHalfLeaveStatus = (status: DateStatus): boolean =>
  status === "half_leave_am" || status === "half_leave_pm";

const DEFAULT_WORK_START = "07:20";
const DEFAULT_WORK_END = "17:50";
/** 오전 반차: 오후 근무만 인정, 출근 13:00 고정 */
const HALF_LEAVE_AM_START = "13:00";
/** 오후 반차: 오전 근무만 인정, 퇴근 12:00 고정 */
const HALF_LEAVE_PM_END = "12:00";
/** 점심시간(근무시간 제외) */
const LUNCH_BREAK_START_MINUTES = 12 * 60;
const LUNCH_BREAK_END_MINUTES = 13 * 60;

const getLunchBreakOverlapMinutes = (startM: number, endM: number): number => {
  const overlapStart = Math.max(startM, LUNCH_BREAK_START_MINUTES);
  const overlapEnd = Math.min(endM, LUNCH_BREAK_END_MINUTES);
  return Math.max(0, overlapEnd - overlapStart);
};

const getEffectiveWorkTimes = (
  status: DateStatus,
  startTime?: string,
  endTime?: string,
): { start: string; end: string } => ({
  start:
    status === "half_leave_am"
      ? HALF_LEAVE_AM_START
      : coerceToHHmm(startTime, DEFAULT_WORK_START),
  end:
    status === "half_leave_pm"
      ? HALF_LEAVE_PM_END
      : coerceToHHmm(endTime, DEFAULT_WORK_END),
});

const getDayWorkMinutesFromTimes = (
  status: DateStatus,
  startTime?: string,
  endTime?: string,
): number | null => {
  const { start, end } = getEffectiveWorkTimes(status, startTime, endTime);
  const startM = toMinutes(start);
  const endM = toMinutes(end);
  if (startM === null || endM === null || endM <= startM) return null;
  const grossMinutes = endM - startM;
  return grossMinutes - getLunchBreakOverlapMinutes(startM, endM);
};

/** API 로드 전·실패 시 사용하는 기본 연간 목표 근무시간(시간) — 파이 차트·중앙 진행률 기준 */
const DEFAULT_TARGET_WORK_HOURS = 2000;

/** API 로드 전·실패 시 사용하는 기본 연차 일수 */
const DEFAULT_TOTAL_LEAVE_DAYS = 18;

const LEAVE_DAY_WEIGHT: Partial<Record<DateStatus, number>> = {
  annual_leave: 1,
  core_leave: 0.5,
  half_leave_am: 0.5,
  half_leave_pm: 0.5,
};

const computeUsedLeaveDays = (
  workLogsMap: Record<string, Omit<WorkLogRow, "date">>,
  year: number,
): number => {
  const prefix = `${year}-`;
  let used = 0;
  for (const [dateKey, log] of Object.entries(workLogsMap)) {
    if (!dateKey.startsWith(prefix)) continue;
    const weight = LEAVE_DAY_WEIGHT[log.status];
    if (weight) used += weight;
  }
  return used;
};

/** 미래 달 예상 누적 구간(계획 근무) */
const YEAR_PROJECTED_PIE_FILL = "#a3a3a3";

const MONTHLY_YEAR_PIE_COLORS = [
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#059669",
  "#0d9488",
  "#0891b2",
  "#0284c7",
  "#4f46e5",
  "#9333ea",
] as const;

const toMinutes = (hhmm?: string): number | null => {
  if (!hhmm) return null;
  const normalized = coerceToHHmm(hhmm, "");
  if (!normalized) return null;
  const [hourText, minuteText] = normalized.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return null;
  return hour * 60 + minute;
};

/** 통계·차트용: 분 단위 값을 시간 단위로 내림(분은 0) */
const floorMinutesToWholeHours = (minutes: number): number =>
  Math.floor(Math.max(0, minutes) / 60) * 60;

const formatDecimalHoursFromMinutes = (minutes: number): string =>
  `${(minutes / 60).toFixed(2)}H`;

/** 셀에 표시되는 출·퇴(기본값·반차 고정 포함) 기준 당일 근무 분 */
const getDisplayedDayWorkMinutes = (day: CalendarDayItem): number | null =>
  getDayWorkMinutesFromTimes(day.status, day.startTime, day.endTime);

/** 당일 8시간 대비 초과(분). 연차·근조휴가 −8h, 코어타임 −4h, 근무일은 실제 근무 −8h */
const getDayOvertimeMinutes = (day: CalendarDayItem): number | null => {
  if (day.status === "annual_leave" || day.status === "bereavement_leave")
    return -DAILY_TARGET_MINUTES;
  if (day.status === "core_leave") return -HALF_LEAVE_TARGET_MINUTES;
  const wm = getDisplayedDayWorkMinutes(day);
  if (wm === null) return null;
  return wm - DAILY_TARGET_MINUTES;
};

interface PlannedMonthRange {
  fromInclusive?: Date;
  toInclusive?: Date;
}

/** 해당 월 캘린더·기본 출퇴 기준 계획 근무 분(시간 단위 내림) */
const computePlannedMonthMinutes = (
  year: number,
  monthIndex: number,
  workLogsMap: Record<string, Omit<WorkLogRow, "date">>,
  range?: PlannedMonthRange,
): number => {
  const monthStart = startOfMonth(new Date(year, monthIndex, 1));
  const monthEnd = endOfMonth(monthStart);
  let intervalStart = monthStart;
  let intervalEnd = monthEnd;

  if (range?.fromInclusive) {
    const from = startOfDay(range.fromInclusive);
    if (isAfter(from, intervalEnd)) return 0;
    if (isAfter(from, intervalStart)) intervalStart = from;
  }
  if (range?.toInclusive) {
    const to = startOfDay(range.toInclusive);
    if (isBefore(to, intervalStart)) return 0;
    if (isBefore(to, intervalEnd)) intervalEnd = to;
  }

  const days = eachDayOfInterval({ start: intervalStart, end: intervalEnd });
  let minutes = 0;
  for (const date of days) {
    if (isWeekend(date)) continue;
    const dateKey = format(date, "yyyy-MM-dd");
    const apiLog = workLogsMap[dateKey];
    const status: DateStatus = apiLog?.status ?? "workday";
    if (MONTH_STAT_OFF_STATUSES.includes(status)) continue;
    const wm = getDisplayedDayWorkMinutes({
      date,
      formatted: dateKey,
      isCurrentMonth: true,
      isPrevMonth: false,
      isNextMonth: false,
      isToday: false,
      isWeekend: false,
      isSunday: isSunday(date),
      isSaturday: isSaturday(date),
      status,
      startTime: apiLog?.startTime,
      endTime: apiLog?.endTime,
    });
    if (wm !== null) minutes += wm;
  }
  return floorMinutesToWholeHours(minutes);
};

const MONTH_STAT_OFF_STATUSES: DateStatus[] = [
  "annual_leave",
  "core_leave",
  "holiday",
  "bereavement_leave",
];

/**
 * 월간 기준근무일에서 제외할 상태:
 * 공휴일과 근조휴가는 회사가 보장하는 비근무일이므로 기준일에서 제외.
 * 연차·코어타임 연차는 개인 휴가 사용이므로 기준일에 포함.
 */
const MONTH_TARGET_OFF_STATUSES: DateStatus[] = ["holiday", "bereavement_leave"];

const WEEKDAY_OFF_DAY_LABELS: Partial<Record<DateStatus, string>> = {
  annual_leave: "연차",
  core_leave: "코어타임연차",
  holiday: "공휴일",
  bereavement_leave: "근조휴가",
};

const HALF_LEAVE_DATE_LABELS: Partial<Record<DateStatus, string>> = {
  half_leave_am: "오전반차",
  half_leave_pm: "오후반차",
};

export function Worklog() {
  const STATUS_CONFIG: Record<
    DateStatus,
    { label: string; color: string; bgColor: string }
  > = {
    workday: {
      label: "평일",
      color: "text-blue-600",
      bgColor: "",
    },
    annual_leave: {
      label: "연차",
      color: "text-red-600",
      bgColor: "bg-red-50",
    },
    core_leave: {
      label: "코어연차",
      color: "text-red-600",
      bgColor: "bg-red-50",
    },
    half_leave_am: {
      label: "오전반차",
      color: "text-slate-600",
      bgColor: "bg-slate-50",
    },
    half_leave_pm: {
      label: "오후반차",
      color: "text-slate-600",
      bgColor: "bg-slate-50",
    },
    holiday: {
      label: "휴일",
      color: "text-amber-600",
      bgColor: "bg-amber-50",
    },
    holiday_work: {
      label: "휴일근무",
      color: "",
      bgColor: "",
    },
    bereavement_leave: {
      label: "근조휴가",
      color: "text-slate-700",
      bgColor: "bg-slate-100",
    },
  };
  const [selectedDay, setSelectedDay] = useState<Record<string, Date>>({});
  const [workLogsMap, setWorkLogsMap] = useState<
    Record<string, Omit<WorkLogRow, "date">>
  >({});
  const [totalLeaveDays, setTotalLeaveDays] = useState(
    DEFAULT_TOTAL_LEAVE_DAYS,
  );
  const [targetWorkHours, setTargetWorkHours] = useState(
    DEFAULT_TARGET_WORK_HOURS,
  );
  const [timePicker, setTimePicker] = useState<{
    title: string;
    initialHHmm: string;
    dateKey: string;
    /** 설정 시 확인 후 해당 날짜들 모두에 시간 적용 */
    bulkDateKeys?: string[];
    which: "start" | "end";
    anchorRect: TimePickerAnchorRect | null;
  } | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectionPanelTab, setSelectionPanelTab] = useState<"time" | "status">(
    "time",
  );
  const [selectionPanelAnchorRect, setSelectionPanelAnchorRect] =
    useState<TimePickerAnchorRect | null>(null);
  const [lastSelectedDateKey, setLastSelectedDateKey] = useState<string | null>(
    null,
  );

  const calendarYear = currentMonth.getFullYear();

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const settings = await fetchDefaultUserSettings();
        if (ac.signal.aborted) return;
        setTotalLeaveDays(settings.leaveDays);
        setTargetWorkHours(settings.targetWorkHours);
      } catch {
        if (ac.signal.aborted) return;
        setTotalLeaveDays(DEFAULT_TOTAL_LEAVE_DAYS);
        setTargetWorkHours(DEFAULT_TARGET_WORK_HOURS);
      }
    })();
    return () => ac.abort();
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const res = await fetch(
          `${WORKLOG_API_BASE_URL}/work-logs/year/${calendarYear}`,
          { signal: ac.signal },
        );
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          setWorkLogsMap({});
          return;
        }
        const map: Record<string, Omit<WorkLogRow, "date">> = {};
        for (const raw of coalesceWorkLogPayloadRows(payload)) {
          const row = normalizeWorkLogRow(raw);
          if (!row) continue;
          map[row.date] = {
            status: row.status,
            startTime: row.startTime,
            endTime: row.endTime,
          };
        }
        setWorkLogsMap(map);
      } catch (err: unknown) {
        const aborted =
          err instanceof DOMException
            ? err.name === "AbortError"
            : err &&
              typeof err === "object" &&
              "name" in err &&
              (err as { name: string }).name === "AbortError";
        if (aborted) return;
        setWorkLogsMap({});
      }
    })();
    return () => ac.abort();
  }, [calendarYear]);

  useEffect(() => {
    if (Object.keys(selectedDay).length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (timePicker !== null) return;
      e.preventDefault();
      setSelectedDay({});
      setSelectionPanelAnchorRect(null);
      setLastSelectedDateKey(null);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedDay, timePicker]);

  const calendarStart = startOfWeek(startOfMonth(currentMonth), {
    weekStartsOn: 0,
  });
  const calendarEnd = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 0 });
  const allDays = eachDayOfInterval({
    start: calendarStart,
    end: calendarEnd,
  });
  const calendarData: CalendarDayItem[] = allDays.map((day) => {
    const dateKey = format(day, "yyyy-MM-dd");
    const isSun = isSunday(day);
    const isSat = isSaturday(day);
    const apiLog = workLogsMap[dateKey];
    const status: DateStatus = apiLog?.status ?? "workday";

    return {
      date: day,
      formatted: dateKey,
      isCurrentMonth: isSameMonth(day, startOfMonth(currentMonth)),
      isPrevMonth: isBefore(day, startOfMonth(currentMonth)),
      isNextMonth: isAfter(day, endOfMonth(currentMonth)),
      isToday: format(day, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd"),
      isWeekend: isSun || isSat,
      isSunday: isSun,
      isSaturday: isSat,
      status,
      startTime: apiLog?.startTime,
      endTime: apiLog?.endTime,
    };
  });

  const persistWorkLogRows = (
    rows: Awaited<ReturnType<typeof patchWorkLog>>[],
  ) => {
    setWorkLogsMap((prev) => mergeWorkLogRowsIntoMap(prev, rows));
  };

  const updateStatus = (dateKey: string, status: DateStatus) => {
    void (async () => {
      try {
        const row = await patchWorkLog(dateKey, { status });
        persistWorkLogRows([row]);
      } catch (err) {
        console.error(err);
      }
    })();
  };

  const previousMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const totalDaysInMonth = differenceInCalendarDays(monthEnd, monthStart) + 1;
  const clampedToday = new Date();
  const elapsedDaysInMonth = isBefore(clampedToday, monthStart)
    ? 0
    : isAfter(clampedToday, monthEnd)
      ? totalDaysInMonth
      : differenceInCalendarDays(clampedToday, monthStart) + 1;
  const monthProgress = Math.min(
    100,
    Math.max(0, (elapsedDaysInMonth / totalDaysInMonth) * 100),
  );
  const climberLeft = monthProgress;
  const climberBottom = 6 + monthProgress * 0.5;
  const currentYear = new Date();
  const monthlyStats = useMemo(() => {
    const monthDays = calendarData.filter((day) => day.isCurrentMonth);

    const targetWorkDays = monthDays.filter(
      (day) =>
        !day.isWeekend && !MONTH_TARGET_OFF_STATUSES.includes(day.status),
    ).length;
    const targetWorkMinutes = targetWorkDays * DAILY_TARGET_MINUTES;

    const workedMinutes = monthDays.reduce((sum, day) => {
      if (MONTH_STAT_OFF_STATUSES.includes(day.status)) return sum;
      const wm = getDayWorkMinutesFromTimes(
        day.status,
        day.startTime,
        day.endTime,
      );
      return wm === null ? sum : sum + wm;
    }, 0);

    const goalWorkMinutes = floorMinutesToWholeHours(targetWorkMinutes * 1.05);
    const workedMinutesFloored = floorMinutesToWholeHours(workedMinutes);
    const ratio =
      targetWorkMinutes > 0
        ? (workedMinutesFloored / targetWorkMinutes) * 100
        : 0;
    const overtimeMinutes = workedMinutes - goalWorkMinutes;
    const annualLeaveDays = monthDays.filter(
      (day) => day.status === "annual_leave",
    ).length;
    const coreLeaveDays = monthDays.filter(
      (day) => day.status === "core_leave",
    ).length;
    const extendedOvertimeMinutes =
      workedMinutes -
      targetWorkMinutes +
      annualLeaveDays * DAILY_TARGET_MINUTES +
      coreLeaveDays * HALF_LEAVE_TARGET_MINUTES;
    return {
      targetWorkDays,
      targetWorkMinutes,
      goalWorkMinutes,
      workedMinutes,
      ratio,
      overtimeMinutes,
      extendedOvertimeMinutes,
    };
  }, [calendarData]);

  const leaveStats = useMemo(() => {
    const usedDays = computeUsedLeaveDays(workLogsMap, calendarYear);
    return {
      totalDays: totalLeaveDays,
      usedDays,
      remainingDays: Math.max(0, totalLeaveDays - usedDays),
    };
  }, [workLogsMap, calendarYear, totalLeaveDays]);

  const handleSaveUserSettings = useCallback(
    async (input: { leaveDays: number; targetWorkHours: number }) => {
      const saved = await updateDefaultUserSettings(input);
      setTotalLeaveDays(saved.leaveDays);
      setTargetWorkHours(saved.targetWorkHours);
    },
    [],
  );

  const yearAnnualPie = useMemo(() => {
    const yearTargetWorkMinutes = targetWorkHours * 60;
    const today = startOfDay(new Date());
    const todayYear = today.getFullYear();
    const yStart = startOfYear(today);
    const yEnd = startOfDay(endOfYear(today));

    const days = eachDayOfInterval({
      start: yStart,
      end: isAfter(today, yEnd) ? yEnd : today,
    });
    const monthlyMinutes = Array.from({ length: 12 }, () => 0);

    for (const day of days) {
      const dateKey = format(day, "yyyy-MM-dd");
      const apiLog = workLogsMap[dateKey];
      const status: DateStatus = apiLog?.status ?? "workday";
      if (MONTH_STAT_OFF_STATUSES.includes(status)) continue;
      const wm = getDayWorkMinutesFromTimes(
        status,
        apiLog?.startTime,
        apiLog?.endTime,
      );
      if (wm === null) continue;
      monthlyMinutes[day.getMonth()] += wm;
    }

    const monthlyMinutesFloored = monthlyMinutes.map((m) =>
      floorMinutesToWholeHours(m),
    );
    const actualTotalMinutes = monthlyMinutesFloored.reduce((s, m) => s + m, 0);

    const projectedMonthlyMinutes = Array.from({ length: 12 }, () => 0);
    if (calendarYear === todayYear) {
      const currentMonthIndex = today.getMonth();
      for (let i = currentMonthIndex; i <= 11; i++) {
        projectedMonthlyMinutes[i] =
          i === currentMonthIndex
            ? computePlannedMonthMinutes(calendarYear, i, workLogsMap, {
                fromInclusive: addDays(today, 1),
              })
            : computePlannedMonthMinutes(calendarYear, i, workLogsMap);
      }
    }

    const projectedTotalMinutes = projectedMonthlyMinutes.reduce(
      (s, m) => s + m,
      0,
    );
    const chartTotalMinutes = actualTotalMinutes + projectedTotalMinutes;
    const exceedsTarget = chartTotalMinutes > yearTargetWorkMinutes;

    type Segment = {
      name: string;
      value: number;
      minutes?: number;
      fill: string;
      segmentKind: "month" | "projected" | "filler";
    };
    const segments: Segment[] = [];
    for (let i = 0; i < 12; i++) {
      const m = monthlyMinutesFloored[i];
      if (m <= 0) continue;
      segments.push({
        name: `${i + 1}월`,
        value: exceedsTarget ? (m / chartTotalMinutes) * 100 : m,
        minutes: m,
        fill: MONTHLY_YEAR_PIE_COLORS[i],
        segmentKind: "month",
      });
    }

    for (let i = 0; i < 12; i++) {
      const m = projectedMonthlyMinutes[i];
      if (m <= 0) continue;
      segments.push({
        name: `${i + 1}월`,
        value: exceedsTarget ? (m / chartTotalMinutes) * 100 : m,
        minutes: m,
        fill: YEAR_PROJECTED_PIE_FILL,
        segmentKind: "projected",
      });
    }

    if (!exceedsTarget) {
      const remainder = yearTargetWorkMinutes - chartTotalMinutes;
      if (remainder > 0) {
        segments.push({
          name: "잔여 시간",
          value: remainder,
          fill: "hsl(var(--muted))",
          segmentKind: "filler",
        });
      }
      if (segments.length === 0) {
        segments.push({
          name: "목표 대비 미기록",
          value: yearTargetWorkMinutes,
          fill: "hsl(var(--muted))",
          segmentKind: "filler",
        });
      }
    }

    const progressPercent = Math.floor(
      (actualTotalMinutes / yearTargetWorkMinutes) * 100,
    );
    const projectedProgressPercent =
      projectedTotalMinutes > 0
        ? Math.floor((chartTotalMinutes / yearTargetWorkMinutes) * 100)
        : undefined;

    return {
      segments,
      targetWorkHours,
      progressPercent,
      projectedProgressPercent,
      exceedsTarget,
    };
  }, [workLogsMap, currentMonth, calendarYear, targetWorkHours]);

  const monthDayCumulativeMinutes = useMemo(() => {
    const monthDays = calendarData
      .filter((d) => d.isCurrentMonth)
      .slice()
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    const byKey: Record<string, number> = {};
    let running = 0;
    for (const d of monthDays) {
      if (MONTH_STAT_OFF_STATUSES.includes(d.status) || d.isWeekend) {
        byKey[d.formatted] = running;
        continue;
      }
      const wm = getDayWorkMinutesFromTimes(d.status, d.startTime, d.endTime);
      if (wm !== null) running += wm;
      byKey[d.formatted] = running;
    }
    return byKey;
  }, [calendarData]);

  const toggleDaySelection = (
    day: CalendarDayItem,
    anchorEl?: HTMLElement | null,
    shiftKey = false,
  ) => {
    const key = day.formatted;

    if (shiftKey && lastSelectedDateKey && lastSelectedDateKey !== key) {
      const lastDate = new Date(`${lastSelectedDateKey}T12:00:00`);
      const rangeStart = isBefore(lastDate, day.date) ? lastDate : day.date;
      const rangeEnd = isBefore(lastDate, day.date) ? day.date : lastDate;
      const rangeDays = eachDayOfInterval({ start: rangeStart, end: rangeEnd });
      setSelectedDay((prev) => {
        const next = { ...prev };
        for (const date of rangeDays) {
          next[format(date, "yyyy-MM-dd")] = date;
        }
        return next;
      });
      if (anchorEl) {
        setSelectionPanelAnchorRect(anchorRectFromEl(anchorEl));
      }
      setLastSelectedDateKey(key);
      return;
    }

    const wasSelected = Boolean(selectedDay[key]);
    setSelectedDay((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = day.date;
      return next;
    });
    if (!wasSelected && anchorEl) {
      setSelectionPanelAnchorRect(anchorRectFromEl(anchorEl));
    }
    if (wasSelected && Object.keys(selectedDay).length === 1) {
      setSelectionPanelAnchorRect(null);
    }
    setLastSelectedDateKey(key);
  };

  const clearSelection = () => {
    setSelectedDay({});
    setSelectionPanelAnchorRect(null);
    setLastSelectedDateKey(null);
  };

  const resolveCalendarDayItem = (dateKey: string): CalendarDayItem => {
    const fromGrid = calendarData.find((d) => d.formatted === dateKey);
    if (fromGrid) return fromGrid;
    const dayDate = selectedDay[dateKey];
    const d = dayDate ?? new Date(dateKey + "T12:00:00");
    const isSun = isSunday(d);
    const isSat = isSaturday(d);
    const apiLog = workLogsMap[dateKey];
    const status: DateStatus = apiLog?.status ?? "workday";
    return {
      date: d,
      formatted: dateKey,
      isCurrentMonth: isSameMonth(d, startOfMonth(currentMonth)),
      isPrevMonth: isBefore(d, startOfMonth(currentMonth)),
      isNextMonth: isAfter(d, endOfMonth(currentMonth)),
      isToday: dateKey === format(new Date(), "yyyy-MM-dd"),
      isWeekend: isSun || isSat,
      isSunday: isSun,
      isSaturday: isSat,
      status,
      startTime: apiLog?.startTime,
      endTime: apiLog?.endTime,
    };
  };

  const selectedDateKeys = Object.keys(selectedDay).sort();

  const statusActionAllowed = (day: CalendarDayItem, status: DateStatus) => {
    switch (status) {
      case "workday":
        return day.status !== "workday" && day.status !== "holiday";
      case "holiday_work":
        return day.status === "holiday";
      case "annual_leave":
      case "half_leave_am":
      case "half_leave_pm":
      case "core_leave":
      case "bereavement_leave":
        return !day.isWeekend && day.status === "workday";
      default:
        return false;
    }
  };

  const applyStatusBulk = (status: DateStatus) => {
    const eligibleDates = selectedDateKeys.filter((key) =>
      statusActionAllowed(resolveCalendarDayItem(key), status),
    );
    if (eligibleDates.length === 0) return;
    void (async () => {
      try {
        const rows = await patchWorkLogsBulk(eligibleDates, { status });
        persistWorkLogRows(rows);
      } catch (err) {
        console.error(err);
      }
    })();
  };

  const anchorRectFromEl = (
    anchorEl: HTMLElement | null | undefined,
  ): TimePickerAnchorRect | null =>
    anchorEl
      ? (() => {
          const r = anchorEl.getBoundingClientRect();
          return {
            top: r.top,
            left: r.left,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        })()
      : null;

  const handleChangeTime = (
    day: CalendarDayItem,
    which: "start" | "end",
    anchorEl?: HTMLElement | null,
  ) => {
    if (which === "start" && day.status === "half_leave_am") return;
    if (which === "end" && day.status === "half_leave_pm") return;
    const { start, end } = getEffectiveWorkTimes(
      day.status,
      day.startTime,
      day.endTime,
    );
    const initialHHmm = which === "start" ? start : end;
    const title = which === "start" ? "출근 시간" : "퇴근 시간";
    setTimePicker({
      dateKey: day.formatted,
      which,
      title,
      initialHHmm,
      anchorRect: anchorRectFromEl(anchorEl),
    });
  };

  /** 선택된 날짜 중 출·퇴 시간 수정 가능한 날짜만 */
  const bulkTimeEligibleKeys = selectedDateKeys.filter((key) => {
    const d = resolveCalendarDayItem(key);
    const isOffDay = [
      "annual_leave",
      "holiday",
      "core_leave",
      "bereavement_leave",
    ].includes(d.status);
    return !isOffDay && !d.isWeekend;
  });

  const openBulkTimePicker = (
    which: "start" | "end",
    anchorEl?: HTMLElement | null,
  ) => {
    if (bulkTimeEligibleKeys.length === 0) return;
    const fallback = which === "start" ? "07:20" : "17:50";
    const first = resolveCalendarDayItem(bulkTimeEligibleKeys[0]);
    const initialHHmm = coerceToHHmm(
      which === "start" ? first.startTime : first.endTime,
      fallback,
    );
    const n = bulkTimeEligibleKeys.length;
    const title =
      which === "start" ? `출근 시간 일괄 (${n}일)` : `퇴근 시간 일괄 (${n}일)`;
    setTimePicker({
      dateKey: first.formatted,
      bulkDateKeys: bulkTimeEligibleKeys,
      which,
      title,
      initialHHmm,
      anchorRect: anchorRectFromEl(anchorEl ?? null),
    });
  };

  const applyPickedTime = (hhmm: string) => {
    if (!timePicker) return;
    const { bulkDateKeys, dateKey, which } = timePicker;
    const keys =
      bulkDateKeys && bulkDateKeys.length > 0 ? bulkDateKeys : [dateKey];
    const field = which === "start" ? "startTime" : "endTime";
    const body = { [field]: hhmm } as { startTime?: string; endTime?: string };
    void (async () => {
      try {
        if (keys.length === 1) {
          const row = await patchWorkLog(keys[0], body);
          persistWorkLogRows([row]);
        } else {
          const rows = await patchWorkLogsBulk(keys, body);
          persistWorkLogRows(rows);
        }
      } catch (err) {
        console.error(err);
      }
    })();
  };

  const BULK_STATUS_ACTIONS: {
    key: DateStatus;
    label: string;
  }[] = [
    { key: "workday", label: "🔄 근무" },
    { key: "holiday_work", label: "🪦 휴일 근무" },
    { key: "annual_leave", label: "🏝️ 연차" },
    { key: "core_leave", label: "🏖️코어타임" },
    { key: "half_leave_am", label: "🌇 오전반차" },
    { key: "half_leave_pm", label: "🌆 오후반차" },
    { key: "bereavement_leave", label: "🕯️ 근조휴가" },
  ];

  const LEAVE_STATUSES: DateStatus[] = [
    "annual_leave",
    "core_leave",
    "half_leave_am",
    "half_leave_pm",
    "bereavement_leave",
  ];
  const isLeaveLikeStatus = (status: DateStatus) =>
    LEAVE_STATUSES.includes(status);
  const showIfLeaveAction =
    (key: DateStatus) =>
    (day: CalendarDayItem): boolean =>
      !day.isWeekend &&
      day.status !== key &&
      (day.status === "workday" || isLeaveLikeStatus(day.status));

  const CONTEXT_MENU_ACTIONS: StatusAction[] = [
    {
      key: "workday",
      label: "🔄 근무",
      showIf: (day) => day.status !== "workday" && day.status !== "holiday",
    },
    {
      key: "holiday_work",
      label: "🪦휴일 근무",
      showIf: (day) => day.status === "holiday",
    },
    {
      key: "annual_leave",
      label: "🏝️ 연차",
      showIf: showIfLeaveAction("annual_leave"),
    },
    {
      key: "core_leave",
      label: "🏖️코어타임",
      showIf: showIfLeaveAction("core_leave"),
    },
    {
      key: "half_leave_am",
      label: "🌇 오전반차",
      showIf: showIfLeaveAction("half_leave_am"),
    },
    {
      key: "half_leave_pm",
      label: "🌆 오후반차",
      showIf: showIfLeaveAction("half_leave_pm"),
    },
    {
      key: "bereavement_leave",
      label: "🕯️ 근조휴가",
      showIf: showIfLeaveAction("bereavement_leave"),
    },
  ];
  return (
    <div className="p-4">
      <div className="mx-auto max-w-5xl lg:relative">
        <aside className="mb-6 lg:absolute lg:right-full lg:mr-6 lg:top-0 lg:mb-0 lg:w-72 pt-25">
          <LeaveInfo
            year={calendarYear}
            stats={leaveStats}
            targetWorkHours={targetWorkHours}
            onSaveSettings={handleSaveUserSettings}
          />
        </aside>
        <aside className="mb-6 space-y-4 lg:absolute lg:left-full lg:ml-6 lg:top-0 lg:mb-0 lg:w-72 pt-25">
          <MonthlyStatus currentMonth={currentMonth} stats={monthlyStats} />
          <AnnualPieChart currentYear={currentYear} data={yearAnnualPie} />
        </aside>

        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold tracking-tight">
            {format(currentMonth, "yyyy년 MM월")}
          </h2>
          <div className="flex gap-1">
            <Button variant="outline" onClick={previousMonth}>
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              className="sm"
              onClick={() => setCurrentMonth(new Date())}
            >
              오늘
            </Button>
            <Button variant="outline" onClick={nextMonth}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 mb-2 border-b pb-2 text-center font-semibold text-sm text-gray-500">
          {["일", "월", "화", "수", "목", "금", "토"].map((day, i) => (
            <div
              key={day}
              className={
                i === 0 ? "text-red-500" : i === 6 ? "text-blue-500" : ""
              }
            >
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {calendarData.map((day, i) => {
            const key = format(day.date, "dd");
            const ui =
              STATUS_CONFIG[day.status !== undefined ? day.status : "workday"];
            const isOffDay = [
              "annual_leave",
              "holiday",
              "core_leave",
              "bereavement_leave",
            ].includes(day.status);
            const isWorkdayVisible = !isOffDay && !day.isWeekend;
            const isHalfLeave = isHalfLeaveStatus(day.status);
            const halfLeaveDateLabel = HALF_LEAVE_DATE_LABELS[day.status];
            const showDayWorkStats =
              isWorkdayVisible ||
              isHalfLeave ||
              day.status === "annual_leave" ||
              day.status === "core_leave" ||
              day.status === "bereavement_leave";
            const dayWorkMinutes = getDisplayedDayWorkMinutes(day);
            const dayWorkLabel =
              dayWorkMinutes === null
                ? "—"
                : formatDecimalHoursFromMinutes(dayWorkMinutes);
            const dayOvertimeMinutes = getDayOvertimeMinutes(day);
            const dayOvertimeLabel =
              dayOvertimeMinutes === null
                ? "—"
                : formatDecimalHoursFromMinutes(dayOvertimeMinutes);
            const weekdayOffDayLabel =
              !day.isWeekend && isOffDay
                ? WEEKDAY_OFF_DAY_LABELS[day.status]
                : undefined;
            const isOutOfCurrentMonth = !day.isCurrentMonth;

            return (
              <ContextMenu key={i}>
                <ContextMenuTrigger asChild>
                  <Card
                    onClick={(e) =>
                      toggleDaySelection(day, e.currentTarget, e.shiftKey)
                    }
                    className={cn(
                      "relative min-h-25 cursor-pointer select-none p-2 pt-7 transition-colors",
                      ui.bgColor,
                      day.isWeekend ? " bg-gray-100" : "",
                      day.isSunday ? "text-red-600" : "",
                      day.isSaturday ? "text-blue-600" : "",
                      day.isToday ? "border-blue-600 border-2" : "",
                      day.isPrevMonth || day.isNextMonth ? "text-gray-300" : "",
                      selectedDay[day.formatted]
                        ? "ring-2 ring-blue-500 ring-offset-1 bg-blue-50/80 dark:bg-blue-950/30"
                        : "",
                    )}
                  >
                    <div
                      className="absolute left-1.5 top-1.5 z-10 flex size-5 items-center justify-center"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(selectedDay[day.formatted])}
                        onChange={(e) =>
                          toggleDaySelection(
                            day,
                            e.currentTarget,
                            (e.nativeEvent as MouseEvent).shiftKey,
                          )
                        }
                        className="size-3.5 rounded border-gray-400 accent-blue-600 cursor-pointer"
                        aria-label={`${day.formatted} 선택`}
                      />
                    </div>
                    <div
                      key={i}
                      className="flex items-center justify-between gap-1 text-sm"
                    >
                      {halfLeaveDateLabel ? (
                        <span
                          className={cn(
                            "text-[10px] font-semibold leading-none",
                            ui.color,
                          )}
                        >
                          {halfLeaveDateLabel}
                        </span>
                      ) : (
                        <span className="w-5 shrink-0" aria-hidden />
                      )}
                      <span>{key}</span>
                    </div>
                    {weekdayOffDayLabel ? (
                      <div className="w-full space-y-1">
                        <div className="flex w-full items-center justify-center py-3">
                          <span
                            className={cn("text-xs font-semibold", ui.color)}
                          >
                            {weekdayOffDayLabel}
                          </span>
                        </div>
                        {showDayWorkStats ? (
                          <div
                            className="flex w-full items-center justify-between gap-1 text-[10px] tabular-nums text-muted-foreground"
                            title="당일 8시간 대비 초과 · 이번 달 누적 근무"
                          >
                            <span className="min-w-0 truncate">—</span>
                            <span className="min-w-0 truncate">
                              {dayOvertimeLabel}
                            </span>
                            <span className="min-w-0 shrink-0 text-right">
                              {day.isCurrentMonth
                                ? formatDecimalHoursFromMinutes(
                                    monthDayCumulativeMinutes[day.formatted] ??
                                      0,
                                  )
                                : "—"}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="w-full space-y-1">
                        <div
                          className={cn(
                            "space-y-1",
                            isWorkdayVisible ? "visible" : "invisible",
                          )}
                        >
                          <div
                            role="presentation"
                            className={cn(
                              "w-full text-xs flex justify-center border rounded-md select-none",
                              day.status === "half_leave_am"
                                ? "cursor-default"
                                : "cursor-pointer",
                              isOutOfCurrentMonth
                                ? "bg-sky-50/90 text-gray-300 border-sky-100 dark:bg-sky-950/30 dark:text-sky-600 dark:border-sky-900/50"
                                : "bg-sky-100 text-sky-950 border-sky-200 dark:bg-sky-950 dark:text-sky-50 dark:border-sky-800",
                            )}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleChangeTime(day, "start", e.currentTarget);
                            }}
                          >
                            <span>
                              출{" "}
                              {
                                getEffectiveWorkTimes(
                                  day.status,
                                  day.startTime,
                                  day.endTime,
                                ).start
                              }
                            </span>
                          </div>
                          <div
                            role="presentation"
                            className={cn(
                              "w-full text-xs flex justify-center border rounded-md select-none",
                              day.status === "half_leave_pm"
                                ? "cursor-default"
                                : "cursor-pointer",
                              isOutOfCurrentMonth
                                ? "bg-emerald-50/90 text-gray-300 border-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-600 dark:border-emerald-900/50"
                                : "bg-emerald-100 text-emerald-950 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-50 dark:border-emerald-800",
                            )}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleChangeTime(day, "end", e.currentTarget);
                            }}
                          >
                            <span>
                              퇴{" "}
                              {
                                getEffectiveWorkTimes(
                                  day.status,
                                  day.startTime,
                                  day.endTime,
                                ).end
                              }
                            </span>
                          </div>
                        </div>
                        <div
                          className={cn(
                            "flex w-full items-center justify-between gap-1 text-[10px] tabular-nums text-muted-foreground",
                            showDayWorkStats ? "visible" : "invisible",
                          )}
                          title="당일 근무 · 당일 8시간 대비 초과 · 이번 달 누적 근무"
                        >
                          <span className="min-w-0 truncate">
                            {dayWorkLabel}
                          </span>
                          <span className="min-w-0 truncate">
                            {dayOvertimeLabel}
                          </span>
                          <span className="min-w-0 shrink-0 text-right">
                            {day.isCurrentMonth && showDayWorkStats
                              ? formatDecimalHoursFromMinutes(
                                  monthDayCumulativeMinutes[day.formatted] ?? 0,
                                )
                              : "—"}
                          </span>
                        </div>
                      </div>
                    )}
                  </Card>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  {CONTEXT_MENU_ACTIONS.filter((a) => a.showIf(day)).map(
                    (action) => (
                      <ContextMenuItem
                        key={action.key}
                        onClick={() => updateStatus(day.formatted, action.key)}
                      >
                        {action.label}
                      </ContextMenuItem>
                    ),
                  )}
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
        </div>

        <SelectionToolsPanel
          selectedDateKeys={selectedDateKeys}
          selectionPanelTab={selectionPanelTab}
          onChangeTab={setSelectionPanelTab}
          onClearSelection={clearSelection}
          bulkTimeEligibleCount={bulkTimeEligibleKeys.length}
          onOpenBulkTimePicker={openBulkTimePicker}
          bulkStatusActions={BULK_STATUS_ACTIONS}
          getStatusActionCount={(status) =>
            selectedDateKeys.filter((k) =>
              statusActionAllowed(resolveCalendarDayItem(k), status),
            ).length
          }
          onApplyStatusBulk={applyStatusBulk}
          anchorRect={selectionPanelAnchorRect}
        />
      </div>

      <IosWheelTimePickerDialog
        open={timePicker !== null}
        onOpenChange={(open) => {
          if (!open) setTimePicker(null);
        }}
        title={timePicker?.title ?? ""}
        initialHHmm={timePicker?.initialHHmm ?? "07:20"}
        anchorRect={timePicker?.anchorRect ?? null}
        onConfirm={(hhmm) => {
          applyPickedTime(hhmm);
        }}
      />
    </div>
  );
}
