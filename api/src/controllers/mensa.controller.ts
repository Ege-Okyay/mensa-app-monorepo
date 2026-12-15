import { mensaService } from '../services/mensa.service';
import { successResponse } from '../core/response';
import { HTTPException } from 'hono/http-exception';
import { scanService } from '../services/scan.service';
import { getSupabase } from '../core/supabase';
import type { AppContext } from '../app';
import { getConfig } from '../core/config';
import { pushService } from '../services/push.service';

/**
 * Handlers for mensas and their current menu data
 */
export const mensaController = {
  /**
   * Returns a list of all mensa locations without current menu data
   */
  async getAllMensas(c: AppContext) {
    const supabase = getSupabase(c.env);
    const kv = c.env.MENSA_APP_CACHE;

    const mensas = await mensaService.getAllMensas(supabase, kv);

    return c.json(successResponse(mensas));
  },

  /**
   * Fetches a specific mensa with its current menu data using its slug
   */
  async getMensaWithMenuBySlug(c: AppContext) {
    const supabase = getSupabase(c.env);
    const kv = c.env.MENSA_APP_CACHE;

    const slug = c.req.param('slug');
    if (!slug) throw new HTTPException(400, { message: 'Missing slug parameter' });

    const menu = await mensaService.getMensaWithMenuBySlug(supabase, slug, kv);

    return c.json(successResponse(menu));
  },

  /**
   * Endpoint for Github Actions to push new menus
   */
  async syncMenus(c: AppContext) {
    const supabase = getSupabase(c.env);
    const kv = c.env.MENSA_APP_CACHE;

    const rawResults = await c.req.json();

    if (!Array.isArray(rawResults)) throw new HTTPException(400, { message: 'Invalid payload: Expected an array of menus' });

    await scanService.applySync(supabase, rawResults, kv);
    await mensaService.setScraped(kv);

    // Send push notification
    const config = getConfig(c.env);

    c.executionCtx.waitUntil(pushService.broadcastMenuUpdate(supabase, config.vapid));

    return c.json(successResponse({
      processed: rawResults.length,
      timestamp: new Date().toISOString()
    }));
  },

  /**
   * Endpoint for Github Actions to clear the menus of all currently closed mensas
   */
  async clearMenus(c: AppContext) {
    const supabase = getSupabase(c.env);
    const kv = c.env.MENSA_APP_CACHE;

    const { cleared, kept, open } = await mensaService.clearMensaMenus(supabase, kv);

    await mensaService.clearScraped(kv);

    return c.json(successResponse({
      cleared,
      kept,
      open,
      timestamp: new Date().toISOString()
    }));
  },

  /**
   * Endpoint for Github Actions to force clear menus of all mensas regardless of their schedule
   */
  async forceClearMenus(c: AppContext) {
    const supabase = getSupabase(c.env);
    const kv = c.env.MENSA_APP_CACHE;

    const { cleared } = await mensaService.forceClearMenus(supabase, kv);

    await mensaService.clearScraped(kv);

    return c.json(successResponse({
      cleared,
      timestamp: new Date().toISOString()
    }));
  },

  /**
   * Returns scraped status from cache
   */
  async getScrapedStatus(c: AppContext) {
    const kv = c.env.MENSA_APP_CACHE;
    const scraped = await mensaService.getScraped(kv);

    return c.json(successResponse({ scraped }));
  },

  async debugMockSync(c: AppContext) {
    const supabase = getSupabase(c.env);
    const kv = c.env.MENSA_APP_CACHE;
    const mockData = await c.req.json();

    await scanService.applySync(supabase, mockData, kv);
    await mensaService.setScraped(kv);

    const config = getConfig(c.env);

    c.executionCtx.waitUntil(pushService.broadcastMenuUpdate(supabase, config.vapid));

    return c.json(successResponse({ processed: mockData.length }));
  }
};
