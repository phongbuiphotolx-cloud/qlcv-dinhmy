/**
 * Pure Access Evaluation Engine: resolveMenuAccess(user, config)
 * Isomorphic module: works identically in Node.js and Browser
 */
(function (root, factory) {
  const defaults = (typeof module !== 'undefined' && module.exports)
    ? require('../config/defaultMenus')
    : root.MenuManagerDefaultMenus;
  const types = (typeof module !== 'undefined' && module.exports)
    ? require('../types/menu.types')
    : root.MenuManagerTypes;
  const api = factory(defaults, types);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MenuManagerResolveAccess = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (defaults, types) {
  const { DEFAULT_MENUS, TAB_ID_TO_MENU_KEY, ROUTE_TO_MENU_KEY } = defaults;
  const { normalizeMenuConfigItem } = types;

  /**
   * Chuẩn hóa cấu hình menu, đảm bảo luôn có đầy đủ các menu mặc định
   */
  function normalizeConfigList(configList) {
    const byKey = new Map();
    const defaultByKey = new Map();
    DEFAULT_MENUS.forEach(m => defaultByKey.set(m.MenuKey, m));

    if (Array.isArray(configList) && configList.length > 0) {
      configList.forEach(item => {
        const key = String(item?.MenuKey || '').trim().toLowerCase();
        if (!key) return;
        byKey.set(key, normalizeMenuConfigItem(item, defaultByKey.get(key) || null));
      });
    }

    // Đảm bảo tất cả menu mặc định đều hiện diện đúng thứ tự
    const ordered = [];
    DEFAULT_MENUS.forEach(def => {
      if (byKey.has(def.MenuKey)) {
        ordered.push(byKey.get(def.MenuKey));
        byKey.delete(def.MenuKey);
      } else {
        ordered.push(normalizeMenuConfigItem(def, def));
      }
    });
    // Nối thêm các menu tùy chỉnh nếu có trong Menu_Config
    for (const extra of byKey.values()) {
      ordered.push(extra);
    }
    return ordered;
  }

  /**
   * Đánh giá quyền truy cập và hiển thị Sidebar cho từng menu
   * Thứ tự ưu tiên chuẩn:
   *  1) IsVisible === false -> showInSidebar = false, giữ routeEnabled = true (nếu có quyền; chặn route nhạy cảm nếu không có quyền)
   *  2) role === 'ADMIN' -> luôn thấy mọi menu hiển thị và luôn mở được /quan-ly-menu
   *  3) AllowedUsers chứa username -> cho phép
   *  4) AllowedRoles chứa '*' hoặc chứa role -> cho phép
   *  5) Còn lại -> ẩn ở Sidebar và chặn route nhạy cảm (giữ tương thích ngược cho quan_ly_vb_mat: admin, ubnd.lanhdao)
   *
   * @param {Object|null} user
   * @param {Array} config
   * @returns {{ byKey: Object, byTabId: Object, items: Array, visibleMenuKeys: string[] }}
   */
  function resolveMenuAccess(user, config) {
    const username = String(user?.username || '').trim().toLowerCase();
    const role = String(user?.role || '').trim().toUpperCase();
    const normalizedMenus = normalizeConfigList(config);

    const byKey = {};
    const byTabId = {};
    const items = [];
    const visibleMenuKeys = [];

    for (const menu of normalizedMenus) {
      const key = menu.MenuKey;
      const isVisible = menu.lockedForAdmin ? true : Boolean(menu.IsVisible);
      const allowedUsers = Array.isArray(menu.AllowedUsers) ? menu.AllowedUsers : [];
      const allowedRoles = Array.isArray(menu.AllowedRoles) ? menu.AllowedRoles : [];

      // Xác định người dùng có được cấp quyền theo Rule 2 -> 5 hay không
      let isAuthorized = false;
      let reason = 'denied';

      if (!username && !role) {
        isAuthorized = false;
        reason = 'unauthenticated';
      } else if (role === 'ADMIN') {
        // Rule 2: ADMIN luôn có quyền mọi menu và luôn mở được /quan-ly-menu
        isAuthorized = true;
        reason = 'admin_override';
      } else if (allowedUsers.includes(username)) {
        // Rule 3: AllowedUsers chứa username
        isAuthorized = true;
        reason = 'allowed_user';
      } else if (allowedRoles.includes('*') || (role && allowedRoles.includes(role))) {
        // Rule 4: AllowedRoles chứa '*' hoặc chứa role
        isAuthorized = true;
        reason = 'allowed_role';
      } else if (key === 'quan_ly_vb_mat' && allowedRoles.length === 0 && allowedUsers.length === 0 && (username === 'admin' || username === 'ubnd.lanhdao')) {
        // Tương thích ngược an toàn cho quan_ly_vb_mat nếu sheet chưa cấu hình AllowedUsers
        isAuthorized = true;
        reason = 'vb_mat_backward_compat';
      } else {
        // Rule 5: Còn lại -> không có quyền
        isAuthorized = false;
        reason = 'not_permitted';
      }

      // Áp dụng Rule 1:
      // - Nếu IsVisible === false (và không phải menu quản trị bị khóa quan_ly_menu):
      //   ẩn ở Sidebar (showInSidebar = false), NHƯNG vẫn giữ routeEnabled = true với người có quyền
      //   (chặn route nhạy cảm với người không có quyền).
      let showInSidebar = false;
      let routeEnabled = false;

      if (key === 'quan_ly_menu') {
        // Khóa tuyệt đối: chỉ ADMIN mới thấy và mở được /quan-ly-menu
        showInSidebar = role === 'ADMIN';
        routeEnabled = role === 'ADMIN';
      } else if (!isVisible) {
        showInSidebar = false;
        // Khi ẩn ở Sidebar: chức năng/route vẫn hoạt động với người có quyền (và route không nhạy cảm)
        routeEnabled = isAuthorized || (!menu.isSensitive && Boolean(username || role) && allowedRoles.includes('*'));
        if (isAuthorized) reason = 'hidden_sidebar_route_active';
      } else {
        showInSidebar = isAuthorized;
        routeEnabled = isAuthorized;
      }

      const decision = {
        MenuKey: key,
        MenuName: menu.MenuName,
        Route: menu.Route,
        TabId: menu.TabId,
        Icon: menu.Icon,
        IsVisible: isVisible,
        AllowedRoles: allowedRoles,
        AllowedUsers: allowedUsers,
        isSensitive: Boolean(menu.isSensitive),
        lockedForAdmin: Boolean(menu.lockedForAdmin),
        isAuthorized,
        showInSidebar,
        routeEnabled,
        reason
      };

      byKey[key] = decision;
      if (menu.TabId) {
        byTabId[menu.TabId] = decision;
      }
      items.push(decision);
      if (showInSidebar) visibleMenuKeys.push(key);
    }

    // Ánh xạ các sub-tab Danh mục kế thừa quyền từ `danh_muc`
    Object.keys(TAB_ID_TO_MENU_KEY).forEach(tabId => {
      if (!byTabId[tabId]) {
        const mappedKey = TAB_ID_TO_MENU_KEY[tabId];
        if (byKey[mappedKey]) {
          byTabId[tabId] = byKey[mappedKey];
        }
      }
    });

    return {
      byKey,
      byTabId,
      items,
      visibleMenuKeys
    };
  }

  function resolveTabAccess(user, tabId, config) {
    const resolved = resolveMenuAccess(user, config);
    const key = TAB_ID_TO_MENU_KEY[tabId] || tabId;
    return resolved.byTabId[tabId] || resolved.byKey[key] || {
      showInSidebar: true,
      routeEnabled: true,
      isAuthorized: true,
      reason: 'unmanaged_fallback'
    };
  }

  function resolveRouteAccess(user, pathname, config) {
    const cleanPath = String(pathname || '').toLowerCase().replace(/\/$/, '') || '/dashboard';
    const key = ROUTE_TO_MENU_KEY[cleanPath];
    if (!key) {
      return { showInSidebar: true, routeEnabled: true, isAuthorized: true, reason: 'unmanaged_route' };
    }
    const resolved = resolveMenuAccess(user, config);
    return resolved.byKey[key] || { showInSidebar: true, routeEnabled: true, isAuthorized: true, reason: 'default' };
  }

  return {
    normalizeConfigList,
    resolveMenuAccess,
    resolveTabAccess,
    resolveRouteAccess
  };
});
