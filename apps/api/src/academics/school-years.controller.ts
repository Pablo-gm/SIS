import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ACADEMIC_ADMIN_ROLES,
  type PeriodInput,
  periodSchema,
  type SchoolYearInput,
  schoolYearSchema,
} from '@sis/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SchoolYearsService } from './school-years.service';

const yearBody = new ZodValidationPipe(schoolYearSchema);
const periodBody = new ZodValidationPipe(periodSchema);

@Roles(...ACADEMIC_ADMIN_ROLES)
@Controller('school-years')
export class SchoolYearsController {
  constructor(private readonly years: SchoolYearsService) {}

  @Get()
  list() {
    return this.years.list();
  }

  @Post()
  create(@Body(yearBody) body: SchoolYearInput) {
    return this.years.create(body);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body(yearBody) body: SchoolYearInput) {
    return this.years.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.years.remove(id);
  }

  @Post(':id/make-current')
  @HttpCode(200)
  makeCurrent(@Param('id', ParseUUIDPipe) id: string) {
    return this.years.makeCurrent(id);
  }

  @Post(':id/periods')
  addPeriod(@Param('id', ParseUUIDPipe) id: string, @Body(periodBody) body: PeriodInput) {
    return this.years.addPeriod(id, body);
  }

  @Patch(':id/periods/:periodId')
  updatePeriod(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Body(periodBody) body: PeriodInput,
  ) {
    return this.years.updatePeriod(id, periodId, body);
  }

  @Delete(':id/periods/:periodId')
  removePeriod(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('periodId', ParseUUIDPipe) periodId: string,
  ) {
    return this.years.removePeriod(id, periodId);
  }
}
