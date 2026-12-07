import PDFDocument from 'pdfkit';
import {
  drawMakarimFootersOnAllPages,
  drawMakarimHeader,
  formatPdfDate,
  MAKARIM_PDF,
} from '../../../common/pdf/makarim-pdf-theme';

export interface PoliceRecordPdfData {
  hotel: {
    raisonSociale: string;
    adresse: string;
    ice: string;
    identifiantFiscal: string;
    rc: string;
    categorieEtoiles: number;
    logoUrl?: string | null;
  };
  guest: {
    nom: string;
    prenom: string;
    telephone: string | null;
    email: string | null;
  };
  stay: {
    id: number;
    roomNumero: string;
    roomTypeNom: string;
  };
  record: {
    numeroPiece: string;
    typePiece: string;
    nationalite: string;
    dateNaissance: Date;
    paysProvenance: string | null;
    villeProvenance: string | null;
    paysDestination: string | null;
    villeDestination: string | null;
    dateArrivee: Date;
    dateDepart: Date | null;
  };
}

// Gabarit PDF officiel soigné — Fiche de Police DGSN / Registre des voyageurs
export function buildPoliceRecordPdf(
  data: PoliceRecordPdfData,
): Promise<Buffer> {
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

    const { hotel, guest, stay, record } = data;
    const marginX = 40;
    const contentW = doc.page.width - marginX * 2;

    let y = drawMakarimHeader(doc, hotel, {
      docTitle: 'FICHE DE POLICE DGSN',
      docNumber: `Chambre ${stay.roomNumero} · Séjour #${stay.id}`,
      docDate: formatPdfDate(record.dateArrivee),
      badgeText: 'HOTEL REGISTRATION FORM',
    });

    const drawCardSection = (
      title: string,
      rows: Array<[string, string]>,
      topY: number,
    ) => {
      const rowH = 22;
      const cardH = 30 + rows.length * rowH + 8;
      doc
        .roundedRect(marginX, topY, contentW, cardH, 6)
        .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);

      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.gold)
        .text(title.toUpperCase(), marginX + 14, topY + 10);

      doc
        .moveTo(marginX + 14, topY + 23)
        .lineTo(marginX + contentW - 14, topY + 23)
        .lineWidth(0.6)
        .strokeColor(MAKARIM_PDF.border)
        .stroke();

      let ry = topY + 31;
      for (const [label, val] of rows) {
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(MAKARIM_PDF.muted)
          .text(label, marginX + 14, ry, { width: 170 });
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor(MAKARIM_PDF.ink)
          .text(val || '—', marginX + 190, ry, { width: contentW - 204 });
        ry += rowH;
      }

      return topY + cardH + 14;
    };

    y = drawCardSection(
      '1. Identification du voyageur',
      [
        ['Nom', guest.nom],
        ['Prénom', guest.prenom],
        ['Date de naissance', formatPdfDate(record.dateNaissance)],
        ['Nationalité', record.nationalite],
        ['Téléphone', guest.telephone ?? '—'],
        ['Email', guest.email ?? '—'],
      ],
      y,
    );

    y = drawCardSection(
      "2. Pièce d'identité",
      [
        ['Type de pièce', record.typePiece],
        ['Numéro de pièce', record.numeroPiece],
      ],
      y,
    );

    y = drawCardSection(
      '3. Itinéraire & Séjour',
      [
        ['Chambre attribuée', `${stay.roomNumero} (${stay.roomTypeNom})`],
        ['Date d’arrivée', formatPdfDate(record.dateArrivee)],
        ['Date de départ prévue', formatPdfDate(record.dateDepart)],
        [
          'Provenance',
          [record.villeProvenance, record.paysProvenance]
            .filter(Boolean)
            .join(', ') || '—',
        ],
        [
          'Destination',
          [record.villeDestination, record.paysDestination]
            .filter(Boolean)
            .join(', ') || '—',
        ],
      ],
      y,
    );

    // Signatures côte à côte
    const boxW = (contentW - 16) / 2;
    doc
      .roundedRect(marginX, y + 6, boxW, 68, 6)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(MAKARIM_PDF.navy)
      .text('Signature du voyageur', marginX + 12, y + 14);

    doc
      .roundedRect(marginX + boxW + 16, y + 6, boxW, 68, 6)
      .strokeColor(MAKARIM_PDF.border)
      .stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(MAKARIM_PDF.navy)
      .text("Cachet de l'établissement", marginX + boxW + 28, y + 14);

    drawMakarimFootersOnAllPages(
      doc,
      hotel,
      "Document réglementaire — Registre hôtelier DGSN · Hôtel Makarim Tétouan.",
    );
    doc.end();
  });
}
