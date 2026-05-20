import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WorkLogController } from './work-log.controller';
import { WorkLogService } from './work-log.service';

@Module({
  controllers: [WorkLogController],
  providers: [PrismaService, WorkLogService],
})
export class WorkLogModule {}
