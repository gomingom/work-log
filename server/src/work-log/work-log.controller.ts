import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { WorkLogService } from './work-log.service';
import type {
  PatchWorkLogBody,
  PatchWorkLogsBulkBody,
  WorkLogResponse,
} from './work-log.types';

@Controller('work-logs')
export class WorkLogController {
  constructor(private readonly workLogService: WorkLogService) {}

  @Get('year/:year')
  getByYear(@Param('year') year: string): Promise<WorkLogResponse[]> {
    return this.workLogService.findByYear(year);
  }

  /** 다중 일자 일괄 수정 — `:date` 라우트보다 먼저 등록 */
  @Patch('bulk')
  patchBulk(@Body() body: PatchWorkLogsBulkBody): Promise<WorkLogResponse[]> {
    const { dates, ...patch } = body;
    return this.workLogService.patchBulk(dates, patch);
  }

  /** 개별 일자 수정 (시간·근무 형태) */
  @Patch(':date')
  patchOne(
    @Param('date') date: string,
    @Body() body: PatchWorkLogBody,
  ): Promise<WorkLogResponse> {
    return this.workLogService.patchOne(date, body);
  }
}
