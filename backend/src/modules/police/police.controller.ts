import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PoliceService } from './police.service';
import { UpsertPoliceRecordDto } from './dto/upsert-police-record.dto';

@ApiTags('police')
@ApiBearerAuth()
@Controller('police')
export class PoliceController {
  constructor(private readonly policeService: PoliceService) {}

  @RequirePermission('checkin', 'write')
  @ApiOperation({
    summary:
      "Crée ou met à jour la fiche de police principale (DGSN) d'un séjour",
  })
  @Post(':stayId')
  upsert(
    @Param('stayId', ParseIntPipe) stayId: number,
    @Body() dto: UpsertPoliceRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policeService.upsert(stayId, dto, user.sub);
  }

  @RequirePermission('checkin', 'read')
  @ApiOperation({
    summary:
      "Liste toutes les fiches de police DGSN d'un séjour (occupant principal + co-occupants)",
  })
  @Get(':stayId/records')
  findAllByStay(@Param('stayId', ParseIntPipe) stayId: number) {
    return this.policeService.findAllByStay(stayId);
  }

  @RequirePermission('checkin', 'write')
  @ApiOperation({
    summary: 'Ajoute une fiche de police DGSN co-occupant sur un séjour',
  })
  @Post(':stayId/records')
  addCoOccupant(
    @Param('stayId', ParseIntPipe) stayId: number,
    @Body() dto: UpsertPoliceRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policeService.addCoOccupant(stayId, dto, user.sub);
  }

  @RequirePermission('checkin', 'write')
  @ApiOperation({ summary: 'Met à jour une fiche de police spécifique' })
  @Patch('records/:id')
  updateRecord(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpsertPoliceRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policeService.updateRecord(id, dto, user.sub);
  }

  @RequirePermission('checkin', 'write')
  @ApiOperation({ summary: 'Supprime une fiche co-occupant DGSN' })
  @Delete('records/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeRecord(@Param('id', ParseIntPipe) id: number) {
    return this.policeService.removeRecord(id);
  }

  @RequirePermission('checkin', 'read')
  @ApiOperation({
    summary: "Détail de la fiche de police principale d'un séjour",
  })
  @Get(':stayId')
  findByStay(@Param('stayId', ParseIntPipe) stayId: number) {
    return this.policeService.findByStay(stayId);
  }

  @RequirePermission('checkin', 'read')
  @ApiOperation({
    summary: 'Génère la fiche de police au format PDF pour un séjour',
  })
  @Get(':stayId/pdf')
  async generatePdf(
    @Param('stayId', ParseIntPipe) stayId: number,
    @Res() res: Response,
    @Query('recordId') recordId?: string,
  ) {
    const parsedRecordId = recordId ? Number(recordId) : undefined;
    const pdf = await this.policeService.generatePdf(
      stayId,
      parsedRecordId && Number.isInteger(parsedRecordId)
        ? parsedRecordId
        : undefined,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="fiche-police-sejour-${stayId}.pdf"`,
    );
    res.send(pdf);
  }

  @RequirePermission('checkin', 'read')
  @ApiOperation({
    summary:
      'Exporte la fiche de police et ses co-occupants au format CSV (DGSN)',
  })
  @Get(':stayId/csv')
  async generateCsv(
    @Param('stayId', ParseIntPipe) stayId: number,
    @Res() res: Response,
  ) {
    const csv = await this.policeService.generateCsv(stayId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="fiche-police-sejour-${stayId}.csv"`,
    );
    res.send(csv);
  }
}
