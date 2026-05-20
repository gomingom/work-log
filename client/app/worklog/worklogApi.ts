import type { DateStatus } from "./dateType";

/** Vite 프록시(`/work-logs` → :8901) 사용 시 빈 문자열 */
export const WORKLOG_API_BASE_URL =
  (import.meta.env["VITE_WORKLOG_API_URL"] as string | undefined) ?? "";

export interface WorkLogRow {
  date: string;
  status: DateStatus;
  startTime?: string;
  endTime?: string;
}

export interface PatchWorkLogBody {
  status?: DateStatus;
  startTime?: string;
  endTime?: string;
}

const WORK_LOG_ROW_ARRAY_KEYS = [
  "data",
  "items",
  "workLogs",
  "results",
  "days",
  "records",
  "logs",
  "entries",
  "body",
  "payload",
  "rows",
] as const;

function pickStringField(
  item: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const v = item[key];
    if (typeof v === "string" && v.trim() !== "") return v;
  }
  return undefined;
}

function pickWorkLogDateKey(item: Record<string, unknown>): string | null {
  const raw =
    pickStringField(item, "date", "workDate", "day", "calendarDate") ??
    pickStringField(item, "work_date", "calendar_date");

  if (raw) {
    const ymd = raw.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
    return null;
  }

  const n = item.date;
  if (typeof n === "number" && Number.isFinite(n)) {
    const d = new Date(n);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }
  }

  return null;
}

/** API가 배열 또는 래핑 객체로 줄 때 행 배열로 통일 */
export function coalesceWorkLogPayloadRows(payload: unknown): unknown[] {
  const tryObject = (o: Record<string, unknown>): unknown[] | null => {
    for (const key of WORK_LOG_ROW_ARRAY_KEYS) {
      const v = o[key];
      if (Array.isArray(v)) return v;
    }
    return null;
  };

  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    const o = payload as Record<string, unknown>;
    const direct = tryObject(o);
    if (direct) return direct;
    const inner = o.data;
    if (inner && typeof inner === "object" && !Array.isArray(inner)) {
      const nested = tryObject(inner as Record<string, unknown>);
      if (nested) return nested;
    }
  }
  return [];
}

export function normalizeWorkLogRow(raw: unknown): WorkLogRow | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const dateKey = pickWorkLogDateKey(item);
  if (!dateKey) return null;
  const statusRaw =
    pickStringField(item, "status", "statusCode", "status_code") ?? "workday";
  return {
    date: dateKey,
    status: statusRaw as DateStatus,
    startTime: pickStringField(item, "startTime", "start_time", "start"),
    endTime: pickStringField(item, "endTime", "end_time", "end"),
  };
}

export function mergeWorkLogRowsIntoMap(
  prev: Record<string, Omit<WorkLogRow, "date">>,
  rows: WorkLogRow[],
): Record<string, Omit<WorkLogRow, "date">> {
  const next = { ...prev };
  for (const row of rows) {
    next[row.date] = {
      status: row.status,
      startTime: row.startTime,
      endTime: row.endTime,
    };
  }
  return next;
}

async function parseJsonResponse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function workLogApiError(res: Response, payload: unknown): Error {
  const message =
    payload &&
    typeof payload === "object" &&
    "message" in payload &&
    typeof (payload as { message: unknown }).message === "string"
      ? (payload as { message: string }).message
      : `요청 실패 (${res.status})`;
  return new Error(message);
}

/** 개별 일자 PATCH — 시간·근무 형태 */
export async function patchWorkLog(
  date: string,
  body: PatchWorkLogBody,
): Promise<WorkLogRow> {
  const res = await fetch(`${WORKLOG_API_BASE_URL}/work-logs/${date}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await parseJsonResponse(res);
  if (!res.ok) throw workLogApiError(res, payload);
  const row = normalizeWorkLogRow(payload);
  if (!row) throw new Error("서버 응답 형식이 올바르지 않습니다.");
  return row;
}

/** 다중 일자 PATCH — 시간·근무 형태 일괄 */
export async function patchWorkLogsBulk(
  dates: string[],
  body: PatchWorkLogBody,
): Promise<WorkLogRow[]> {
  const res = await fetch(`${WORKLOG_API_BASE_URL}/work-logs/bulk`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dates, ...body }),
  });
  const payload = await parseJsonResponse(res);
  if (!res.ok) throw workLogApiError(res, payload);
  return coalesceWorkLogPayloadRows(payload)
    .map(normalizeWorkLogRow)
    .filter((row): row is WorkLogRow => row !== null);
}
