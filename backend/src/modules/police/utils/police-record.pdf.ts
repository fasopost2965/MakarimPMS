import PDFDocument from 'pdfkit';
import {
  drawMakarimFootersOnAllPages,
  drawMakarimHeader,
  formatPdfDate,
  MAKARIM_PDF,
} from '../../../common/pdf/makarim-pdf-theme';

export interface PoliceRecordCoOccupantPdf {
  nomComplet: string;
  typeOccupant: string;
  typePiece: string;
  numeroPiece: string;
  nationalite: string;
  dateNaissance: Date;
}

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
    estPrincipal?: boolean;
    typeOccupant?: string;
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
  coOccupants?: PoliceRecordCoOccupantPdf[];
}

const TYPE_PIECE_PDF_LABEL: Record<string, string> = {
  CIN: 'CIN',
  PASSEPORT: 'Passeport',
  SEJOUR: 'Titre de séjour',
  AUTRE: 'Autre',
};

function formatTypePiece(value: string): string {
  return TYPE_PIECE_PDF_LABEL[value] ?? value;
}

function formatRole(estPrincipal?: boolean, typeOccupant?: string): string {
  if (estPrincipal === false) {
    return typeOccupant === 'ENFANT'
      ? 'Co-occupant (Enfant)'
      : 'Co-occupant (Adulte)';
  }
  return 'Client principal (Titulaire)';
}

// Gabarit PDF officiel Palace 5* — Fiche Individuelle de Police (DGSN Maroc)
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

    const { hotel, guest, stay, record, coOccupants = [] } = data;
    const marginX = 40;
    const contentW = doc.page.width - marginX * 2;
    const pageBottomLimit = doc.page.height - 92;

    let y = drawMakarimHeader(doc, hotel, {
      docTitle: 'FICHE DE POLICE DGSN',
      docNumber: `Chambre ${stay.roomNumero} · Séjour #${stay.id}`,
      docDate: formatPdfDate(record.dateArrivee),
      badgeText: 'DÉCLARATION RÉGLEMENTAIRE',
    });

    // Bandeau titre officiel centré
    const titleBannerH = 30;
    doc
      .roundedRect(marginX, y, contentW, titleBannerH, 5)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.gold);
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(MAKARIM_PDF.navy)
      .text(
        'FICHE INDIVIDUELLE DE POLICE — DÉCLARATION DGSN',
        marginX + 10,
        y + 9,
        {
          width: contentW - 20,
          align: 'center',
          lineBreak: false,
        },
      );
    y += titleBannerH + 14;

    const ensureSpace = (neededHeight: number) => {
      if (y + neededHeight > pageBottomLimit) {
        doc.addPage();
        y = drawMakarimHeader(doc, hotel, {
          docTitle: 'FICHE DE POLICE DGSN',
          docNumber: `Chambre ${stay.roomNumero} · Séjour #${stay.id}`,
          docDate: formatPdfDate(record.dateArrivee),
          badgeText: 'SUITE DU DOCUMENT',
        });
      }
    };

    // Tableau structuré en 2 colonnes (2 paires [Libellé, Valeur] par ligne)
    const drawTwoColumnSection = (
      title: string,
      fields: Array<[string, string]>,
    ) => {
      const pairCount = Math.ceil(fields.length / 2);
      const headerH = 22;
      const rowH = 30;
      const totalH = headerH + pairCount * rowH;

      ensureSpace(totalH + 10);

      // En-tête de section Bleu Makarim + filet Or
      doc
        .roundedRect(marginX, y, contentW, totalH, 5)
        .strokeColor(MAKARIM_PDF.border)
        .lineWidth(0.8)
        .stroke();

      doc.rect(marginX, y, contentW, headerH).fill(MAKARIM_PDF.navy);
      doc
        .rect(marginX, y + headerH, contentW, 1.5)
        .fill(MAKARIM_PDF.gold);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.white)
        .text(title.toUpperCase(), marginX + 10, y + 7, {
          width: contentW - 20,
          lineBreak: false,
        });

      const colW = contentW / 2;
      let ry = y + headerH + 1.5;

      for (let i = 0; i < pairCount; i++) {
        const leftField = fields[i * 2];
        const rightField = fields[i * 2 + 1];

        if (i % 2 === 1) {
          doc
            .rect(marginX + 0.5, ry, contentW - 1, rowH)
            .fill(MAKARIM_PDF.ivory);
        }

        // Séparateur vertical médian
        doc
          .moveTo(marginX + colW, ry)
          .lineTo(marginX + colW, ry + rowH)
          .lineWidth(0.5)
          .strokeColor(MAKARIM_PDF.border)
          .stroke();

        // Séparateur horizontal entre lignes
        if (i > 0) {
          doc
            .moveTo(marginX, ry)
            .lineTo(marginX + contentW, ry)
            .lineWidth(0.5)
            .strokeColor(MAKARIM_PDF.border)
            .stroke();
        }

        if (leftField) {
          doc
            .font('Helvetica')
            .fontSize(7.5)
            .fillColor(MAKARIM_PDF.muted)
            .text(leftField[0].toUpperCase(), marginX + 10, ry + 5, {
              width: colW - 20,
              lineBreak: false,
            });
          doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .fillColor(MAKARIM_PDF.ink)
            .text(leftField[1] || '—', marginX + 10, ry + 15, {
              width: colW - 20,
              lineBreak: false,
            });
        }

        if (rightField) {
          doc
            .font('Helvetica')
            .fontSize(7.5)
            .fillColor(MAKARIM_PDF.muted)
            .text(rightField[0].toUpperCase(), marginX + colW + 10, ry + 5, {
              width: colW - 20,
              lineBreak: false,
            });
          doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .fillColor(MAKARIM_PDF.ink)
            .text(rightField[1] || '—', marginX + colW + 10, ry + 15, {
              width: colW - 20,
              lineBreak: false,
            });
        }

        ry += rowH;
      }

      y += totalH + 12;
    };

    // Section 1 : Identité & État civil
    drawTwoColumnSection('1. Identité & État civil', [
      ['Nom', guest.nom || '—'],
      ['Prénom', guest.prenom || '—'],
      ['Nationalité', record.nationalite || '—'],
      ['Date de naissance', formatPdfDate(record.dateNaissance)],
      ['Statut', formatRole(record.estPrincipal, record.typeOccupant)],
      ['Téléphone / Email', [guest.telephone, guest.email].filter(Boolean).join(' · ') || '—'],
    ]);

    // Section 2 : Pièce d'identité officielle
    drawTwoColumnSection("2. Pièce d'identité officielle", [
      ['Type de pièce', formatTypePiece(record.typePiece)],
      ['Numéro de pièce', record.numeroPiece || '—'],
    ]);

    // Section 3 : Itinéraire & Séjour
    drawTwoColumnSection('3. Itinéraire — Provenance, Destination & Séjour', [
      ['Chambre attribuée', `${stay.roomNumero} (${stay.roomTypeNom})`],
      ['Numéro de séjour', `#${stay.id}`],
      ["Date d'arrivée", formatPdfDate(record.dateArrivee)],
      ['Date de départ prévue', formatPdfDate(record.dateDepart)],
      [
        'Provenance (Pays / Ville)',
        [record.paysProvenance, record.villeProvenance]
          .filter(Boolean)
          .join(' — ') || '—',
      ],
      [
        'Destination (Pays / Ville)',
        [record.paysDestination, record.villeDestination]
          .filter(Boolean)
          .join(' — ') || '—',
      ],
    ]);

    // Section 4 : Co-occupants de la chambre (si présents)
    if (coOccupants.length > 0) {
      const headerH = 22;
      const colHeaderH = 20;
      const rowH = 22;
      const tableH = headerH + colHeaderH + coOccupants.length * rowH;

      ensureSpace(Math.min(tableH + 12, 120));

      doc
        .roundedRect(marginX, y, contentW, tableH, 5)
        .strokeColor(MAKARIM_PDF.border)
        .lineWidth(0.8)
        .stroke();

      doc.rect(marginX, y, contentW, headerH).fill(MAKARIM_PDF.navy);
      doc
        .rect(marginX, y + headerH, contentW, 1.5)
        .fill(MAKARIM_PDF.gold);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(MAKARIM_PDF.white)
        .text(
          `4. CO-OCCUPANTS DE LA CHAMBRE (${coOccupants.length})`,
          marginX + 10,
          y + 7,
          { width: contentW - 20, lineBreak: false },
        );

      let ry = y + headerH + 1.5;
      doc
        .rect(marginX + 0.5, ry, contentW - 1, colHeaderH)
        .fill(MAKARIM_PDF.sand);

      const cols = [
        { label: 'Nom complet', w: 145 },
        { label: 'Catégorie', w: 62 },
        { label: 'Pièce', w: 78 },
        { label: 'N° Pièce', w: 85 },
        { label: 'Nationalité', w: 80 },
        { label: 'Naissance', w: contentW - 450 },
      ];

      let cx = marginX + 6;
      for (const col of cols) {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor(MAKARIM_PDF.navy)
          .text(col.label, cx, ry + 6, {
            width: col.w - 6,
            lineBreak: false,
          });
        cx += col.w;
      }
      ry += colHeaderH;

      coOccupants.forEach((occ, idx) => {
        if (idx % 2 === 1) {
          doc
            .rect(marginX + 0.5, ry, contentW - 1, rowH)
            .fill(MAKARIM_PDF.ivory);
        }
        doc
          .moveTo(marginX, ry)
          .lineTo(marginX + contentW, ry)
          .lineWidth(0.4)
          .strokeColor(MAKARIM_PDF.border)
          .stroke();

        const values = [
          occ.nomComplet || '—',
          occ.typeOccupant === 'ENFANT' ? 'Enfant' : 'Adulte',
          formatTypePiece(occ.typePiece),
          occ.numeroPiece || '—',
          occ.nationalite || '—',
          formatPdfDate(occ.dateNaissance),
        ];

        let vx = marginX + 6;
        cols.forEach((col, ci) => {
          doc
            .font(ci === 0 ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(8)
            .fillColor(MAKARIM_PDF.ink)
            .text(values[ci], vx, ry + 7, {
              width: col.w - 6,
              lineBreak: false,
            });
          vx += col.w;
        });

        ry += rowH;
      });

      y += tableH + 14;
    }

    // Encadré Signatures : Signature du client / Cachet & Signature Réception
    const sigBoxH = 74;
    ensureSpace(sigBoxH + 10);

    const boxW = (contentW - 16) / 2;
    doc
      .roundedRect(marginX, y, boxW, sigBoxH, 5)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(MAKARIM_PDF.navy)
      .text('Signature du client', marginX + 12, y + 10, {
        width: boxW - 24,
        lineBreak: false,
      });
    doc
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        'Je certifie exacts les renseignements ci-dessus.',
        marginX + 12,
        y + 23,
        { width: boxW - 24, lineBreak: false },
      );

    doc
      .roundedRect(marginX + boxW + 16, y, boxW, sigBoxH, 5)
      .fillAndStroke(MAKARIM_PDF.ivory, MAKARIM_PDF.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(MAKARIM_PDF.navy)
      .text('Cachet & Signature Réception', marginX + boxW + 28, y + 10, {
        width: boxW - 24,
        lineBreak: false,
      });
    doc
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        `${hotel.raisonSociale} · Vérifié à l'arrivée`,
        marginX + boxW + 28,
        y + 23,
        { width: boxW - 24, lineBreak: false },
      );

    drawMakarimFootersOnAllPages(
      doc,
      hotel,
      'Document réglementaire — Déclaration DGSN · Hôtel Makarim Tétouan.',
    );
    doc.end();
  });
}
