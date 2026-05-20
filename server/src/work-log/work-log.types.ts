export interface WorkLogResponse {
  date: string;
  status: string;
  startTime?: string;
  endTime?: string;
}

export interface PatchWorkLogBody {
  status?: string;
  startTime?: string;
  endTime?: string;
}

export interface PatchWorkLogsBulkBody extends PatchWorkLogBody {
  dates: string[];
}
