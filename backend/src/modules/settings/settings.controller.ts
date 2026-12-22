import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { UpdateSchoolSettingsDto } from './dto/settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get school profile and configuration settings' })
  getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.getSettings(user);
  }

  @Patch()
  @Roles(Role.HEADMASTER)
  @ApiOperation({
    summary: 'Update school settings (Headmaster only; validates contrast/weights/thresholds, re-grades results & logs audit diffs)',
  })
  updateSettings(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateSchoolSettingsDto) {
    return this.settingsService.updateSettings(user, dto);
  }

  @Get('audit')
  @Roles(Role.HEADMASTER)
  @ApiOperation({ summary: 'Get field-level settings change audit trail (Headmaster only)' })
  getAuditTrail(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.getAuditTrail(user);
  }
}
