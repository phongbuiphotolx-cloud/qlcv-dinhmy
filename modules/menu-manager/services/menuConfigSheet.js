/**
 * Google Sheets Persistence Service for `Menu_Config` (Columns A:F)
 * Strictly isolated inside modules/menu-manager/
 * - Auto-creates `Menu_Config` sheet tab if missing and seeds DEFAULT_MENUS
 * - Reads/writes ONLY `Menu_Config!A:F`
 * - Reads account suggestions read-only from `Settings!K:O` via existing googleSheets helper (never modifies Settings!)
 */
const googleSheets = require('../../../googleSheets');
const { DEFAULT_MENUS } = require('../config/defaultMenus');
const {
  MENU_SHEET_NAME,
  MENU_SHEET_HEADERS,
  normalizeMenuConfigItem,
  validateMenuItemsPayload
} = require('../types/menu.types');
const { normalizeConfigList } = require('../utils/resolveMenuAccess');

let menuCache = null;
let menuCacheTimestamp = 0;
const MENU_CACHE_TTL_MS = 10000; // 10 seconds short-term cache

// In-memory fallback store when GOOGLE_SHEET_ID is not configured
let inMemoryMenuConfig = normalizeConfigList(DEFAULT_MENUS);

function clearMenuConfigCache() {
  menuCache = null;
  menuCacheTimestamp = 0;
}

function serializeMenuRow(item) {
  return [
    String(item.MenuKey || '').trim(),
    String(item.MenuName || '').trim(),
    String(item.Route || '').trim(),
    item.IsVisible ? 'TRUE' : 'FALSE',
    Array.isArray(item.AllowedRoles) ? item.AllowedRoles.join(',') : String(item.AllowedRoles || ''),
    Array.isArray(item.AllowedUsers) ? item.AllowedUsers.join(',') : String(item.AllowedUsers || '')
  ];
}

async function ensureMenuConfigTab(spreadsheetId) {
  const sheets = googleSheets.sheets;
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const existingTitles = (meta.data.sheets || []).map(s => s.properties?.title);

  if (!existingTitles.includes(MENU_SHEET_NAME)) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [
          {
            addSheet: {
              properties: { title: MENU_SHEET_NAME }
            }
          }
        ]
      }
    });

    const initialRows = [
      MENU_SHEET_HEADERS,
      ...DEFAULT_MENUS.map(serializeMenuRow)
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${MENU_SHEET_NAME}!A1:F${initialRows.length}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: initialRows }
    });
    console.log(`[MenuManager] Đã khởi tạo tab '${MENU_SHEET_NAME}' với ${DEFAULT_MENUS.length} menu mặc định.`);
    return true;
  }

  return false;
}

/**
 * Đọc cấu hình menu từ sheet `Menu_Config` (có cache ngắn hạn)
 */
async function getMenuConfig(forceRefresh = false) {
  const spreadsheetId = googleSheets.getSpreadsheetId();
  if (!spreadsheetId) {
    return {
      items: normalizeConfigList(inMemoryMenuConfig),
      source: 'in-memory',
      updatedAt: new Date().toISOString()
    };
  }

  if (!forceRefresh && menuCache && (Date.now() - menuCacheTimestamp < MENU_CACHE_TTL_MS)) {
    return menuCache;
  }

  try {
    const sheets = googleSheets.sheets;
    await ensureMenuConfigTab(spreadsheetId);

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${MENU_SHEET_NAME}!A1:F200`
    });

    const rows = res.data.values || [];

    // Nếu tab tồn tại nhưng trống hoàn toàn -> nạp header + dữ liệu mặc định
    if (rows.length === 0) {
      const seedRows = [MENU_SHEET_HEADERS, ...DEFAULT_MENUS.map(serializeMenuRow)];
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${MENU_SHEET_NAME}!A1:F${seedRows.length}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: seedRows }
      });
      const seeded = {
        items: normalizeConfigList(DEFAULT_MENUS),
        source: MENU_SHEET_NAME,
        updatedAt: new Date().toISOString()
      };
      menuCache = seeded;
      menuCacheTimestamp = Date.now();
      return seeded;
    }

    const defaultByKey = new Map();
    DEFAULT_MENUS.forEach(m => defaultByKey.set(m.MenuKey, m));

    const parsed = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const key = String(row[0] || '').trim().toLowerCase();
      if (!key || key === 'menukey') continue;

      parsed.push(normalizeMenuConfigItem({
        MenuKey: key,
        MenuName: row[1],
        Route: row[2],
        IsVisible: row[3],
        AllowedRoles: row[4],
        AllowedUsers: row[5]
      }, defaultByKey.get(key) || null));
    }

    const merged = normalizeConfigList(parsed);
    const result = {
      items: merged,
      source: MENU_SHEET_NAME,
      updatedAt: new Date().toISOString()
    };
    menuCache = result;
    menuCacheTimestamp = Date.now();
    return result;
  } catch (err) {
    console.error('[MenuManager] Lỗi đọc Menu_Config từ Google Sheets:', err.message);
    return {
      items: normalizeConfigList(inMemoryMenuConfig),
      source: 'fallback-default',
      warning: err.message,
      updatedAt: new Date().toISOString()
    };
  }
}

/**
 * Lưu cấu hình menu vào sheet `Menu_Config!A:F`
 */
async function saveMenuConfig(items) {
  const allowedKeys = new Set(DEFAULT_MENUS.map(m => m.MenuKey));
  const validation = validateMenuItemsPayload(items, allowedKeys);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const normalized = normalizeConfigList(items);
  inMemoryMenuConfig = normalized;

  const spreadsheetId = googleSheets.getSpreadsheetId();
  if (!spreadsheetId) {
    clearMenuConfigCache();
    return {
      success: true,
      items: normalized,
      source: 'in-memory',
      message: 'Đã lưu cấu hình Menu (bộ nhớ cục bộ).'
    };
  }

  const sheets = googleSheets.sheets;
  await ensureMenuConfigTab(spreadsheetId);

  const values = [
    MENU_SHEET_HEADERS,
    ...normalized.map(serializeMenuRow)
  ];

  // Clear old rows within Menu_Config!A1:F200 and write clean contiguous A1:F{N}
  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${MENU_SHEET_NAME}!A1:F200`
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${MENU_SHEET_NAME}!A1:F${values.length}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values }
  });

  clearMenuConfigCache();
  return {
    success: true,
    items: normalized,
    source: MENU_SHEET_NAME,
    updatedAt: new Date().toISOString(),
    message: 'Đã lưu cấu hình Menu vào Google Sheets (Menu_Config) thành công.'
  };
}

/**
 * Đọc danh sách tài khoản (chỉ đọc từ cột K:O của Settings, KHÔNG trả về Password)
 */
async function getAccountSuggestionsReadOnly() {
  try {
    const users = await googleSheets.getUsersRealtime();
    return (users || []).map(u => ({
      username: String(u.username || '').trim().toLowerCase(),
      department: String(u.department || '').trim(),
      role: String(u.role || '').trim().toUpperCase(),
      name: String(u.name || u.username || '').trim()
    })).filter(u => u.username);
  } catch (err) {
    console.warn('[MenuManager] Lỗi đọc danh sách tài khoản gợi ý:', err.message);
    return [];
  }
}

/**
 * Xác thực tài khoản thực hiện PUT có đúng Role === 'ADMIN' trên Settings!K:O hay không
 */
async function verifyAdminActor(username) {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser) return false;
  const accounts = await getAccountSuggestionsReadOnly();
  const matched = accounts.find(a => a.username === cleanUser);
  return Boolean(matched && matched.role === 'ADMIN');
}

module.exports = {
  getMenuConfig,
  saveMenuConfig,
  clearMenuConfigCache,
  getAccountSuggestionsReadOnly,
  verifyAdminActor
};
