import * as fs from 'node:fs';
import * as path from 'node:path';
import type PDFKit from 'pdfkit';

// Charte graphique officielle PDF Marketing — Hôtel Makarim · Tétouan
// Direction 1 « Riad & Sable » aux couleurs exactes du logo (Bleu Royal #1E2D6B + Or Brossé #C29B59)
export const MAKARIM_PDF = {
  navy: '#1E2D6B',
  navyDark: '#131D47',
  gold: '#C29B59',
  goldLight: '#F0DCAC',
  ivory: '#FAF8F4',
  sand: '#F3EFE7',
  border: '#E2DACB',
  ink: '#141C2F',
  muted: '#5A6275',
  white: '#FFFFFF',
  success: '#166E4D',
  danger: '#B83227',
  warning: '#A85A0C',
} as const;

export interface MakarimPdfHotelHeader {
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
}

let cachedFallbackLogoDataUri: string | null | undefined;

export function resolveHotelLogoDataUri(
  logoUrl?: string | null,
): string | null {
  if (logoUrl && logoUrl.trim().length > 0) return logoUrl;
  if (cachedFallbackLogoDataUri !== undefined) return cachedFallbackLogoDataUri;
  const candidates = [
    path.resolve(process.cwd(), 'assets/logo-makarim-mark.png'),
    path.resolve(process.cwd(), 'backend/assets/logo-makarim-mark.png'),
    path.resolve(__dirname, '../../../assets/logo-makarim-mark.png'),
    path.resolve(
      process.cwd(),
      '../frontend/src/assets/brand/logo-makarim-mark.png',
    ),
    path.resolve(
      process.cwd(),
      'frontend/src/assets/brand/logo-makarim-mark.png',
    ),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        cachedFallbackLogoDataUri = `data:image/png;base64,${buf.toString('base64')}`;
        return cachedFallbackLogoDataUri;
      }
    } catch {
      // ignore
    }
  }
  cachedFallbackLogoDataUri = null;
  return null;
}

export function resolveLogoBuffer(logoUrl?: string | null): Buffer | null {
  if (logoUrl) {
    const match = /^data:image\/(?:jpeg|png|webp);base64,(.+)$/.exec(logoUrl);
    if (match) {
      try {
        return Buffer.from(match[1], 'base64');
      } catch {
        return null;
      }
    }
  }
  return null;
}

// Dessine une étoile vectorielle 5 branches en Or Brossé (style palace)
export function drawGoldStar(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  outerR: number,
  color: string = MAKARIM_PDF.gold,
) {
  const innerR = outerR * 0.42;
  doc.save();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) doc.moveTo(x, y);
    else doc.lineTo(x, y);
  }
  doc.closePath().fill(color);
  doc.restore();
}

// Blason vectoriel royal (fallback si aucun logo image fourni)
export function drawPalaceCrest(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  radius: number,
) {
  doc.save();
  // Double cercle fin Or & Bleu
  doc
    .circle(cx, cy, radius)
    .lineWidth(1.2)
    .strokeColor(MAKARIM_PDF.gold)
    .stroke();
  doc
    .circle(cx, cy, radius - 3)
    .lineWidth(0.5)
    .strokeColor(MAKARIM_PDF.navy)
    .stroke();
  // Monogramme Times-Bold
  doc
    .font('Times-Bold')
    .fontSize(radius * 1.05)
    .fillColor(MAKARIM_PDF.navy)
    .text('M', cx - radius, cy - radius * 0.52, {
      width: radius * 2,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();
}

export function formatPdfDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatPdfMoney(value: number): string {
  return `${value.toFixed(2)} MAD`;
}

// Bandeau éditorial pleine largeur Bleu Logo Makarim + filet Or + médaillon logo
export function drawMakarimHeader(
  doc: PDFKit.PDFDocument,
  hotel: MakarimPdfHotelHeader,
  opts: {
    docTitle: string;
    docNumber: string;
    docDate: string;
    badgeText?: string;
    badgeColor?: string;
  },
): number {
  const pageWidth = doc.page.width;
  const headerHeight = 92;

  // Fond Bleu Logo Makarim pleine largeur
  doc.save();
  doc.rect(0, 0, pageWidth, headerHeight).fill(MAKARIM_PDF.navy);
  // Filet Or brossé
  doc.rect(0, headerHeight, pageWidth, 3).fill(MAKARIM_PDF.gold);

  // Médaillon blanc avec logo à gauche
  const marginX = 40;
  const logoSize = 52;
  const logoBuffer = resolveLogoBuffer(hotel.logoUrl);
  doc.roundedRect(marginX, 20, logoSize, logoSize, 8).fill(MAKARIM_PDF.white);

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, marginX + 5, 25, {
        fit: [logoSize - 10, logoSize - 10],
        align: 'center',
        valign: 'center',
      });
    } catch {
      doc
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor(MAKARIM_PDF.navy)
        .text('M', marginX, 35, { width: logoSize, align: 'center' });
    }
  } else {
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor(MAKARIM_PDF.navy)
      .text('M', marginX, 35, { width: logoSize, align: 'center' });
  }

  // Identité Hôtel (centre-gauche)
  const textLeft = marginX + logoSize + 14;
  const stars =
    hotel.categorieEtoiles > 0
      ? `  ${'*'.repeat(Math.min(5, hotel.categorieEtoiles))}`
      : '';
  doc
    .font('Helvetica-Bold')
    .fontSize(14)
    .fillColor(MAKARIM_PDF.white)
    .text(`${hotel.raisonSociale}`, textLeft, 21, { width: 255 });

  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(MAKARIM_PDF.goldLight)
    .text(
      `HÔTEL ${hotel.categorieEtoiles} ÉTOILES${stars ? ' · HOSPITALITÉ MAROCAINE' : ''}`,
      textLeft,
      39,
      { width: 255 },
    );

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#DCE3F5')
    .text(hotel.adresse, textLeft, 52, { width: 255 });

  const contactLine = [
    hotel.telephone ? `Tél : ${hotel.telephone}` : null,
    hotel.email ? hotel.email : null,
  ]
    .filter(Boolean)
    .join('  •  ');
  if (contactLine) {
    doc.text(contactLine, textLeft, 65, { width: 255 });
  }

  // Bloc titre document à droite
  const rightWidth = 215;
  const rightX = pageWidth - marginX - rightWidth;
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor(MAKARIM_PDF.white)
    .text(opts.docTitle, rightX, 20, {
      width: rightWidth,
      align: 'right',
      lineBreak: false,
    });

  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(MAKARIM_PDF.goldLight)
    .text(opts.docNumber, rightX, 38, {
      width: rightWidth,
      align: 'right',
      lineBreak: false,
    });

  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#DCE3F5')
    .text(`Date : ${opts.docDate}`, rightX, 54, {
      width: rightWidth,
      align: 'right',
      lineBreak: false,
    });

  if (opts.badgeText) {
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(opts.badgeColor ?? MAKARIM_PDF.goldLight)
      .text(opts.badgeText, rightX, 68, {
        width: rightWidth,
        align: 'right',
        lineBreak: false,
      });
  }

  doc.restore();
  doc.fillColor(MAKARIM_PDF.ink);
  return headerHeight + 20;
}

// Filigrane discret diagonal (PRO-FORMA / DUPLICATA / ANNULÉE)
export function drawWatermark(doc: PDFKit.PDFDocument, text: string) {
  doc.save();
  doc
    .rotate(-32, { origin: [doc.page.width / 2, doc.page.height / 2] })
    .font('Helvetica-Bold')
    .fontSize(58)
    .fillColor('#EDE8DD')
    .text(text, 0, doc.page.height / 2 - 28, {
      align: 'center',
      width: doc.page.width,
    });
  doc.restore();
  doc.fillColor(MAKARIM_PDF.ink);
}

// Pied de page marketing & mentions légales CGI Art. 145 sur toutes les pages
export function drawMakarimFootersOnAllPages(
  doc: PDFKit.PDFDocument,
  hotel: MakarimPdfHotelHeader,
  tagline = "Merci de votre confiance — L'équipe de l'Hôtel Makarim vous souhaite un agréable séjour.",
) {
  const range = doc.bufferedPageRange();
  const total = range.count;
  const marginX = 40;

  const legalParts = [
    `ICE : ${hotel.ice}`,
    `IF : ${hotel.identifiantFiscal}`,
    `RC : ${hotel.rc}`,
    hotel.patente ? `Patente : ${hotel.patente}` : null,
    hotel.cnss ? `CNSS : ${hotel.cnss}` : null,
    hotel.siteWeb ? hotel.siteWeb : null,
  ].filter(Boolean);

  for (let i = 0; i < total; i++) {
    doc.switchToPage(range.start + i);
    const pageHeight = doc.page.height;
    const pageWidth = doc.page.width;
    const contentW = pageWidth - marginX * 2;
    const footerY = pageHeight - 76;

    doc.save();
    // Fine ligne Or
    doc
      .moveTo(marginX, footerY)
      .lineTo(pageWidth - marginX, footerY)
      .lineWidth(0.8)
      .strokeColor(MAKARIM_PDF.gold)
      .stroke();

    // Message marketing chaleureux (lineBreak: false évite toute page fantôme)
    doc
      .font('Helvetica-Oblique')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.navy)
      .text(tagline, marginX, footerY + 8, {
        width: contentW - 64,
        align: 'left',
        lineBreak: false,
      });

    // Numéro de page
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(MAKARIM_PDF.muted)
      .text(`Page ${i + 1} / ${total}`, pageWidth - marginX - 58, footerY + 8, {
        width: 58,
        align: 'right',
        lineBreak: false,
      });

    // Mentions légales CGI Art. 145
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(MAKARIM_PDF.muted)
      .text(legalParts.join('   •   '), marginX, footerY + 23, {
        width: contentW,
        align: 'center',
        lineBreak: false,
      });
    doc.restore();
  }
}

// ---------------------------------------------------------------------------
// GABARIT PALACE / GRAND HÔTEL INTERNATIONAL (Emirates Palace / Jumeirah / Four Seasons)
// Papier blanc gravé, filets or brossé & bleu royal, typographie éditoriale serif,
// blason officiel et étoiles vectorielles or.
// ---------------------------------------------------------------------------
export function drawPalaceLetterhead(
  doc: PDFKit.PDFDocument,
  hotel: MakarimPdfHotelHeader,
  opts: {
    docTitle: string;
    docSubtitle?: string;
    docDate: string;
    badgeText?: string;
    badgeTone?: 'gold' | 'danger' | 'warning' | 'navy';
    compact?: boolean;
  },
): number {
  const pageWidth = doc.page.width;
  const marginX = 42;
  const contentW = pageWidth - marginX * 2;

  doc.save();

  // Double filet supérieur de papeterie Palace (bord de page)
  doc.rect(0, 0, pageWidth, 4).fill(MAKARIM_PDF.navy);
  doc.rect(0, 4, pageWidth, 1.5).fill(MAKARIM_PDF.gold);

  let y = 18;

  if (!opts.compact) {
    // 1. Blason / Logo centré en tête de lettre
    const logoSize = 42;
    const centerX = pageWidth / 2;
    const logoBuffer = resolveLogoBuffer(hotel.logoUrl);

    if (logoBuffer) {
      try {
        doc.image(logoBuffer, centerX - logoSize / 2, y, {
          fit: [logoSize, logoSize],
          align: 'center',
          valign: 'center',
        });
      } catch {
        drawPalaceCrest(doc, centerX, y + logoSize / 2, logoSize / 2);
      }
    } else {
      drawPalaceCrest(doc, centerX, y + logoSize / 2, logoSize / 2);
    }

    y += logoSize + 7;

    // 2. Nom officiel de l'hôtel en Times-Bold majestueux
    doc
      .font('Times-Bold')
      .fontSize(15.5)
      .fillColor(MAKARIM_PDF.navy)
      .text(hotel.raisonSociale.toUpperCase(), marginX, y, {
        width: contentW,
        align: 'center',
        characterSpacing: 1.6,
        lineBreak: false,
      });

    y += 19;

    // 3. Étoiles vectorielles Or Brossé centrées avec filets latéraux fins
    const starCount = Math.max(0, Math.min(5, hotel.categorieEtoiles || 0));
    if (starCount > 0) {
      const starSpacing = 13;
      const totalStarsW = (starCount - 1) * starSpacing;
      const startX = centerX - totalStarsW / 2;
      const starY = y + 3;

      // Filets latéraux fins de part et d'autre des étoiles
      doc
        .moveTo(startX - 46, starY)
        .lineTo(startX - 12, starY)
        .lineWidth(0.5)
        .strokeColor(MAKARIM_PDF.gold)
        .stroke();
      doc
        .moveTo(startX + totalStarsW + 12, starY)
        .lineTo(startX + totalStarsW + 46, starY)
        .lineWidth(0.5)
        .strokeColor(MAKARIM_PDF.gold)
        .stroke();

      for (let i = 0; i < starCount; i++) {
        drawGoldStar(doc, startX + i * starSpacing, starY, 3.8);
      }
      y += 12;
    }

    // 4. Coordonnées sur une ligne raffinée
    const contactParts = [
      hotel.adresse,
      hotel.telephone ? `Tél. ${hotel.telephone}` : null,
      hotel.email ? hotel.email : null,
      hotel.siteWeb ? hotel.siteWeb : null,
    ].filter(Boolean);

    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor(MAKARIM_PDF.muted)
      .text(contactParts.join('   ·   '), marginX, y, {
        width: contentW,
        align: 'center',
        lineBreak: false,
      });

    y += 15;
  } else {
    // En-tête compact pour les pages suivantes (page 2+)
    doc
      .font('Times-Bold')
      .fontSize(11)
      .fillColor(MAKARIM_PDF.navy)
      .text(hotel.raisonSociale.toUpperCase(), marginX, y, {
        width: contentW / 2,
        characterSpacing: 1,
        lineBreak: false,
      });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(MAKARIM_PDF.muted)
      .text(`Date : ${opts.docDate}`, marginX + contentW / 2, y + 2, {
        width: contentW / 2,
        align: 'right',
        lineBreak: false,
      });
    y += 18;
  }

  // 5. Bandeau Titre Documentaire Palace (Tax Invoice / Guest Folio)
  const bannerH = 34;
  doc.rect(marginX, y, contentW, bannerH).fill(MAKARIM_PDF.ivory);
  // Double filet supérieur et inférieur
  doc
    .moveTo(marginX, y)
    .lineTo(marginX + contentW, y)
    .lineWidth(1.2)
    .strokeColor(MAKARIM_PDF.navy)
    .stroke();
  doc
    .moveTo(marginX, y + bannerH)
    .lineTo(marginX + contentW, y + bannerH)
    .lineWidth(0.8)
    .strokeColor(MAKARIM_PDF.gold)
    .stroke();

  // Gauche : Titre document + sous-titre bilingue hôtelier
  doc
    .font('Times-Bold')
    .fontSize(12.5)
    .fillColor(MAKARIM_PDF.navy)
    .text(opts.docTitle, marginX + 10, y + 6, {
      width: contentW * 0.58,
      lineBreak: false,
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .fillColor(MAKARIM_PDF.gold)
    .text(
      opts.docSubtitle ?? 'TAX INVOICE  ·  NOTE DE SÉJOUR HÔTELIÈRE',
      marginX + 10,
      y + 21,
      {
        width: contentW * 0.58,
        characterSpacing: 0.7,
        lineBreak: false,
      },
    );

  // Droite : Date d'émission + Badge statut sobre
  const rightW = contentW * 0.38;
  const rightX = marginX + contentW - rightW - 10;
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(MAKARIM_PDF.ink)
    .text(`Date d'émission : ${opts.docDate}`, rightX, y + 7, {
      width: rightW,
      align: 'right',
      lineBreak: false,
    });

  if (opts.badgeText) {
    const toneColor =
      opts.badgeTone === 'danger'
        ? MAKARIM_PDF.danger
        : opts.badgeTone === 'warning'
          ? MAKARIM_PDF.warning
          : opts.badgeTone === 'navy'
            ? MAKARIM_PDF.navy
            : MAKARIM_PDF.gold;
    doc
      .font('Helvetica-Bold')
      .fontSize(7.6)
      .fillColor(toneColor)
      .text(opts.badgeText, rightX, y + 19, {
        width: rightW,
        align: 'right',
        lineBreak: false,
      });
  }

  doc.restore();
  doc.fillColor(MAKARIM_PDF.ink);
  return y + bannerH + 14;
}

export function drawPalaceFootersOnAllPages(
  doc: PDFKit.PDFDocument,
  hotel: MakarimPdfHotelHeader,
  tagline = 'Nous vous remercions de votre séjour et espérons avoir le plaisir de vous accueillir à nouveau.',
) {
  const range = doc.bufferedPageRange();
  const total = range.count;
  const marginX = 42;

  const legalParts = [
    `ICE : ${hotel.ice}`,
    `IF : ${hotel.identifiantFiscal}`,
    `RC : ${hotel.rc}`,
    hotel.patente ? `Patente : ${hotel.patente}` : null,
    hotel.cnss ? `CNSS : ${hotel.cnss}` : null,
  ].filter(Boolean);

  for (let i = 0; i < total; i++) {
    doc.switchToPage(range.start + i);
    const pageHeight = doc.page.height;
    const pageWidth = doc.page.width;
    const contentW = pageWidth - marginX * 2;
    const footerY = pageHeight - 66;
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    doc.save();
    // Double filet fin Or + Bleu
    doc
      .moveTo(marginX, footerY)
      .lineTo(pageWidth - marginX, footerY)
      .lineWidth(0.8)
      .strokeColor(MAKARIM_PDF.gold)
      .stroke();
    doc
      .moveTo(marginX, footerY + 2.5)
      .lineTo(pageWidth - marginX, footerY + 2.5)
      .lineWidth(0.35)
      .strokeColor(MAKARIM_PDF.navy)
      .stroke();

    // Message d'hospitalité en serif italique
    doc
      .font('Times-Italic')
      .fontSize(8.2)
      .fillColor(MAKARIM_PDF.navy)
      .text(tagline, marginX, footerY + 9, {
        width: contentW - 60,
        align: 'left',
        lineBreak: false,
      });

    // Pagination
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(MAKARIM_PDF.muted)
      .text(
        `Page ${i + 1} / ${total}`,
        pageWidth - marginX - 58,
        footerY + 10,
        {
          width: 58,
          align: 'right',
          lineBreak: false,
        },
      );

    // Mentions légales CGI Art. 145
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor(MAKARIM_PDF.muted)
      .text(legalParts.join('   •   '), marginX, footerY + 24, {
        width: contentW,
        align: 'center',
        lineBreak: false,
      });

    // Filet de pied de page en bord de feuille
    doc.rect(0, pageHeight - 4, pageWidth, 4).fill(MAKARIM_PDF.navy);
    doc.restore();
    doc.page.margins.bottom = prevBottomMargin;
  }
}
