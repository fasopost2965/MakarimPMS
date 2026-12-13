import PDFDocument from 'pdfkit';
import { montantEnLettres } from '../../../common/fiscal/montant-en-lettres';
import {
  drawPalaceFootersOnAllPages,
  drawPalaceLetterhead,
  drawWatermark,
  formatPdfDate,
  formatPdfMoney,
  MAKARIM_PDF,
} from '../../../common/pdf/makarim-pdf-theme';

// Entrée volontairement à plat — utilitaire pur, sans dépendance au client
// Prisma, testable isolément (Lot B1 + Gabarit Palace / Grand Hôtel).
export interface InvoicePdfLigne {
  libelle: string;
  montant: string;
  tauxTva?: string;
  annulee: boolean;
  type: string;
  createdAt?: Date | null;
}

export type InvoicePdfFormat = 'DETAILLEE' | 'SYNTHETIQUE' | 'PROFORMA';

export interface InvoicePdfPayment {
  date: Date;
  moyen: string;
  montant: string;
}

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
  payments?: InvoicePdfPayment[];
  format?: InvoicePdfFormat;
}

function paymentMethodLabel(moyen: string): string {
  switch (moyen) {
    case 'ESPECES':
      return 'Espèces';
    case 'CARTE':
    case 'CARTE_BANCAIRE':
      return 'Carte Bancaire (TPE)';
    case 'VIREMENT':
      return 'Virement bancaire';
    case 'CHEQUE':
      return 'Chèque';
    case 'MOBILE':
      return 'Paiement mobile';
    default:
      return moyen;
  }
}

function categoryLabel(type: string): string {
  switch (type) {
    case 'HEBERGEMENT':
      return 'Hébergement';
    case 'RESTAURANT':
      return 'Restauration';
    case 'EXTRA':
      return 'Services & Extras';
    case 'TAXE_SEJOUR':
      return 'Taxe de séjour';
    case 'AJUSTEMENT_HAUSSE':
    case 'AJUSTEMENT_BAISSE':
      return 'Ajustement';
    default:
      return 'Prestation';
  }
}

function computeNights(
  checkin?: Date | null,
  checkout?: Date | null,
): number | null {
  if (!checkin || !checkout) return null;
  const ms = checkout.getTime() - checkin.getTime();
  if (ms <= 0) return 1;
  return Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
}

function buildSyntheticRows(lignes: InvoicePdfLigne[]) {
  const buckets = [
    {
      key: 'HEB',
      category: 'Hébergement',
      label: 'Hébergement (TVA 10 %)',
      tva: '10 %',
      amount: 0,
    },
    {
      key: 'RESTO',
      category: 'Restauration',
      label: 'Restauration & Repas (TVA 10 %)',
      tva: '10 %',
      amount: 0,
    },
    {
      key: 'EXTRA',
      category: 'Services & Extras',
      label: 'Extras & Services annexes (TVA 20 %)',
      tva: '20 %',
      amount: 0,
    },
    {
      key: 'TAXES',
      category: 'Taxes légales',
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

// Gabarit PDF Palace / Grand Hôtel International (standard Émirats / Jumeirah / Four Seasons)
// conforme CGI Art. 145 Maroc :
// - En-tête papeterie blanc gravé, filets or & bleu royal, blason officiel et étoiles or
// - Grille Folio Hôtelier 2 colonnes (Client | Chambre, Arrivée, Départ, Nuits, Occupants, Folio)
// - Journal des prestations chronologique (Date | Catégorie | Désignation | TVA | Montant TTC)
// - Ventilation fiscale CGI Art. 145 + Arrêté en lettres + Récapitulatif & Solde
// - Clause & double signature (Client + Direction) + Pied de page Palace numéroté
export function buildInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 42,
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

    const marginX = 42;
    const contentW = doc.page.width - marginX * 2;

    const watermarkText = isProforma
      ? 'PRO-FORMA'
      : isCancelled
        ? 'ANNULÉE'
        : isDuplicate
          ? 'DUPLICATA'
          : null;

    if (watermarkText) {
      drawWatermark(doc, watermarkText);
    }

    const docTitle = isProforma
      ? `FACTURE PRO-FORMA ${invoice.numero}`
      : `FACTURE ${invoice.numero}`;
    const docSubtitle = isProforma
      ? 'PRO-FORMA FOLIO  ·  ESTIMATION DE SÉJOUR'
      : 'TAX INVOICE  ·  NOTE DE SÉJOUR HÔTELIÈRE (GUEST FOLIO)';
    const badgeText = isCancelled
      ? 'ANNULÉE PAR AVOIR'
      : isProforma
        ? 'Document non comptable'
        : isDuplicate
          ? `DUPLICATA (Impression n°${invoice.printCount})`
          : 'ORIGINAL';
    const badgeTone = isCancelled
      ? 'danger'
      : isProforma
        ? 'warning'
        : isDuplicate
          ? 'warning'
          : 'gold';

    let y = drawPalaceLetterhead(doc, hotel, {
      docTitle,
      docSubtitle,
      docDate: formatPdfDate(invoice.createdAt),
      badgeText,
      badgeTone,
    });

    // -------------------------------------------------------------------------
    // GRILLE FOLIO HÔTELIER 2 COLONNES (standard Opera / Jumeirah / Address)
    // -------------------------------------------------------------------------
    const midX = marginX + contentW * 0.48;
    const leftW = midX - marginX;
    const rightW = marginX + contentW - midX;

    // Pré-calcul des métadonnées séjour pour dimensionner gridH sans chevauchement
    const nights = computeNights(stay.dateCheckin, stay.dateCheckout);
    const occText =
      stay.nbAdultes != null
        ? stay.nbEnfants && stay.nbEnfants > 0
          ? `${stay.nbAdultes} adulte(s), ${stay.nbEnfants} enfant(s)`
          : `${stay.nbAdultes} adulte(s)`
        : '—';

    const stayRows: Array<[string, string]> = [
      ['Chambre / Room', `${stay.roomNumero} — ${stay.roomTypeNom}`],
      [
        'Arrivée / Arrival',
        stay.dateCheckin ? formatPdfDate(stay.dateCheckin) : '—',
      ],
      [
        'Départ / Departure',
        stay.dateCheckout
          ? `${formatPdfDate(stay.dateCheckout)}${nights ? `  (${nights} nuit${nights > 1 ? 's' : ''})` : ''}`
          : '—',
      ],
      ['Occupants / Guests', occText],
      ['N° Folio / Séjour', `#${stay.id}`],
    ];

    const labelColW = 94;
    const valColX = midX + 10 + labelColW;
    const valColW = rightW - 20 - labelColW;

    doc.font('Helvetica-Bold').fontSize(8);
    const stayRowHeights = stayRows.map(([, v]) =>
      Math.max(13.5, Math.ceil(doc.heightOfString(v, { width: valColW })) + 4),
    );
    const totalStayRowsH = stayRowHeights.reduce((sum, h) => sum + h, 0);
    const gridH = Math.max(98, 25 + totalStayRowsH + 8);

    // Cadre rectangulaire à filets fins
    doc
      .rect(marginX, y, contentW, gridH)
      .lineWidth(0.6)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    // Séparateur vertical central
    doc
      .moveTo(midX, y)
      .lineTo(midX, y + gridH)
      .lineWidth(0.6)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();

    // Bandeau titre discret dans la grille
    doc.rect(marginX + 0.5, y + 0.5, contentW - 1, 18).fill(MAKARIM_PDF.sand);
    doc
      .moveTo(marginX, y + 18.5)
      .lineTo(marginX + contentW, y + 18.5)
      .lineWidth(0.5)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();

    doc
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .fillColor(MAKARIM_PDF.navy)
      .text('CLIENT  /  GUEST INFORMATION', marginX + 10, y + 6, {
        width: leftW - 20,
        characterSpacing: 0.6,
        lineBreak: false,
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .fillColor(MAKARIM_PDF.navy)
      .text('DÉTAILS DU SÉJOUR  /  STAY FOLIO', midX + 10, y + 6, {
        width: rightW - 20,
        characterSpacing: 0.6,
        lineBreak: false,
      });

    // Colonne gauche : Identité client / entreprise
    const guestFullName = `${guest.prenom} ${guest.nom}`.trim();
    let ly = y + 26;
    doc
      .font('Times-Bold')
      .fontSize(12)
      .fillColor(MAKARIM_PDF.ink)
      .text(guestFullName, marginX + 10, ly, {
        width: leftW - 20,
        ellipsis: true,
        lineBreak: false,
      });
    ly += 17;

    doc.font('Helvetica').fontSize(8.2).fillColor(MAKARIM_PDF.muted);
    if (guest.email) {
      doc.text(guest.email, marginX + 10, ly, {
        width: leftW - 20,
        ellipsis: true,
        lineBreak: false,
      });
      ly += 13;
    }
    if (invoice.clientIce) {
      doc
        .font('Helvetica-Bold')
        .fontSize(8.2)
        .fillColor(MAKARIM_PDF.navy)
        .text(`ICE Client : ${invoice.clientIce}`, marginX + 10, ly, {
          width: leftW - 20,
          lineBreak: false,
        });
      ly += 13;
    }
    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        'Devise / Currency : MAD (Dirham Marocain)',
        marginX + 10,
        y + gridH - 15,
        {
          width: leftW - 20,
          lineBreak: false,
        },
      );

    // Colonne droite : Métadonnées tabulaires hôtelières (hauteurs dynamiques)
    let ry = y + 25;
    stayRows.forEach(([k, v], i) => {
      doc
        .font('Helvetica')
        .fontSize(7.8)
        .fillColor(MAKARIM_PDF.muted)
        .text(k, midX + 10, ry, { width: labelColW, lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(MAKARIM_PDF.ink)
        .text(v, valColX, ry, {
          width: valColW,
          align: 'right',
        });
      ry += stayRowHeights[i];
    });

    y += gridH + 16;

    // -------------------------------------------------------------------------
    // JOURNAL DES PRESTATIONS (FOLIO LEDGER)
    // -------------------------------------------------------------------------
    const tableTitle =
      format === 'SYNTHETIQUE'
        ? 'Synthèse des prestations par nature fiscale'
        : 'Détail des prestations  /  Folio Charges';
    doc
      .font('Times-Bold')
      .fontSize(10.5)
      .fillColor(MAKARIM_PDF.navy)
      .text(tableTitle, marginX, y, { lineBreak: false });
    y += 16;

    // Colonnes hôtelières : Date | Catégorie | Désignation | TVA | Montant TTC
    const colDateW = 58;
    const colCatW = 86;
    const colTvaW = 42;
    const colAmtW = 94;
    const colDescW = contentW - colDateW - colCatW - colTvaW - colAmtW;

    const colDateX = marginX;
    const colCatX = colDateX + colDateW;
    const colDescX = colCatX + colCatW;
    const colTvaX = colDescX + colDescW;
    const colAmtX = colTvaX + colTvaW;

    const drawTableHeader = (topY: number) => {
      const headerH = 22;
      doc.rect(marginX, topY, contentW, headerH).fill(MAKARIM_PDF.sand);
      doc
        .moveTo(marginX, topY)
        .lineTo(marginX + contentW, topY)
        .lineWidth(1.2)
        .strokeColor(MAKARIM_PDF.navy)
        .stroke();
      doc
        .moveTo(marginX, topY + headerH)
        .lineTo(marginX + contentW, topY + headerH)
        .lineWidth(0.8)
        .strokeColor(MAKARIM_PDF.gold)
        .stroke();

      doc.font('Helvetica-Bold').fontSize(7.6).fillColor(MAKARIM_PDF.navy);
      doc.text('DATE', colDateX + 6, topY + 7, {
        width: colDateW - 8,
        lineBreak: false,
      });
      doc.text('CATÉGORIE', colCatX + 4, topY + 7, {
        width: colCatW - 6,
        lineBreak: false,
      });
      doc.text('DÉSIGNATION / DESCRIPTION', colDescX + 4, topY + 7, {
        width: colDescW - 8,
        lineBreak: false,
      });
      doc.text('TVA', colTvaX, topY + 7, {
        width: colTvaW,
        align: 'center',
        lineBreak: false,
      });
      doc.text('MONTANT TTC', colAmtX, topY + 7, {
        width: colAmtW - 6,
        align: 'right',
        lineBreak: false,
      });
      return topY + headerH + 2;
    };

    y = drawTableHeader(y);

    // UX-001E : les lignes PAIEMENT sont strictement exclues du tableau des prestations
    const lignesPrestations = lignes.filter(
      (l) => !l.annulee && l.type !== 'PAIEMENT',
    );

    const rowsToRender =
      format === 'SYNTHETIQUE'
        ? buildSyntheticRows(lignesPrestations).map((item) => ({
            date: formatPdfDate(invoice.createdAt),
            category: item.category,
            label: item.label,
            tva: item.tva,
            amountText: formatPdfMoney(item.amount),
          }))
        : lignesPrestations.map((ligne) => {
            const signe = ligne.type === 'AJUSTEMENT_BAISSE' ? '-' : '';
            const cleanLabel = ligne.libelle
              .replace(/\bTAXE_SEJOUR\b/g, 'Taxe de séjour')
              .replace(/\bTVA_HEBERGEMENT\b/g, 'TVA hébergement')
              .replace(/\bTVA_RESTAURATION\b/g, 'TVA restauration')
              .replace(/\bTVA_ANNEXE\b/g, 'TVA services');
            const tva =
              ligne.type === 'TAXE_SEJOUR'
                ? '0 %'
                : ligne.tauxTva && Number(ligne.tauxTva) > 0
                  ? `${Number(ligne.tauxTva).toFixed(0)} %`
                  : ligne.type === 'EXTRA'
                    ? '20 %'
                    : ligne.type === 'HEBERGEMENT' ||
                        ligne.type === 'RESTAURANT' ||
                        ligne.type === 'AJUSTEMENT_HAUSSE' ||
                        ligne.type === 'AJUSTEMENT_BAISSE'
                      ? '10 %'
                      : '—';
            return {
              date: formatPdfDate(ligne.createdAt ?? invoice.createdAt),
              category: categoryLabel(ligne.type),
              label: cleanLabel,
              tva,
              amountText: `${signe}${Number(ligne.montant).toFixed(2)} MAD`,
            };
          });

    rowsToRender.forEach((r, idx) => {
      doc.font('Helvetica').fontSize(8.5);
      const descH = doc.heightOfString(r.label, { width: colDescW - 8 });
      const currentRowH = Math.max(20, Math.ceil(descH) + 10);

      if (y + currentRowH > doc.page.height - 235) {
        doc.addPage();
        if (watermarkText) drawWatermark(doc, watermarkText);
        y = drawPalaceLetterhead(doc, hotel, {
          docTitle,
          docSubtitle: `SUITE DU FOLIO #${stay.id}`,
          docDate: formatPdfDate(invoice.createdAt),
          badgeText,
          badgeTone,
          compact: true,
        });
        y = drawTableHeader(y);
      }

      if (idx % 2 === 1) {
        doc.rect(marginX, y, contentW, currentRowH).fill(MAKARIM_PDF.ivory);
      }

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(MAKARIM_PDF.muted)
        .text(r.date, colDateX + 6, y + 6, {
          width: colDateW - 8,
          lineBreak: false,
        });
      doc
        .font('Helvetica')
        .fontSize(7.8)
        .fillColor(MAKARIM_PDF.muted)
        .text(r.category, colCatX + 4, y + 6, {
          width: colCatW - 6,
          ellipsis: true,
          lineBreak: false,
        });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.ink)
        .text(r.label, colDescX + 4, y + 5.5, {
          width: colDescW - 8,
        });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(MAKARIM_PDF.muted)
        .text(r.tva, colTvaX, y + 6, {
          width: colTvaW,
          align: 'center',
          lineBreak: false,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.ink)
        .text(r.amountText, colAmtX, y + 5.5, {
          width: colAmtW - 6,
          align: 'right',
          lineBreak: false,
        });

      // Filet horizontal ultra-fin sous la ligne
      doc
        .moveTo(marginX, y + currentRowH)
        .lineTo(marginX + contentW, y + currentRowH)
        .lineWidth(0.35)
        .strokeColor('#EAE4D7')
        .stroke();

      y += currentRowH;
    });

    // Filet de clôture du tableau
    doc
      .moveTo(marginX, y)
      .lineTo(marginX + contentW, y)
      .lineWidth(1)
      .strokeColor(MAKARIM_PDF.navy)
      .stroke();
    y += 16;

    // Vérification de place pour le bloc totaux + ventilation + signatures
    if (y > doc.page.height - 245) {
      doc.addPage();
      if (watermarkText) drawWatermark(doc, watermarkText);
      y = drawPalaceLetterhead(doc, hotel, {
        docTitle,
        docSubtitle: `RÉCAPITULATIF DU FOLIO #${stay.id}`,
        docDate: formatPdfDate(invoice.createdAt),
        badgeText,
        badgeTone,
        compact: true,
      });
    }

    // -------------------------------------------------------------------------
    // BLOC INFÉRIEUR : VENTILATION FISCALE & ARRÊTÉ (G) | RÉCAPITULATIF & SOLDE (D)
    // -------------------------------------------------------------------------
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

    const gap = 16;
    const leftSummaryW = contentW * 0.52;
    const rightSummaryW = contentW - leftSummaryW - gap;
    const rightSummaryX = marginX + leftSummaryW + gap;

    // --- COLONNE GAUCHE : Ventilation fiscale CGI Art. 145 + Arrêté en lettres ---
    let leftY = y;

    if (hasBreakdown) {
      let baseTva10 = 0;
      let baseTva20 = 0;
      if (totalTva10 > 0 && totalTva20 > 0) {
        baseTva20 = Math.round((totalTva20 / 0.2) * 100) / 100;
        baseTva10 = Math.max(0, Math.round((totalHt - baseTva20) * 100) / 100);
      } else if (totalTva10 > 0) {
        baseTva10 =
          totalHt > 0 ? totalHt : Math.round((totalTva10 / 0.1) * 100) / 100;
      } else if (totalTva20 > 0) {
        baseTva20 =
          totalHt > 0 ? totalHt : Math.round((totalTva20 / 0.2) * 100) / 100;
      }

      const taxTableRows: Array<{
        nature: string;
        baseHt: string;
        taxe: string;
      }> = [];
      if (totalTva10 > 0) {
        taxTableRows.push({
          nature: 'TVA 10 % (Héberg. / Resto)',
          baseHt: formatPdfMoney(baseTva10),
          taxe: formatPdfMoney(totalTva10),
        });
      }
      if (totalTva20 > 0) {
        taxTableRows.push({
          nature: 'TVA 20 % (Extras / Services)',
          baseHt: formatPdfMoney(baseTva20),
          taxe: formatPdfMoney(totalTva20),
        });
      }
      if (totalTaxes > 0) {
        taxTableRows.push({
          nature: 'Taxes TPT + TS (0 % TVA)',
          baseHt: '—',
          taxe: formatPdfMoney(totalTaxes),
        });
      }

      const taxBoxH = 32 + taxTableRows.length * 14 + 20;
      doc
        .rect(marginX, leftY, leftSummaryW, taxBoxH)
        .lineWidth(0.5)
        .strokeColor(MAKARIM_PDF.border)
        .stroke();
      doc
        .rect(marginX + 0.5, leftY + 0.5, leftSummaryW - 1, 16)
        .fill(MAKARIM_PDF.sand);
      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor(MAKARIM_PDF.navy)
        .text('VENTILATION FISCALE  ·  CGI ART. 145', marginX + 8, leftY + 5, {
          width: leftSummaryW - 16,
          characterSpacing: 0.5,
          lineBreak: false,
        });

      // Sous-en-tête colonnes du tableau fiscal
      const colNatW = leftSummaryW - 142;
      const colBaseX = marginX + colNatW;
      const colBaseW = 66;
      const colTaxX = colBaseX + colBaseW;
      const colTaxW = 68;
      const subHeaderY = leftY + 20;
      doc.font('Helvetica-Bold').fontSize(6.8).fillColor(MAKARIM_PDF.muted);
      doc.text('Taux / Nature', marginX + 8, subHeaderY, {
        width: colNatW - 10,
        lineBreak: false,
      });
      doc.text('Base HT', colBaseX, subHeaderY, {
        width: colBaseW,
        align: 'right',
        lineBreak: false,
      });
      doc.text('TVA / Taxe', colTaxX, subHeaderY, {
        width: colTaxW,
        align: 'right',
        lineBreak: false,
      });

      let ty = subHeaderY + 12;
      doc.font('Helvetica').fontSize(7.6).fillColor(MAKARIM_PDF.ink);
      for (const row of taxTableRows) {
        doc.text(row.nature, marginX + 8, ty, {
          width: colNatW - 10,
          ellipsis: true,
          lineBreak: false,
        });
        doc.text(row.baseHt, colBaseX, ty, {
          width: colBaseW,
          align: 'right',
          lineBreak: false,
        });
        doc.text(row.taxe, colTaxX, ty, {
          width: colTaxW,
          align: 'right',
          lineBreak: false,
        });
        ty += 14;
      }

      // Ligne de synthèse Total HT (exigée CGI Art. 145 + tests)
      doc
        .moveTo(marginX + 8, ty)
        .lineTo(marginX + leftSummaryW - 8, ty)
        .lineWidth(0.4)
        .strokeColor(MAKARIM_PDF.border)
        .stroke();
      doc
        .font('Helvetica-Bold')
        .fontSize(7.8)
        .fillColor(MAKARIM_PDF.navy)
        .text(`Total HT : ${formatPdfMoney(totalHt)}`, marginX + 8, ty + 4, {
          width: leftSummaryW - 16,
          align: 'right',
          lineBreak: false,
        });

      leftY += taxBoxH + 10;
    }

    // Cartouche sobre Arrêté en lettres
    const arreteH = 54;
    doc
      .rect(marginX, leftY, leftSummaryW, arreteH)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc.rect(marginX, leftY, 2.5, arreteH).fill(MAKARIM_PDF.gold);
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor(MAKARIM_PDF.gold)
      .text('ARRÊTÉ DE LA PRÉSENTE FACTURE', marginX + 10, leftY + 8, {
        width: leftSummaryW - 18,
        characterSpacing: 0.4,
        lineBreak: false,
      });
    doc
      .font('Times-Italic')
      .fontSize(9)
      .fillColor(MAKARIM_PDF.ink)
      .text(
        `Arrêtée la présente facture à la somme de : ${montantEnLettres(totalTTC)}.`,
        marginX + 10,
        leftY + 21,
        { width: leftSummaryW - 18 },
      );
    leftY += arreteH;

    // --- COLONNE DROITE : Encadré Récapitulatif Financier & Solde ---
    let fy = y;

    // Bandeau TOTAL TTC (Bleu Logo Makarim + filet Or à gauche)
    const totalBoxH = 30;
    doc
      .rect(rightSummaryX, fy, rightSummaryW, totalBoxH)
      .fill(MAKARIM_PDF.navy);
    doc.rect(rightSummaryX, fy, 3.5, totalBoxH).fill(MAKARIM_PDF.gold);
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(MAKARIM_PDF.white)
      .text(
        `Total TTC : ${formatPdfMoney(totalTTC)}`,
        rightSummaryX + 10,
        fy + 9.5,
        { width: rightSummaryW - 20, align: 'right', lineBreak: false },
      );
    fy += totalBoxH + 8;

    if (dejaRegle > 0) {
      const settleRowsCount = creditClient > 0 ? 3 : 2;
      const settleBoxH = 12 + settleRowsCount * 15;
      doc
        .rect(rightSummaryX, fy, rightSummaryW, settleBoxH)
        .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);

      let sy = fy + 8;
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.success)
        .text(
          `Déjà réglé : ${formatPdfMoney(dejaRegle)}`,
          rightSummaryX + 10,
          sy,
          { width: rightSummaryW - 20, align: 'right', lineBreak: false },
        );
      sy += 15;

      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(resteAPayer > 0 ? MAKARIM_PDF.warning : MAKARIM_PDF.ink)
        .text(
          `Reste à payer : ${formatPdfMoney(resteAPayer)}`,
          rightSummaryX + 10,
          sy,
          { width: rightSummaryW - 20, align: 'right', lineBreak: false },
        );
      sy += 15;

      if (creditClient > 0) {
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(MAKARIM_PDF.navy)
          .text(
            `Crédit client / Trop-perçu : ${formatPdfMoney(creditClient)}`,
            rightSummaryX + 10,
            sy,
            { width: rightSummaryW - 20, align: 'right', lineBreak: false },
          );
      }

      fy += settleBoxH + 8;

      // Tampon discret ACQUITTÉE si intégralement réglée
      if (resteAPayer === 0 && totalTTC > 0 && !isProforma && !isCancelled) {
        doc
          .rect(rightSummaryX + rightSummaryW - 110, fy, 110, 18)
          .lineWidth(0.8)
          .strokeColor(MAKARIM_PDF.success)
          .stroke();
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor(MAKARIM_PDF.success)
          .text(
            'ACQUITTÉE  ·  SETTLED',
            rightSummaryX + rightSummaryW - 110,
            fy + 5.5,
            { width: 110, align: 'center', lineBreak: false },
          );
        fy += 24;
      }
    }

    // Détail des modes de règlement (exigé corporate & DGI Maroc) si transmis
    const paymentsList = data.payments ?? [];
    if (paymentsList.length > 0) {
      const payBoxH = 20 + paymentsList.length * 13 + 4;
      doc
        .rect(rightSummaryX, fy, rightSummaryW, payBoxH)
        .lineWidth(0.5)
        .strokeColor(MAKARIM_PDF.border)
        .stroke();
      doc
        .rect(rightSummaryX + 0.5, fy + 0.5, rightSummaryW - 1, 15)
        .fill(MAKARIM_PDF.sand);
      doc
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .fillColor(MAKARIM_PDF.navy)
        .text('MODES DE RÈGLEMENT / PAYMENTS', rightSummaryX + 8, fy + 4.5, {
          width: rightSummaryW - 16,
          characterSpacing: 0.4,
          lineBreak: false,
        });

      let py = fy + 20;
      for (const p of paymentsList) {
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor(MAKARIM_PDF.muted)
          .text(
            `${formatPdfDate(p.date)} · ${paymentMethodLabel(p.moyen)}`,
            rightSummaryX + 8,
            py,
            { width: rightSummaryW - 82, ellipsis: true, lineBreak: false },
          );
        doc
          .font('Helvetica-Bold')
          .fontSize(7.6)
          .fillColor(MAKARIM_PDF.ink)
          .text(
            formatPdfMoney(Number(p.montant)),
            rightSummaryX + rightSummaryW - 76,
            py,
            {
              width: 68,
              align: 'right',
              lineBreak: false,
            },
          );
        py += 13;
      }
      fy += payBoxH + 8;
    }

    // -------------------------------------------------------------------------
    // ZONE SIGNATURES PALACE (saut de page propre si manque de place, jamais omis)
    // -------------------------------------------------------------------------
    let sigY = Math.max(leftY, fy) + 20;
    if (sigY > doc.page.height - 112) {
      doc.addPage();
      if (watermarkText) drawWatermark(doc, watermarkText);
      sigY = drawPalaceLetterhead(doc, hotel, {
        docTitle,
        docSubtitle: `SIGNATURES — FOLIO #${stay.id}`,
        docDate: formatPdfDate(invoice.createdAt),
        badgeText,
        badgeTone,
        compact: true,
      });
    }

    // Gauche : Signature du Client + Clause hôtelière internationale
    doc
      .font('Times-Italic')
      .fontSize(7.6)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        "Je reconnais l'exactitude des prestations portées sur la présente note de séjour.",
        marginX,
        sigY,
        { width: leftSummaryW },
      );
    doc
      .moveTo(marginX, sigY + 34)
      .lineTo(marginX + 175, sigY + 34)
      .lineWidth(0.5)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor(MAKARIM_PDF.muted)
      .text('Signature du Client / Guest Signature', marginX, sigY + 38, {
        width: 185,
        lineBreak: false,
      });

    // Droite : Cachet et signature de la Direction
    doc
      .moveTo(rightSummaryX + rightSummaryW - 175, sigY + 34)
      .lineTo(rightSummaryX + rightSummaryW, sigY + 34)
      .lineWidth(0.5)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor(MAKARIM_PDF.muted)
      .text('Cachet et signature de la Direction', rightSummaryX, sigY + 38, {
        width: rightSummaryW,
        align: 'right',
        lineBreak: false,
      });

    drawPalaceFootersOnAllPages(doc, hotel);
    doc.end();
  });
}
