import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ALLERGEN_VALUES,
  LOGO_DATA_URL_MAX_LENGTH,
  categoryFormSchema,
  createRestaurantFormSchema,
  createStaffUserFormSchema,
  dishFormSchema,
  ingredientFormSchema,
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

test('category form trims the FR name and maps an optional position', () => {
  assert.deepEqual(categoryFormSchema.parse({ name: '  Entrées ', position: '' }), {
    name: { fr: 'Entrées' },
  });
  assert.deepEqual(categoryFormSchema.parse({ name: 'Desserts', position: '3' }), {
    name: { fr: 'Desserts' },
    position: 3,
  });
  // Position omise : le serveur place la catégorie en fin de menu.
  assert.deepEqual(categoryFormSchema.parse({ name: 'Boissons' }), { name: { fr: 'Boissons' } });

  for (const input of [
    { name: '   ', position: '' },
    { name: 'Entrées', position: '-1' },
    { name: 'Entrées', position: '1.5' },
    { name: 'Entrées', position: 'abc' },
  ]) {
    assert.equal(categoryFormSchema.safeParse(input).success, false);
  }
});

test('dish form validates its FR content, price, category, photo and ingredients', () => {
  const valid = {
    name: '  Tajine de poulet ',
    description: '  Poulet, citron confit et olives. ',
    price: '78,5',
    categoryId: 'cat_plats',
    available: true,
    ingredientIds: ['ing_poulet', 'ing_citron'],
    photoUrl: ' /images/tajine.jpg ',
  };
  const result = dishFormSchema.safeParse(valid);
  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, {
      categoryId: 'cat_plats',
      name: { fr: 'Tajine de poulet' },
      description: { fr: 'Poulet, citron confit et olives.' },
      price: 78.5,
      photoUrl: '/images/tajine.jpg',
      ingredientIds: ['ing_poulet', 'ing_citron'],
      available: true,
    });
  }

  // Photo vide → null (retire la photo) ; ingrédients et prix à zéro restent valides.
  const minimal = dishFormSchema.parse({
    name: 'Eau',
    description: 'Bouteille 50 cl',
    price: '0',
    categoryId: 'cat_boissons',
    available: false,
    photoUrl: '',
  });
  assert.equal(minimal.photoUrl, null);
  assert.deepEqual(minimal.ingredientIds, []);
  assert.equal(minimal.price, 0);

  // La description est facultative côté API : vide acceptée, seul le nom est obligatoire.
  assert.deepEqual(
    dishFormSchema.parse({ ...valid, description: '   ' }).description,
    { fr: '' }
  );

  assert.equal(dishFormSchema.safeParse({ ...valid, name: '   ' }).success, false);
  assert.equal(dishFormSchema.safeParse({ ...valid, categoryId: '   ' }).success, false);
  for (const price of ['', '-5', 'abc', '12,5,5']) {
    assert.equal(dishFormSchema.safeParse({ ...valid, price }).success, false, price);
  }
  for (const photoUrl of ['not a URL', 'javascript:alert(1)', 'data:text/plain;base64,SGVsbG8=']) {
    assert.equal(dishFormSchema.safeParse({ ...valid, photoUrl }).success, false, photoUrl);
  }
  for (const photoUrl of ['https://cdn.example.com/plat.webp', 'data:image/png;base64,iVBORw0KGgo=']) {
    assert.equal(dishFormSchema.safeParse({ ...valid, photoUrl }).success, true, photoUrl);
  }
});

test('ingredient form validates its price and maps flags and allergen', () => {
  const valid = {
    name: '  Fromage ',
    price: '8',
    removable: true,
    optional: true,
    available: true,
    allergen: 'lactose',
  };
  const result = ingredientFormSchema.safeParse(valid);
  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, {
      name: { fr: 'Fromage' },
      price: 8,
      removable: true,
      optional: true,
      available: true,
      allergen: 'lactose',
    });
  }

  // Allergène vide → null (aucun allergène) ; le reste des drapeaux est conservé.
  const plain = ingredientFormSchema.parse({
    name: 'Basilic',
    price: '0',
    removable: false,
    optional: false,
    available: false,
    allergen: '',
  });
  assert.equal(plain.allergen, null);
  assert.equal(plain.removable, false);
  assert.equal(plain.available, false);

  assert.equal(ingredientFormSchema.safeParse({ ...valid, name: '   ' }).success, false);
  for (const price of ['', '-1', 'abc']) {
    assert.equal(ingredientFormSchema.safeParse({ ...valid, price }).success, false, price);
  }
  for (const allergen of ['peanuts', 'GLUTEN']) {
    assert.equal(ingredientFormSchema.safeParse({ ...valid, allergen }).success, false, allergen);
  }
  assert.equal(ALLERGEN_VALUES.length, 11);
});
