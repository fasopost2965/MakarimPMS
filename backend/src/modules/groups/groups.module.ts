import { Module } from '@nestjs/common';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { ParametersModule } from '../parameters/parameters.module';
import { StayModule } from '../stay/stay.module';
import { BillingModule } from '../billing/billing.module';
import { PoliceModule } from '../police/police.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    ParametersModule,
    StayModule,
    BillingModule,
    PoliceModule,
    AuditModule,
  ],
  controllers: [GroupsController],
  providers: [GroupsService],
  exports: [GroupsService],
})
export class GroupsModule {}
