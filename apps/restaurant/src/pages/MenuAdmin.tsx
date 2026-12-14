import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { EmptyState, Spinner, useConfirm } from '@resto-qr/ui';
import {
  ALLERGEN_VALUES,
  categoryFormSchema,
  dishFormSchema,
  ingredientFormSchema,
} from '@resto-qr/validation';
import type {
  Allergen,
  Category,
  Dish,
  Ingredient,
  LocalizedText,
  Menu,
} from '@resto-qr/types';
import { api, realtime } from '../api';
import { useAuth } from '../store';
import { CloseIcon, PlusIcon } from '../components/Icons';
import { DishPhotoInput } from '../components/DishPhotoInput';
import { selectIngredient, toggleIngredient as toggleIngredientSelection } from '../services/menu-form';

// ---------------------------------------------------------------------------
// Styles partagés (mêmes tokens que Manage / Orders)
// ---------------------------------------------------------------------------

const INPUT_CLASS = 'w-full rounded-lg border border-tan bg-white px-3 py-2 text-sm text-ink';
const COMPACT_INPUT_CLASS =
  'min-w-0 flex-1 rounded-lg border border-tan bg-white px-3 py-1.5 text-sm text-ink';
const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-sm font-bold text-cream disabled:opacity-60';
const SECONDARY_BUTTON =
  'rounded-xl border border-tan bg-white px-4 py-2 text-sm font-semibold text-ink disabled:opacity-60';
const SMALL_BUTTON =
  'rounded-full border border-tan bg-white px-3 py-1 text-xs font-semibold text-ink disabled:opacity-60';
const SMALL_DANGER_BUTTON =
  'rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-600 disabled:opacity-60';

// ---------------------------------------------------------------------------
// Aides
// ---------------------------------------------------------------------------

type MenuTabId = 'dishes' | 'categories' | 'ingredients';

const TABS = [
  { id: 'dishes', label: 'restaurant.menuDishes' },
  { id: 'categories', label: 'restaurant.menuCategories' },
  { id: 'ingredients', label: 'restaurant.menuIngredients' },
] as const satisfies readonly { id: MenuTabId; label: string }[];

interface Mutate {
  (action: () => Promise<unknown>): Promise<boolean>;
}

/** Clé i18n de la première erreur de validation Zod. */
function issueKey(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? 'validation.invalid';
}

/**
 * L'édition ne saisit que le FR : on conserve les traductions existantes
 * (EN/AR/ES) pour ne pas les effacer à chaque modification.
 */
function withFrench(base: LocalizedText | undefined, fr: string): LocalizedText {
  return base ? { ...base, fr } : { fr };
}

function sortedIngredients(ingredients: Ingredient[]): Ingredient[] {
  return [...ingredients].sort((a, b) => a.name.fr.localeCompare(b.name.fr, 'fr'));
}

function flagPill(active: boolean): string {
  return `rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
    active ? 'bg-cream-deep text-forest' : 'bg-stone-100 text-muted'
  }`;
}

/** Interrupteur (même style que le Toggle de Manage). */
function Toggle({
  on,
  onClick,
  label,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
        on ? 'bg-leaf' : 'bg-tan-deep'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          on ? 'left-[1.375rem]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Administration du menu (gérant) : catégories, plats et catalogue d'ingrédients.
 * Après chaque mutation, le menu et les ingrédients sont rechargés depuis l'API.
 */
export function MenuAdmin() {
  const { t } = useTranslation();
  const { restaurantId } = useAuth();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<MenuTabId>('dishes');

  const loadData = useCallback(async () => {
    if (!restaurantId) return;
    const [nextMenu, nextIngredients] = await Promise.all([
      api.getMenu(restaurantId),
      api.listIngredients(restaurantId),
    ]);
    setMenu(nextMenu);
    setIngredients(nextIngredients);
  }, [restaurantId]);

  const refresh = useCallback(async () => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }
    try {
      await loadData();
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [loadData, restaurantId, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Un autre terminal (ou une autre session du gérant) a modifié le menu → on recharge.
  useEffect(() => {
    return realtime.subscribe((event) => {
      if (event.type === 'menu_updated') void refresh();
    });
  }, [refresh]);

  /** Exécute une mutation puis recharge menu + ingrédients ; renvoie `true` si tout a réussi. */
  const mutate = useCallback<Mutate>(
    async (action) => {
      if (!restaurantId) return false;
      setBusy(true);
      setError('');
      try {
        await action();
        await loadData();
        return true;
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : t('common.error'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [loadData, restaurantId, t]
  );

  const reportError = useCallback((message: string) => setError(message), []);

  if (!restaurantId) {
    return (
      <div className="px-5">
        <h1 className="text-2xl font-bold text-ink">{t('restaurant.menu')}</h1>
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {t('common.error')}
        </p>
      </div>
    );
  }

  if (loading && !menu) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (!menu) {
    return (
      <div className="px-5">
        <h1 className="text-2xl font-bold text-ink">{t('restaurant.menu')}</h1>
        {error ? (
          <div role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-2 font-semibold underline"
            >
              {t('common.retry')}
            </button>
          </div>
        ) : (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        )}
      </div>
    );
  }

  const categories = [...menu.categories].sort((a, b) => a.position - b.position);

  return (
    <div className="px-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('restaurant.menu')}</h1>
          <p className="mt-1 text-sm text-muted">{t('restaurant.menuSubtitle')}</p>
        </div>
        {busy && <Spinner className="mt-2 h-4 w-4" />}
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div
        role="tablist"
        aria-label={t('restaurant.menu')}
        className="mt-4 flex gap-1 rounded-2xl border border-tan bg-white p-1 shadow-sm"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`flex-1 rounded-xl px-2 py-2 text-sm font-semibold transition-colors ${
              tab === item.id ? 'bg-forest text-cream' : 'text-ink'
            }`}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      {tab === 'dishes' && (
        <DishesSection
          restaurantId={restaurantId}
          categories={categories}
          dishes={menu.dishes}
          ingredients={ingredients}
          busy={busy}
          mutate={mutate}
          onError={reportError}
        />
      )}
      {tab === 'categories' && (
        <CategoriesSection
          restaurantId={restaurantId}
          categories={categories}
          busy={busy}
          mutate={mutate}
          onError={reportError}
        />
      )}
      {tab === 'ingredients' && (
        <IngredientsSection
          restaurantId={restaurantId}
          ingredients={ingredients}
          busy={busy}
          mutate={mutate}
          onError={reportError}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plats
// ---------------------------------------------------------------------------

interface DishesSectionProps {
  restaurantId: string;
  categories: Category[];
  dishes: Dish[];
  ingredients: Ingredient[];
  busy: boolean;
  mutate: Mutate;
  onError: (message: string) => void;
}

interface DishFormState {
  /** `null` en création. */
  id: string | null;
  name: string;
  description: string;
  price: string;
  categoryId: string;
  available: boolean;
  ingredientIds: string[];
  photoUrl: string;
}

function DishesSection({
  restaurantId,
  categories,
  dishes,
  ingredients,
  busy,
  mutate,
  onError,
}: DishesSectionProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<DishFormState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [addingIngredient, setAddingIngredient] = useState(false);
  const { confirm, dialog } = useConfirm();
  const formOpen = form !== null;
  const editingId = form?.id ?? null;

  useEffect(() => {
    if (formOpen) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [formOpen, editingId]);

  const catalog = sortedIngredients(ingredients);

  const startCreate = () => {
    setAddingIngredient(false);
    setForm({
      id: null,
      name: '',
      description: '',
      price: '',
      categoryId: categories[0]?.id ?? '',
      available: true,
      ingredientIds: [],
      photoUrl: '',
    });
  };

  const startEdit = (dish: Dish) => {
    setAddingIngredient(false);
    setForm({
      id: dish.id,
      name: dish.name.fr,
      description: dish.description.fr,
      price: String(dish.price),
      categoryId: dish.categoryId,
      available: dish.available,
      ingredientIds: dish.ingredients.map((ingredient) => ingredient.id),
      photoUrl: dish.photoUrl ?? '',
    });
  };

  const closeForm = () => {
    setForm(null);
    setAddingIngredient(false);
  };

  const patch = (changes: Partial<DishFormState>) => {
    setForm((current) => (current ? { ...current, ...changes } : current));
  };

  const toggleIngredient = (ingredientId: string) => {
    setForm((current) =>
      current
        ? { ...current, ingredientIds: toggleIngredientSelection(current.ingredientIds, ingredientId) }
        : current
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    const validation = dishFormSchema.safeParse({
      name: form.name,
      description: form.description,
      price: form.price,
      categoryId: form.categoryId,
      available: form.available,
      ingredientIds: form.ingredientIds,
      photoUrl: form.photoUrl,
    });
    if (!validation.success) {
      onError(t(issueKey(validation.error)));
      return;
    }
    const existing = form.id ? dishes.find((dish) => dish.id === form.id) : undefined;
    const payload = {
      ...validation.data,
      name: withFrench(existing?.name, validation.data.name.fr),
      description: withFrench(existing?.description, validation.data.description.fr),
    };
    const ok = await mutate(() =>
      form.id
        ? api.updateDish(restaurantId, form.id, payload)
        : api.createDish(restaurantId, payload)
    );
    if (ok) closeForm();
  };

  const remove = (dish: Dish) => {
    confirm({
      title: t('restaurant.menuDeleteDishConfirm', { name: dish.name.fr }),
      message: t('restaurant.menuDeleteMessage'),
      confirmLabel: t('restaurant.menuDelete'),
      cancelLabel: t('common.cancel'),
      onConfirm: async () => {
        const ok = await mutate(() => api.deleteDish(restaurantId, dish.id));
        if (ok && form?.id === dish.id) closeForm();
      },
    });
  };

  const knownCategoryIds = new Set(categories.map((category) => category.id));
  const uncategorized = dishes.filter((dish) => !knownCategoryIds.has(dish.categoryId));

  return (
    <div className="mt-4">
      {form ? (
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => void submit(event)}
          className="space-y-3 rounded-2xl border border-tan bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-ink">
              {form.id ? t('restaurant.menuEditDish') : t('restaurant.menuAddDish')}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              aria-label={t('common.close')}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-cream text-ink"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <label className="block text-sm font-medium text-ink">
            {t('restaurant.menuDishName')}
            <input
              required
              value={form.name}
              onChange={(event) => patch({ name: event.target.value })}
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </label>

          <label className="block text-sm font-medium text-ink">
            {t('restaurant.menuDishDescription')}
            <textarea
              required
              rows={2}
              value={form.description}
              onChange={(event) => patch({ description: event.target.value })}
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </label>

          <label className="block text-sm font-medium text-ink">
            {t('restaurant.menuPrice')}
            <input
              required
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={form.price}
              onChange={(event) => patch({ price: event.target.value })}
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </label>

          <label className="block text-sm font-medium text-ink">
            {t('restaurant.menuCategory')}
            <select
              required
              value={form.categoryId}
              disabled={categories.length === 0}
              onChange={(event) => patch({ categoryId: event.target.value })}
              className={`mt-1 ${INPUT_CLASS}`}
            >
              {categories.length === 0 && (
                <option value="">{t('restaurant.menuCategoryPlaceholder')}</option>
              )}
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name.fr}
                </option>
              ))}
            </select>
          </label>

          <DishPhotoInput
            value={form.photoUrl}
            onChange={(photoUrl) => patch({ photoUrl })}
            inputClassName={INPUT_CLASS}
          />

          <fieldset>
            <legend className="text-sm font-medium text-ink">
              {t('restaurant.menuDishIngredients')}
            </legend>
            {catalog.length === 0 ? (
              <p className="mt-1 text-xs text-muted">{t('restaurant.menuNoCatalogIngredients')}</p>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {catalog.map((ingredient) => {
                  const checked = form.ingredientIds.includes(ingredient.id);
                  return (
                    <label
                      key={ingredient.id}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${
                        checked
                          ? 'border-forest bg-cream-deep text-ink'
                          : 'border-tan bg-white text-ink'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIngredient(ingredient.id)}
                        className="h-4 w-4 shrink-0 accent-forest"
                      />
                      <span className="min-w-0 truncate">{ingredient.name.fr}</span>
                    </label>
                  );
                })}
              </div>
            )}
            {/* Créer un ingrédient sans quitter le formulaire de plat : même formulaire
                que l'onglet Ingrédients ; à l'enregistrement il est référencé et coché. */}
            {addingIngredient ? (
              <IngredientForm
                embedded
                restaurantId={restaurantId}
                busy={busy}
                mutate={mutate}
                onError={onError}
                onCancel={() => setAddingIngredient(false)}
                onSaved={(created) => {
                  setForm((current) =>
                    current
                      ? {
                          ...current,
                          ingredientIds: selectIngredient(current.ingredientIds, created.id),
                        }
                      : current
                  );
                  setAddingIngredient(false);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setAddingIngredient(true)}
                disabled={busy}
                className={`mt-2 inline-flex items-center gap-1.5 ${SMALL_BUTTON}`}
              >
                <PlusIcon className="h-3.5 w-3.5" />
                {t('restaurant.menuAddIngredient')}
              </button>
            )}
          </fieldset>

          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink">{t('restaurant.menuAvailable')}</span>
            <Toggle
              on={form.available}
              onClick={() => patch({ available: !form.available })}
              label={t('restaurant.menuAvailable')}
              disabled={busy}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
              {t('common.save')}
            </button>
            <button type="button" onClick={closeForm} className={SECONDARY_BUTTON}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={startCreate}
            disabled={busy || categories.length === 0}
            className={PRIMARY_BUTTON}
          >
            <PlusIcon className="h-4 w-4" />
            {t('restaurant.menuAddDish')}
          </button>
          {categories.length === 0 && (
            <p className="text-xs text-muted">{t('restaurant.menuCreateCategoryFirst')}</p>
          )}
        </div>
      )}

      {dishes.length === 0 ? (
        <div className="mt-4">
          <EmptyState title={t('restaurant.menuNoDishes')} />
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {categories.map((category) => {
            const items = dishes.filter((dish) => dish.categoryId === category.id);
            return (
              <section key={category.id}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-ink">{category.name.fr}</h3>
                  <span className="rounded-full bg-cream-deep px-2.5 py-0.5 text-[0.65rem] font-semibold text-forest">
                    {items.length}
                  </span>
                </div>
                {items.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-tan-deep bg-cream px-4 py-3 text-xs text-muted">
                    {t('restaurant.menuNoCategoryDishes')}
                  </p>
                ) : (
                  <ul className="divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
                    {items.map((dish) => (
                      <li key={dish.id} className="px-4 py-3">
                        <DishRow
                          dish={dish}
                          busy={busy}
                          onEdit={() => startEdit(dish)}
                          onDelete={() => remove(dish)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {uncategorized.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-bold text-ink">
                {t('restaurant.menuUncategorized')}
              </h3>
              <ul className="divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
                {uncategorized.map((dish) => (
                  <li key={dish.id} className="px-4 py-3">
                    <DishRow
                      dish={dish}
                      busy={busy}
                      onEdit={() => startEdit(dish)}
                      onDelete={() => remove(dish)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {dialog}
    </div>
  );
}

function DishRow({
  dish,
  busy,
  onEdit,
  onDelete,
}: {
  dish: Dish;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-3">
      {dish.photoUrl && (
        <img
          src={dish.photoUrl}
          alt={dish.name.fr}
          className="h-14 w-14 shrink-0 rounded-xl border border-tan object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={`min-w-0 break-words text-[15px] font-semibold ${
              dish.available ? 'text-ink' : 'text-muted line-through'
            }`}
          >
            {dish.name.fr}
          </p>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
              dish.available ? 'bg-leaf/10 text-leaf' : 'bg-stone-100 text-muted'
            }`}
          >
            {dish.available ? t('restaurant.available') : t('common.unavailable')}
          </span>
        </div>
        {dish.description.fr && (
          <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted">
            {dish.description.fr}
          </p>
        )}
        <p className="mt-1 text-xs font-semibold text-ink">{dish.price} MAD</p>
        {dish.ingredients.length > 0 && (
          <p className="mt-1 break-words text-[0.65rem] text-muted">
            {dish.ingredients.map((ingredient) => ingredient.name.fr).join(' · ')}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={onEdit} disabled={busy} className={SMALL_BUTTON}>
            {t('restaurant.menuEdit')}
          </button>
          <button type="button" onClick={onDelete} disabled={busy} className={SMALL_DANGER_BUTTON}>
            {t('restaurant.menuDelete')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Catégories
// ---------------------------------------------------------------------------

interface CategoriesSectionProps {
  restaurantId: string;
  categories: Category[];
  busy: boolean;
  mutate: Mutate;
  onError: (message: string) => void;
}

function CategoriesSection({
  restaurantId,
  categories,
  busy,
  mutate,
  onError,
}: CategoriesSectionProps) {
  const { t } = useTranslation();
  const [newName, setNewName] = useState('');
  const [newPosition, setNewPosition] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const { confirm, dialog } = useConfirm();

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = categoryFormSchema.safeParse({ name: newName, position: newPosition });
    if (!validation.success) {
      onError(t(issueKey(validation.error)));
      return;
    }
    const ok = await mutate(() => api.createCategory(restaurantId, validation.data));
    if (ok) {
      setNewName('');
      setNewPosition('');
    }
  };

  const startRename = (category: Category) => {
    setEditingId(category.id);
    setEditName(category.name.fr);
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditName('');
  };

  const rename = async (event: FormEvent<HTMLFormElement>, category: Category) => {
    event.preventDefault();
    const validation = categoryFormSchema.safeParse({ name: editName, position: '' });
    if (!validation.success) {
      onError(t(issueKey(validation.error)));
      return;
    }
    const ok = await mutate(() =>
      api.updateCategory(restaurantId, category.id, {
        name: withFrench(category.name, validation.data.name.fr),
      })
    );
    if (ok) cancelRename();
  };

  const remove = (category: Category) => {
    confirm({
      title: t('restaurant.menuDeleteCategoryConfirm', { name: category.name.fr }),
      message: t('restaurant.menuDeleteMessage'),
      confirmLabel: t('restaurant.menuDelete'),
      cancelLabel: t('common.cancel'),
      onConfirm: async () => {
        await mutate(() => api.deleteCategory(restaurantId, category.id));
      },
    });
  };

  return (
    <div className="mt-4 space-y-4">
      <form
        noValidate
        onSubmit={(event) => void add(event)}
        className="space-y-3 rounded-2xl border border-tan bg-white p-4 shadow-sm"
      >
        <h2 className="font-bold text-ink">{t('restaurant.menuAddCategory')}</h2>
        <label className="block text-sm font-medium text-ink">
          {t('restaurant.menuCategoryName')}
          <input
            required
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            className={`mt-1 ${INPUT_CLASS}`}
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t('restaurant.menuPosition')}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder={t('restaurant.menuPositionAuto')}
            value={newPosition}
            onChange={(event) => setNewPosition(event.target.value)}
            className={`mt-1 ${INPUT_CLASS}`}
          />
        </label>
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {t('common.add')}
        </button>
      </form>

      {categories.length === 0 ? (
        <EmptyState title={t('restaurant.menuNoCategories')} />
      ) : (
        <ul className="divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
          {categories.map((category) => (
            <li key={category.id} className="px-4 py-3">
              {editingId === category.id ? (
                <form
                  noValidate
                  onSubmit={(event) => void rename(event, category)}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    autoFocus
                    required
                    aria-label={t('restaurant.menuCategoryName')}
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    className={COMPACT_INPUT_CLASS}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-forest px-3 py-1.5 text-xs font-bold text-cream disabled:opacity-60"
                  >
                    {t('common.save')}
                  </button>
                  <button
                    type="button"
                    onClick={cancelRename}
                    className="rounded-lg border border-tan bg-white px-3 py-1.5 text-xs font-semibold text-ink"
                  >
                    {t('common.cancel')}
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      title={`${t('restaurant.menuPosition')} ${category.position}`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cream-deep text-[0.65rem] font-bold text-forest"
                    >
                      {category.position}
                    </span>
                    <span className="truncate text-[15px] font-semibold text-ink">
                      {category.name.fr}
                    </span>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startRename(category)}
                      disabled={busy}
                      className={SMALL_BUTTON}
                    >
                      {t('restaurant.menuEdit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(category)}
                      disabled={busy}
                      className={SMALL_DANGER_BUTTON}
                    >
                      {t('restaurant.menuDelete')}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ingrédients
// ---------------------------------------------------------------------------

interface IngredientsSectionProps {
  restaurantId: string;
  ingredients: Ingredient[];
  busy: boolean;
  mutate: Mutate;
  onError: (message: string) => void;
}

interface IngredientFormState {
  name: string;
  price: string;
  removable: boolean;
  optional: boolean;
  available: boolean;
  /** Chaîne vide = aucun allergène. */
  allergen: Allergen | '';
}

function ingredientFormState(ingredient?: Ingredient): IngredientFormState {
  if (!ingredient) {
    return {
      name: '',
      price: '0',
      removable: true,
      optional: false,
      available: true,
      allergen: '',
    };
  }
  return {
    name: ingredient.name.fr,
    price: String(ingredient.price),
    removable: ingredient.removable,
    optional: ingredient.optional,
    available: ingredient.available,
    allergen: ingredient.allergen ?? '',
  };
}

interface IngredientFormProps {
  restaurantId: string;
  /** Ingrédient à modifier ; absent = création. */
  existing?: Ingredient;
  busy: boolean;
  mutate: Mutate;
  onError: (message: string) => void;
  /** Appelé avec l'ingrédient créé ou mis à jour (le catalogue est déjà rechargé). */
  onSaved: (ingredient: Ingredient) => void;
  onCancel: () => void;
  /**
   * `true` quand le formulaire est ouvert **dans** le formulaire de plat : il est alors
   * rendu en `<div>` (le HTML interdit les `<form>` imbriqués).
   */
  embedded?: boolean;
}

/**
 * Formulaire d'ajout / modification d'un ingrédient — **le même** dans l'onglet
 * Ingrédients et dans le formulaire de plat (bouton « Ajouter un ingrédient »).
 */
function IngredientForm({
  restaurantId,
  existing,
  busy,
  mutate,
  onError,
  onSaved,
  onCancel,
  embedded = false,
}: IngredientFormProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<IngredientFormState>(() => ingredientFormState(existing));
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!embedded) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [embedded]);

  const patch = (changes: Partial<IngredientFormState>) => {
    setForm((current) => ({ ...current, ...changes }));
  };

  const submit = async () => {
    const validation = ingredientFormSchema.safeParse({
      name: form.name,
      price: form.price,
      removable: form.removable,
      optional: form.optional,
      available: form.available,
      allergen: form.allergen,
    });
    if (!validation.success) {
      onError(t(issueKey(validation.error)));
      return;
    }
    const payload = {
      ...validation.data,
      name: withFrench(existing?.name, validation.data.name.fr),
    };
    let saved: Ingredient | undefined;
    const ok = await mutate(async () => {
      saved = existing
        ? await api.updateIngredient(restaurantId, existing.id, payload)
        : await api.createIngredient(restaurantId, payload);
    });
    if (ok && saved) onSaved(saved);
  };

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-ink">
          {existing ? t('restaurant.menuEditIngredient') : t('restaurant.menuAddIngredient')}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t('common.close')}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-cream text-ink"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      <label className="block text-sm font-medium text-ink">
        {t('restaurant.menuIngredientName')}
        <input
          required
          value={form.name}
          onChange={(event) => patch({ name: event.target.value })}
          className={`mt-1 ${INPUT_CLASS}`}
        />
      </label>

      <label className="block text-sm font-medium text-ink">
        {t('restaurant.menuIngredientPrice')}
        <input
          required
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          value={form.price}
          onChange={(event) => patch({ price: event.target.value })}
          className={`mt-1 ${INPUT_CLASS}`}
        />
      </label>

      <label className="block text-sm font-medium text-ink">
        {t('restaurant.menuAllergen')}
        <select
          value={form.allergen}
          onChange={(event) => patch({ allergen: event.target.value as Allergen | '' })}
          className={`mt-1 ${INPUT_CLASS}`}
        >
          <option value="">{t('restaurant.menuAllergenNone')}</option>
          {ALLERGEN_VALUES.map((allergen) => (
            <option key={allergen} value={allergen}>
              {t(`allergens.${allergen}`)}
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink">{t('restaurant.menuRemovable')}</span>
          <Toggle
            on={form.removable}
            onClick={() => patch({ removable: !form.removable })}
            label={t('restaurant.menuRemovable')}
            disabled={busy}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink">{t('restaurant.menuOptional')}</span>
          <Toggle
            on={form.optional}
            onClick={() => patch({ optional: !form.optional })}
            label={t('restaurant.menuOptional')}
            disabled={busy}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink">{t('restaurant.menuAvailable')}</span>
          <Toggle
            on={form.available}
            onClick={() => patch({ available: !form.available })}
            label={t('restaurant.menuAvailable')}
            disabled={busy}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {embedded ? (
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className={PRIMARY_BUTTON}
          >
            {t('common.save')}
          </button>
        ) : (
          <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
            {t('common.save')}
          </button>
        )}
        <button type="button" onClick={onCancel} className={SECONDARY_BUTTON}>
          {t('common.cancel')}
        </button>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div
        className="mt-2 space-y-3 rounded-xl border border-forest/30 bg-cream p-3"
        // Imbriqué dans le <form> du plat : Entrée ne doit pas enregistrer le plat par
        // erreur, mais soumettre le formulaire d'ingrédient (comme dans son onglet).
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
            event.preventDefault();
            void submit();
          }
        }}
      >
        {content}
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-3 rounded-2xl border border-tan bg-white p-4 shadow-sm"
    >
      {content}
    </form>
  );
}

function IngredientsSection({
  restaurantId,
  ingredients,
  busy,
  mutate,
  onError,
}: IngredientsSectionProps) {
  const { t } = useTranslation();
  /** `undefined` = fermé, `null` = création, chaîne = id de l'ingrédient en cours d'édition. */
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const editing = target ? ingredients.find((ingredient) => ingredient.id === target) : undefined;
  const ordered = sortedIngredients(ingredients);
  const { confirm, dialog } = useConfirm();

  const remove = (ingredient: Ingredient) => {
    confirm({
      title: t('restaurant.menuDeleteIngredientConfirm', { name: ingredient.name.fr }),
      message: t('restaurant.menuDeleteMessage'),
      confirmLabel: t('restaurant.menuDelete'),
      cancelLabel: t('common.cancel'),
      onConfirm: async () => {
        const ok = await mutate(() => api.deleteIngredient(restaurantId, ingredient.id));
        if (ok && target === ingredient.id) setTarget(undefined);
      },
    });
  };

  return (
    <div className="mt-4">
      {target !== undefined ? (
        <IngredientForm
          key={target ?? 'new'}
          restaurantId={restaurantId}
          existing={editing}
          busy={busy}
          mutate={mutate}
          onError={onError}
          onSaved={() => setTarget(undefined)}
          onCancel={() => setTarget(undefined)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setTarget(null)}
          disabled={busy}
          className={PRIMARY_BUTTON}
        >
          <PlusIcon className="h-4 w-4" />
          {t('restaurant.menuAddIngredient')}
        </button>
      )}

      {ingredients.length === 0 ? (
        <div className="mt-4">
          <EmptyState title={t('restaurant.menuNoIngredients')} />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
          {ordered.map((ingredient) => (
            <li key={ingredient.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-ink">
                    {ingredient.name.fr}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-ink">{ingredient.price} MAD</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
                        ingredient.available
                          ? 'bg-leaf/10 text-leaf'
                          : 'bg-stone-100 text-muted'
                      }`}
                    >
                      {ingredient.available
                        ? t('restaurant.available')
                        : t('common.unavailable')}
                    </span>
                    <span className={flagPill(ingredient.removable)}>
                      {t('restaurant.menuRemovable')} · {t(ingredient.removable ? 'common.yes' : 'common.no')}
                    </span>
                    <span className={flagPill(ingredient.optional)}>
                      {t('restaurant.menuOptional')} · {t(ingredient.optional ? 'common.yes' : 'common.no')}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
                        ingredient.allergen ? 'bg-cream-deep text-forest' : 'bg-stone-100 text-muted'
                      }`}
                    >
                      {ingredient.allergen
                        ? `${t('restaurant.menuAllergen')} · ${t(`allergens.${ingredient.allergen}`)}`
                        : t('restaurant.menuNoAllergen')}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTarget(ingredient.id)}
                  disabled={busy}
                  className={SMALL_BUTTON}
                >
                  {t('restaurant.menuEdit')}
                </button>
                <button
                  type="button"
                  onClick={() => void remove(ingredient)}
                  disabled={busy}
                  className={SMALL_DANGER_BUTTON}
                >
                  {t('restaurant.menuDelete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialog}
    </div>
  );
}
