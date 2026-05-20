import { WORKLOG_API_BASE_URL } from "./worklogApi";

export interface UserSettingsResponse {
  leaveDays: number;
  targetWorkHours: number;
}

export interface UpdateUserSettingsPayload {
  leaveDays?: number;
  targetWorkHours?: number;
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

function userApiError(res: Response, payload: unknown): Error {
  const message =
    payload &&
    typeof payload === "object" &&
    "message" in payload &&
    typeof (payload as { message: unknown }).message === "string"
      ? (payload as { message: string }).message
      : `요청 실패 (${res.status})`;
  return new Error(message);
}

function normalizeUserSettings(
  payload: unknown,
): UserSettingsResponse | null {
  if (!payload || typeof payload !== "object") return null;
  const leaveDays = (payload as { leaveDays?: unknown }).leaveDays;
  const targetWorkHours = (payload as { targetWorkHours?: unknown })
    .targetWorkHours;
  if (typeof leaveDays !== "number" || !Number.isFinite(leaveDays)) return null;
  if (
    typeof targetWorkHours !== "number" ||
    !Number.isFinite(targetWorkHours)
  ) {
    return null;
  }
  return {
    leaveDays: Math.max(0, Math.trunc(leaveDays)),
    targetWorkHours: Math.max(1, Math.trunc(targetWorkHours)),
  };
}

export async function fetchDefaultUserSettings(): Promise<UserSettingsResponse> {
  const res = await fetch(`${WORKLOG_API_BASE_URL}/users/default`);
  const payload = await parseJsonResponse(res);
  if (!res.ok) throw userApiError(res, payload);
  const data = normalizeUserSettings(payload);
  if (!data) throw new Error("서버 응답 형식이 올바르지 않습니다.");
  return data;
}

export async function updateDefaultUserSettings(
  payload: UpdateUserSettingsPayload,
): Promise<UserSettingsResponse> {
  const res = await fetch(`${WORKLOG_API_BASE_URL}/users/default`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const responsePayload = await parseJsonResponse(res);
  if (!res.ok) throw userApiError(res, responsePayload);
  const data = normalizeUserSettings(responsePayload);
  if (!data) throw new Error("서버 응답 형식이 올바르지 않습니다.");
  return data;
}
