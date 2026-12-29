import { Module } from '@nestjs/common';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { SchoolLevelsController } from './school-levels.controller';
import { SchoolYearsController } from './school-years.controller';
import { SchoolYearsService } from './school-years.service';
import { SubjectsController } from './subjects.controller';

@Module({
  controllers: [
    SchoolLevelsController,
    SchoolYearsController,
    SubjectsController,
    GroupsController,
    ClassesController,
  ],
  providers: [SchoolYearsService, GroupsService, ClassesService],
})
export class AcademicsModule {}
