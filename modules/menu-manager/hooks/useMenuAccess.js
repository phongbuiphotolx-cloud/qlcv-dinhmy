/**
 * React Hook: useMenuAccess(user)
 * Loads Menu_Config from GET /api/menu-config and evaluates access via resolveMenuAccess(user, config)
 */
(function (root) {
  function useMenuAccess(user) {
    const { useState, useEffect, useMemo, useCallback } = React;
    const defaultsApi = root.MenuManagerDefaultMenus || {};
    const resolveApi = root.MenuManagerResolveAccess || {};

    const DEFAULT_MENUS = defaultsApi.DEFAULT_MENUS || [];
    const resolveMenuAccess = resolveApi.resolveMenuAccess;
    const resolveTabAccess = resolveApi.resolveTabAccess;

    const [menuConfig, setMenuConfig] = useState(DEFAULT_MENUS);
    const [accountSuggestions, setAccountSuggestions] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [lastLoadedAt, setLastLoadedAt] = useState(null);

    const refreshMenuConfig = useCallback(async (forceRefresh = false) => {
      setIsLoading(true);
      try {
        const url = forceRefresh
          ? '/api/menu-config?refresh=true&t=' + Date.now()
          : '/api/menu-config?t=' + Date.now();
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.items) && data.items.length > 0) {
            setMenuConfig(data.items);
          }
          if (Array.isArray(data.users)) {
            setAccountSuggestions(data.users);
          }
          setLastLoadedAt(data.updatedAt || new Date().toISOString());
        }
      } catch (err) {
        console.warn('[useMenuAccess] Không thể tải /api/menu-config, dùng cấu hình mặc định:', err);
      } finally {
        setIsLoading(false);
      }
    }, []);

    useEffect(() => {
      refreshMenuConfig(false);
    }, [user?.username, user?.role, refreshMenuConfig]);

    const accessMap = useMemo(() => {
      if (typeof resolveMenuAccess !== 'function') {
        return { byKey: {}, byTabId: {}, items: [], visibleMenuKeys: [] };
      }
      return resolveMenuAccess(user, menuConfig);
    }, [user, menuConfig]);

    const isVisibleInSidebar = useCallback((tabIdOrKey) => {
      const dec = accessMap.byTabId?.[tabIdOrKey] || accessMap.byKey?.[tabIdOrKey];
      if (!dec) return true;
      return Boolean(dec.showInSidebar);
    }, [accessMap]);

    const canAccessTab = useCallback((tabIdOrKey) => {
      if (typeof resolveTabAccess === 'function') {
        return Boolean(resolveTabAccess(user, tabIdOrKey, menuConfig)?.routeEnabled);
      }
      const dec = accessMap.byTabId?.[tabIdOrKey] || accessMap.byKey?.[tabIdOrKey];
      if (!dec) return true;
      return Boolean(dec.routeEnabled);
    }, [user, menuConfig, accessMap]);

    const getMenuLabel = useCallback((tabIdOrKey, fallbackLabel) => {
      const dec = accessMap.byTabId?.[tabIdOrKey] || accessMap.byKey?.[tabIdOrKey];
      return (dec && dec.MenuName) ? dec.MenuName : fallbackLabel;
    }, [accessMap]);

    return {
      menuConfig,
      setMenuConfig,
      accountSuggestions,
      isLoading,
      lastLoadedAt,
      accessMap,
      isVisibleInSidebar,
      canAccessTab,
      getMenuLabel,
      refreshMenuConfig
    };
  }

  root.MenuManagerUseMenuAccess = useMenuAccess;
})(typeof window !== 'undefined' ? window : globalThis);
