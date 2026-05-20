import { Body, Controller, Get, Patch } from '@nestjs/common';
import { UserService, type UserSettingsResponse } from './user.service';
import type { PatchUserSettingsBody } from './user.types';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('default')
  getDefault(): Promise<UserSettingsResponse> {
    return this.userService.getDefaultSettings();
  }

  @Patch('default')
  patchDefault(
    @Body() body: PatchUserSettingsBody,
  ): Promise<UserSettingsResponse> {
    return this.userService.updateDefaultSettings({
      leaveDays: body.leaveDays,
      targetWorkHours: body.targetWorkHours,
    });
  }
}
