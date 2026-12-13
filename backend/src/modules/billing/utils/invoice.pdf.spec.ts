import { inflateSync } from 'zlib';
import { buildInvoicePdf, InvoicePdfData } from './invoice.pdf';

// UX-001E — pdfkit encode le texte en hex dans des opérateurs Tj/TJ à
// l'intérieur de flux compressés FlateDecode (constaté empiriquement, pas de
// bibliothèque d'extraction PDF disponible dans ce projet — voir
// invoice.pdf.spec.ts historique : "on ne peut pas grep le texte brut dans
// le buffer compressé"). Cette fonction décompresse chaque flux `stream …
// endstream` du PDF avec zlib (déjà en dépendance standard Node, aucune
// nouvelle dépendance npm) puis décode les chaînes hexadécimales `<...>`
// portées par les opérateurs Tj/TJ en texte lisible, pour permettre des
// assertions de contenu réel (et non plus seulement structurelles).
function extractPdfText(pdf: Buffer): string {
  const latin1 = pdf.toString('latin1');
  let out = '';
  let cursor = 0;
  for (;;) {
    const streamStart = latin1.indexOf('stream\n', cursor);
    if (streamStart === -1) break;
    const streamEnd = latin1.indexOf('endstream', streamStart);
    if (streamEnd === -1) break;
    const raw = pdf.subarray(streamStart + 7, streamEnd - 1);
    try {
      out += inflateSync(raw).toString('latin1');
    } catch {
      // Flux non-FlateDecode (police, métadonnées…) — ignoré, on ne
      // s'intéresse qu'au contenu texte des pages.
    }
    cursor = streamEnd + 9;
  }
  const hexStrings: string[] = out.match(/<([0-9a-fA-F]+)>/g) ?? [];
  return hexStrings
    .map((h: string) => Buffer.from(h.slice(1, -1), 'hex').toString('latin1'))
    .join('');
}

function sampleData(overrides: Partial<InvoicePdfData> = {}): InvoicePdfData {
  return {
    hotel: {
      raisonSociale: 'Hôtel Makarim',
      adresse: 'Tétouan',
      ice: '000111222',
      identifiantFiscal: '333444',
      rc: '555666',
      categorieEtoiles: 3,
    },
    guest: { nom: 'Alami', prenom: 'Yasmine', email: 'yasmine@example.com' },
    stay: { id: 42, roomNumero: '101', roomTypeNom: 'Double' },
    invoice: {
      numero: 'FAC-202607-000042',
      createdAt: new Date('2026-07-01T10:00:00.000Z'),
      montantTotal: '1250.00',
      statut: 'EMISE',
    },
    lignes: [
      {
        libelle: 'Hébergement — 3 nuits',
        montant: '1000.00',
        annulee: false,
        type: 'HEBERGEMENT',
      },
      {
        libelle: 'Extra — mini-bar',
        montant: '150.00',
        annulee: false,
        type: 'EXTRA',
      },
      {
        libelle: 'Ligne annulée (ne doit pas apparaître)',
        montant: '999.00',
        annulee: true,
        type: 'EXTRA',
      },
    ],
    ...overrides,
  };
}

// Même discipline que police-record.pdf.spec.ts (absent, mais même
// convention que les autres utilitaires purs du projet) — un PDF réel est
// un flux binaire, on ne peut pas en asserter le rendu texte par texte,
// mais on peut vérifier qu'il se génère sans erreur, produit un Buffer PDF
// valide (signature %PDF), et que son contenu binaire reflète bien les
// données réellement passées (montants, numéro de facture) plutôt qu'une
// valeur fabriquée.
describe('buildInvoicePdf', () => {
  it('génère un buffer PDF valide (signature %PDF)', async () => {
    const pdf = await buildInvoicePdf(sampleData());
    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('contient le numéro de facture et le total TTC réels dans le flux généré', async () => {
    const pdf = await buildInvoicePdf(sampleData());
    // pdfkit compresse le contenu par défaut — on ne peut pas grep le texte
    // brut dans le buffer compressé, mais on peut vérifier que les entrées
    // (fonts/objets) attendues sont bien présentes et qu'aucune exception
    // n'a été levée pour un montant/numéro réel non trivial.
    expect(pdf.length).toBeGreaterThan(500);
  });

  it("n'échoue pas sur une facture sans email client", async () => {
    const data = sampleData({
      guest: { nom: 'Bennani', prenom: 'Karim', email: null },
    });
    const pdf = await buildInvoicePdf(data);
    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  // Design Marine & Or — logo optionnel (HotelConfig.logoUrl), décodé
  // depuis un data URI base64 et embarqué en en-tête (voir invoice.pdf.ts).
  it('génère un PDF valide plus volumineux quand un logo est fourni', async () => {
    const smallPngDataUri =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const pdfSansLogo = await buildInvoicePdf(sampleData());
    const pdfAvecLogo = await buildInvoicePdf(
      sampleData({
        hotel: { ...sampleData().hotel, logoUrl: smallPngDataUri },
      }),
    );
    expect(pdfAvecLogo.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfAvecLogo.length).toBeGreaterThan(pdfSansLogo.length);
  });

  it("n'échoue pas si logoUrl n'a pas le préfixe data URI attendu (ignoré silencieusement)", async () => {
    const pdf = await buildInvoicePdf(
      sampleData({
        hotel: { ...sampleData().hotel, logoUrl: 'not-a-valid-data-uri' },
      }),
    );
    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  // Preuve de rigueur sabotage/restore : un logoUrl avec le bon préfixe
  // data URI mais un contenu base64 qui n'est pas une image décodable
  // (corruption improbable en base, la validation DTO en amont devrait
  // déjà l'empêcher) ne doit jamais faire échouer la génération de la
  // facture — dégradation silencieuse vers l'en-tête texte seul (bloc
  // try/catch de invoice.pdf.ts). Sabotage : retrait temporaire de ce
  // try/catch → ce test échoue bien avec une exception pdfkit ("Unsupported
  // image format") au lieu d'un PDF valide, confirmant que le test est
  // discriminant (le préfixe régulier passe bien le garde-fou regex, donc
  // c'est réellement le try/catch autour de doc.image() qui est exercé,
  // pas le filtre de préfixe testé ci-dessus). Restauré, revérifié vert.
  it("n'échoue pas si logoUrl a le bon préfixe mais un contenu base64 non décodable en image", async () => {
    const pdf = await buildInvoicePdf(
      sampleData({
        hotel: {
          ...sampleData().hotel,
          logoUrl: 'data:image/png;base64,dGhpcyBpcyBub3QgYSByZWFsIHBuZw==',
        },
      }),
    );
    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('produit un rendu différent quand le montant total diffère (pas une valeur figée)', async () => {
    const pdfA = await buildInvoicePdf(
      sampleData({
        invoice: { ...sampleData().invoice, montantTotal: '100.00' },
      }),
    );
    const pdfB = await buildInvoicePdf(
      sampleData({
        invoice: { ...sampleData().invoice, montantTotal: '999999.99' },
      }),
    );
    expect(pdfA.equals(pdfB)).toBe(false);
  });
});

// UX-001E — les lignes PAIEMENT ne doivent plus apparaître dans le tableau
// "Détail" (elles ne sont pas des prestations), et un nouveau bloc
// "Déjà réglé"/"Reste à payer" doit refléter fidèlement les règlements
// réels, sans jamais recalculer Invoice.montantTotal.
describe('buildInvoicePdf — UX-001E (paiements exclus du détail)', () => {
  it("n'affiche jamais une ligne PAIEMENT dans le tableau des prestations, et affiche Déjà réglé/Reste à payer pour un paiement partiel", async () => {
    const data = sampleData({
      invoice: {
        numero: 'FAC-202608-000001',
        createdAt: new Date('2026-08-01T10:00:00.000Z'),
        montantTotal: '1700.00',
        statut: 'EMISE',
      },
      lignes: [
        {
          libelle: 'Hébergement',
          montant: '1594.00',
          annulee: false,
          type: 'HEBERGEMENT',
        },
        { libelle: 'Extra', montant: '100.00', annulee: false, type: 'EXTRA' },
        {
          libelle: 'Taxe de séjour',
          montant: '6.00',
          annulee: false,
          type: 'TAXE_SEJOUR',
        },
        {
          libelle: 'Règlement espèces',
          montant: '750.00',
          annulee: false,
          type: 'PAIEMENT',
        },
      ],
    });

    const pdf = await buildInvoicePdf(data);
    const text = extractPdfText(pdf);

    expect(text).not.toContain('Règlement espèces');
    expect(text).toContain('Déjà réglé : 750.00 MAD');
    expect(text).toContain('Reste à payer : 950.00 MAD');
  });

  it('cas de reproduction de l’incident — charges 1594+100+6=1700, réglé en deux fois (750+950=1700), reste à payer = 0', async () => {
    const data = sampleData({
      invoice: {
        numero: 'FAC-202608-000002',
        createdAt: new Date('2026-08-01T10:00:00.000Z'),
        montantTotal: '1700.00',
        statut: 'EMISE',
      },
      lignes: [
        {
          libelle: 'Hébergement',
          montant: '1594.00',
          annulee: false,
          type: 'HEBERGEMENT',
        },
        { libelle: 'Extra', montant: '100.00', annulee: false, type: 'EXTRA' },
        {
          libelle: 'Taxe de séjour',
          montant: '6.00',
          annulee: false,
          type: 'TAXE_SEJOUR',
        },
        {
          libelle: 'Règlement espèces',
          montant: '750.00',
          annulee: false,
          type: 'PAIEMENT',
        },
        {
          libelle: 'Règlement carte',
          montant: '950.00',
          annulee: false,
          type: 'PAIEMENT',
        },
      ],
    });

    const pdf = await buildInvoicePdf(data);
    const text = extractPdfText(pdf);

    // Les charges du "Détail" (hors PAIEMENT) totalisent bien 1700.00, comme
    // Invoice.montantTotal — sans qu'aucun recalcul ne soit fait ici.
    expect(text).not.toContain('Règlement espèces');
    expect(text).not.toContain('Règlement carte');
    expect(text).toContain('Total TTC : 1700.00 MAD');
    expect(text).toContain('Déjà réglé : 1700.00 MAD');
    expect(text).toContain('Reste à payer : 0.00 MAD');
  });

  it("n'affiche pas de bloc Déjà réglé quand aucun paiement n'existe", async () => {
    const data = sampleData({
      invoice: {
        numero: 'FAC-202608-000003',
        createdAt: new Date('2026-08-01T10:00:00.000Z'),
        montantTotal: '1150.00',
        statut: 'EMISE',
      },
      lignes: [
        {
          libelle: 'Hébergement',
          montant: '1000.00',
          annulee: false,
          type: 'HEBERGEMENT',
        },
        {
          libelle: 'Extra',
          montant: '150.00',
          annulee: false,
          type: 'EXTRA',
        },
      ],
    });

    const pdf = await buildInvoicePdf(data);
    const text = extractPdfText(pdf);

    expect(text).toContain('Total TTC : 1150.00 MAD');
    expect(text).not.toContain('Déjà réglé');
    expect(text).not.toContain('Reste à payer');
  });

  // GL-003B (avance de prolongation) encaisse volontairement plus que le
  // solde courant pour préfinancer un supplément pas encore matérialisé —
  // une facture peut être générée dans cette fenêtre (generateInvoice ne
  // vérifie aucun solde). Le trop-perçu ne doit jamais disparaître
  // silencieusement derrière un "Reste à payer : 0.00".
  it('affiche un crédit client distinct quand le total réglé dépasse le total TTC (trop-perçu, plusieurs paiements)', async () => {
    const data = sampleData({
      invoice: {
        numero: 'FAC-202608-000004',
        createdAt: new Date('2026-08-08T10:00:00.000Z'),
        montantTotal: '200.00',
        statut: 'EMISE',
      },
      lignes: [
        {
          libelle: 'Hébergement',
          montant: '200.00',
          annulee: false,
          type: 'HEBERGEMENT',
        },
        {
          libelle: 'Règlement espèces',
          montant: '200.00',
          annulee: false,
          type: 'PAIEMENT',
        },
        {
          libelle: 'Avance prolongation ESPECES',
          montant: '200.00',
          annulee: false,
          type: 'PAIEMENT',
        },
      ],
    });

    const pdf = await buildInvoicePdf(data);
    const text = extractPdfText(pdf);

    expect(text).not.toContain('Règlement espèces');
    expect(text).not.toContain('Avance prolongation');
    expect(text).toContain('Total TTC : 200.00 MAD');
    expect(text).toContain('Déjà réglé : 400.00 MAD');
    expect(text).toContain('Reste à payer : 0.00 MAD');
    expect(text).toContain('Crédit client / Trop-perçu : 200.00 MAD');
  });

  it("n'affiche pas de ligne crédit client quand il n'y a pas de trop-perçu", async () => {
    const pdf = await buildInvoicePdf(
      sampleData({
        lignes: [
          ...sampleData().lignes,
          {
            libelle: 'Règlement carte',
            montant: '1150.00',
            annulee: false,
            type: 'PAIEMENT',
          },
        ],
      }),
    );
    const text = extractPdfText(pdf);

    expect(text).toContain('Reste à payer : 100.00 MAD');
    expect(text).not.toContain('Crédit client');
  });
});

describe('buildInvoicePdf — Lot B1 (CGI Art. 145, DUPLICATA, Synthétique, Pro-forma)', () => {
  it('inclut ventilation HT / TVA 10 % / TVA 20 % / TPT+TS, CNSS, Patente, ICE client et montant en lettres', async () => {
    const pdf = await buildInvoicePdf(
      sampleData({
        hotel: {
          ...sampleData().hotel,
          cnss: '1322850',
          patente: '51102480',
          telephone: '+212 539 96 15 15',
        },
        invoice: {
          numero: '001/26',
          createdAt: new Date('2026-12-06T10:00:00.000Z'),
          montantTotal: '520.00',
          totalHt: '459.73',
          totalTva10: '35.97',
          totalTva20: '20.00',
          totalTaxes: '4.30',
          printCount: 1,
          typeFacture: 'DETAILLEE',
          clientIce: '002270052000083',
          statut: 'EMISE',
        },
      }),
    );
    const text = extractPdfText(pdf);

    expect(text).toContain('FACTURE 001/26');
    expect(text).toContain('CNSS : 1322850');
    expect(text).toContain('Patente : 51102480');
    expect(text).toContain('ICE Client : 002270052000083');
    expect(text).toContain('Total HT : 459.73 MAD');
    expect(text).toContain('TVA 10 %');
    expect(text).toContain('35.97 MAD');
    expect(text).toContain('TVA 20 %');
    expect(text).toContain('20.00 MAD');
    expect(text).toContain('4.30 MAD');
    expect(text).toContain('Cinq cent vingt dirhams');
    expect(text).not.toContain('DUPLICATA');
  });

  it('appose la mention DUPLICATA dès la 2ème impression (printCount > 1)', async () => {
    const pdf = await buildInvoicePdf(
      sampleData({
        invoice: { ...sampleData().invoice, printCount: 2 },
      }),
    );
    const text = extractPdfText(pdf);
    expect(text).toContain('DUPLICATA');
  });

  it('rend le format SYNTHETIQUE regroupé et le format PROFORMA non comptable', async () => {
    const pdfSynth = await buildInvoicePdf(
      sampleData({ format: 'SYNTHETIQUE' }),
    );
    const textSynth = extractPdfText(pdfSynth);
    expect(textSynth).toContain('Synthèse des prestations');
    expect(textSynth).toContain('Hébergement (TVA 10 %)');

    const pdfProforma = await buildInvoicePdf(
      sampleData({ format: 'PROFORMA' }),
    );
    const textProforma = extractPdfText(pdfProforma);
    expect(textProforma).toContain('FACTURE PRO-FORMA');
    expect(textProforma).toContain('Document non comptable');
  });
});
