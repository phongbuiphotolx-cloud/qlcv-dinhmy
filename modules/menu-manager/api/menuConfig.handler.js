/**
 * Express API Handler for Menu Manager (`/api/menu-config`)
 * Strictly isolated inside modules/menu-manager/api/
 */
const {
  getMenuConfig,
  saveMenuConfig,
  getAccountSuggestionsReadOnly,
  verifyAdminActor
} = require('../services/menuConfigSheet');
const { DEFAULT_MENUS } = require('../config/defaultMenus');

function registerMenuConfigRoutes(app) {
  // GET /api/menu-config -> Trả về cấu hình Menu_Config + danh sách tài khoản gợi ý (read-only, ẩn password)
  app.get('/api/menu-config', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const includeUsers = req.query.includeUsers !== 'false';

      const [configResult, users] = await Promise.all([
        getMenuConfig(forceRefresh),
        includeUsers ? getAccountSuggestionsReadOnly() : Promise.resolve([])
      ]);

      res.json({
        success: true,
        items: configResult.items,
        defaults: DEFAULT_MENUS,
        users,
        source: configResult.source,
        updatedAt: configResult.updatedAt
      });
    } catch (err) {
      console.error('[API GET /api/menu-config] Lỗi:', err.message);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PUT /api/menu-config -> Chỉ cho phép tài khoản Role === 'ADMIN', validate MenuKey, ghi đúng Menu_Config!A:F
  app.put('/api/menu-config', async (req, res) => {
    try {
      const { items, actor } = req.body || {};
      const actorUsername = String(actor?.username || req.headers['x-user-username'] || '').trim().toLowerCase();
      const actorRole = String(actor?.role || req.headers['x-user-role'] || '').trim().toUpperCase();

      if (actorRole !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          error: 'Từ chối truy cập: Chỉ tài khoản có quyền ADMIN mới được phép thay đổi cấu hình Menu!'
        });
      }

      const isVerifiedAdmin = await verifyAdminActor(actorUsername);
      if (!isVerifiedAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Từ chối truy cập: Tài khoản không có quyền ADMIN hợp lệ trên hệ thống!'
        });
      }

      const result = await saveMenuConfig(items);
      res.json(result);
    } catch (err) {
      console.error('[API PUT /api/menu-config] Lỗi:', err.message);
      const statusCode = err.message && err.message.includes('không hợp lệ') ? 400 : 500;
      res.status(statusCode).json({ success: false, error: err.message });
    }
  });
}

module.exports = {
  registerMenuConfigRoutes
};
