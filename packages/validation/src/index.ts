import { z } from 'zod';

const requiredText = () =>
  z
    .string({ required_error: 'validation.required', invalid_type_error: 'validation.required' })
    .trim()
    .min(1, 'validation.required');

const emailAddress = () =>
  z
    .string({ required_error: 'validation.required', invalid_type_error: 'validation.email' })
    .trim()
    .email('validation.email');

/**
 * Taille maximale du **fichier source** choisi dans le navigateur (10 Mio).
 *
 * Ce n'est pas la taille stockée : l'image est **recompressée** avant l'envoi
 * (`apps/admin/src/services/image-resize.ts`) — un logo affiché à 40–80 px n'a aucune
 * raison de peser 2 Mo. SVG excepté : il est vectoriel et transmis tel quel.
 */
export const LOGO_FILE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Côté le plus long de l'image recompressée (px). 512 couvre un affichage ≤ 128 px en
 * écran retina, sans perte visible.
 */
export const LOGO_MAX_DIMENSION = 512;

/** Qualité de réencodage WebP : visuellement identique à l'original à cette taille. */
export const LOGO_QUALITY = 0.85;

/**
 * Longueur maximale d'une URL `data:` **après compression** (≈ 150 Kio binaires).
 *
 * ⚠️ Doit rester aligné avec `LOGO_DATA_URL_MAX_LENGTH` de
 * `apps/api/src/core/logo.ts` (garde-fou côté serveur) : c'est la même limite vue des
 * deux côtés. La changer impose de changer les deux.
 */
export const LOGO_DATA_URL_MAX_LENGTH = 200_000;

const logoImageDataUrl = /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

const accountCredentialsSchema = z.object({
  name: requiredText(),
  email: emailAddress(),
  password: z
    .string({ required_error: 'validation.required', invalid_type_error: 'validation.required' })
    .min(12, 'validation.password'),
});

const restaurantFieldsSchema = z.object({
  name: requiredText(),
  slug: z
    .string({ required_error: 'validation.required', invalid_type_error: 'validation.slug' })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'validation.slug'),
  currency: z.enum(['MAD', 'EUR', 'USD'], {
    required_error: 'validation.required',
    invalid_type_error: 'validation.invalid',
  }),
  address: z
    .string({ required_error: 'validation.invalid', invalid_type_error: 'validation.invalid' })
    .trim(),
  logoUrl: z
    .string({ required_error: 'validation.invalid', invalid_type_error: 'validation.invalid' })
    .trim()
    .refine((value) => value === '' || URL.canParse(value), 'validation.url')
    .refine(
      (value) =>
        !value.startsWith('data:') ||
        (logoImageDataUrl.test(value) && value.length <= LOGO_DATA_URL_MAX_LENGTH),
      'validation.logoImage'
    ),
  alertDelaySeconds: z
    .string({ required_error: 'validation.required', invalid_type_error: 'validation.integer' })
    .trim()
    .min(1, 'validation.required')
    .regex(/^\d+$/, 'validation.integer')
    .transform(Number)
    .refine(Number.isSafeInteger, 'validation.integer'),
  cancellationRules: z.string({
    required_error: 'validation.invalid',
    invalid_type_error: 'validation.invalid',
  }),
});

function toRestaurantWritePayload(values: z.output<typeof restaurantFieldsSchema>) {
  const { alertDelaySeconds, cancellationRules, address, logoUrl, ...restaurant } = values;
  return {
    ...restaurant,
    address: address || undefined,
    logoUrl: logoUrl || undefined,
    settings: { alertDelaySeconds, cancellationRules },
  };
}

export const loginFormSchema = z.object({
  email: emailAddress(),
  password: z
    .string({ required_error: 'validation.required', invalid_type_error: 'validation.required' })
    .min(1, 'validation.required'),
});

export const managerAccountFormSchema = accountCredentialsSchema;

export const restaurantFormSchema = restaurantFieldsSchema.transform(toRestaurantWritePayload);

export const createRestaurantFormSchema = restaurantFieldsSchema
  .extend({
    managerName: requiredText(),
    managerEmail: emailAddress(),
    managerPassword: z
      .string({ required_error: 'validation.required', invalid_type_error: 'validation.required' })
      .min(12, 'validation.password'),
  })
  .transform(({ managerName, managerEmail, managerPassword, ...restaurant }) => ({
    ...toRestaurantWritePayload(restaurant),
    manager: {
      name: managerName,
      email: managerEmail,
      password: managerPassword,
    },
  }));

export const createStaffUserFormSchema = accountCredentialsSchema.extend({
  role: z.enum(['server', 'kitchen', 'manager'], {
    required_error: 'validation.required',
    invalid_type_error: 'validation.invalid',
  }),
});

// ---------------------------------------------------------------------------
// Menu (gérant) — catégories, plats, ingrédients
// ---------------------------------------------------------------------------
//
// Les formulaires ne saisissent que la version FR (les autres langues sont
// conservées côté page lors d'une modification) et manipulent les nombres comme
// des chaînes, comme `alertDelaySeconds` ci-dessus.

/** Allergènes du contrat `Allergen` (`packages/types`), dans l'ordre d'affichage. */
export const ALLERGEN_VALUES = [
  'gluten',
  'lactose',
  'nuts',
  'eggs',
  'fish',
  'shellfish',
  'soy',
  'celery',
  'mustard',
  'sesame',
  'sulfites',
] as const;

/** Prix saisi au clavier : nombre positif ou nul, virgule décimale acceptée. */
const priceField = () =>
  z
    .string({ required_error: 'validation.price', invalid_type_error: 'validation.price' })
    .trim()
    .min(1, 'validation.price')
    .refine((value) => /^\d+(?:[.,]\d+)?$/.test(value), 'validation.price')
    .transform((value) => Number(value.replace(',', '.')))
    .refine((value) => Number.isFinite(value) && value >= 0, 'validation.price');

/** Position facultative : vide = laissée au serveur (ajout en fin de menu). */
const optionalPositionField = () =>
  z
    .string({ invalid_type_error: 'validation.integer' })
    .trim()
    .optional()
    .transform((value) => (value === undefined || value === '' ? undefined : value))
    .refine((value) => value === undefined || /^\d+$/.test(value), 'validation.integer')
    .transform((value) => (value === undefined ? undefined : Number(value)))
    .refine((value) => value === undefined || Number.isSafeInteger(value), 'validation.integer');

/** Chemin local (`/images/…`), data URL d'image ou URL http(s) : pas d'autre schéma. */
function isPhotoLocation(value: string): boolean {
  if (value.startsWith('/') || value.startsWith('data:image/')) return true;
  if (!URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === 'http:' || protocol === 'https:';
}

/** Photo facultative : vide → `null` (retire la photo lors d'une modification). */
const optionalPhotoUrlField = () =>
  z
    .string({ invalid_type_error: 'validation.photoUrl' })
    .trim()
    .optional()
    .transform((value) => (value === undefined || value === '' ? null : value))
    .refine((value) => value === null || isPhotoLocation(value), 'validation.photoUrl');

const requiredSelection = (message: string) =>
  z
    .string({ required_error: message, invalid_type_error: message })
    .trim()
    .min(1, message);

/** Allergène facultatif : chaîne vide = aucun allergène (`null` dans le payload). */
const allergenField = () =>
  z
    .string({ required_error: 'validation.invalid', invalid_type_error: 'validation.invalid' })
    .trim()
    .refine(
      (value) => value === '' || (ALLERGEN_VALUES as readonly string[]).includes(value),
      'validation.invalid'
    )
    .transform((value) => (value === '' ? null : (value as (typeof ALLERGEN_VALUES)[number])));

/**
 * Formulaire catégorie : `{ name, position }` (chaînes) → `CategoryWritePayload`.
 * La position vide est omise pour laisser le serveur ajouter en fin de menu.
 */
export const categoryFormSchema = z
  .object({
    name: requiredText(),
    position: optionalPositionField(),
  })
  .transform(({ name, position }) => {
    const payload: { name: { fr: string }; position?: number } = { name: { fr: name } };
    if (position !== undefined) payload.position = position;
    return payload;
  });

/** Formulaire plat : `{ name, description, price, categoryId, … }` → `DishWritePayload`. */
export const dishFormSchema = z
  .object({
    name: requiredText(),
    // Description facultative côté API (`localizedText(..., false)`) : vide acceptée.
    description: z
      .string({ required_error: 'validation.invalid', invalid_type_error: 'validation.invalid' })
      .trim(),
    price: priceField(),
    categoryId: requiredSelection('validation.category'),
    available: z.boolean({
      required_error: 'validation.invalid',
      invalid_type_error: 'validation.invalid',
    }),
    ingredientIds: z.array(z.string()).default([]),
    photoUrl: optionalPhotoUrlField(),
  })
  .transform((values) => ({
    categoryId: values.categoryId,
    name: { fr: values.name },
    description: { fr: values.description },
    price: values.price,
    photoUrl: values.photoUrl,
    ingredientIds: values.ingredientIds,
    available: values.available,
  }));

/** Formulaire ingrédient : `{ name, price, removable, optional, available, allergen }` → `IngredientWritePayload`. */
export const ingredientFormSchema = z
  .object({
    name: requiredText(),
    price: priceField(),
    removable: z.boolean({
      required_error: 'validation.invalid',
      invalid_type_error: 'validation.invalid',
    }),
    optional: z.boolean({
      required_error: 'validation.invalid',
      invalid_type_error: 'validation.invalid',
    }),
    available: z.boolean({
      required_error: 'validation.invalid',
      invalid_type_error: 'validation.invalid',
    }),
    allergen: allergenField(),
  })
  .transform((values) => ({
    name: { fr: values.name },
    price: values.price,
    removable: values.removable,
    optional: values.optional,
    available: values.available,
    allergen: values.allergen,
  }));

export type RestaurantFormValues = z.input<typeof restaurantFieldsSchema>;
