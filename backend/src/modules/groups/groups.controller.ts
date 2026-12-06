import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { StatutGroupe } from '@prisma/client';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { GroupsService } from './groups.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateRoomingListDto } from './dto/update-rooming-list.dto';
import {
  GroupCheckinDto,
  GroupCheckoutDto,
  GroupNominativeInvoiceDto,
} from './dto/group-action.dto';

@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get()
  @RequirePermission('reservations', 'read')
  findAll(@Query('statut') statut?: StatutGroupe) {
    return this.groupsService.findAll(statut);
  }

  @Get(':id')
  @RequirePermission('reservations', 'read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.groupsService.findOne(id);
  }

  @Post()
  @RequirePermission('reservations', 'write')
  create(
    @Body() dto: CreateGroupDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.groupsService.create(dto, user?.sub);
  }

  @Post(':id/rooming-list')
  @RequirePermission('reservations', 'write')
  updateRoomingList(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoomingListDto,
  ) {
    return this.groupsService.updateRoomingList(id, dto);
  }

  @Post(':id/check-in')
  @RequirePermission('checkin', 'write')
  checkInGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GroupCheckinDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.groupsService.checkInGroup(id, dto, user?.sub);
  }

  @Post(':id/check-out')
  @RequirePermission('checkin', 'write')
  checkOutGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GroupCheckoutDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.groupsService.checkOutGroup(id, dto, user?.sub, user?.roleId);
  }

  @Post(':id/nominative-invoice')
  @RequirePermission('billing', 'write')
  generateNominativeInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GroupNominativeInvoiceDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.groupsService.generateNominativeInvoice(id, dto, user?.sub);
  }

  @Get(':id/nominative-invoice/pdf')
  @RequirePermission('billing', 'read')
  async downloadNominativeInvoicePdf(
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.groupsService.generateNominativeInvoicePdf(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }
}
