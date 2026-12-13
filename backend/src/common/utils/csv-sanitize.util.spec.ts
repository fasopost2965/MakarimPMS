import { buildSanitizedCsv, sanitizeCsvCell } from './csv-sanitize.util';

describe('csv-sanitize.util (CWE-1236)', () => {
  describe('sanitizeCsvCell', () => {
    it('retourne une chaîne vide pour null et undefined', () => {
      expect(sanitizeCsvCell(null)).toBe('');
      expect(sanitizeCsvCell(undefined)).toBe('');
    });

    it('préserve les chaînes ordinaires sans altération', () => {
      expect(sanitizeCsvCell('Alaoui')).toBe('Alaoui');
      expect(sanitizeCsvCell('Chambre 101')).toBe('Chambre 101');
      expect(sanitizeCsvCell('2026-12-07')).toBe('2026-12-07');
    });

    it('préserve les nombres finis positifs et négatifs strictement typés number', () => {
      expect(sanitizeCsvCell(42)).toBe('42');
      expect(sanitizeCsvCell(-125.5)).toBe('-125.5');
      expect(sanitizeCsvCell(0)).toBe('0');
      expect(sanitizeCsvCell(Number.NaN)).toBe('');
      expect(sanitizeCsvCell(Number.POSITIVE_INFINITY)).toBe('');
    });

    it('sérialise les booléens', () => {
      expect(sanitizeCsvCell(true)).toBe('true');
      expect(sanitizeCsvCell(false)).toBe('false');
    });

    it.each([
      ['=SUM(A1:A10)', "'=SUM(A1:A10)"],
      ["=CMD|' /C calc'!A0", "'=CMD|' /C calc'!A0"],
      ['+212600000000', "'+212600000000"],
      ['-1+1', "'-1+1"],
      ['@SUM(1+1)', "'@SUM(1+1)"],
      ['\t=1+1', "'\t=1+1"],
      ['   =1+1', "'   =1+1"],
      [' \t+cmd', "' \t+cmd"],
    ])(
      'neutralise la formule %j en préfixant une apostrophe',
      (input, expected) => {
        expect(sanitizeCsvCell(input)).toBe(expected);
      },
    );

    it('neutralise un préfixe \\r et encapsule la cellule entre guillemets RFC 4180', () => {
      expect(sanitizeCsvCell('\r=1+1')).toBe('"\'\r=1+1"');
    });

    it('échappe correctement les guillemets, virgules, points-virgules et retours à la ligne', () => {
      expect(sanitizeCsvCell('Dupont, Jean')).toBe('"Dupont, Jean"');
      expect(sanitizeCsvCell('Dupont; Jean')).toBe('"Dupont; Jean"');
      expect(sanitizeCsvCell('Hôtel "Makarim"')).toBe('"Hôtel ""Makarim"""');
      expect(sanitizeCsvCell('Ligne 1\nLigne 2')).toBe('"Ligne 1\nLigne 2"');
    });

    it('combine neutralisation de formule et échappement RFC 4180', () => {
      expect(
        sanitizeCsvCell('=HYPERLINK("https://evil.example","Cliquer")'),
      ).toBe('"\'=HYPERLINK(""https://evil.example"",""Cliquer"")"');
      expect(sanitizeCsvCell('=1+1;malicious')).toBe('"\'=1+1;malicious"');
    });
  });

  describe('buildSanitizedCsv', () => {
    it('génère un CSV virgule sans BOM par défaut et neutralise les cellules dangereuses', () => {
      const csv = buildSanitizedCsv(
        ['Nom', 'Note', 'Montant'],
        [
          ['=CMD()', 'Client "VIP", priorité', -50],
          ['Alaoui', '+123', 200],
        ],
      );
      expect(csv).toBe(
        [
          'Nom,Note,Montant',
          '\'=CMD(),"Client ""VIP"", priorité",-50',
          "Alaoui,'+123,200",
        ].join('\r\n'),
      );
    });

    it('supporte le séparateur point-virgule et le BOM UTF-8 pour Excel', () => {
      const csv = buildSanitizedCsv(
        ['Nom', 'Ville'],
        [['@evil', 'Tétouan; Maroc']],
        { delimiter: ';', bom: true },
      );
      expect(csv).toBe('\uFEFFNom;Ville\r\n\'@evil;"Tétouan; Maroc"');
    });
  });
});
