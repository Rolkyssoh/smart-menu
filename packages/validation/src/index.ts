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

export type RestaurantFormValues = z.input<typeof restaurantFieldsSchema>;
