import PDFDocument from 'pdfkit';
import { montantEnLettres } from '../../../common/fiscal/montant-en-lettres';
import {
  drawMakarimFootersOnAllPages,
  drawMakarimHeader,
  drawWatermark,
  formatPdfDate,
  formatPdfMoney,
  MAKARIM_PDF,
} from '../../../common/pdf/makarim-pdf-theme';

// Lot B3 + Refonte Gabarit Marketing Makarim — Facture Nominative de Groupe avec CIN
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
      margin: 40,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { hotel, group, invoice, beneficiaries } = data;
    const marginX = 40;
    const contentW = doc.page.width - marginX * 2;

    if (invoice.isProforma) {
      drawWatermark(doc, 'PRO-FORMA');
    }

    const docTitle = invoice.isProforma
      ? 'FACTURE NOMINATIVE'
      : `FACTURE NOMINATIVE ${invoice.numero}`;

    let y = drawMakarimHeader(doc, hotel, {
      docTitle,
      docNumber: `Dossier ${group.code}`,
      docDate: formatPdfDate(invoice.createdAt),
      badgeText: invoice.isProforma ? 'Document non comptable' : 'ÉTAT NOMINATIF CIN',
    });

    // Bloc Organisme / Groupe
    doc
      .roundedRect(marginX, y, contentW, 64, 6)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.gold)
      .text('CLIENT / ORGANISME & DOSSIER GROUPE', marginX + 12, y + 9);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(MAKARIM_PDF.ink)
      .text(group.companyRaisonSociale ?? group.nom, marginX + 12, y + 22);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        `Groupe : ${group.nom} (${group.code})   •   Du ${formatPdfDate(group.dateArrivee)} au ${formatPdfDate(group.dateDepart)}`,
        marginX + 12,
        y + 38,
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(MAKARIM_PDF.navy)
      .text(
        `ICE Client : ${group.companyIce ?? '—'}${group.companyAdresse ? `   •   ${group.companyAdresse}` : ''}`,
        marginX + 12,
        y + 50,
      );

    y += 80;

    // Tableau nominatif des bénéficiaires avec CIN
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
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
      cin: marginX + 214,
      dates: marginX + 310,
      nights: marginX + 414,
      amount: marginX + 446,
    };

    const drawHeader = (topY: number) => {
      doc.roundedRect(marginX, topY, contentW, 22, 4).fill(MAKARIM_PDF.navy);
      doc.font('Helvetica-Bold').fontSize(8).fillColor(MAKARIM_PDF.white);
      doc.text('Ch.', cols.room + 6, topY + 7, { width: 38 });
      doc.text('Bénéficiaire (Nom & Prénom)', cols.name + 4, topY + 7, {
        width: 165,
      });
      doc.text('N° CIN / Passeport', cols.cin + 4, topY + 7, { width: 92 });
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
        y = drawMakarimHeader(doc, hotel, {
          docTitle,
          docNumber: `Suite — ${group.code}`,
          docDate: formatPdfDate(invoice.createdAt),
        });
        y = drawHeader(y);
      }
      if (idx % 2 === 1) {
        doc.rect(marginX, y, contentW, 19).fill(MAKARIM_PDF.ivory);
      }
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MAKARIM_PDF.navy);
      doc.text(b.roomNumero || '—', cols.room + 6, y + 5, { width: 38 });
      doc.font('Helvetica').fillColor(MAKARIM_PDF.ink);
      doc.text(b.nomComplet, cols.name + 4, y + 5, {
        width: 165,
        ellipsis: true,
      });
      doc
        .font('Helvetica-Bold')
        .fillColor(MAKARIM_PDF.ink)
        .text(b.cin || '—', cols.cin + 4, y + 5, { width: 92 });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(MAKARIM_PDF.muted)
        .text(
          `${formatPdfDate(b.dateCheckin)} - ${formatPdfDate(b.dateCheckout)}`,
          cols.dates + 4,
          y + 5,
          { width: 100 },
        );
      doc
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.ink)
        .text(String(b.nuits), cols.nights, y + 5, {
          width: 30,
          align: 'center',
        });
      doc.font('Helvetica-Bold').text(formatPdfMoney(b.montantTtc), cols.amount, y + 5, {
        width: contentW - (cols.amount - marginX) - 6,
        align: 'right',
      });
      y += 19;
    });

    doc
      .moveTo(marginX, y + 2)
      .lineTo(marginX + contentW, y + 2)
      .lineWidth(0.8)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    y += 14;

    if (y > doc.page.height - 195) {
      doc.addPage();
      y = drawMakarimHeader(doc, hotel, {
        docTitle,
        docNumber: `Total — ${group.code}`,
        docDate: formatPdfDate(invoice.createdAt),
      });
    }

    const leftW = contentW * 0.48;
    const rightW = contentW * 0.48;
    const rightX = marginX + contentW - rightW;

    doc
      .roundedRect(marginX, y, leftW, 74, 6)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.gold)
      .text('ARRÊTÉ DE LA FACTURE NOMINATIVE', marginX + 12, y + 10);
    doc
      .font('Helvetica-Oblique')
      .fontSize(8.8)
      .fillColor(MAKARIM_PDF.ink)
      .text(
        `Arrêtée la présente facture nominative à la somme de : ${montantEnLettres(invoice.montantTotal)}.`,
        marginX + 12,
        y + 24,
        { width: leftW - 24 },
      );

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

    doc.roundedRect(rightX, fy, rightW, 26, 5).fill(MAKARIM_PDF.navy);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(MAKARIM_PDF.white)
      .text(
        `Total TTC : ${formatPdfMoney(invoice.montantTotal)}`,
        rightX + 10,
        fy + 7,
        { width: rightW - 20, align: 'right' },
      );

    const sigY = Math.max(y + 92, fy + 40);
    if (sigY < doc.page.height - 95) {
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.muted)
        .text('Cachet et signature de la Direction', rightX, sigY, {
          width: rightW,
          align: 'right',
        });
    }

    drawMakarimFootersOnAllPages(doc, hotel);
    doc.end();
  });
}
