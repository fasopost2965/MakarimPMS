import { Injectable, NotFoundException } from '@nestjs/common';
import { TypeOccupant } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StayService } from '../stay/stay.service';
import { ParametersService } from '../parameters/parameters.service';
import { UpsertPoliceRecordDto } from './dto/upsert-police-record.dto';
import { buildPoliceRecordPdf } from './utils/police-record.pdf';
import { resolveHotelLogoDataUri } from '../../common/pdf/makarim-pdf-theme';

// Lot B3 (DGSN Maroc 1-to-N) — gestion de la fiche principale (POST /police/:stayId,
// 100 % rétrocompatible) ET des co-occupants (GET/POST /police/:stayId/records,
// PATCH/DELETE /police/records/:id).
@Injectable()
export class PoliceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly stayService: StayService,
    private readonly parametersService: ParametersService,
  ) {}

  async upsert(stayId: number, dto: UpsertPoliceRecordDto, userId?: number) {
    const stay = await this.stayService.findOne(stayId);

    const dateArrivee = dto.dateArrivee
      ? new Date(dto.dateArrivee)
      : stay.dateCheckin;
    const dateDepart = dto.dateDepart
      ? new Date(dto.dateDepart)
      : (stay.dateCheckoutReelle ?? stay.dateCheckoutPrevue);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.policeRecord.findFirst({
        where: { stayId, estPrincipal: true },
        orderBy: { createdAt: 'asc' },
      });

      const data = {
        stayId,
        guestId: stay.guestId,
        estPrincipal: true,
        typeOccupant: dto.typeOccupant ?? TypeOccupant.ADULTE,
        nomComplet:
          dto.nomComplet?.trim() || `${stay.guest.prenom} ${stay.guest.nom}`,
        numeroPiece: dto.numeroPiece,
        typePiece: dto.typePiece,
        nationalite: dto.nationalite,
        dateNaissance: new Date(dto.dateNaissance),
        paysProvenance: dto.paysProvenance,
        villeProvenance: dto.villeProvenance,
        paysDestination: dto.paysDestination,
        villeDestination: dto.villeDestination,
        dateArrivee,
        dateDepart,
      };

      const record = existing
        ? await tx.policeRecord.update({ where: { id: existing.id }, data })
        : await tx.policeRecord.create({ data });

      await this.auditService.writeLog(tx, {
        userId,
        action: 'CREATE_POLICE_RECORD',
        targetEntity: 'POLICE_RECORD',
        targetId: record.id,
        oldValue: existing ?? undefined,
        newValue: record,
        motif: `Enregistrement fiche de police principale (DGSN), séjour ${stayId}.`,
      });

      return record;
    });
  }

  async findByStay(stayId: number) {
    const record = await this.prisma.policeRecord.findFirst({
      where: { stayId },
      orderBy: [{ estPrincipal: 'desc' }, { createdAt: 'asc' }],
    });
    if (!record) {
      throw new NotFoundException(
        `Aucune fiche de police pour le séjour ${stayId}.`,
      );
    }
    return record;
  }

  async findAllByStay(stayId: number) {
    await this.stayService.findOne(stayId);
    return this.prisma.policeRecord.findMany({
      where: { stayId },
      orderBy: [{ estPrincipal: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async addCoOccupant(
    stayId: number,
    dto: UpsertPoliceRecordDto,
    userId?: number,
  ) {
    const stay = await this.stayService.findOne(stayId);

    const dateArrivee = dto.dateArrivee
      ? new Date(dto.dateArrivee)
      : stay.dateCheckin;
    const dateDepart = dto.dateDepart
      ? new Date(dto.dateDepart)
      : (stay.dateCheckoutReelle ?? stay.dateCheckoutPrevue);

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.policeRecord.create({
        data: {
          stayId,
          guestId: stay.guestId,
          estPrincipal: dto.estPrincipal ?? false,
          typeOccupant: dto.typeOccupant ?? TypeOccupant.ADULTE,
          nomComplet: dto.nomComplet?.trim() || 'Co-occupant',
          numeroPiece: dto.numeroPiece,
          typePiece: dto.typePiece,
          nationalite: dto.nationalite,
          dateNaissance: new Date(dto.dateNaissance),
          paysProvenance: dto.paysProvenance,
          villeProvenance: dto.villeProvenance,
          paysDestination: dto.paysDestination,
          villeDestination: dto.villeDestination,
          dateArrivee,
          dateDepart,
        },
      });

      await this.auditService.writeLog(tx, {
        userId,
        action: 'CREATE_POLICE_RECORD',
        targetEntity: 'POLICE_RECORD',
        targetId: record.id,
        newValue: record,
        motif: `Ajout fiche co-occupant DGSN (${record.nomComplet ?? record.numeroPiece}), séjour ${stayId}.`,
      });

      return record;
    });
  }

  async updateRecord(
    recordId: number,
    dto: Partial<UpsertPoliceRecordDto>,
    userId?: number,
  ) {
    const existing = await this.prisma.policeRecord.findUnique({
      where: { id: recordId },
    });
    if (!existing) {
      throw new NotFoundException(`Fiche de police #${recordId} introuvable.`);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.policeRecord.update({
        where: { id: recordId },
        data: {
          ...(dto.nomComplet !== undefined
            ? { nomComplet: dto.nomComplet.trim() }
            : {}),
          ...(dto.typeOccupant !== undefined
            ? { typeOccupant: dto.typeOccupant }
            : {}),
          ...(dto.estPrincipal !== undefined
            ? { estPrincipal: dto.estPrincipal }
            : {}),
          ...(dto.numeroPiece !== undefined
            ? { numeroPiece: dto.numeroPiece }
            : {}),
          ...(dto.typePiece !== undefined ? { typePiece: dto.typePiece } : {}),
          ...(dto.nationalite !== undefined
            ? { nationalite: dto.nationalite }
            : {}),
          ...(dto.dateNaissance !== undefined
            ? { dateNaissance: new Date(dto.dateNaissance) }
            : {}),
          ...(dto.paysProvenance !== undefined
            ? { paysProvenance: dto.paysProvenance }
            : {}),
          ...(dto.villeProvenance !== undefined
            ? { villeProvenance: dto.villeProvenance }
            : {}),
          ...(dto.paysDestination !== undefined
            ? { paysDestination: dto.paysDestination }
            : {}),
          ...(dto.villeDestination !== undefined
            ? { villeDestination: dto.villeDestination }
            : {}),
        },
      });

      await this.auditService.writeLog(tx, {
        userId,
        action: 'CREATE_POLICE_RECORD',
        targetEntity: 'POLICE_RECORD',
        targetId: recordId,
        oldValue: existing,
        newValue: updated,
        motif: `Mise à jour fiche de police DGSN #${recordId}.`,
      });

      return updated;
    });
  }

  async removeRecord(recordId: number) {
    const existing = await this.prisma.policeRecord.findUnique({
      where: { id: recordId },
    });
    if (!existing) {
      throw new NotFoundException(`Fiche de police #${recordId} introuvable.`);
    }
    await this.prisma.policeRecord.delete({ where: { id: recordId } });
  }

  async generatePdf(stayId: number, recordId?: number): Promise<Buffer> {
    const [record, allRecords, stay, hotelConfig] = await Promise.all([
      recordId
        ? this.prisma.policeRecord.findUniqueOrThrow({ where: { id: recordId } })
        : this.findByStay(stayId),
      this.prisma.policeRecord.findMany({
        where: { stayId },
        orderBy: [{ estPrincipal: 'desc' }, { createdAt: 'asc' }],
      }),
      this.stayService.findOne(stayId),
      this.parametersService.getHotelConfig(),
    ]);

    const guestNameParts = record.nomComplet?.trim().split(/\s+/) ?? [];
    const displayPrenom =
      !record.estPrincipal && guestNameParts.length > 0
        ? guestNameParts[0]
        : stay.guest.prenom;
    const displayNom =
      !record.estPrincipal && guestNameParts.length > 1
        ? guestNameParts.slice(1).join(' ')
        : !record.estPrincipal && guestNameParts.length === 1
          ? ''
          : stay.guest.nom;

    const coOccupants =
      !recordId || record.estPrincipal
        ? allRecords
            .filter((r) => r.id !== record.id && r.estPrincipal === false)
            .map((r) => ({
              nomComplet: r.nomComplet?.trim() || 'Co-occupant',
              typeOccupant: r.typeOccupant,
              typePiece: r.typePiece,
              numeroPiece: r.numeroPiece,
              nationalite: r.nationalite,
              dateNaissance: r.dateNaissance,
            }))
        : [];

    return buildPoliceRecordPdf({
      hotel: {
        raisonSociale: hotelConfig.raisonSociale,
        adresse: hotelConfig.adresse,
        ice: hotelConfig.ice,
        identifiantFiscal: hotelConfig.identifiantFiscal,
        rc: hotelConfig.rc,
        categorieEtoiles: hotelConfig.categorieEtoiles,
        logoUrl: resolveHotelLogoDataUri(hotelConfig.logoUrl),
      },
      guest: {
        nom: displayNom,
        prenom: displayPrenom,
        telephone: stay.guest.telephone,
        email: stay.guest.email,
      },
      stay: {
        id: stay.id,
        roomNumero: stay.room.numero,
        roomTypeNom: stay.room.roomType.nom,
      },
      record: {
        estPrincipal: record.estPrincipal,
        typeOccupant: record.typeOccupant,
        numeroPiece: record.numeroPiece,
        typePiece: record.typePiece,
        nationalite: record.nationalite,
        dateNaissance: record.dateNaissance,
        paysProvenance: record.paysProvenance,
        villeProvenance: record.villeProvenance,
        paysDestination: record.paysDestination,
        villeDestination: record.villeDestination,
        dateArrivee: record.dateArrivee,
        dateDepart: record.dateDepart,
      },
      coOccupants,
    });
  }

  async generateCsv(stayId: number): Promise<string> {
    const [stay, records] = await Promise.all([
      this.stayService.findOne(stayId),
      this.prisma.policeRecord.findMany({
        where: { stayId },
        orderBy: [{ estPrincipal: 'desc' }, { createdAt: 'asc' }],
      }),
    ]);

    if (records.length === 0) {
      throw new NotFoundException(
        `Aucune fiche de police pour le séjour ${stayId}.`,
      );
    }

    const typePieceLabel: Record<string, string> = {
      CIN: 'CIN',
      PASSEPORT: 'Passeport',
      SEJOUR: 'Titre de séjour',
      AUTRE: 'Autre',
    };

    const escapeCell = (value: string | number | null | undefined): string => {
      const str = value == null ? '' : String(value);
      if (/[";\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'N° Séjour',
      'Chambre',
      'Rôle',
      'Nom',
      'Prénom',
      'Type pièce',
      'N° Pièce',
      'Nationalité',
      'Date naissance',
      'Pays provenance',
      'Ville provenance',
      'Pays destination',
      'Ville destination',
      'Date arrivée',
      'Date départ',
    ];

    const rows = records.map((rec) => {
      const parts = rec.nomComplet?.trim().split(/\s+/) ?? [];
      const prenom =
        !rec.estPrincipal && parts.length > 0 ? parts[0] : stay.guest.prenom;
      const nom =
        !rec.estPrincipal && parts.length > 1
          ? parts.slice(1).join(' ')
          : !rec.estPrincipal && parts.length === 1
            ? ''
            : stay.guest.nom;
      const role = rec.estPrincipal
        ? 'Titulaire'
        : rec.typeOccupant === TypeOccupant.ENFANT
          ? 'Co-occupant (Enfant)'
          : 'Co-occupant (Adulte)';

      return [
        stay.id,
        stay.room.numero,
        role,
        nom,
        prenom,
        typePieceLabel[rec.typePiece] ?? rec.typePiece,
        rec.numeroPiece,
        rec.nationalite,
        rec.dateNaissance.toISOString().slice(0, 10),
        rec.paysProvenance ?? '',
        rec.villeProvenance ?? '',
        rec.paysDestination ?? '',
        rec.villeDestination ?? '',
        rec.dateArrivee.toISOString().slice(0, 10),
        rec.dateDepart ? rec.dateDepart.toISOString().slice(0, 10) : '',
      ];
    });

    const lines = [
      headers.map(escapeCell).join(';'),
      ...rows.map((r) => r.map(escapeCell).join(';')),
    ];

    return `\uFEFF${lines.join('\r\n')}`;
  }
}
