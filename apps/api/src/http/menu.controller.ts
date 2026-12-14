/**
 * Menu (lecture publique), CRUD du menu (gérant), disponibilité et plan de salle.
 * Routes : `packages/api-client/src/http.ts` (menu, catégories, plats, ingrédients, tables).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  Category,
  CategoryWritePayload,
  Dish,
  DishWritePayload,
  Ingredient,
  IngredientWritePayload,
  Menu,
  RestaurantProfile,
  Table,
  UpdateCategoryPayload,
  UpdateDishPayload,
  UpdateIngredientPayload,
  User,
} from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { badRequest } from '../core/errors.ts';
import type { ApiCore } from '../core/index.ts';
import { API_CORE, AUTH_CORE, DISH_PHOTO_STORAGE } from './api-core.provider.ts';
import { AuthGuard, CurrentUser, Roles, RolesGuard } from './auth.ts';
import type { ImageStorage } from './logo-storage.ts';
import { renderQrSvg } from './qr.ts';

@Controller('api/restaurants/:restaurantId')
export class MenuController {
  constructor(
    @Inject(API_CORE) private readonly core: ApiCore,
    @Inject(AUTH_CORE) private readonly auth: AuthCore,
    @Inject(DISH_PHOTO_STORAGE) private readonly dishPhotos: ImageStorage
  ) {}

  /**
   * Photo envoyée en data URL (compressée par le formulaire) → fichier + URL courte ;
   * une URL existante, `null` ou l'absence passent inchangés. Même principe que le logo.
   */
  private async storeDishPhoto(
    photoUrl: string | null | undefined
  ): Promise<string | null | undefined> {
    if (typeof photoUrl !== 'string' || !photoUrl.startsWith('data:')) return photoUrl;
    return this.dishPhotos.save(photoUrl);
  }

  /** Profil public (nom, logo) : en-tête des interfaces client et terminal. */
  @Get()
  getProfile(@Param('restaurantId') restaurantId: string): Promise<RestaurantProfile> {
    return this.core.getRestaurantProfile(restaurantId);
  }

  @Get('menu')
  getMenu(@Param('restaurantId') restaurantId: string): Promise<Menu> {
    return this.core.getMenu(restaurantId);
  }

  /**
   * Image QR d'accès (SVG, imprimable) — contenu : l'URL publique `/r/<slug>`.
   * Accepte l'id ou le slug en paramètre ; encode toujours le **slug** (URL canonique).
   * `?table=<tableId>` produit le QR de la table (vérifiée dans ce restaurant).
   * `?base=<url>` est l'adresse **courante** de la PWA client (transmise par l'écran qui
   * affiche le QR) : le QR suit ainsi l'adresse locale ou déployée.
   */
  @Get('qr.svg')
  @Header('Content-Type', 'image/svg+xml; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  async qr(
    @Param('restaurantId') restaurantId: string,
    @Query('table') tableId?: string,
    @Query('base') base?: string
  ): Promise<string> {
    const profile = await this.core.getRestaurantProfile(restaurantId);
    if (tableId) {
      const tables = await this.core.listTables(restaurantId);
      if (!tables.some((table) => table.id === tableId)) {
        throw badRequest(`Table inconnue : ${tableId}`);
      }
    }
    return renderQrSvg(profile.slug, tableId, base);
  }

  @Patch('dishes/:dishId/availability')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async setDishAvailability(
    @Param('restaurantId') restaurantId: string,
    @Param('dishId') dishId: string,
    @Body() body: { available: boolean },
    @CurrentUser() user: User
  ): Promise<void> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    if (typeof body?.available !== 'boolean') {
      throw badRequest('La disponibilité doit être un booléen');
    }
    await this.core.setDishAvailability(restaurantId, dishId, body.available);
  }

  // -------------------------------------------------------------------------
  // Menu — CRUD réservé au gérant du restaurant
  // -------------------------------------------------------------------------

  @Post('categories')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  createCategory(
    @Param('restaurantId') restaurantId: string,
    @Body() payload: CategoryWritePayload,
    @CurrentUser() user: User
  ): Promise<Category> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.createCategory(restaurantId, payload);
  }

  @Patch('categories/:categoryId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  updateCategory(
    @Param('restaurantId') restaurantId: string,
    @Param('categoryId') categoryId: string,
    @Body() payload: UpdateCategoryPayload,
    @CurrentUser() user: User
  ): Promise<Category> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.updateCategory(restaurantId, categoryId, payload);
  }

  @Delete('categories/:categoryId')
  @HttpCode(204)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async deleteCategory(
    @Param('restaurantId') restaurantId: string,
    @Param('categoryId') categoryId: string,
    @CurrentUser() user: User
  ): Promise<void> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    await this.core.deleteCategory(restaurantId, categoryId);
  }

  @Post('dishes')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async createDish(
    @Param('restaurantId') restaurantId: string,
    @Body() payload: DishWritePayload,
    @CurrentUser() user: User
  ): Promise<Dish> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    const photoUrl = await this.storeDishPhoto(payload.photoUrl);
    return this.core.createDish(restaurantId, { ...payload, photoUrl: photoUrl ?? undefined });
  }

  @Patch('dishes/:dishId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async updateDish(
    @Param('restaurantId') restaurantId: string,
    @Param('dishId') dishId: string,
    @Body() payload: UpdateDishPayload,
    @CurrentUser() user: User
  ): Promise<Dish> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.updateDish(restaurantId, dishId, {
      ...payload,
      photoUrl: await this.storeDishPhoto(payload.photoUrl),
    });
  }

  @Delete('dishes/:dishId')
  @HttpCode(204)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async deleteDish(
    @Param('restaurantId') restaurantId: string,
    @Param('dishId') dishId: string,
    @CurrentUser() user: User
  ): Promise<void> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    await this.core.deleteDish(restaurantId, dishId);
  }

  @Get('ingredients')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  listIngredients(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: User
  ): Promise<Ingredient[]> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.listIngredients(restaurantId);
  }

  @Post('ingredients')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  createIngredient(
    @Param('restaurantId') restaurantId: string,
    @Body() payload: IngredientWritePayload,
    @CurrentUser() user: User
  ): Promise<Ingredient> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.createIngredient(restaurantId, payload);
  }

  @Patch('ingredients/:ingredientId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  updateIngredient(
    @Param('restaurantId') restaurantId: string,
    @Param('ingredientId') ingredientId: string,
    @Body() payload: UpdateIngredientPayload,
    @CurrentUser() user: User
  ): Promise<Ingredient> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.updateIngredient(restaurantId, ingredientId, payload);
  }

  @Delete('ingredients/:ingredientId')
  @HttpCode(204)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async deleteIngredient(
    @Param('restaurantId') restaurantId: string,
    @Param('ingredientId') ingredientId: string,
    @CurrentUser() user: User
  ): Promise<void> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    await this.core.deleteIngredient(restaurantId, ingredientId);
  }

  @Get('tables')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager', 'server', 'kitchen')
  listTables(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: User
  ): Promise<Table[]> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.listTables(restaurantId);
  }
}
