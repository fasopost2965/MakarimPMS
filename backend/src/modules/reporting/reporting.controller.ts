import {
  BadRequestException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedOnly } from '../../common/decorators/authenticated-only.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import {
  AgentActivityDirectorQueryDto,
  AgentActivityMeQueryDto,
} from './dto/agent-activity-query.dto';
import { FinancialSummaryQueryDto } from './dto/financial-summary-query.dto';
import { PoliceRegisterQueryDto } from './dto/police-register-query.dto';
import { TaxesReportQueryDto } from './dto/taxes-report-query.dto';
import { YieldForecastQueryDto } from './dto/yield-forecast-query.dto';
import { AgentActivityService } from './agent-activity.service';
import { FinancialReportingService } from './financial-reporting.service';
import { PoliceReportService } from './police-report.service';
import { YieldManagementService } from './yield-management.service';
import { ReportingQueue } from './queues/reporting.queue';

@ApiTags('reporting')
@ApiBearerAuth()
@Controller('reporting')
export class ReportingController {
  constructor(
    private readonly agentActivityService: AgentActivityService,
    private readonly financialReportingService: FinancialReportingService,
    private readonly policeReportService: PoliceReportService,
    private readonly yieldManagementService: YieldManagementService,
    private readonly reportingQueue: ReportingQueue,
  ) {}

  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      'Synthèse fiscale (CA, TVA, taxe de séjour) sur une plage de dates',
  })
  @Get('financial-summary')
  financialSummary(@Query() query: FinancialSummaryQueryDto) {
    return this.financialReportingService.getFinancialSummary(
      query.dateDebut,
      query.dateFin,
    );
  }

  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      'Détail des taxes configurables collectées sur une plage de dates, groupé par taxe (section Trésor isolée pour la déclaration DGI)',
  })
  @Get('taxes')
  taxesReport(@Query() query: TaxesReportQueryDto) {
    return this.financialReportingService.getTaxesReport(
      query.dateDebut,
      query.dateFin,
      query.taxeId,
      query.tresorOnly,
    );
  }

  // BR-REP-001 : format CSV obligatoire pour l'intégration externe
  // (comptable). Point de vigilance SPRINT_13.md §5 : le fichier n'est
  // jamais écrit sur disque, généré en mémoire et streamé directement dans
  // la réponse HTTP.
  @RequirePermission('reporting', 'export')
  @ApiOperation({ summary: 'Exporte le grand livre au format CSV' })
  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportGrandLivre(
    @Query() query: FinancialSummaryQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="grand-livre-${query.dateDebut}_${query.dateFin}.csv"`,
    );
    return this.financialReportingService.exportGrandLivre(
      query.dateDebut,
      query.dateFin,
    );
  }

  // Contient des données personnelles sensibles (pièce d'identité) —
  // permission `export` distincte de `read`, réservée Administrateur/
  // Comptable au même titre (RBAC_MATRIX.md n'a pas de ligne dédiée, voir
  // seed.ts pour l'arbitrage).
  @RequirePermission('reporting', 'export')
  @ApiOperation({
    summary: 'Exporte le rapport de police journalier (arrivées) au format CSV',
  })
  @Get('police-report')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async policeReport(
    @Query('date') date: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Lot 8B-3 (SEC-009) — validation stricte YYYY-MM-DD avant toute
    // interpolation dans Content-Disposition (prévention d'injection d'en-tête).
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(`${date}T00:00:00.000Z`)) ||
      new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException(
        'Le paramètre date est obligatoire et doit respecter le format YYYY-MM-DD.',
      );
    }
    const csv = await this.policeReportService.exportDailyReportCsv(date);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rapport-police-${date}.csv"`,
    );
    return csv;
  }

  // Registre légal complet (PoliceRecord, obligation DGSN) sur une plage de
  // dates — distinct de /police-report ci-dessus (arrivées d'une seule
  // journée dérivées de Stay/Guest). format=json renvoie les fiches
  // structurées (ex. intégration système tiers) au lieu du CSV par défaut.
  @RequirePermission('reporting', 'export')
  @ApiOperation({
    summary:
      'Exporte le registre légal des personnes hébergées (PoliceRecord) sur une plage de dates, CSV ou JSON',
  })
  @Get('police-register')
  async policeRegister(
    @Query() query: PoliceRegisterQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (query.format === 'json') {
      return this.policeReportService.findRegister(
        query.dateDebut,
        query.dateFin,
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="registre-police-${query.dateDebut}_${query.dateFin}.csv"`,
    );
    return this.policeReportService.exportRegisterCsv(
      query.dateDebut,
      query.dateFin,
    );
  }

  // Capacité additionnelle (file BullMQ/Redis) pour ne pas bloquer le thread
  // principal sur un export volumineux — /reporting/export ci-dessus reste
  // le chemin synchrone existant, inchangé, pour compatibilité descendante.
  @RequirePermission('reporting', 'export')
  @ApiOperation({
    summary:
      'Met en file un export du grand livre en arrière-plan et renvoie un identifiant de job',
  })
  @Get('export/async')
  exportGrandLivreAsync(@Query() query: FinancialSummaryQueryDto) {
    return this.reportingQueue.enqueueExportGrandLivre({
      dateDebut: query.dateDebut,
      dateFin: query.dateFin,
    });
  }

  @RequirePermission('reporting', 'export')
  @ApiOperation({
    summary:
      "Statut d'un job d'export en arrière-plan (et son résultat CSV une fois terminé)",
  })
  @Get('export/async/:jobId')
  async exportJobStatus(@Param('jobId') jobId: string) {
    const status = await this.reportingQueue.getJobStatus(jobId);
    if (!status) {
      throw new NotFoundException(`Job d'export ${jobId} introuvable.`);
    }
    return status;
  }

  // F3 — Revenue Manager / Yield Management (Phase 4, docs/modules/
  // reporting.md §17) : taux d'occupation prévisionnel par type de chambre
  // et par jour, avec recommandation tarifaire indicative — purement
  // consultatif, n'écrit jamais sur SeasonRate.
  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      "Prévision d'occupation par type de chambre avec recommandation tarifaire indicative (Yield Management)",
  })
  @Get('yield-forecast')
  yieldForecast(@Query() query: YieldForecastQueryDto) {
    return this.yieldManagementService.getForecast(
      query.dateDebut,
      query.dateFin,
      query.roomTypeId,
    );
  }

  // Lot B4 — Main Courante journalière hôtelière
  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      'Main Courante journalière : chambres en séjour/départ, ventilation CA, paiements et soldes',
  })
  @Get('main-courante')
  mainCourante(@Query('date') date?: string) {
    return this.financialReportingService.getMainCourante(date);
  }

  // Lot B4 — Contrôle de Caisse (Z-Caisse par moyen et par caissier)
  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      'Contrôle de caisse par moyen de paiement (Espèces, Carte, Virement, Chèque) et par caissier',
  })
  @Get('cashier-control')
  cashierControl(@Query() query: FinancialSummaryQueryDto) {
    return this.financialReportingService.getCashierControl(
      query.dateDebut,
      query.dateFin,
    );
  }

  // Lot B4 — Feuille de Préparation Restaurant (couverts PD / DP / PC)
  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      'Feuille de préparation cuisine/restaurant : couverts Petit-déjeuner, Déjeuner et Dîner par chambre',
  })
  @Get('restaurant-prep')
  restaurantPrep(@Query('date') date?: string) {
    return this.financialReportingService.getRestaurantPrep(date);
  }

  // Lot B4 — Export Comptable DGI complet (factures CGI Art. 145)
  @RequirePermission('reporting', 'export')
  @ApiOperation({
    summary:
      'Exporte le journal comptable DGI complet (HT, TVA 10%, TVA 20%, TPT/TS, TTC, ICE, mode paiement) au format CSV',
  })
  @Get('export-dgi')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportDgi(
    @Query() query: FinancialSummaryQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="export-comptable-dgi-${query.dateDebut}_${query.dateFin}.csv"`,
    );
    return this.financialReportingService.exportDgiJournal(
      query.dateDebut,
      query.dateFin,
    );
  }

  // Vue personnelle « Mon Activité » : accessible à tout agent authentifié,
  // strictement bornée côté serveur à user.sub (jamais de userId depuis la requête).
  @AuthenticatedOnly()
  @ApiOperation({
    summary:
      "Activité et performance personnelle de l'agent connecté sur une période",
  })
  @Get('agent-activity/me')
  myAgentActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AgentActivityMeQueryDto,
  ) {
    return this.agentActivityService.getAgentActivity(
      user.sub,
      query.from,
      query.to,
    );
  }

  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary: 'Liste des agents actifs pour le sélecteur Direction',
  })
  @Get('agents')
  listAgents() {
    return this.agentActivityService.listActiveAgents();
  }

  @RequirePermission('reporting', 'read')
  @ApiOperation({
    summary:
      'Rapport détaillé de performance par agent (vue Direction) + liste des agents actifs',
  })
  @Get('agent-activity')
  directorAgentActivity(@Query() query: AgentActivityDirectorQueryDto) {
    return this.agentActivityService.getDirectorAgentActivity(
      query.userId,
      query.from,
      query.to,
    );
  }
}
