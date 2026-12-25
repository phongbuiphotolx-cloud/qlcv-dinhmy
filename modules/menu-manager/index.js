/**
 * Single Unified Entry Point for `modules/menu-manager`
 * - Node.js: exports backend handler, sheet service, defaults, types, and pure access resolver
 * - Browser: attaches `window.MenuManagerModule` so app.js only imports via this entry
 */
(function (root) {
  if (typeof module !== 'undefined' && module.exports) {
    const defaultMenus = require('./config/defaultMenus');
    const menuTypes = require('./types/menu.types');
    const resolveAccess = require('./utils/resolveMenuAccess');
    const menuConfigSheet = require('./services/menuConfigSheet');
    const menuConfigHandler = require('./api/menuConfig.handler');

    module.exports = {
      ...defaultMenus,
      ...menuTypes,
      ...resolveAccess,
      ...menuConfigSheet,
      ...menuConfigHandler
    };
  } else {
    root.MenuManagerModule = {
      ...(root.MenuManagerDefaultMenus || {}),
      ...(root.MenuManagerTypes || {}),
      ...(root.MenuManagerResolveAccess || {}),
      useMenuAccess: root.MenuManagerUseMenuAccess,
      MenuManagerPage: root.MenuManagerPage
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
