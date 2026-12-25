/**
 * Default Menu Configuration for QLCV UBND xa Dinh My
 * Isomorphic module: works in Node.js (CommonJS) and Browser (window.MenuManagerDefaultMenus)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MenuManagerDefaultMenus = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ROLE_OPTIONS = ['ADMIN', 'ALL', 'EDIT', 'VIEW'];

  const DEFAULT_MENUS = [
    {
      MenuKey: 'dashboard',
      MenuName: 'Dashboard',
      Route: '/dashboard',
      TabId: 'dashboard',
      Icon: 'layout-dashboard',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'tro_ly_ai_dinh_danh',
      MenuName: 'Trợ lý AI định danh mã văn bản',
      Route: '/tro-ly-ai-dat-ten',
      TabId: 'doc-naming',
      Icon: 'bot',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'tro_ly_cham_kpi',
      MenuName: 'Trợ lý chấm KPI',
      Route: '/tro-ly-cham-kpi',
      TabId: 'kpi-assistant',
      Icon: 'clipboard-check',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'quan_ly_cong_viec',
      MenuName: 'Quản lý công việc',
      Route: '/quan-ly-cong-viec',
      TabId: 'tasks',
      Icon: 'check-square',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'cong_viec_dang',
      MenuName: 'Quản lý Công việc Đảng',
      Route: '/cong-viec-dang',
      TabId: 'party-tasks',
      Icon: 'flag',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'quan_ly_vb_mat',
      MenuName: 'Quản lý VB Mật',
      Route: '/quan-ly-vb-mat',
      TabId: 'secret-tasks',
      Icon: 'lock',
      IsVisible: true,
      AllowedRoles: [],
      AllowedUsers: ['admin', 'ubnd.lanhdao'],
      isSensitive: true,
      lockedForAdmin: false
    },
    {
      MenuKey: 'lanh_dao_giao_viec',
      MenuName: 'Lãnh đạo giao việc',
      Route: '/lanh-dao-giao-viec',
      TabId: 'leadership-tasks',
      Icon: 'badge-check',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'bao_cao_lanh_dao_giao',
      MenuName: 'Báo cáo Lãnh đạo giao',
      Route: '/bao-cao-lanh-dao-giao-viec',
      TabId: 'leadership-reports',
      Icon: 'file-bar-chart-2',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'danh_gia_cong_viec',
      MenuName: 'Đánh giá công việc',
      Route: '/kpi-danh-gia',
      TabId: 'kpi',
      Icon: 'award',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'bao_cao_tong_hop',
      MenuName: 'Báo cáo tổng hợp',
      Route: '/bao-cao-tong-hop',
      TabId: 'reports',
      Icon: 'bar-chart-3',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'lich_cong_tac',
      MenuName: 'Lịch công tác',
      Route: '/lich-cong-tac',
      TabId: 'schedule',
      Icon: 'calendar',
      IsVisible: true,
      AllowedRoles: ['*'],
      AllowedUsers: [],
      isSensitive: false,
      lockedForAdmin: false
    },
    {
      MenuKey: 'danh_muc',
      MenuName: 'Danh mục',
      Route: '/phong-ban',
      TabId: 'categories',
      Icon: 'folder-tree',
      IsVisible: true,
      AllowedRoles: ['ADMIN'],
      AllowedUsers: [],
      isSensitive: true,
      lockedForAdmin: false
    },
    {
      MenuKey: 'cai_dat_he_thong',
      MenuName: 'Cài đặt hệ thống',
      Route: '/cai-dat-he-thong',
      TabId: 'settings',
      Icon: 'settings',
      IsVisible: true,
      AllowedRoles: ['ADMIN'],
      AllowedUsers: [],
      isSensitive: true,
      lockedForAdmin: false
    },
    {
      MenuKey: 'quan_ly_menu',
      MenuName: 'Quản lý Menu',
      Route: '/quan-ly-menu',
      TabId: 'menu-manager',
      Icon: 'sliders-horizontal',
      IsVisible: true,
      AllowedRoles: ['ADMIN'],
      AllowedUsers: [],
      isSensitive: true,
      lockedForAdmin: true
    }
  ];

  const TAB_ID_TO_MENU_KEY = {};
  const MENU_KEY_TO_TAB_ID = {};
  const ROUTE_TO_MENU_KEY = {};

  DEFAULT_MENUS.forEach(item => {
    TAB_ID_TO_MENU_KEY[item.TabId] = item.MenuKey;
    MENU_KEY_TO_TAB_ID[item.MenuKey] = item.TabId;
    ROUTE_TO_MENU_KEY[item.Route.toLowerCase()] = item.MenuKey;
  });

  // Sub-tabs under Danh mục share the `danh_muc` menu key
  [
    'category-departments',
    'category-leaders',
    'category-agencies',
    'category-statuses',
    'category-employees',
    'category-accounts'
  ].forEach(subTab => {
    TAB_ID_TO_MENU_KEY[subTab] = 'danh_muc';
  });

  return {
    ROLE_OPTIONS,
    DEFAULT_MENUS,
    TAB_ID_TO_MENU_KEY,
    MENU_KEY_TO_TAB_ID,
    ROUTE_TO_MENU_KEY
  };
});
