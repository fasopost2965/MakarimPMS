import PDFDocument from 'pdfkit';
import { montantEnLettres } from '../../../common/fiscal/montant-en-lettres';
import {
  drawPalaceFootersOnAllPages,
  drawPalaceLetterhead,
  drawWatermark,
  formatPdfDate,
  formatPdfMoney,
  MAKARIM_PDF,
  resolveHotelLogoDataUri,
} from '../../../common/pdf/makarim-pdf-theme';

// Lot B3 + Refonte Gabarit Palace 5* Makarim — Facture Nominative de Groupe avec CIN
export interface NominativeGroupBeneficiaryRow {
  roomNumero: string;
  nomComplet: string;
  cin: string;
  dateCheckin: Date | null;
  dateCheckout: Date | null;
  nuits: number;
  montantTtc: number;
}

export interface NominativeGroupInvoicePdfData {
  hotel: {
    raisonSociale: string;
    adresse: string;
    ice: string;
    identifiantFiscal: string;
    rc: string;
    cnss?: string | null;
    patente?: string | null;
    telephone?: string | null;
    email?: string | null;
    categorieEtoiles: number;
    logoUrl?: string | null;
  };
  group: {
    code: string;
    nom: string;
    dateArrivee: Date;
    dateDepart: Date;
    companyRaisonSociale?: string | null;
    companyIce?: string | null;
    companyAdresse?: string | null;
  };
  invoice: {
    numero: string;
    createdAt: Date;
    isProforma: boolean;
    totalHt: number;
    totalTva10: number;
    totalTva20: number;
    totalTaxes: number;
    montantTotal: number;
  };
  beneficiaries: NominativeGroupBeneficiaryRow[];
}

export function buildNominativeGroupInvoicePdf(
  data: NominativeGroupInvoicePdfData,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 42,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { hotel, group, invoice, beneficiaries } = data;
    const hotelHeader = {
      ...hotel,
      logoUrl: resolveHotelLogoDataUri(hotel.logoUrl),
    };
    const marginX = 42;
    const contentW = doc.page.width - marginX * 2;

    if (invoice.isProforma) {
      drawWatermark(doc, 'PRO-FORMA');
    }

    const docTitle = invoice.isProforma
      ? 'FACTURE NOMINATIVE PRO-FORMA'
      : `FACTURE NOMINATIVE N° ${invoice.numero}`;

    const docSubtitle = `ÉTAT NOMINATIF GROUPE  ·  DOSSIER ${group.code}`;

    let y = drawPalaceLetterhead(doc, hotelHeader, {
      docTitle,
      docSubtitle,
      docDate: formatPdfDate(invoice.createdAt),
      badgeText: invoice.isProforma
        ? 'PRO-FORMA · DOCUMENT NON COMPTABLE'
        : 'ÉTAT NOMINATIF CIN · CONFORME CGI ART. 145',
      badgeTone: invoice.isProforma ? 'warning' : 'gold',
    });

    // Bloc Organisme / Groupe (carte Palace Ivoire + filet gauche Or brossé)
    const boxH = 68;
    doc
      .roundedRect(marginX, y, contentW, boxH, 4)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc.rect(marginX, y, 3, boxH).fill(MAKARIM_PDF.gold);

    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(MAKARIM_PDF.gold)
      .text('CLIENT / ORGANISME & DOSSIER GROUPE', marginX + 14, y + 9, {
        characterSpacing: 0.6,
      });
    doc
      .font('Times-Bold')
      .fontSize(12)
      .fillColor(MAKARIM_PDF.navy)
      .text(group.companyRaisonSociale ?? group.nom, marginX + 14, y + 21);
    doc
      .font('Helvetica')
      .fontSize(8.3)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        `Groupe : ${group.nom} (${group.code})   ·   Séjour du ${formatPdfDate(group.dateArrivee)} au ${formatPdfDate(group.dateDepart)}`,
        marginX + 14,
        y + 39,
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(8.3)
      .fillColor(MAKARIM_PDF.ink)
      .text(
        `ICE Client : ${group.companyIce ?? '—'}${group.companyAdresse ? `   ·   ${group.companyAdresse}` : ''}`,
        marginX + 14,
        y + 52,
      );

    y += boxH + 16;

    // Titre de section tableau nominatif
    doc
      .font('Times-Bold')
      .fontSize(10.5)
      .fillColor(MAKARIM_PDF.navy)
      .text(
        `État nominatif des bénéficiaires (${beneficiaries.length} chambre${beneficiaries.length > 1 ? 's' : ''})`,
        marginX,
        y,
      );
    y += 16;

    const cols = {
      room: marginX,
      name: marginX + 44,
      cin: marginX + 212,
      dates: marginX + 306,
      nights: marginX + 410,
      amount: marginX + 442,
    };

    const drawHeader = (topY: number) => {
      doc.rect(marginX, topY, contentW, 22).fill(MAKARIM_PDF.navy);
      doc.rect(marginX, topY + 22, contentW, 1.5).fill(MAKARIM_PDF.gold);
      doc.font('Helvetica-Bold').fontSize(7.8).fillColor(MAKARIM_PDF.white);
      doc.text('Ch.', cols.room + 6, topY + 7, { width: 38 });
      doc.text('Bénéficiaire (Nom & Prénom)', cols.name + 4, topY + 7, {
        width: 162,
      });
      doc.text('N° CIN / Passeport', cols.cin + 4, topY + 7, { width: 90 });
      doc.text('Séjour', cols.dates + 4, topY + 7, { width: 100 });
      doc.text('Nuits', cols.nights, topY + 7, { width: 30, align: 'center' });
      doc.text('Montant TTC', cols.amount, topY + 7, {
        width: contentW - (cols.amount - marginX) - 6,
        align: 'right',
      });
      return topY + 24;
    };

    y = drawHeader(y);

    beneficiaries.forEach((b, idx) => {
      if (y > doc.page.height - 190) {
        doc.addPage();
        if (invoice.isProforma) {
          drawWatermark(doc, 'PRO-FORMA');
        }
        y = drawPalaceLetterhead(doc, hotelHeader, {
          docTitle,
          docSubtitle: `SUITE — DOSSIER ${group.code}`,
          docDate: formatPdfDate(invoice.createdAt),
          compact: true,
        });
        y = drawHeader(y);
      }
      if (idx % 2 === 1) {
        doc.rect(marginX, y, contentW, 20).fill(MAKARIM_PDF.ivory);
      } else {
        doc.rect(marginX, y, contentW, 20).fill(MAKARIM_PDF.white);
      }
      doc
        .moveTo(marginX, y + 20)
        .lineTo(marginX + contentW, y + 20)
        .lineWidth(0.4)
        .strokeColor(MAKARIM_PDF.sand)
        .stroke();

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MAKARIM_PDF.navy);
      doc.text(b.roomNumero || '—', cols.room + 6, y + 6, { width: 38 });
      doc.font('Helvetica').fillColor(MAKARIM_PDF.ink);
      doc.text(b.nomComplet, cols.name + 4, y + 6, {
        width: 162,
        ellipsis: true,
      });
      doc
        .font('Helvetica-Bold')
        .fillColor(MAKARIM_PDF.ink)
        .text(b.cin || '—', cols.cin + 4, y + 6, { width: 90 });
      doc
        .font('Helvetica')
        .fontSize(7.8)
        .fillColor(MAKARIM_PDF.muted)
        .text(
          `${formatPdfDate(b.dateCheckin)} - ${formatPdfDate(b.dateCheckout)}`,
          cols.dates + 4,
          y + 6,
          { width: 100 },
        );
      doc
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.ink)
        .text(String(b.nuits), cols.nights, y + 6, {
          width: 30,
          align: 'center',
        });
      doc
        .font('Helvetica-Bold')
        .fillColor(MAKARIM_PDF.ink)
        .text(formatPdfMoney(b.montantTtc), cols.amount, y + 6, {
          width: contentW - (cols.amount - marginX) - 6,
          align: 'right',
        });
      y += 20;
    });

    doc
      .moveTo(marginX, y + 1)
      .lineTo(marginX + contentW, y + 1)
      .lineWidth(0.9)
      .strokeColor(MAKARIM_PDF.gold)
      .stroke();
    y += 14;

    if (y > doc.page.height - 195) {
      doc.addPage();
      if (invoice.isProforma) {
        drawWatermark(doc, 'PRO-FORMA');
      }
      y = drawPalaceLetterhead(doc, hotelHeader, {
        docTitle,
        docSubtitle: `TOTAL & VENTILATION — DOSSIER ${group.code}`,
        docDate: formatPdfDate(invoice.createdAt),
        compact: true,
      });
    }

    const leftW = contentW * 0.48;
    const rightW = contentW * 0.48;
    const rightX = marginX + contentW - rightW;

    // Encadré Arrêté en toutes lettres
    doc
      .roundedRect(marginX, y, leftW, 76, 4)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc.rect(marginX, y, 2.5, 76).fill(MAKARIM_PDF.gold);
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(MAKARIM_PDF.gold)
      .text('ARRÊTÉ DE LA FACTURE NOMINATIVE', marginX + 12, y + 10, {
        characterSpacing: 0.5,
      });
    doc
      .font('Times-Italic')
      .fontSize(9)
      .fillColor(MAKARIM_PDF.ink)
      .text(
        `Arrêtée la présente facture nominative à la somme de : ${montantEnLettres(invoice.montantTotal)}.`,
        marginX + 12,
        y + 24,
        { width: leftW - 22 },
      );

    // Ventilation fiscale droite
    let fy = y;
    doc.font('Helvetica').fontSize(8.5).fillColor(MAKARIM_PDF.muted);
    doc.text(`Total HT : ${formatPdfMoney(invoice.totalHt)}`, rightX, fy, {
      width: rightW,
      align: 'right',
    });
    fy += 13;
    if (invoice.totalTva10 > 0) {
      doc.text(
        `TVA 10 % (Hébergement & Restauration) : ${formatPdfMoney(invoice.totalTva10)}`,
        rightX,
        fy,
        { width: rightW, align: 'right' },
      );
      fy += 13;
    }
    if (invoice.totalTva20 > 0) {
      doc.text(
        `TVA 20 % (Extras & Services) : ${formatPdfMoney(invoice.totalTva20)}`,
        rightX,
        fy,
        { width: rightW, align: 'right' },
      );
      fy += 13;
    }
    if (invoice.totalTaxes > 0) {
      doc.text(
        `Taxes statutaires TPT + TS (0 % TVA) : ${formatPdfMoney(invoice.totalTaxes)}`,
        rightX,
        fy,
        { width: rightW, align: 'right' },
      );
      fy += 15;
    }

    // Cartouche Total TTC Palace
    doc.rect(rightX, fy, rightW, 2).fill(MAKARIM_PDF.gold);
    doc.rect(rightX, fy + 2, rightW, 26).fill(MAKARIM_PDF.navy);
    doc
      .font('Times-Bold')
      .fontSize(11.5)
      .fillColor(MAKARIM_PDF.white)
      .text(
        `Total TTC : ${formatPdfMoney(invoice.montantTotal)}`,
        rightX + 10,
        fy + 8,
        { width: rightW - 20, align: 'right' },
      );

    const sigY = Math.max(y + 92, fy + 42);
    if (sigY < doc.page.height - 95) {
      doc
        .font('Times-Italic')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.muted)
        .text('Cachet et signature de la Direction', rightX, sigY, {
          width: rightW,
          align: 'right',
        });
    }

    drawPalaceFootersOnAllPages(doc, hotelHeader);
    doc.end();
  });
}
