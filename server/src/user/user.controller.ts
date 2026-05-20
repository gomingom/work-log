import { Body, Controller, Get, Patch } from '@nestjs/common';
import { UserService, type UserLeaveResponse } from './user.service';
import type { PatchUserLeaveBody } from './user.types';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('default')
  getDefault(): Promise<UserLeaveResponse> {
    return this.userService.getDefaultLeave();
  }

  @Patch('default')
  patchDefault(@Body() body: PatchUserLeaveBody): Promise<UserLeaveResponse> {
    return this.userService.updateDefaultLeaveDays(body.leaveDays);
  }
}
