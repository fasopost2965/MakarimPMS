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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { CreateCompanyContactDto } from './dto/create-company-contact.dto';
import { CreateConsolidatedInvoiceDto } from './dto/create-consolidated-invoice.dto';
import { RecordCompanyPaymentDto } from './dto/record-company-payment.dto';

@ApiTags('companies')
@ApiBearerAuth()
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @RequirePermission('guests', 'read')
  @ApiOperation({ summary: 'Recherche des entreprises par nom ou ICE' })
  @Get()
  search(@Query('q') q?: string) {
    return this.companiesService.search(q);
  }

  // Lot B2 (City Ledger) — déclaré avant :id pour éviter toute collision de route.
  @RequirePermission('guests', 'read')
  @ApiOperation({
    summary:
      'Vue City Ledger : KPIs créances B2B et Balance Âgée (Non échu / 1-30 / 31-60 / 61-90 / >90j)',
  })
  @Get('receivables')
  getReceivables(@Query('q') q?: string) {
    return this.companiesService.getReceivables(q);
  }

  @RequirePermission('guests', 'write')
  @ApiOperation({ summary: 'Crée une fiche entreprise (ICE 15 chiffres)' })
  @Post()
  create(@Body() dto: CreateCompanyDto) {
    return this.companiesService.create(dto);
  }

  @RequirePermission('guests', 'read')
  @ApiOperation({ summary: "Détail d'une entreprise" })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.companiesService.findOne(id);
  }

  @RequirePermission('guests', 'read')
  @ApiOperation({
    summary:
      "Grand Livre d'une entreprise (jauge crédit, séjours en compte, factures, règlements)",
  })
  @Get(':id/ledger')
  getLedger(@Param('id', ParseIntPipe) id: number) {
    return this.companiesService.getLedger(id);
  }

  @RequirePermission('billing', 'write')
  @ApiOperation({
    summary:
      'Génère une facture mensuelle B2B consolidée regroupant plusieurs folios de la société',
  })
  @Post(':id/consolidated-invoices')
  createConsolidatedInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateConsolidatedInvoiceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.companiesService.createConsolidatedInvoice(id, dto, user.sub);
  }

  @RequirePermission('payments', 'write')
  @ApiOperation({
    summary:
      "Enregistre un règlement B2B (Chèque, Virement, Espèces, Carte) sur un folio en compte de l'entreprise",
  })
  @Post(':id/payments')
  recordCompanyPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RecordCompanyPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.companiesService.recordCompanyPayment(id, dto, user.sub);
  }

  @RequirePermission('guests', 'write')
  @ApiOperation({ summary: 'Met à jour une fiche entreprise' })
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCompanyDto) {
    return this.companiesService.update(id, dto);
  }

  @RequirePermission('guests', 'write')
  @ApiOperation({ summary: 'Ajoute un contact à une entreprise' })
  @Post(':id/contacts')
  addContact(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateCompanyContactDto,
  ) {
    return this.companiesService.addContact(id, dto);
  }

  @RequirePermission('guests', 'write')
  @ApiOperation({ summary: "Retire un contact d'une entreprise" })
  @Delete(':id/contacts/:contactId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeContact(
    @Param('id', ParseIntPipe) id: number,
    @Param('contactId', ParseIntPipe) contactId: number,
  ) {
    return this.companiesService.removeContact(id, contactId);
  }
}
