/**
 * Menu Manager Type Definitions, Schema Constants & Validators
 * Isomorphic module: works in Node.js (CommonJS) and Browser (window.MenuManagerTypes)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MenuManagerTypes = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  /**
   * @typedef {Object} MenuConfigItem
   * @property {string} MenuKey - Unique snake_case identifier
   * @property {string} MenuName - Display label in Sidebar
   * @property {string} Route - Browser route path
   * @property {boolean} IsVisible - Show/hide menu in Sidebar (false keeps route active for authorized users)
   * @property {string[]} AllowedRoles - Roles allowed ('*', 'ADMIN', 'ALL', 'EDIT', 'VIEW')
   * @property {string[]} AllowedUsers - Specific usernames allowed (lowercase)
   */

  /**
   * @typedef {Object} MenuAccessDecision
   * @property {string} MenuKey
   * @property {string} MenuName
   * @property {string} Route
   * @property {string} TabId
   * @property {boolean} IsVisible
   * @property {boolean} showInSidebar
   * @property {boolean} routeEnabled
   * @property {boolean} isAuthorized
   * @property {string} reason
   */

  const MENU_SHEET_NAME = 'Menu_Config';
  const MENU_SHEET_HEADERS = [
    'MenuKey',
    'MenuName',
    'Route',
    'IsVisible',
    'AllowedRoles',
    'AllowedUsers'
  ];

  const VALID_ROLES = new Set(['*', 'ADMIN', 'ALL', 'EDIT', 'VIEW']);
  const MENU_KEY_REGEX = /^[a-z0-9_]{2,64}$/;

  function parseCsvList(value, transformFn) {
    if (Array.isArray(value)) {
      return Array.from(new Set(
        value.map(v => String(v || '').trim()).filter(Boolean).map(v => transformFn ? transformFn(v) : v)
      ));
    }
    const raw = String(value || '').trim();
    if (!raw) return [];
    return Array.from(new Set(
      raw.split(/[,;|\n]+/).map(v => v.trim()).filter(Boolean).map(v => transformFn ? transformFn(v) : v)
    ));
  }

  function parseBooleanFlag(val, fallback = true) {
    if (typeof val === 'boolean') return val;
    if (val === null || val === undefined || val === '') return fallback;
    const s = String(val).trim().toLowerCase();
    if (s === 'false' || s === '0' || s === 'no' || s === 'off' || s === 'ẩn') return false;
    if (s === 'true' || s === '1' || s === 'yes' || s === 'on' || s === 'hiện') return true;
    return fallback;
  }

  function normalizeMenuConfigItem(raw, defaultMeta = null) {
    const key = String(raw?.MenuKey || defaultMeta?.MenuKey || '').trim().toLowerCase();
    const isLockedAdminMenu = key === 'quan_ly_menu';

    const roles = parseCsvList(
      raw?.AllowedRoles !== undefined ? raw.AllowedRoles : (defaultMeta?.AllowedRoles || []),
      r => r.toUpperCase()
    ).filter(r => VALID_ROLES.has(r));

    const users = parseCsvList(
      raw?.AllowedUsers !== undefined ? raw.AllowedUsers : (defaultMeta?.AllowedUsers || []),
      u => u.toLowerCase()
    );

    let isVisible = parseBooleanFlag(
      raw?.IsVisible !== undefined ? raw.IsVisible : (defaultMeta?.IsVisible ?? true),
      true
    );

    // Khóa an toàn: ADMIN không thể tự ẩn hoặc tự chặn mất /quan-ly-menu
    if (isLockedAdminMenu) {
      isVisible = true;
      if (!roles.includes('ADMIN')) {
        roles.unshift('ADMIN');
      }
    }

    return {
      MenuKey: key,
      MenuName: String(raw?.MenuName || defaultMeta?.MenuName || key).trim(),
      Route: String(defaultMeta?.Route || raw?.Route || `/${key}`).trim(),
      TabId: defaultMeta?.TabId || key,
      Icon: defaultMeta?.Icon || 'circle',
      IsVisible: isVisible,
      AllowedRoles: roles,
      AllowedUsers: users,
      isSensitive: Boolean(defaultMeta?.isSensitive),
      lockedForAdmin: isLockedAdminMenu || Boolean(defaultMeta?.lockedForAdmin)
    };
  }

  function validateMenuItemsPayload(items, allowedKeysSet) {
    if (!Array.isArray(items) || items.length === 0) {
      return { valid: false, error: 'Danh sách cấu hình menu không hợp lệ hoặc bị rỗng.' };
    }
    const seen = new Set();
    for (const item of items) {
      const key = String(item?.MenuKey || '').trim().toLowerCase();
      if (!key || !MENU_KEY_REGEX.test(key)) {
        return { valid: false, error: `MenuKey "${key}" không hợp lệ (chỉ gồm chữ thường, số, dấu gạch dưới).` };
      }
      if (allowedKeysSet && !allowedKeysSet.has(key)) {
        return { valid: false, error: `MenuKey "${key}" không nằm trong danh mục menu hợp lệ của hệ thống.` };
      }
      if (seen.has(key)) {
        return { valid: false, error: `MenuKey "${key}" bị trùng lặp trong dữ liệu gửi lên.` };
      }
      const name = String(item?.MenuName || '').trim();
      if (!name) {
        return { valid: false, error: `Tên menu (MenuName) của "${key}" không hợp lệ (không được để trống).` };
      }
      if (name.length > 120) {
        return { valid: false, error: `Tên menu (MenuName) của "${key}" không hợp lệ (tối đa 120 ký tự).` };
      }
      seen.add(key);
    }
    return { valid: true };
  }

  return {
    MENU_SHEET_NAME,
    MENU_SHEET_HEADERS,
    VALID_ROLES,
    MENU_KEY_REGEX,
    parseCsvList,
    parseBooleanFlag,
    normalizeMenuConfigItem,
    validateMenuItemsPayload
  };
});
