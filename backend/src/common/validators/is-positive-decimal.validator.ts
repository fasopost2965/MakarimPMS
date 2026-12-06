import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

// Lot A — validation stricte de positivité (> 0) pour les montants décimaux
// transportés en chaîne (`@IsDecimal({ decimal_digits: '1,2' })`). Évite
// qu'un montant négatif ou nul (ex. "-50.00") ne contourne le DTO et ne
// déclenche une erreur 500 sur la contrainte CHECK MySQL (CH-025).
export function IsPositiveDecimal(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isPositiveDecimal',
      target: object.constructor,
      propertyName,
      options: {
        message: `${propertyName} doit être strictement supérieur à 0.`,
        ...validationOptions,
      },
      validator: {
        validate(value: unknown, _args: ValidationArguments): boolean {
          if (typeof value !== 'string' || value.trim() === '') return false;
          if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return false;
          return Number(value) > 0;
        },
      },
    });
  };
}
