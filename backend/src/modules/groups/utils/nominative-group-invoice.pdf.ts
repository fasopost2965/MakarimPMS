import PDFDocument from 'pdfkit';
import { montantEnLettres } from '../../../common/fiscal/montant-en-lettres';

// Lot B3 — Facture Nominative de Groupe avec CIN (administrations / marchés publics
// Maroc, CGI Art. 145). Utilitaire pur, sans dépendance Prisma, testable isolément.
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

function fmtDate(d: Date | null): string {
  if (!d) return '—';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function fmtMoney(v: number): string {
  return `${v.toFixed(2)} MAD`;
}

export function buildNominativeGroupInvoicePdf(
  data: NominativeGroupInvoicePdfData,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { hotel, group, invoice, beneficiaries } = data;

    if (invoice.isProforma) {
      doc.save();
      doc
        .rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] })
        .font('Helvetica-Bold')
        .fontSize(54)
        .fillColor('#e5e7eb')
        .text('PRO-FORMA', 0, doc.page.height / 2 - 28, {
          align: 'center',
          width: doc.page.width,
        });
      doc.restore();
    }

    // En-tête légal hôtel CGI Art. 145
    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor('#0f172a')
      .text(hotel.raisonSociale, { align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(`Hôtel ${hotel.categorieEtoiles} étoiles — ${hotel.adresse}`, {
        align: 'center',
      });
    const contacts = [
      hotel.telephone ? `Tél : ${hotel.telephone}` : null,
      hotel.email ? `Email : ${hotel.email}` : null,
    ].filter(Boolean);
    if (contacts.length > 0) {
      doc.fontSize(8.5).text(contacts.join('   |   '), { align: 'center' });
    }
    const fiscal = [
      `ICE : ${hotel.ice}`,
      `RC : ${hotel.rc}`,
      `IF : ${hotel.identifiantFiscal}`,
      hotel.patente ? `Patente : ${hotel.patente}` : null,
      hotel.cnss ? `CNSS : ${hotel.cnss}` : null,
    ].filter(Boolean);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#1e293b')
      .text(fiscal.join('   •   '), { align: 'center' });

    doc.moveDown(1);

    // Titre
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor('#0f172a')
      .text(
        invoice.isProforma
          ? `FACTURE NOMINATIVE DE GROUPE (PRO-FORMA) — ${group.code}`
          : `FACTURE NOMINATIVE DE GROUPE N° ${invoice.numero}`,
        { align: 'center' },
      );
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475569')
      .text(
        `Dossier Groupe : ${group.nom} (${group.code}) — Du ${fmtDate(group.dateArrivee)} au ${fmtDate(group.dateDepart)}`,
        { align: 'center' },
      );

    doc.moveDown(0.8);

    // Bloc Client / Administration
    const leftX = doc.page.margins.left;
    const contentWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right;

    doc
      .rect(leftX, doc.y, contentWidth, 54)
      .fillAndStroke('#f8fafc', '#cbd5e1');
    const boxTop = doc.y + 8;
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#0f172a')
      .text(
        `Client / Organisme : ${group.companyRaisonSociale ?? group.nom}`,
        leftX + 10,
        boxTop,
      );
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(
        `ICE Client : ${group.companyIce ?? '—'}    |    Date d'émission : ${fmtDate(invoice.createdAt)}`,
        leftX + 10,
        boxTop + 15,
      );
    if (group.companyAdresse) {
      doc.text(`Adresse : ${group.companyAdresse}`, leftX + 10, boxTop + 29);
    }

    doc.y = boxTop + 56;

    // Tableau nominatif avec CIN
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#0f172a')
      .text(
        `État nominatif des bénéficiaires (${beneficiaries.length} chambre${beneficiaries.length > 1 ? 's' : ''})`,
        leftX,
      );
    doc.moveDown(0.35);

    const cols = {
      room: leftX,
      name: leftX + 46,
      cin: leftX + 216,
      dates: leftX + 312,
      nights: leftX + 416,
      amount: leftX + 448,
    };

    const drawHeader = () => {
      const y = doc.y;
      doc.rect(leftX, y, contentWidth, 20).fill('#0f172a');
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
      doc.text('Ch.', cols.room + 4, y + 6, { width: 40 });
      doc.text('Bénéficiaire (Nom & Prénom)', cols.name + 4, y + 6, {
        width: 165,
      });
      doc.text('N° CIN / Passeport', cols.cin + 4, y + 6, { width: 92 });
      doc.text('Séjour', cols.dates + 4, y + 6, { width: 100 });
      doc.text('Nuits', cols.nights, y + 6, { width: 30, align: 'center' });
      doc.text('Montant TTC', cols.amount, y + 6, {
        width: contentWidth - (cols.amount - leftX) - 4,
        align: 'right',
      });
      doc.y = y + 22;
    };

    drawHeader();

    beneficiaries.forEach((b, idx) => {
      if (doc.y > doc.page.height - 150) {
        doc.addPage();
        drawHeader();
      }
      const y = doc.y;
      if (idx % 2 === 1) {
        doc.rect(leftX, y - 2, contentWidth, 18).fill('#f8fafc');
      }
      doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
      doc.text(b.roomNumero || '—', cols.room + 4, y + 2, { width: 40 });
      doc.text(b.nomComplet, cols.name + 4, y + 2, {
        width: 165,
        ellipsis: true,
      });
      doc
        .font('Helvetica-Bold')
        .text(b.cin || '—', cols.cin + 4, y + 2, { width: 92 });
      doc
        .font('Helvetica')
        .text(
          `${fmtDate(b.dateCheckin)} - ${fmtDate(b.dateCheckout)}`,
          cols.dates + 4,
          y + 2,
          { width: 100 },
        );
      doc.text(String(b.nuits), cols.nights, y + 2, {
        width: 30,
        align: 'center',
      });
      doc.text(fmtMoney(b.montantTtc), cols.amount, y + 2, {
        width: contentWidth - (cols.amount - leftX) - 4,
        align: 'right',
      });
      doc.y = y + 18;
    });

    doc
      .moveTo(leftX, doc.y + 2)
      .lineTo(leftX + contentWidth, doc.y + 2)
      .strokeColor('#cbd5e1')
      .stroke();
    doc.moveDown(0.8);

    // Ventilation fiscale CGI Art. 145
    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    doc.text(`Total HT : ${fmtMoney(invoice.totalHt)}`, { align: 'right' });
    if (invoice.totalTva10 > 0) {
      doc.text(
        `TVA 10 % (Hébergement & Restauration) : ${fmtMoney(invoice.totalTva10)}`,
        { align: 'right' },
      );
    }
    if (invoice.totalTva20 > 0) {
      doc.text(
        `TVA 20 % (Extras & Services) : ${fmtMoney(invoice.totalTva20)}`,
        { align: 'right' },
      );
    }
    if (invoice.totalTaxes > 0) {
      doc.text(
        `Taxes statutaires TPT + TS (0 % TVA) : ${fmtMoney(invoice.totalTaxes)}`,
        { align: 'right' },
      );
    }
    doc.moveDown(0.25);
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#0f172a')
      .text(`Total TTC : ${fmtMoney(invoice.montantTotal)}`, {
        align: 'right',
      });

    doc.moveDown(0.8);
    doc
      .font('Helvetica-Oblique')
      .fontSize(9)
      .fillColor('#1e293b')
      .text(
        `Arrêtée la présente facture nominative à la somme de : ${montantEnLettres(invoice.montantTotal)}.`,
        leftX,
      );

    doc.moveDown(1.6);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#475569')
      .text('Cachet et signature de la Direction', { align: 'right' });

    doc.end();
  });
}
