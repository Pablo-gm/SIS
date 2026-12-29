import { Module } from '@nestjs/common';
import { SchoolLevelsController } from './school-levels.controller';
import { SchoolYearsController } from './school-years.controller';
import { SchoolYearsService } from './school-years.service';
import { SubjectsController } from './subjects.controller';

@Module({
  controllers: [SchoolLevelsController, SchoolYearsController, SubjectsController],
  providers: [SchoolYearsService],
})
export class AcademicsModule {}
