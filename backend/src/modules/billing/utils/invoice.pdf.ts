import PDFDocument from 'pdfkit';
import { montantEnLettres } from '../../../common/fiscal/montant-en-lettres';

// Entrée volontairement à plat — utilitaire pur, sans dépendance au client
// Prisma, testable isolément (Lot B1 — CGI Art. 145 Maroc).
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
  // Format de rendu demandé (par défaut invoice.typeFacture ?? 'DETAILLEE').
  format?: InvoicePdfFormat;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatMoney(value: number): string {
  return `${value.toFixed(2)} MAD`;
}

// Regroupement fiscal pour le format SYNTHETIQUE (CGI Art. 145).
function buildSyntheticRows(lignes: InvoicePdfLigne[]) {
  const buckets = [
    { key: 'HEB', label: 'Hébergement (TVA 10 %)', amount: 0 },
    { key: 'RESTO', label: 'Restauration & Repas (TVA 10 %)', amount: 0 },
    { key: 'EXTRA', label: 'Extras & Services annexes (TVA 20 %)', amount: 0 },
    {
      key: 'TAXES',
      label: 'Taxes statutaires — TPT & Taxe de séjour (0 % TVA)',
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

// Composition PDF d'une facture conforme CGI Art. 145 Maroc (Lot B1).
// Utilise exclusivement les montants figés à l'émission (ADR-004) :
// montantTotal, totalHt, totalTva10, totalTva20, totalTaxes.
export function buildInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { hotel, guest, stay, invoice, lignes } = data;
    const format: InvoicePdfFormat =
      data.format ?? invoice.typeFacture ?? 'DETAILLEE';
    const isDuplicate = (invoice.printCount ?? 0) > 1;
    const isProforma = format === 'PROFORMA';

    // Filigrane DUPLICATA / PRO-FORMA discret en arrière-plan
    if (isDuplicate || isProforma) {
      doc.save();
      doc
        .rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] })
        .font('Helvetica-Bold')
        .fontSize(58)
        .fillColor('#e5e7eb')
        .text(
          isProforma ? 'PRO-FORMA' : 'DUPLICATA',
          0,
          doc.page.height / 2 - 30,
          { align: 'center', width: doc.page.width },
        );
      doc.restore();
      doc.fillColor('#000000');
    }

    // Logo éventuel (data URI base64 décodé en mémoire)
    if (hotel.logoUrl) {
      const match = /^data:image\/(?:jpeg|png|webp);base64,(.+)$/.exec(
        hotel.logoUrl,
      );
      if (match) {
        try {
          const logoBuffer = Buffer.from(match[1], 'base64');
          const logoWidth = 56;
          doc.image(logoBuffer, (doc.page.width - logoWidth) / 2, doc.y, {
            width: logoWidth,
          });
          doc.moveDown(3.6);
        } catch {
          // Dégradation silencieuse vers l'en-tête texte seul.
        }
      }
    }

    // En-tête légal hôtel (CGI Art. 145)
    doc
      .fontSize(16)
      .font('Helvetica-Bold')
      .fillColor('#0f172a')
      .text(hotel.raisonSociale, { align: 'center' });
    doc
      .fontSize(9.5)
      .font('Helvetica')
      .fillColor('#334155')
      .text(`Hôtel ${hotel.categorieEtoiles} étoiles — ${hotel.adresse}`, {
        align: 'center',
      });

    const contacts = [
      hotel.telephone ? `Tél : ${hotel.telephone}` : null,
      hotel.fax ? `Fax : ${hotel.fax}` : null,
      hotel.email ? `Email : ${hotel.email}` : null,
      hotel.siteWeb ? `Web : ${hotel.siteWeb}` : null,
    ].filter(Boolean);
    if (contacts.length > 0) {
      doc.fontSize(8.5).text(contacts.join('   |   '), { align: 'center' });
    }

    const fiscalIds = [
      `ICE : ${hotel.ice}`,
      `RC : ${hotel.rc}`,
      `IF : ${hotel.identifiantFiscal}`,
      hotel.patente ? `Patente : ${hotel.patente}` : null,
      hotel.cnss ? `CNSS : ${hotel.cnss}` : null,
    ].filter(Boolean);
    doc
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .fillColor('#1e293b')
      .text(fiscalIds.join('   •   '), { align: 'center' });

    doc.moveDown(1.2);

    // Titre du document
    const titreDoc = isProforma
      ? `FACTURE PRO-FORMA ${invoice.numero}`
      : `FACTURE ${invoice.numero}`;
    doc
      .fontSize(14)
      .font('Helvetica-Bold')
      .fillColor('#0f172a')
      .text(titreDoc, { align: 'center' });

    if (isDuplicate && !isProforma) {
      doc
        .fontSize(10)
        .fillColor('#b45309')
        .font('Helvetica-Bold')
        .text(`DUPLICATA (Impression n°${invoice.printCount})`, {
          align: 'center',
        });
    }
    if (isProforma) {
      doc
        .fontSize(9)
        .fillColor('#475569')
        .font('Helvetica-Oblique')
        .text('Document non comptable — ne vaut pas facture définitive', {
          align: 'center',
        });
    }
    if (invoice.statut === 'ANNULEE_PAR_AVOIR') {
      doc
        .fontSize(10)
        .fillColor('#b91c1c')
        .font('Helvetica-Bold')
        .text('ANNULÉE PAR AVOIR', { align: 'center' });
    }

    doc.fillColor('#000000');
    doc.moveDown(0.8);

    const section = (title: string) => {
      doc.moveDown(0.6);
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#0f172a').text(title);
      doc
        .moveTo(doc.x, doc.y + 2)
        .lineTo(doc.page.width - doc.page.margins.right, doc.y + 2)
        .strokeColor('#cbd5e1')
        .stroke();
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(9.5).fillColor('#1e293b');
    };

    const row = (label: string, value: string) => {
      doc.text(`${label} : ${value || '—'}`);
    };

    section('Facturé à & Séjour');
    row('Client', `${guest.prenom} ${guest.nom}`);
    if (guest.email) row('Email', guest.email);
    if (invoice.clientIce) row('ICE Client', invoice.clientIce);
    row('Chambre', `${stay.roomNumero} (${stay.roomTypeNom})`);
    row('Référence séjour', `#${stay.id}`);
    if (stay.dateCheckin || stay.dateCheckout) {
      const periode = [
        stay.dateCheckin ? `Du ${formatDate(stay.dateCheckin)}` : null,
        stay.dateCheckout ? `au ${formatDate(stay.dateCheckout)}` : null,
      ]
        .filter(Boolean)
        .join(' ');
      if (periode) row('Période', periode);
    }
    if (stay.nbAdultes != null) {
      const occ =
        stay.nbEnfants && stay.nbEnfants > 0
          ? `${stay.nbAdultes} adulte(s), ${stay.nbEnfants} enfant(s)`
          : `${stay.nbAdultes} adulte(s)`;
      row('Occupation', occ);
    }
    row('Date de facture', formatDate(invoice.createdAt));

    section(
      format === 'SYNTHETIQUE'
        ? 'Synthèse des prestations par nature fiscale'
        : 'Détail des prestations',
    );

    const lignesPrestations = lignes.filter(
      (l) => !l.annulee && l.type !== 'PAIEMENT',
    );

    if (format === 'SYNTHETIQUE') {
      const syntheticRows = buildSyntheticRows(lignesPrestations);
      for (const item of syntheticRows) {
        doc.text(`${item.label} .......................... ${formatMoney(item.amount)} (TTC)`);
      }
    } else {
      for (const ligne of lignesPrestations) {
        const signe = ligne.type === 'AJUSTEMENT_BAISSE' ? '-' : '';
        const tvaSuffix =
          ligne.type === 'TAXE_SEJOUR'
            ? ' [0 %]'
            : ligne.tauxTva && Number(ligne.tauxTva) > 0
              ? ` [TVA ${Number(ligne.tauxTva).toFixed(0)} %]`
              : '';
        doc.text(
          `${ligne.libelle}${tvaSuffix} .......................... ${signe}${Number(ligne.montant).toFixed(2)} MAD (TTC)`,
        );
      }
    }

    // Ventilation fiscale figée CGI Art. 145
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

    doc.moveDown(0.9);
    if (hasBreakdown) {
      doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
      doc.text(`Total HT : ${formatMoney(totalHt)}`, { align: 'right' });
      if (totalTva10 > 0) {
        doc.text(`TVA 10 % (Hébergement & Restauration) : ${formatMoney(totalTva10)}`, {
          align: 'right',
        });
      }
      if (totalTva20 > 0) {
        doc.text(`TVA 20 % (Extras & Services) : ${formatMoney(totalTva20)}`, {
          align: 'right',
        });
      }
      if (totalTaxes > 0) {
        doc.text(`Taxes statutaires TPT + TS (0 % TVA) : ${formatMoney(totalTaxes)}`, {
          align: 'right',
        });
      }
      doc.moveDown(0.3);
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#0f172a')
      .text(`Total TTC : ${formatMoney(totalTTC)}`, {
        align: 'right',
      });

    if (dejaRegle > 0) {
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#334155')
        .text(`Déjà réglé : ${formatMoney(dejaRegle)}`, { align: 'right' })
        .text(`Reste à payer : ${formatMoney(resteAPayer)}`, {
          align: 'right',
        });
      if (creditClient > 0) {
        doc.text(`Crédit client / Trop-perçu : ${formatMoney(creditClient)}`, {
          align: 'right',
        });
      }
    }

    // Montant en toutes lettres (CGI Art. 145)
    doc.moveDown(1);
    doc
      .font('Helvetica-Oblique')
      .fontSize(9.5)
      .fillColor('#1e293b')
      .text(
        `Arrêtée la présente facture à la somme de : ${montantEnLettres(totalTTC)}.`,
      );

    // Pied de page légal
    const footerLines = [
      `${hotel.raisonSociale} — ICE : ${hotel.ice} — RC : ${hotel.rc} — IF : ${hotel.identifiantFiscal}${hotel.patente ? ` — Patente : ${hotel.patente}` : ''}${hotel.cnss ? ` — CNSS : ${hotel.cnss}` : ''}`,
      `Document généré le ${formatDate(new Date())} — facture émise le ${formatDate(invoice.createdAt)}.`,
    ];
    doc
      .fontSize(7.5)
      .font('Helvetica')
      .fillColor('#64748b')
      .text(footerLines.join('\n'), 45, doc.page.height - 62, {
        align: 'center',
        width: doc.page.width - 90,
      });

    doc.end();
  });
}
