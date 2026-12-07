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

// Entrée volontairement à plat — utilitaire pur, sans dépendance au client
// Prisma, testable isolément (Lot B1 + Refonte Gabarit Marketing Makarim).
export interface InvoicePdfLigne {
  libelle: string;
  montant: string;
  tauxTva?: string;
  annulee: boolean;
  type: string;
}

export type InvoicePdfFormat = 'DETAILLEE' | 'SYNTHETIQUE' | 'PROFORMA';

export interface InvoicePdfData {
  hotel: {
    raisonSociale: string;
    adresse: string;
    ice: string;
    identifiantFiscal: string;
    rc: string;
    cnss?: string | null;
    patente?: string | null;
    telephone?: string | null;
    fax?: string | null;
    email?: string | null;
    siteWeb?: string | null;
    categorieEtoiles: number;
    logoUrl?: string | null;
  };
  guest: {
    nom: string;
    prenom: string;
    email: string | null;
  };
  stay: {
    id: number;
    roomNumero: string;
    roomTypeNom: string;
    dateCheckin?: Date | null;
    dateCheckout?: Date | null;
    nbAdultes?: number | null;
    nbEnfants?: number | null;
  };
  invoice: {
    numero: string;
    createdAt: Date;
    montantTotal: string;
    totalHt?: string;
    totalTva10?: string;
    totalTva20?: string;
    totalTaxes?: string;
    printCount?: number;
    typeFacture?: InvoicePdfFormat;
    clientIce?: string | null;
    statut: string;
  };
  lignes: InvoicePdfLigne[];
  format?: InvoicePdfFormat;
}

function buildSyntheticRows(lignes: InvoicePdfLigne[]) {
  const buckets = [
    { key: 'HEB', label: 'Hébergement (TVA 10 %)', tva: '10 %', amount: 0 },
    {
      key: 'RESTO',
      label: 'Restauration & Repas (TVA 10 %)',
      tva: '10 %',
      amount: 0,
    },
    {
      key: 'EXTRA',
      label: 'Extras & Services annexes (TVA 20 %)',
      tva: '20 %',
      amount: 0,
    },
    {
      key: 'TAXES',
      label: 'Taxes statutaires — TPT & Taxe de séjour (0 % TVA)',
      tva: '0 %',
      amount: 0,
    },
  ];
  for (const l of lignes) {
    if (l.annulee || l.type === 'PAIEMENT') continue;
    const val = Number(l.montant);
    if (l.type === 'HEBERGEMENT' || l.type === 'AJUSTEMENT_HAUSSE') {
      buckets[0].amount += val;
    } else if (l.type === 'AJUSTEMENT_BAISSE') {
      buckets[0].amount -= val;
    } else if (l.type === 'RESTAURANT') {
      buckets[1].amount += val;
    } else if (l.type === 'EXTRA') {
      buckets[2].amount += val;
    } else if (l.type === 'TAXE_SEJOUR') {
      buckets[3].amount += val;
    }
  }
  return buckets.filter((b) => Math.abs(b.amount) > 0.0001);
}

// Gabarit PDF Marketing Hôtel Makarim — conforme CGI Art. 145 Maroc.
// Mise en page maîtrisée : 1 page standard, pagination multi-pages propre avec
// répétition d'en-tête de tableau et pied de page numéroté si long séjour.
export function buildInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { hotel, guest, stay, invoice, lignes } = data;
    const format: InvoicePdfFormat =
      data.format ?? invoice.typeFacture ?? 'DETAILLEE';
    const isDuplicate = (invoice.printCount ?? 0) > 1;
    const isProforma = format === 'PROFORMA';
    const isCancelled = invoice.statut === 'ANNULEE_PAR_AVOIR';

    const marginX = 40;
    const contentW = doc.page.width - marginX * 2;

    if (isProforma) {
      drawWatermark(doc, 'PRO-FORMA');
    } else if (isCancelled) {
      drawWatermark(doc, 'ANNULÉE');
    } else if (isDuplicate) {
      drawWatermark(doc, 'DUPLICATA');
    }

    const docTitle = isProforma
      ? `FACTURE PRO-FORMA ${invoice.numero}`
      : `FACTURE ${invoice.numero}`;
    const badgeText = isCancelled
      ? 'ANNULÉE PAR AVOIR'
      : isProforma
        ? 'Document non comptable'
        : isDuplicate
          ? `DUPLICATA (Impression n°${invoice.printCount})`
          : 'ORIGINAL';
    const badgeColor = isCancelled
      ? '#FCA5A5'
      : isDuplicate
        ? '#FCD34D'
        : MAKARIM_PDF.goldLight;

    let y = drawMakarimHeader(doc, hotel, {
      docTitle,
      docNumber: `Réf. séjour #${stay.id}`,
      docDate: formatPdfDate(invoice.createdAt),
      badgeText,
      badgeColor,
    });

    // Cartes côte à côte : Facturé à (gauche) | Détails du Séjour (droite)
    const colGap = 14;
    const boxW = (contentW - colGap) / 2;
    const boxH = 82;

    // Carte Client
    doc
      .roundedRect(marginX, y, boxW, boxH, 6)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.gold)
      .text('FACTURÉ À', marginX + 12, y + 10);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(MAKARIM_PDF.ink)
      .text(`${guest.prenom} ${guest.nom}`, marginX + 12, y + 23, {
        width: boxW - 24,
      });
    doc.font('Helvetica').fontSize(8.5).fillColor(MAKARIM_PDF.muted);
    let cy = y + 39;
    if (guest.email) {
      doc.text(`Email : ${guest.email}`, marginX + 12, cy, {
        width: boxW - 24,
      });
      cy += 13;
    }
    if (invoice.clientIce) {
      doc
        .font('Helvetica-Bold')
        .fillColor(MAKARIM_PDF.navy)
        .text(`ICE Client : ${invoice.clientIce}`, marginX + 12, cy, {
          width: boxW - 24,
        });
    }

    // Carte Séjour
    const rightBoxX = marginX + boxW + colGap;
    doc
      .roundedRect(rightBoxX, y, boxW, boxH, 6)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.gold)
      .text('DÉTAILS DU SÉJOUR', rightBoxX + 12, y + 10);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(MAKARIM_PDF.ink)
      .text(
        `Chambre ${stay.roomNumero} — ${stay.roomTypeNom}`,
        rightBoxX + 12,
        y + 23,
        { width: boxW - 24 },
      );
    doc.font('Helvetica').fontSize(8.5).fillColor(MAKARIM_PDF.muted);
    let sy = y + 39;
    if (stay.dateCheckin || stay.dateCheckout) {
      const periode = [
        stay.dateCheckin ? `Du ${formatPdfDate(stay.dateCheckin)}` : null,
        stay.dateCheckout ? `au ${formatPdfDate(stay.dateCheckout)}` : null,
      ]
        .filter(Boolean)
        .join(' ');
      if (periode) {
        doc.text(`Période : ${periode}`, rightBoxX + 12, sy, {
          width: boxW - 24,
        });
        sy += 13;
      }
    }
    if (stay.nbAdultes != null) {
      const occ =
        stay.nbEnfants && stay.nbEnfants > 0
          ? `${stay.nbAdultes} adulte(s), ${stay.nbEnfants} enfant(s)`
          : `${stay.nbAdultes} adulte(s)`;
      doc.text(`Occupation : ${occ}`, rightBoxX + 12, sy, {
        width: boxW - 24,
      });
    }

    y += boxH + 18;

    // Titre du tableau des prestations
    const tableTitle =
      format === 'SYNTHETIQUE'
        ? 'Synthèse des prestations par nature fiscale'
        : 'Détail des prestations';
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(MAKARIM_PDF.navy)
      .text(tableTitle, marginX, y);
    y += 16;

    const colLabelW = contentW - 180;
    const colTvaX = marginX + colLabelW;
    const colTvaW = 70;
    const colAmtX = colTvaX + colTvaW;
    const colAmtW = 110;

    const drawTableHeader = (topY: number) => {
      doc
        .roundedRect(marginX, topY, contentW, 22, 4)
        .fill(MAKARIM_PDF.navy);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MAKARIM_PDF.white);
      doc.text('Désignation', marginX + 10, topY + 7, { width: colLabelW - 14 });
      doc.text('TVA', colTvaX, topY + 7, { width: colTvaW, align: 'center' });
      doc.text('Montant TTC', colAmtX, topY + 7, {
        width: colAmtW - 10,
        align: 'right',
      });
      return topY + 24;
    };

    y = drawTableHeader(y);

    const lignesPrestations = lignes.filter(
      (l) => !l.annulee && l.type !== 'PAIEMENT',
    );

    const rowsToRender =
      format === 'SYNTHETIQUE'
        ? buildSyntheticRows(lignesPrestations).map((item) => ({
            label: item.label,
            tva: item.tva,
            amountText: formatPdfMoney(item.amount),
          }))
        : lignesPrestations.map((ligne) => {
            const signe = ligne.type === 'AJUSTEMENT_BAISSE' ? '-' : '';
            const tva =
              ligne.type === 'TAXE_SEJOUR'
                ? '0 %'
                : ligne.tauxTva && Number(ligne.tauxTva) > 0
                  ? `${Number(ligne.tauxTva).toFixed(0)} %`
                  : '—';
            return {
              label: ligne.libelle,
              tva,
              amountText: `${signe}${Number(ligne.montant).toFixed(2)} MAD`,
            };
          });

    rowsToRender.forEach((r, idx) => {
      if (y > doc.page.height - 210) {
        doc.addPage();
        y = drawMakarimHeader(doc, hotel, {
          docTitle,
          docNumber: `Suite — Séjour #${stay.id}`,
          docDate: formatPdfDate(invoice.createdAt),
        });
        y = drawTableHeader(y);
      }
      if (idx % 2 === 1) {
        doc.rect(marginX, y, contentW, 20).fill(MAKARIM_PDF.ivory);
      }
      doc.font('Helvetica').fontSize(9).fillColor(MAKARIM_PDF.ink);
      doc.text(r.label, marginX + 10, y + 6, {
        width: colLabelW - 14,
        ellipsis: true,
      });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.muted)
        .text(r.tva, colTvaX, y + 6, { width: colTvaW, align: 'center' });
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(MAKARIM_PDF.ink)
        .text(r.amountText, colAmtX, y + 6, {
          width: colAmtW - 10,
          align: 'right',
        });
      y += 20;
    });

    // Ligne de fin de tableau
    doc
      .moveTo(marginX, y + 2)
      .lineTo(marginX + contentW, y + 2)
      .lineWidth(0.8)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    y += 14;

    // Vérification de place pour le bloc totaux + arrêté en lettres
    if (y > doc.page.height - 210) {
      doc.addPage();
      y = drawMakarimHeader(doc, hotel, {
        docTitle,
        docNumber: `Récapitulatif — Séjour #${stay.id}`,
        docDate: formatPdfDate(invoice.createdAt),
      });
    }

    const totalTTC = Number(invoice.montantTotal);
    const totalHt = Number(invoice.totalHt ?? 0);
    const totalTva10 = Number(invoice.totalTva10 ?? 0);
    const totalTva20 = Number(invoice.totalTva20 ?? 0);
    const totalTaxes = Number(invoice.totalTaxes ?? 0);
    const hasBreakdown =
      totalHt > 0 || totalTva10 > 0 || totalTva20 > 0 || totalTaxes > 0;

    const dejaRegle = lignes
      .filter((l) => !l.annulee && l.type === 'PAIEMENT')
      .reduce((acc, l) => acc + Number(l.montant), 0);
    const resteAPayer = Math.max(0, totalTTC - dejaRegle);
    const creditClient = Math.max(0, dejaRegle - totalTTC);

    // Colonne gauche : Arrêté en lettres + signature
    const leftSummaryW = contentW * 0.48;
    const rightSummaryW = contentW * 0.48;
    const rightSummaryX = marginX + contentW - rightSummaryW;

    doc
      .roundedRect(marginX, y, leftSummaryW, 78, 6)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.gold)
      .text('ARRÊTÉ DE LA PRÉSENTE FACTURE', marginX + 12, y + 10);
    doc
      .font('Helvetica-Oblique')
      .fontSize(9)
      .fillColor(MAKARIM_PDF.ink)
      .text(
        `Arrêtée la présente facture à la somme de : ${montantEnLettres(totalTTC)}.`,
        marginX + 12,
        y + 24,
        { width: leftSummaryW - 24 },
      );

    // Colonne droite : Encadré fiscal CGI Art. 145
    let fy = y;
    if (hasBreakdown) {
      doc.font('Helvetica').fontSize(8.5).fillColor(MAKARIM_PDF.muted);
      doc.text(`Total HT : ${formatPdfMoney(totalHt)}`, rightSummaryX, fy, {
        width: rightSummaryW,
        align: 'right',
      });
      fy += 13;
      if (totalTva10 > 0) {
        doc.text(
          `TVA 10 % (Hébergement & Restauration) : ${formatPdfMoney(totalTva10)}`,
          rightSummaryX,
          fy,
          { width: rightSummaryW, align: 'right' },
        );
        fy += 13;
      }
      if (totalTva20 > 0) {
        doc.text(
          `TVA 20 % (Extras & Services) : ${formatPdfMoney(totalTva20)}`,
          rightSummaryX,
          fy,
          { width: rightSummaryW, align: 'right' },
        );
        fy += 13;
      }
      if (totalTaxes > 0) {
        doc.text(
          `Taxes statutaires TPT + TS (0 % TVA) : ${formatPdfMoney(totalTaxes)}`,
          rightSummaryX,
          fy,
          { width: rightSummaryW, align: 'right' },
        );
        fy += 15;
      }
    }

    // Bandeau TOTAL TTC Bleu Logo Makarim
    doc
      .roundedRect(rightSummaryX, fy, rightSummaryW, 26, 5)
      .fill(MAKARIM_PDF.navy);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(MAKARIM_PDF.white)
      .text(
        `Total TTC : ${formatPdfMoney(totalTTC)}`,
        rightSummaryX + 10,
        fy + 7,
        { width: rightSummaryW - 20, align: 'right' },
      );
    fy += 32;

    if (dejaRegle > 0) {
      doc.font('Helvetica').fontSize(9).fillColor(MAKARIM_PDF.success);
      doc.text(
        `Déjà réglé : ${formatPdfMoney(dejaRegle)}`,
        rightSummaryX,
        fy,
        { width: rightSummaryW, align: 'right' },
      );
      fy += 14;
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(resteAPayer > 0 ? MAKARIM_PDF.warning : MAKARIM_PDF.ink);
      doc.text(
        `Reste à payer : ${formatPdfMoney(resteAPayer)}`,
        rightSummaryX,
        fy,
        { width: rightSummaryW, align: 'right' },
      );
      fy += 14;
      if (creditClient > 0) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor(MAKARIM_PDF.navy);
        doc.text(
          `Crédit client / Trop-perçu : ${formatPdfMoney(creditClient)}`,
          rightSummaryX,
          fy,
          { width: rightSummaryW, align: 'right' },
        );
        fy += 14;
      }
    }

    // Zone Cachet & Signature
    const sigY = Math.max(y + 92, fy + 16);
    if (sigY < doc.page.height - 95) {
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.muted)
        .text('Cachet et signature de la Direction', rightSummaryX, sigY, {
          width: rightSummaryW,
          align: 'right',
        });
    }

    drawMakarimFootersOnAllPages(doc, hotel);
    doc.end();
  });
}
