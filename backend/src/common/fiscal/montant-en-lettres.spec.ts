import { montantEnLettres } from './montant-en-lettres';

describe('montantEnLettres (MAD)', () => {
  it('convertit zéro et un dirham avec accord singulier', () => {
    expect(montantEnLettres(0)).toBe('Zéro dirham');
    expect(montantEnLettres(1)).toBe('Un dirham');
  });

  it('convertit des montants hôteliers usuels sans centimes', () => {
    expect(montantEnLettres(415)).toBe('Quatre cent quinze dirhams');
    expect(montantEnLettres('200.00')).toBe('Deux cents dirhams');
    expect(montantEnLettres(80)).toBe('Quatre-vingts dirhams');
    expect(montantEnLettres(1000)).toBe('Mille dirhams');
    expect(montantEnLettres(200000)).toBe('Deux cent mille dirhams');
  });

  it('convertit les centimes avec accord singulier/pluriel', () => {
    expect(montantEnLettres(415.3)).toBe(
      'Quatre cent quinze dirhams et trente centimes',
    );
    expect(montantEnLettres(81.01)).toBe(
      'Quatre-vingt-un dirhams et un centime',
    );
    expect(montantEnLettres('12345.67')).toBe(
      'Douze mille trois cent quarante-cinq dirhams et soixante-sept centimes',
    );
  });

  it('gère les cas soixante-et-onze et quatre-vingt-dix', () => {
    expect(montantEnLettres(71)).toBe('Soixante et onze dirhams');
    expect(montantEnLettres(91)).toBe('Quatre-vingt-onze dirhams');
    expect(montantEnLettres(99.95)).toBe(
      'Quatre-vingt-dix-neuf dirhams et quatre-vingt-quinze centimes',
    );
  });
});
