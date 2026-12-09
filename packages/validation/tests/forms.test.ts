import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  LOGO_DATA_URL_MAX_LENGTH,
  createRestaurantFormSchema,
  createStaffUserFormSchema,
  loginFormSchema,
  managerAccountFormSchema,
  restaurantFormSchema,
} from '../src/index.ts';

const restaurantInput = {
  name: '  Dar Zitoun ',
  slug: 'dar-zitoun',
  currency: 'MAD',
  address: '  Casablanca ',
  logoUrl: '',
  alertDelaySeconds: '120',
  cancellationRules: 'Les commandes ne peuvent plus être annulées après préparation.',
};

test('login form validates and trims email without imposing account-creation password rules', () => {
  assert.deepEqual(loginFormSchema.parse({ email: ' admin@example.com ', password: 'short' }), {
    email: 'admin@example.com',
    password: 'short',
  });
  assert.equal(loginFormSchema.safeParse({ email: 'invalid', password: '' }).success, false);
});

test('restaurant form validates URL slugs, optional URLs and integer alert delays', () => {
  const result = restaurantFormSchema.safeParse(restaurantInput);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.name, 'Dar Zitoun');
    assert.equal(result.data.address, 'Casablanca');
    assert.equal(result.data.logoUrl, undefined);
    assert.equal(result.data.settings.alertDelaySeconds, 120);
  }

  for (const slug of ['Dar-Zitoun', '-dar', 'dar-', 'dar--zitoun', 'dar_zitoun']) {
    assert.equal(restaurantFormSchema.safeParse({ ...restaurantInput, slug }).success, false);
  }
  for (const alertDelaySeconds of ['', '-1', '1.5', 'not-a-number']) {
    assert.equal(
      restaurantFormSchema.safeParse({ ...restaurantInput, alertDelaySeconds }).success,
      false
    );
  }
  assert.equal(
    restaurantFormSchema.safeParse({ ...restaurantInput, logoUrl: 'not a URL' }).success,
    false
  );
});

test('restaurant form accepts an image picked from disk and rejects unsuitable data URLs', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
  const result = restaurantFormSchema.safeParse({ ...restaurantInput, logoUrl: image });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.logoUrl, image);

  assert.equal(
    restaurantFormSchema.safeParse({ ...restaurantInput, logoUrl: 'data:text/plain;base64,SGVsbG8=' })
      .success,
    false
  );
  const oversized = `data:image/png;base64,${'A'.repeat(LOGO_DATA_URL_MAX_LENGTH)}`;
  assert.equal(restaurantFormSchema.safeParse({ ...restaurantInput, logoUrl: oversized }).success, false);
});

test('creating a restaurant validates and maps its first manager account', () => {
  const result = createRestaurantFormSchema.safeParse({
    ...restaurantInput,
    managerName: '  Samira ',
    managerEmail: ' samira@example.com ',
    managerPassword: 'a-secure-password',
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data.manager, {
      name: 'Samira',
      email: 'samira@example.com',
      password: 'a-secure-password',
    });
  }

  assert.equal(
    createRestaurantFormSchema.safeParse({
      ...restaurantInput,
      managerName: '',
      managerEmail: 'samira@example.com',
      managerPassword: 'short',
    }).success,
    false
  );
});

test('manager and staff forms reject invalid credentials and roles', () => {
  const account = {
    name: '  Amine ',
    email: ' amine@example.com ',
    password: 'a-secure-password',
  };
  assert.deepEqual(managerAccountFormSchema.parse(account), {
    name: 'Amine',
    email: 'amine@example.com',
    password: 'a-secure-password',
  });
  assert.equal(managerAccountFormSchema.safeParse({ ...account, password: 'short' }).success, false);
  assert.deepEqual(createStaffUserFormSchema.parse({ ...account, role: 'kitchen' }).role, 'kitchen');
  assert.equal(createStaffUserFormSchema.safeParse({ ...account, role: 'admin' }).success, false);
});
