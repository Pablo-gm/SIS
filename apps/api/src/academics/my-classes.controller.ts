import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { MY_CLASSES_ROLES } from '@sis/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MyClassesService } from './my-classes.service';

@Roles(...MY_CLASSES_ROLES)
@Controller('my/classes')
export class MyClassesController {
  constructor(private readonly myClasses: MyClassesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.myClasses.list(user);
  }

  @Roles('TEACHER')
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.myClasses.getTaught(user.id, id);
  }
}
