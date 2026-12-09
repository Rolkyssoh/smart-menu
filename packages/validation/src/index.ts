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

/** Taille maximale du fichier logo lu dans le navigateur (512 Kio). */
export const LOGO_FILE_MAX_BYTES = 512 * 1024;
/** Longueur maximale d'une URL `data:` produite par la lecture base64 du fichier. */
export const LOGO_DATA_URL_MAX_LENGTH = 720_000;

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
