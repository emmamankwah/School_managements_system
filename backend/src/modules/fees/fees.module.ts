import { Module } from '@nestjs/common';
import { StudentsModule } from '../students/students.module';
import { FeesController } from './fees.controller';
import { FeesService } from './fees.service';

@Module({
  imports: [StudentsModule],
  controllers: [FeesController],
  providers: [FeesService],
})
export class FeesModule {}
