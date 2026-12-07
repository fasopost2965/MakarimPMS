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

let cachedFallbackLogo: Buffer | null | undefined;

function getFallbackLogoBuffer(): Buffer | null {
  if (cachedFallbackLogo !== undefined) return cachedFallbackLogo;
  const candidates = [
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
        cachedFallbackLogo = fs.readFileSync(p);
        return cachedFallbackLogo;
      }
    } catch {
      // ignore
    }
  }
  cachedFallbackLogo = null;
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
  doc
    .roundedRect(marginX, 20, logoSize, logoSize, 8)
    .fill(MAKARIM_PDF.white);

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
