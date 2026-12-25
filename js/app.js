const { useState, useEffect, useRef, useMemo } = React;

const SESSION_KEY = 'ubnd_task_session_v1';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ACCOUNTS_STORAGE_KEY = 'ubnd_task_accounts_v1';

// Pure React SVG Spinner component (Prevents Lucide DOM mutation conflicts during React reconciliation)
function Spinner({ className = "w-4 h-4 text-current" }) {
  return (
    <svg className={`animate-spin inline-block ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
  );
}

// ----------------------------------------------------------------------
// HELPER: Decoupled Lucide Icon Component to prevent React VDOM conflicts
// ----------------------------------------------------------------------
function Icon({ name, className = "w-4 h-4" }) {
  const spanRef = useRef(null);

  useEffect(() => {
    if (spanRef.current && window.lucide) {
      spanRef.current.innerHTML = `<i data-lucide="${name}" class="${className}"></i>`;
      try {
        window.lucide.createIcons({ root: spanRef.current });
      } catch (e) {
        // Fallback catch
      }
    }
  }, [name, className]);

  return <span ref={spanRef} className="inline-flex items-center justify-center shrink-0"></span>;
}

// Dynamic account extraction utility function
function getDynamicAccounts() {
  try {
    const stored = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Error reading accounts from storage:', e);
  }
  return window.INITIAL_USERS || [
    { username: 'admin', password: 'admin', department: 'ALL', role: 'ADMIN', name: 'Quản trị viên Hệ thống' },
    { username: 'ubnd.lanhdao', password: 'DinhMy@2026', department: 'ALL', role: 'ALL', name: 'Lãnh đạo giao việc' },
    { username: 'ubnd.vt.pkt', password: 'ubnd.vt.pkt', department: 'Kinh tế', role: 'EDIT', name: 'Văn thư Phòng Kinh tế' },
    { username: 'ubnd.pkt', password: 'ubnd.pkt', department: 'Kinh tế', role: 'VIEW', name: 'Chuyên viên Phòng Kinh tế' },
    { username: 'ubnd.vt.pvh', password: 'ubnd.vt.pvh', department: 'VH - XH', role: 'EDIT', name: 'Văn thư Phòng VH - XH' }
  ];
}

// Utility function to check if an employee is active ("Đang làm việc")
function isEmployeeActive(emp) {
  if (!emp) return false;
  const st = (emp.trang_thai || emp.ghi_chu || 'Đang làm việc').trim().toLowerCase();
  if (st.includes('tạm nghỉ') || st.includes('tam nghi') || st.includes('nghỉ việc') || st.includes('nghi viec') || st.includes('đã chuyển') || st.includes('thôi việc')) {
    return false;
  }
  return true;
}

// Helper to check if a task can be deleted based on status and user role
function canDeleteTask(task, isAdmin) {
  if (!task) return false;
  if (task.trang_thai === 'Hoàn thành') {
    return Boolean(isAdmin);
  }
  return true;
}

// Deterministic Task Array Sorting Utility (Ensures ID descending stability across all state updates)
function sortTasksDeterministically(taskList) {
  if (!Array.isArray(taskList)) return [];
  return [...taskList].sort((a, b) => {
    const idA = Number(a.id) || 0;
    const idB = Number(b.id) || 0;
    if (idA !== idB) {
      return idB - idA; // Primary: Mã CV / ID descending (Task #80, #79, ..., #1)
    }
    const timeA = parseDateToTimestamp(a.ngay_tao);
    const timeB = parseDateToTimestamp(b.ngay_tao);
    return timeB - timeA;
  });
}

// ----------------------------------------------------------------------
// 0. AUTHENTICATION & LOGIN COMPONENT
// ----------------------------------------------------------------------
function LoginScreen({ onLogin, error, setError }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onLogin(username, password);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/30 rounded-full blur-3xl"></div>
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-sky-500/20 rounded-full blur-3xl"></div>

      <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/20 p-6 md:p-8 space-y-6 z-10 animate-slideUp">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 bg-gradient-to-tr from-blue-700 to-sky-500 text-white rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-blue-500/30">
            <Icon name="shield-check" className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">HỆ THỐNG QUẢN LÝ CÔNG VIỆC</h1>
          <p className="text-xs font-semibold uppercase text-blue-600 tracking-wider">ỦY BAN NHÂN DÂN XÃ ĐỊNH MỸ</p>
        </div>

        {error && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2 animate-fadeIn">
            <Icon name="alert-circle" className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">Tài khoản *</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Icon name="user" className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={username}
                onChange={e => { setUsername(e.target.value); if (setError) setError(''); }}
                className="form-input pl-9 text-xs h-10 w-full"
                required
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">Mật khẩu *</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Icon name="lock" className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => { setPassword(e.target.value); if (setError) setError(''); }}
                className="form-input pl-9 pr-9 text-xs h-10 w-full"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                <Icon name={showPassword ? 'eye-off' : 'eye'} className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full btn-primary h-11 text-sm font-bold shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 mt-2 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Spinner className="w-4 h-4 text-white" />
                <span>Đang kết nối kiểm tra...</span>
              </>
            ) : (
              <>
                <Icon name="log-in" className="w-4 h-4" />
                <span>Đăng nhập hệ thống</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

const ROUTE_MAP = {
  '/': 'dashboard',
  '/dashboard': 'dashboard',
  '/trang-chu': 'dashboard',
  '/phong-ban': 'category-departments',
  '/danh-muc/phong-ban': 'category-departments',
  '/danh-muc-lanh-dao': 'category-leaders',
  '/lanh-dao': 'category-leaders',
  '/danh-muc/lanh-dao': 'category-leaders',
  '/noi-ban-hanh': 'category-agencies',
  '/danh-muc/noi-ban-hanh': 'category-agencies',
  '/trang-thai-cong-viec': 'category-statuses',
  '/trang-thai': 'category-statuses',
  '/danh-muc/trang-thai-cong-viec': 'category-statuses',
  '/cong-chuc': 'category-employees',
  '/can-bo': 'category-employees',
  '/nhan-vien': 'category-employees',
  '/danh-muc/cong-chuc': 'category-employees',
  '/tai-khoan': 'category-accounts',
  '/danh-muc/tai-khoan': 'category-accounts',
  '/quan-ly-cong-viec': 'tasks',
  '/cong-viec': 'tasks',
  '/tasks': 'tasks',
  '/cong-viec-dang': 'party-tasks',
  '/quan-ly-cong-viec-dang': 'party-tasks',
  '/party-tasks': 'party-tasks',
  '/quan-ly-vb-mat': 'secret-tasks',
  '/vb-mat': 'secret-tasks',
  '/van-ban-mat': 'secret-tasks',
  '/secret-tasks': 'secret-tasks',
  '/lanh-dao-giao-viec': 'leadership-tasks',
  '/cong-viec-lanh-dao': 'leadership-tasks',
  '/cong-viec-lanh-dao-giao': 'leadership-tasks',
  '/leadership-tasks': 'leadership-tasks',
  '/bao-cao-lanh-dao-giao-viec': 'leadership-reports',
  '/bao-cao-lanh-dao': 'leadership-reports',
  '/leadership-reports': 'leadership-reports',
  '/kpi-danh-gia': 'kpi',
  '/kpi': 'kpi',
  '/bao-cao-tong-hop': 'reports',
  '/bao-cao': 'reports',
  '/lich-cong-tac': 'schedule',
  '/lich': 'schedule',
  '/cai-dat-he-thong': 'settings',
  '/cai-dat': 'settings',
  '/tro-ly-ai-dat-ten-van-ban': 'doc-naming',
  '/tro-ly-ai-dat-ten': 'doc-naming',
  '/tro-ly-cham-kpi': 'kpi-assistant',
  '/cham-kpi': 'kpi-assistant',
  '/kpi-assistant': 'kpi-assistant',
  '/quan-ly-menu': 'menu-manager'
};

const TAB_TO_ROUTE = {
  'dashboard': '/dashboard',
  'tasks': '/quan-ly-cong-viec',
  'party-tasks': '/cong-viec-dang',
  'secret-tasks': '/quan-ly-vb-mat',
  'leadership-tasks': '/lanh-dao-giao-viec',
  'leadership-reports': '/bao-cao-lanh-dao-giao-viec',
  'employees': '/cong-chuc',
  'kpi': '/kpi-danh-gia',
  'reports': '/bao-cao-tong-hop',
  'schedule': '/lich-cong-tac',
  'doc-naming': '/tro-ly-ai-dat-ten',
  'kpi-assistant': '/tro-ly-cham-kpi',
  'categories': '/phong-ban',
  'category-departments': '/phong-ban',
  'category-leaders': '/danh-muc-lanh-dao',
  'category-agencies': '/noi-ban-hanh',
  'category-statuses': '/trang-thai-cong-viec',
  'category-employees': '/cong-chuc',
  'category-accounts': '/tai-khoan',
  'settings': '/cai-dat-he-thong',
  'menu-manager': '/quan-ly-menu'
};

const SECRET_TASKS_ALLOWED_USERS = ['admin', 'ubnd.lanhdao'];
const canAccessSecretTasks = (u) => {
  if (!u || !u.username) return false;
  return SECRET_TASKS_ALLOWED_USERS.includes(String(u.username).trim().toLowerCase());
};

const getTabFromPath = (pathname) => {
  const path = (pathname || window.location.pathname).toLowerCase().replace(/\/$/, '');
  if (!path || path === '') return 'dashboard';
  return ROUTE_MAP[path] || 'dashboard';
};

// ----------------------------------------------------------------------
// MAIN APPLICATION COMPONENT
// ----------------------------------------------------------------------
function App() {
  const [activeTabState, setActiveTabState] = useState(() => getTabFromPath());

  const setActiveTab = (newTab) => {
    setActiveTabState(newTab);
    const targetRoute = TAB_TO_ROUTE[newTab] || '/';
    if (window.location.pathname !== targetRoute) {
      window.history.pushState({ tab: newTab }, '', targetRoute);
    }
  };

  const activeTab = activeTabState;

  useEffect(() => {
    const handlePopState = () => {
      const tab = getTabFromPath(window.location.pathname);
      setActiveTabState(tab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Dynamic Account State (extracted from Sheet Settings K-N data source)
  const [accounts, setAccounts] = useState(getDynamicAccounts);

  // Sync accounts to localStorage whenever accounts change
  useEffect(() => {
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    } catch (e) {
      console.error('Error syncing accounts to storage:', e);
    }
  }, [accounts]);

  // Load session safely from localStorage
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.expiresAt || Date.now() > data.expiresAt) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return data.user;
    } catch (e) {
      return null;
    }
  });

  const [loginError, setLoginError] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [tasks, setTasks] = useState(() => sortTasksDeterministically(window.INITIAL_TASKS || []));
  const [leadershipTasks, setLeadershipTasks] = useState(() => sortTasksDeterministically(window.INITIAL_LEADERSHIP_TASKS || []));
  const [partyTasks, setPartyTasks] = useState(() => sortTasksDeterministically(window.INITIAL_PARTY_TASKS || []));
  const [secretTasks, setSecretTasks] = useState(() => sortTasksDeterministically(window.INITIAL_SECRET_TASKS || []));
  const [employees, setEmployees] = useState(window.INITIAL_EMPLOYEES || []);
  const [categories, setCategories] = useState(window.INITIAL_CATEGORIES || {});

  const [isSyncing, setIsSyncing] = useState(false);
  const [dbConnected, setDbConnected] = useState(true);

  // Health check / ping API for Google Sheets Database status
  const checkDbStatus = async () => {
    try {
      const res = await fetch('/api/status');
      if (res.ok) {
        setDbConnected(true);
      } else {
        setDbConnected(false);
      }
    } catch (e) {
      setDbConnected(false);
    }
  };

  // Fetch real-time data from Google Sheets Backend Server on mount or mutation
  const refreshDataFromBackend = async (forceRefresh = false) => {
    setIsSyncing(true);
    try {
      const url = forceRefresh ? '/api/data?refresh=true&t=' + Date.now() : '/api/data?t=' + Date.now();
      const res = await fetch(url);
      if (res.ok) {
        setDbConnected(true);
        const data = await res.json();
        if (data.tasks && Array.isArray(data.tasks)) {
          setTasks(sortTasksDeterministically(data.tasks));
        }
        if (data.leadershipTasks && Array.isArray(data.leadershipTasks)) {
          setLeadershipTasks(sortTasksDeterministically(data.leadershipTasks));
        }
        if (data.partyTasks && Array.isArray(data.partyTasks)) {
          setPartyTasks(sortTasksDeterministically(data.partyTasks));
        }
        if (data.secretTasks && Array.isArray(data.secretTasks)) {
          setSecretTasks(sortTasksDeterministically(data.secretTasks));
        }
        if (data.employees && Array.isArray(data.employees)) {
          setEmployees(data.employees);
        }
        if (data.categories && typeof data.categories === 'object') {
          setCategories(prev => ({
            ...prev,
            ...data.categories,
            departments: (data.categories.departments && Array.isArray(data.categories.departments) && data.categories.departments.length > 0)
              ? data.categories.departments.map(d => String(d || '').trim()).filter(Boolean)
              : (prev.departments || []).map(d => String(d || '').trim()).filter(Boolean)
          }));
        }
        if (data.users && Array.isArray(data.users)) {
          setAccounts(data.users);
        }
      } else {
        setDbConnected(false);
      }
    } catch (e) {
      setDbConnected(false);
      console.warn('Google Sheets Backend Server connection offline, using fallback static data.', e);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    refreshDataFromBackend();
    checkDbStatus();
    const statusInterval = setInterval(checkDbStatus, 20000);
    return () => clearInterval(statusInterval);
  }, []);
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [selectedLeadershipTaskIds, setSelectedLeadershipTaskIds] = useState([]);
  const [selectedPartyTaskIds, setSelectedPartyTaskIds] = useState([]);
  const [selectedSecretTaskIds, setSelectedSecretTaskIds] = useState([]);
  const [modals, setModals] = useState({
    addTask: false,
    editTask: null,
    taskDetail: null,
    addLeadershipTask: false,
    editLeadershipTask: null,
    leadershipTaskDetail: null,
    addPartyTask: false,
    editPartyTask: null,
    partyTaskDetail: null,
    addSecretTask: false,
    editSecretTask: null,
    secretTaskDetail: null,
    confirmDelete: null,
    confirmBulkDelete: false,
    confirmDeleteLeadership: null,
    confirmBulkDeleteLeadership: false,
    confirmDeleteParty: null,
    confirmBulkDeleteParty: false,
    confirmDeleteSecret: null,
    confirmBulkDeleteSecret: false,
    mobileFilter: false
  });

  const currentDate = new Date();
  const currentMonthStr = String(currentDate.getMonth() + 1);
  const currentYearStr = String(currentDate.getFullYear());

  const [filters, setFilters] = useState({
    fromDate: '',
    toDate: '',
    taskName: '',
    agency: '',
    docNo: '',
    department: 'Kinh tế',
    assignee: '',
    status: '',
    rating: '',
    week: '',
    month: currentMonthStr,
    year: currentYearStr
  });

  const [toasts, setToasts] = useState([]);

  const addToast = (type, title, message) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Auth Handlers - Real-time authentication directly against Google Sheets
  const handleLogin = async (usernameInput, passwordInput) => {
    const cleanUser = (usernameInput || '').trim().toLowerCase();
    const cleanPass = (passwordInput || '').trim();

    try {
      // 1. Send real-time login authentication request to backend (bypassing local cache)
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ username: cleanUser, password: cleanPass })
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success && data.user) {
        const sessionUser = {
          username: data.user.username,
          name: data.user.name || data.user.username,
          department: data.user.department,
          role: data.user.role,
          avatar: data.user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
        };

        const sessionData = {
          user: sessionUser,
          loginTime: Date.now(),
          expiresAt: Date.now() + SESSION_TIMEOUT_MS
        };

        localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
        setUser(sessionUser);
        setLoginError('');
        addToast('success', 'Đăng nhập thành công', `Xin chào ${sessionUser.name} (${sessionUser.role} - ${sessionUser.department})`);
        return;
      }

      if (data.error) {
        setLoginError(data.error);
        return;
      }
    } catch (err) {
      console.warn('Lỗi kết nối /api/login, chuyển sang kiểm tra thời gian thực:', err);
    }

    // Fallback: Real-time query to /api/data?t=timestamp if /api/login endpoint has network error
    try {
      const dataRes = await fetch('/api/data?t=' + Date.now());
      if (dataRes.ok) {
        const freshData = await dataRes.json();
        if (freshData.users && Array.isArray(freshData.users)) {
          setAccounts(freshData.users);
          const matchedUser = freshData.users.find(u =>
            (u.username || '').trim().toLowerCase() === cleanUser &&
            String(u.password || '').trim() === cleanPass
          );
          if (matchedUser) {
            const sessionUser = {
              username: matchedUser.username,
              name: matchedUser.name || matchedUser.username,
              department: matchedUser.department,
              role: matchedUser.role,
              avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
            };

            const sessionData = {
              user: sessionUser,
              loginTime: Date.now(),
              expiresAt: Date.now() + SESSION_TIMEOUT_MS
            };

            localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
            setUser(sessionUser);
            setLoginError('');
            addToast('success', 'Đăng nhập thành công', `Xin chào ${sessionUser.name} (${sessionUser.role} - ${sessionUser.department})`);
            return;
          }
        }
      }
    } catch (fallbackErr) {
      console.error('Lỗi kết nối dữ liệu:', fallbackErr);
    }

    setLoginError('Tài khoản hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại!');
  };

  const handleLogout = (isExpired = false) => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    if (isExpired) {
      addToast('warning', 'Hết hạn phiên', 'Phiên làm việc đã hết hạn (30 phút). Vui lòng đăng nhập lại!');
    } else {
      addToast('info', 'Đăng xuất', 'Đã đăng xuất khỏi hệ thống thành công.');
    }
  };

  // Periodic 30-minute session expiry check (every 10s)
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) {
          handleLogout(true);
          return;
        }
        const data = JSON.parse(raw);
        if (!data || !data.expiresAt || Date.now() > data.expiresAt) {
          handleLogout(true);
        }
      } catch (e) {
        handleLogout(true);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [user]);

  // Derived RBAC permissions:
  // - ADMIN: Quản trị hệ thống cao nhất (thấy tất cả menu, danh mục, cài đặt hệ thống)
  // - ALL: Xem tổng hợp & chọn tất cả các phòng ban trong nghiệp vụ (không xem menu quản trị)
  const isAdmin = user?.role === 'ADMIN';
  const menuAccess = window.MenuManagerModule ? window.MenuManagerModule.useMenuAccess(user) : null;
  const hasSecretTasksAccess = menuAccess ? menuAccess.canAccessTab('secret-tasks') : canAccessSecretTasks(user);
  const hasCategoriesAccess = menuAccess ? menuAccess.canAccessTab('categories') : isAdmin;
  const hasSettingsAccess = menuAccess ? menuAccess.canAccessTab('settings') : isAdmin;
  const hasMenuManagerAccess = isAdmin && (menuAccess ? menuAccess.canAccessTab('menu-manager') : true);
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const isEdit = user?.role === 'EDIT' || user?.role === 'ALL' || isAdmin;
  const isViewOnly = user?.role === 'VIEW' && !isAdmin && user?.role !== 'ALL';
  const userDept = user?.department || (hasAllDeptAccess ? 'ALL' : 'Kinh tế');

  // Protect menu tabs via Menu_Config access rules (with safe fallback)
  useEffect(() => {
    if (!user) return;
    if (menuAccess) {
      if (!menuAccess.canAccessTab(activeTab)) {
        setActiveTab('dashboard');
      }
      return;
    }
    if (!isAdmin && (activeTab === 'categories' || activeTab.startsWith('category-') || activeTab === 'settings' || activeTab === 'menu-manager')) {
      setActiveTab('dashboard');
    } else if (!hasSecretTasksAccess && activeTab === 'secret-tasks') {
      setActiveTab('dashboard');
    }
  }, [user, isAdmin, hasSecretTasksAccess, menuAccess?.accessMap, activeTab]);

  // Department task filtering according to role
  const visibleTasks = useMemo(() => {
    if (hasAllDeptAccess) return tasks;
    return tasks.filter(t => t.phong_ban === userDept);
  }, [tasks, hasAllDeptAccess, userDept]);

  // Department leadership task filtering according to role
  const visibleLeadershipTasks = useMemo(() => {
    if (hasAllDeptAccess) return leadershipTasks;
    return leadershipTasks.filter(t => t.phong_ban === userDept);
  }, [leadershipTasks, hasAllDeptAccess, userDept]);

  // Department party task filtering according to role
  const visiblePartyTasks = useMemo(() => {
    if (hasAllDeptAccess) return partyTasks;
    return partyTasks.filter(t => t.phong_ban === userDept);
  }, [partyTasks, hasAllDeptAccess, userDept]);

  // Recalculate KPIs dynamically for visible tasks
  const kpiData = useMemo(() => {
    return employees.map(emp => {
      const empTasks = visibleTasks.filter(t => t.nguoi_phu_trach === emp.ho_ten);
      const total = empTasks.length;
      const completed = empTasks.filter(t => t.trang_thai === 'Hoàn thành').length;
      const inProgress = empTasks.filter(t => t.trang_thai === 'Đang thực hiện').length;
      const overdue = empTasks.filter(t => {
        if (!t.deadline) return false;
        if (t.trang_thai === 'Hoàn thành' && t.ngay_hoan_thanh && t.ngay_hoan_thanh > t.deadline) return true;
        if (t.trang_thai !== 'Hoàn thành' && t.trang_thai !== 'Hủy' && new Date() > new Date(t.deadline)) return true;
        return false;
      }).length;
      const rate = total > 0 ? (completed / total) : 0;
      const score = Math.max(0, Math.round(rate * 100 - overdue * 5));

      return {
        ...emp,
        total,
        completed,
        inProgress,
        overdue,
        rate: Math.round(rate * 100),
        score
      };
    }).sort((a, b) => b.score - a.score);
  }, [visibleTasks, employees]);

  // Handlers for Tasks CRUD with tight RBAC protection
  const handleCreateTask = async (newTaskData) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể thêm mới công việc!');
      return;
    }
    const nextId = tasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const newTask = {
      id: nextId,
      noi_ban_hanh: newTaskData.noi_ban_hanh || newTaskData.agency || 'Sở Tài Chính',
      so_cong_van: newTaskData.so_cong_van || newTaskData.docNo || '01/UBND-KT',
      ten_cong_viec: newTaskData.ten_cong_viec || newTaskData.taskName,
      mo_ta: newTaskData.mo_ta || newTaskData.description || '',
      phong_ban: newTaskData.phong_ban || newTaskData.department || (userDept !== 'ALL' ? userDept : 'Kinh tế'),
      nguoi_phu_trach: newTaskData.nguoi_phu_trach || newTaskData.assignee || '',
      ngay_tao: newTaskData.ngay_tao || newTaskData.createdDate || formatDate(new Date()),
      deadline: newTaskData.deadline || '',
      ngay_hoan_thanh: '',
      trang_thai: 'Đang thực hiện',
      ket_qua: newTaskData.ket_qua || newTaskData.result || '',
      ghi_chu: '',
      so_ngay_con_lai: '',
      so_ngay_tre: '',
      danh_gia: calculateEvaluation(newTaskData),
      tuan: 23,
      thang: 6,
      nam: 2026
    };

    setTasks(prev => sortTasksDeterministically([newTask, ...prev]));
    setModals(prev => ({ ...prev, addTask: false }));
    addToast('success', 'Thành công', 'Thêm mới công việc thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'tasks', data: newTask })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.fileStatus && data.fileStatus.ticks) {
          lastSyncedTicksRef.current = data.fileStatus.ticks;
        }
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync add error:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdateTask = async (updatedTask) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể chỉnh sửa công việc!');
      return;
    }

    if (!updatedTask || !updatedTask.id) {
      addToast('danger', 'Lỗi dữ liệu', 'Không tìm thấy ID công việc để cập nhật!');
      return;
    }

    const originalTask = tasks.find(t => t.id === updatedTask.id);
    const fullPayload = {
      ...originalTask,
      ...updatedTask,
      excel_row: updatedTask.excel_row || originalTask?.excel_row || null
    };

    setTasks(prev => sortTasksDeterministically(prev.map(t => t.id === updatedTask.id ? { ...t, ...fullPayload } : t)));
    setModals(prev => ({ ...prev, editTask: null }));
    addToast('success', 'Thành công', 'Cập nhật dữ liệu thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'tasks', data: fullPayload })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.fileStatus && data.fileStatus.ticks) {
          lastSyncedTicksRef.current = data.fileStatus.ticks;
        }
        await refreshDataFromBackend(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || `HTTP status ${res.status}`;
        console.error('Update API returned error status:', res.status, errMsg);
        addToast('danger', 'Lỗi cập nhật Excel', `Không thể lưu vào Excel: ${errMsg}`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync update error:', e);
      addToast('danger', 'Lỗi kết nối', 'Không thể kết nối đến server backend local!');
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể xóa công việc!');
      return;
    }
    const target = tasks.find(t => t.id === taskId);
    if (!target) return;

    if (target.trang_thai === 'Hoàn thành' && !isAdmin) {
      addToast('danger', 'Từ chối truy cập', 'Công việc đã hoàn thành: Chỉ tài khoản Quản trị tối cao (Admin / quyền ALL) mới có quyền xóa!');
      return;
    }

    setTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== taskId)));
    setModals(prev => ({ ...prev, confirmDelete: null }));
    addToast('success', 'Đã xóa', `Đã xóa công việc #${taskId}`);
    setIsSyncing(true);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          type: 'tasks',
          id: taskId,
          data: target,
          userRole: user?.role,
          userDepartment: user?.department
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        addToast('danger', 'Từ chối truy cập', errData.error || 'API từ chối quyền xóa công việc đã hoàn thành!');
        await refreshDataFromBackend();
      } else {
        await refreshDataFromBackend();
      }
    } catch (e) {
      console.error('Background sync delete error:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestBulkDelete = () => {
    if (isViewOnly || selectedTaskIds.length === 0) return;
    if (!isAdmin) {
      const selectedTasks = tasks.filter(t => selectedTaskIds.includes(t.id));
      const hasCompleted = selectedTasks.some(t => t.trang_thai === 'Hoàn thành');
      if (hasCompleted) {
        addToast('danger', 'Từ chối truy cập', 'Danh sách đã chọn chứa công việc đã hoàn thành. Chỉ Admin mới có quyền xóa công việc đã hoàn thành!');
        return;
      }
    }
    setModals(prev => ({ ...prev, confirmBulkDelete: true }));
  };

  const handleConfirmBulkDelete = async () => {
    if (isViewOnly || selectedTaskIds.length === 0) return;
    setModals(prev => ({ ...prev, confirmBulkDelete: false }));

    let selectedTasks = tasks.filter(t => selectedTaskIds.includes(t.id));
    if (!isAdmin) {
      selectedTasks = selectedTasks.filter(t => t.trang_thai !== 'Hoàn thành');
    }
    const count = selectedTasks.length;
    if (count === 0) {
      addToast('warning', 'Thông báo', 'Không có công việc nào hợp lệ để xóa.');
      return;
    }

    const idsToDelete = selectedTasks.map(t => t.id);
    setTasks(prev => sortTasksDeterministically(prev.filter(t => !idsToDelete.includes(t.id))));
    setSelectedTaskIds([]);
    addToast('success', 'Đã xóa hàng loạt', `Đã xóa thành công ${count} công việc khỏi Google Sheets!`);
    setIsSyncing(true);

    try {
      await Promise.all(selectedTasks.map(task =>
        fetch('/api/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            type: 'tasks',
            id: task.id,
            data: { id: task.id, excel_row: task.excel_row, so_cong_van: task.so_cong_van },
            userRole: user?.role,
            userDepartment: user?.department
          })
        })
      ));
      await refreshDataFromBackend();
    } catch (e) {
      console.error('Lỗi khi xóa hàng loạt:', e);
      addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleBulkComplete = async () => {
    if (isViewOnly || selectedTaskIds.length === 0) return;

    const selectedTasks = tasks.filter(t => selectedTaskIds.includes(t.id));
    const count = selectedTasks.length;
    if (count === 0) return;

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const todayFormatted = `${dd}/${mm}/${yyyy}`;

    // 1. Instant Optimistic UI Update (0ms Latency)
    setTasks(prev => sortTasksDeterministically(prev.map(t => {
      if (selectedTaskIds.includes(t.id)) {
        return {
          ...t,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...t, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
      }
      return t;
    })));
    setSelectedTaskIds([]);
    addToast('success', 'Hoàn thành hàng loạt', `Đã chuyển ${count} công việc sang trạng thái "Hoàn thành" và lưu vào Google Sheets!`);
    setIsSyncing(true);

    // 2. Background Async Google Sheets API Call
    try {
      await Promise.all(selectedTasks.map(task => {
        const updateData = {
          ...task,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...task, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
        return fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ type: 'tasks', data: updateData })
        });
      }));
      await refreshDataFromBackend();
    } catch (e) {
      console.error('Lỗi khi cập nhật hoàn thành hàng loạt:', e);
      addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
    } finally {
      setIsSyncing(false);
    }
  };

  // Handlers for Leadership Tasks (Công việc Lãnh đạo giao phòng ban)
  const handleCreateLeadershipTask = async (newTaskData) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể thêm mới công việc!');
      return;
    }
    const nextId = leadershipTasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const defaultLeader = (categories?.leaders?.filter(l => typeof l === 'object' ? l.status !== 'Ẩn' : true).map(l => typeof l === 'object' ? l.name : l).filter(Boolean)[0]) || 'BT - Trần Thanh Hải';
    const leaderVal = newTaskData.lanh_dao || newTaskData.lanhDao || newTaskData.selectedLeader || defaultLeader;

    const newTask = {
      id: nextId,
      lanh_dao: leaderVal,
      noi_ban_hanh: newTaskData.noi_ban_hanh || 'UBND tỉnh',
      so_cong_van: newTaskData.so_cong_van || '',
      ten_cong_viec: newTaskData.ten_cong_viec || '',
      mo_ta: newTaskData.mo_ta || '',
      phong_ban: newTaskData.phong_ban || (userDept !== 'ALL' ? userDept : 'Kinh tế'),
      nguoi_phu_trach: '',
      don_vi_phoi_hop: newTaskData.don_vi_phoi_hop || '',
      ngay_tao: newTaskData.ngay_tao || formatDate(new Date()),
      deadline: newTaskData.deadline || '',
      ngay_hoan_thanh: '',
      trang_thai: 'Đang thực hiện',
      ket_qua: newTaskData.ket_qua || '',
      ghi_chu: newTaskData.ghi_chu || '',
      so_ngay_con_lai: '',
      so_ngay_tre: '',
      danh_gia: calculateEvaluation(newTaskData)
    };

    setLeadershipTasks(prev => sortTasksDeterministically([newTask, ...prev]));
    setModals(prev => ({ ...prev, addLeadershipTask: false }));
    addToast('success', 'Thành công', 'Thêm mới công việc Lãnh đạo giao thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'leadership_tasks', data: newTask })
      });
      if (res.ok) {
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync add leadership task error:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdateLeadershipTask = async (updatedTask) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể chỉnh sửa công việc!');
      return;
    }

    if (!updatedTask || !updatedTask.id) {
      addToast('danger', 'Lỗi dữ liệu', 'Không tìm thấy ID công việc để cập nhật!');
      return;
    }

    const originalTask = leadershipTasks.find(t => t.id === updatedTask.id);
    const fullPayload = {
      ...originalTask,
      ...updatedTask,
      excel_row: updatedTask.excel_row || originalTask?.excel_row || null
    };

    setLeadershipTasks(prev => sortTasksDeterministically(prev.map(t => t.id === updatedTask.id ? { ...t, ...fullPayload } : t)));
    setModals(prev => ({ ...prev, editLeadershipTask: null }));
    addToast('success', 'Thành công', 'Cập nhật công việc Lãnh đạo giao thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'leadership_tasks', data: fullPayload })
      });
      if (res.ok) {
        await refreshDataFromBackend(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        addToast('danger', 'Lỗi cập nhật', `Không thể lưu vào Google Sheets: ${errData.error || res.status}`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync update leadership task error:', e);
      addToast('danger', 'Lỗi kết nối', 'Không thể kết nối đến server backend local!');
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteLeadershipTask = async (taskId) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể xóa công việc!');
      return;
    }
    const target = leadershipTasks.find(t => t.id === taskId || t.ma_cv === taskId);
    if (!target) return;

    if (target.trang_thai === 'Hoàn thành' && !isAdmin) {
      addToast('danger', 'Từ chối truy cập', 'Công việc đã hoàn thành: Chỉ tài khoản Quản trị tối cao (Admin / quyền ALL) mới có quyền xóa!');
      return;
    }

    // Lưu lại danh sách hiện tại để hoàn tác nếu xảy ra lỗi
    const previousTasks = [...leadershipTasks];

    // Cập nhật giao diện ngay lập tức (loại bỏ hoàn toàn theo id và ma_cv)
    setLeadershipTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== target.id && (!target.ma_cv || t.ma_cv !== target.ma_cv))));
    setModals(prev => ({ ...prev, confirmDeleteLeadership: null }));
    setIsSyncing(true);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          type: 'leadership_tasks',
          id: target.id,
          data: {
            id: target.id,
            ma_cv: target.ma_cv,
            excel_row: target.excel_row,
            so_cong_van: target.so_cong_van,
            ten_cong_viec: target.ten_cong_viec,
            phong_ban: target.phong_ban,
            trang_thai: target.trang_thai
          },
          userRole: user?.role,
          userDepartment: user?.department
        })
      });

      const resData = await res.json().catch(() => ({}));

      if (!res.ok || resData.success === false) {
        // Hoàn tác state nếu backend xóa thất bại
        setLeadershipTasks(previousTasks);
        addToast('danger', 'Lỗi xóa công việc', resData.error || 'Máy chủ Google Sheets từ chối yêu cầu xóa!');
        await refreshDataFromBackend(true);
      } else {
        // Xóa thành công: Đồng bộ state chuẩn xác và refresh lại dữ liệu từ Google Sheets
        setLeadershipTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== target.id && (!target.ma_cv || t.ma_cv !== target.ma_cv))));
        addToast('success', 'Đã xóa thành công', `Đã xóa vĩnh viễn công việc "${target.ten_cong_viec || target.ma_cv || target.so_cong_van}" khỏi Google Sheets!`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Lỗi khi xóa công việc Lãnh đạo giao:', e);
      // Hoàn tác state nếu xảy ra sự cố mạng
      setLeadershipTasks(previousTasks);
      addToast('danger', 'Lỗi kết nối máy chủ', `Không thể kết nối đến máy chủ: ${e.message || 'Lỗi mạng'}`);
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleBulkCompleteLeadership = async () => {
    if (isViewOnly || selectedLeadershipTaskIds.length === 0) return;

    const selectedTasks = leadershipTasks.filter(t => selectedLeadershipTaskIds.includes(t.id));
    const count = selectedTasks.length;
    if (count === 0) return;

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const todayFormatted = `${dd}/${mm}/${yyyy}`;

    setLeadershipTasks(prev => sortTasksDeterministically(prev.map(t => {
      if (selectedLeadershipTaskIds.includes(t.id)) {
        return {
          ...t,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...t, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
      }
      return t;
    })));
    setSelectedLeadershipTaskIds([]);
    addToast('success', 'Hoàn thành hàng loạt', `Đã chuyển ${count} công việc sang trạng thái "Hoàn thành" và lưu vào Google Sheets!`);
    setIsSyncing(true);

    try {
      await Promise.all(selectedTasks.map(task => {
        const updateData = {
          ...task,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...task, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
        return fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ type: 'leadership_tasks', data: updateData })
        });
      }));
      await refreshDataFromBackend();
    } catch (e) {
      console.error('Lỗi khi cập nhật hoàn thành hàng loạt:', e);
      addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestBulkDeleteLeadership = () => {
    if (isViewOnly || selectedLeadershipTaskIds.length === 0) return;
    if (!isAdmin) {
      const selectedTasks = leadershipTasks.filter(t => selectedLeadershipTaskIds.includes(t.id));
      const hasCompleted = selectedTasks.some(t => t.trang_thai === 'Hoàn thành');
      if (hasCompleted) {
        addToast('danger', 'Từ chối truy cập', 'Danh sách đã chọn chứa công việc đã hoàn thành. Chỉ Admin mới có quyền xóa công việc đã hoàn thành!');
        return;
      }
    }
    setModals(prev => ({ ...prev, confirmBulkDeleteLeadership: true }));
  };

  const handleConfirmBulkDeleteLeadership = async () => {
    if (isViewOnly || selectedLeadershipTaskIds.length === 0) return;
    setModals(prev => ({ ...prev, confirmBulkDeleteLeadership: false }));

    let selectedTasks = leadershipTasks.filter(t => selectedLeadershipTaskIds.includes(t.id));
    if (!isAdmin) {
      selectedTasks = selectedTasks.filter(t => t.trang_thai !== 'Hoàn thành');
    }
    const count = selectedTasks.length;
    if (count === 0) {
      addToast('warning', 'Thông báo', 'Không có công việc nào hợp lệ để xóa.');
      return;
    }

    const previousTasks = [...leadershipTasks];
    const idsToDelete = selectedTasks.map(t => t.id);
    const maCvsToDelete = selectedTasks.map(t => t.ma_cv).filter(Boolean);

    setLeadershipTasks(prev => sortTasksDeterministically(prev.filter(t => !idsToDelete.includes(t.id) && !maCvsToDelete.includes(t.ma_cv))));
    setSelectedLeadershipTaskIds([]);
    setIsSyncing(true);

    try {
      let failedCount = 0;
      let lastErrorMessage = '';

      for (const task of selectedTasks) {
        const res = await fetch('/api/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            type: 'leadership_tasks',
            id: task.id,
            data: {
              id: task.id,
              ma_cv: task.ma_cv,
              excel_row: task.excel_row,
              so_cong_van: task.so_cong_van,
              ten_cong_viec: task.ten_cong_viec
            },
            userRole: user?.role,
            userDepartment: user?.department
          })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false) {
          failedCount++;
          lastErrorMessage = resData.error || 'Lỗi máy chủ';
        }
      }

      if (failedCount > 0) {
        addToast('warning', 'Cảnh báo xóa hàng loạt', `Đã xóa ${count - failedCount}/${count} công việc. Lỗi: ${lastErrorMessage}`);
      } else {
        addToast('success', 'Đã xóa hàng loạt', `Đã xóa thành công ${count} công việc Lãnh đạo giao khỏi Google Sheets!`);
      }
      await refreshDataFromBackend(true);
    } catch (e) {
      console.error('Lỗi khi xóa hàng loạt công việc lãnh đạo giao:', e);
      setLeadershipTasks(previousTasks);
      addToast('danger', 'Lỗi kết nối Cloud', `Không thể kết nối đến máy chủ Google Sheets: ${e.message}`);
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  // Handlers for Party Tasks (Quản lý Công việc Đảng - Sheet Taks_Dang)
  const handleCreatePartyTask = async (newTaskData) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể thêm mới công việc!');
      return;
    }
    const nextId = partyTasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const defaultPartyAgency = (categories?.partyAgencies && categories.partyAgencies.length > 0)
      ? categories.partyAgencies[0]
      : 'Đảng ủy xã Định Mỹ';

    const newTask = {
      id: nextId,
      ma_cv: String(nextId),
      noi_ban_hanh: newTaskData.noi_ban_hanh || defaultPartyAgency,
      so_cong_van: newTaskData.so_cong_van || '',
      ten_cong_viec: newTaskData.ten_cong_viec || '',
      mo_ta: newTaskData.mo_ta || '',
      phong_ban: newTaskData.phong_ban || (userDept !== 'ALL' ? userDept : 'Văn phòng Đảng ủy'),
      nguoi_phu_trach: '',
      don_vi_phoi_hop: newTaskData.don_vi_phoi_hop || '',
      ngay_tao: newTaskData.ngay_tao || formatDate(new Date()),
      deadline: newTaskData.deadline || '',
      ngay_hoan_thanh: '',
      trang_thai: 'Đang thực hiện',
      ket_qua: newTaskData.ket_qua || '',
      ghi_chu: newTaskData.ghi_chu || '',
      so_ngay_con_lai: '',
      so_ngay_tre: '',
      danh_gia: calculateEvaluation(newTaskData)
    };

    setPartyTasks(prev => sortTasksDeterministically([newTask, ...prev]));
    setModals(prev => ({ ...prev, addPartyTask: false }));
    addToast('success', 'Thành công', 'Thêm mới Công việc Đảng thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'party_tasks', data: newTask })
      });
      if (res.ok) {
        await refreshDataFromBackend(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        addToast('danger', 'Lỗi lưu dữ liệu', `Không thể lưu vào sheet Taks_Dang: ${errData.error || res.status}`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync add party task error:', e);
      addToast('danger', 'Lỗi kết nối', 'Không thể kết nối đến máy chủ!');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdatePartyTask = async (updatedTask) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể chỉnh sửa công việc!');
      return;
    }

    if (!updatedTask || !updatedTask.id) {
      addToast('danger', 'Lỗi dữ liệu', 'Không tìm thấy ID công việc để cập nhật!');
      return;
    }

    const originalTask = partyTasks.find(t => t.id === updatedTask.id);
    const fullPayload = {
      ...originalTask,
      ...updatedTask,
      excel_row: updatedTask.excel_row || originalTask?.excel_row || null
    };

    setPartyTasks(prev => sortTasksDeterministically(prev.map(t => t.id === updatedTask.id ? { ...t, ...fullPayload } : t)));
    setModals(prev => ({ ...prev, editPartyTask: null }));
    addToast('success', 'Thành công', 'Cập nhật Công việc Đảng thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'party_tasks', data: fullPayload })
      });
      if (res.ok) {
        await refreshDataFromBackend(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        addToast('danger', 'Lỗi cập nhật', `Không thể lưu vào Google Sheets: ${errData.error || res.status}`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync update party task error:', e);
      addToast('danger', 'Lỗi kết nối', 'Không thể kết nối đến server backend local!');
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeletePartyTask = async (taskId) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể xóa công việc!');
      return;
    }
    const target = partyTasks.find(t => t.id === taskId || t.ma_cv === taskId);
    if (!target) return;

    if (target.trang_thai === 'Hoàn thành' && !isAdmin) {
      addToast('danger', 'Từ chối truy cập', 'Công việc đã hoàn thành: Chỉ tài khoản Quản trị tối cao (Admin / quyền ALL) mới có quyền xóa!');
      return;
    }

    const previousTasks = [...partyTasks];

    setPartyTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== target.id && (!target.ma_cv || t.ma_cv !== target.ma_cv))));
    setModals(prev => ({ ...prev, confirmDeleteParty: null }));
    setIsSyncing(true);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          type: 'party_tasks',
          id: target.id,
          data: {
            id: target.id,
            ma_cv: target.ma_cv,
            excel_row: target.excel_row,
            so_cong_van: target.so_cong_van,
            ten_cong_viec: target.ten_cong_viec,
            phong_ban: target.phong_ban,
            trang_thai: target.trang_thai
          },
          userRole: user?.role,
          userDepartment: user?.department
        })
      });

      const resData = await res.json().catch(() => ({}));

      if (!res.ok || resData.success === false) {
        setPartyTasks(previousTasks);
        addToast('danger', 'Lỗi xóa công việc', resData.error || 'Máy chủ Google Sheets từ chối yêu cầu xóa!');
        await refreshDataFromBackend(true);
      } else {
        setPartyTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== target.id && (!target.ma_cv || t.ma_cv !== target.ma_cv))));
        addToast('success', 'Đã xóa thành công', `Đã xóa vĩnh viễn công việc "${target.ten_cong_viec || target.ma_cv || target.so_cong_van}" khỏi sheet Taks_Dang!`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Lỗi khi xóa công việc Đảng:', e);
      setPartyTasks(previousTasks);
      addToast('danger', 'Lỗi kết nối máy chủ', `Không thể kết nối đến máy chủ: ${e.message || 'Lỗi mạng'}`);
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleBulkCompleteParty = async () => {
    if (isViewOnly || selectedPartyTaskIds.length === 0) return;

    const selectedTasks = partyTasks.filter(t => selectedPartyTaskIds.includes(t.id));
    const count = selectedTasks.length;
    if (count === 0) return;

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const todayFormatted = `${dd}/${mm}/${yyyy}`;

    setPartyTasks(prev => sortTasksDeterministically(prev.map(t => {
      if (selectedPartyTaskIds.includes(t.id)) {
        return {
          ...t,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...t, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
      }
      return t;
    })));
    setSelectedPartyTaskIds([]);
    addToast('success', 'Hoàn thành hàng loạt', `Đã chuyển ${count} công việc Đảng sang trạng thái "Hoàn thành" và lưu vào Google Sheets!`);
    setIsSyncing(true);

    try {
      await Promise.all(selectedTasks.map(task => {
        const updateData = {
          ...task,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...task, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
        return fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ type: 'party_tasks', data: updateData })
        });
      }));
      await refreshDataFromBackend(true);
    } catch (e) {
      console.error('Lỗi khi cập nhật hoàn thành hàng loạt công việc Đảng:', e);
      addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestBulkDeleteParty = () => {
    if (isViewOnly || selectedPartyTaskIds.length === 0) return;
    if (!isAdmin) {
      const selectedTasks = partyTasks.filter(t => selectedPartyTaskIds.includes(t.id));
      const hasCompleted = selectedTasks.some(t => t.trang_thai === 'Hoàn thành');
      if (hasCompleted) {
        addToast('danger', 'Từ chối truy cập', 'Danh sách đã chọn chứa công việc đã hoàn thành. Chỉ Admin mới có quyền xóa công việc đã hoàn thành!');
        return;
      }
    }
    setModals(prev => ({ ...prev, confirmBulkDeleteParty: true }));
  };

  const handleConfirmBulkDeleteParty = async () => {
    if (isViewOnly || selectedPartyTaskIds.length === 0) return;
    setModals(prev => ({ ...prev, confirmBulkDeleteParty: false }));

    let selectedTasks = partyTasks.filter(t => selectedPartyTaskIds.includes(t.id));
    if (!isAdmin) {
      selectedTasks = selectedTasks.filter(t => t.trang_thai !== 'Hoàn thành');
    }
    const count = selectedTasks.length;
    if (count === 0) {
      addToast('warning', 'Thông báo', 'Không có công việc nào hợp lệ để xóa.');
      return;
    }

    const previousTasks = [...partyTasks];
    const idsToDelete = selectedTasks.map(t => t.id);
    const maCvsToDelete = selectedTasks.map(t => t.ma_cv).filter(Boolean);

    setPartyTasks(prev => sortTasksDeterministically(prev.filter(t => !idsToDelete.includes(t.id) && !maCvsToDelete.includes(t.ma_cv))));
    setSelectedPartyTaskIds([]);
    setIsSyncing(true);

    try {
      let failedCount = 0;
      let lastErrorMessage = '';

      for (const task of selectedTasks) {
        const res = await fetch('/api/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            type: 'party_tasks',
            id: task.id,
            data: {
              id: task.id,
              ma_cv: task.ma_cv,
              excel_row: task.excel_row,
              so_cong_van: task.so_cong_van,
              ten_cong_viec: task.ten_cong_viec
            },
            userRole: user?.role,
            userDepartment: user?.department
          })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false) {
          failedCount++;
          lastErrorMessage = resData.error || 'Lỗi máy chủ';
        }
      }

      if (failedCount > 0) {
        addToast('warning', 'Cảnh báo xóa hàng loạt', `Đã xóa ${count - failedCount}/${count} công việc. Lỗi: ${lastErrorMessage}`);
      } else {
        addToast('success', 'Đã xóa hàng loạt', `Đã xóa thành công ${count} Công việc Đảng khỏi Google Sheets!`);
      }
      await refreshDataFromBackend(true);
    } catch (e) {
      console.error('Lỗi khi xóa hàng loạt công việc Đảng:', e);
      setPartyTasks(previousTasks);
      addToast('danger', 'Lỗi kết nối Cloud', `Không thể kết nối đến máy chủ Google Sheets: ${e.message}`);
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  // Handlers for Secret Document Tasks (Quản lý VB Mật - Sheet Tasks_VanBanMat)
  const handleCreateSecretTask = async (newTaskData) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể thêm mới văn bản mật!');
      return;
    }
    const nextId = secretTasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const defaultSecretLevel = (categories?.secretLevels && categories.secretLevels.length > 0)
      ? categories.secretLevels[0]
      : 'Mật';

    const newTask = {
      id: nextId,
      noi_ban_hanh: newTaskData.noi_ban_hanh || 'UBND tỉnh',
      so_cong_van: newTaskData.so_cong_van || '',
      ten_cong_viec: newTaskData.ten_cong_viec || '',
      mo_ta: newTaskData.mo_ta || '',
      nguoi_phu_trach: newTaskData.nguoi_phu_trach || '',
      ngay_tao: newTaskData.ngay_tao || formatDate(new Date()),
      deadline: newTaskData.deadline || '',
      ngay_hoan_thanh: newTaskData.ngay_hoan_thanh || '',
      trang_thai: newTaskData.trang_thai || 'Đang thực hiện',
      ket_qua: newTaskData.ket_qua || '',
      ghi_chu: newTaskData.ghi_chu || '',
      so_ngay_con_lai: '',
      so_ngay_tre: '',
      danh_gia: calculateEvaluation({
        trang_thai: newTaskData.trang_thai || 'Đang thực hiện',
        deadline: newTaskData.deadline || '',
        ngay_hoan_thanh: newTaskData.ngay_hoan_thanh || ''
      }),
      don_vi_phoi_hop: newTaskData.don_vi_phoi_hop || '',
      muc_do: newTaskData.muc_do || defaultSecretLevel,
      phong_ban: newTaskData.phong_ban || ''
    };

    setSecretTasks(prev => sortTasksDeterministically([newTask, ...prev]));
    setModals(prev => ({ ...prev, addSecretTask: false }));
    addToast('success', 'Thành công', 'Thêm mới công việc Văn bản mật thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'secret_tasks', data: newTask })
      });
      if (res.ok) {
        await refreshDataFromBackend(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        addToast('danger', 'Lỗi lưu dữ liệu', `Không thể lưu vào sheet Tasks_VanBanMat: ${errData.error || res.status}`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync add secret task error:', e);
      addToast('danger', 'Lỗi kết nối', 'Không thể kết nối đến máy chủ!');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdateSecretTask = async (updatedTask) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể chỉnh sửa văn bản mật!');
      return;
    }

    if (!updatedTask || !updatedTask.id) {
      addToast('danger', 'Lỗi dữ liệu', 'Không tìm thấy ID công việc VB Mật để cập nhật!');
      return;
    }

    const originalTask = secretTasks.find(t => t.id === updatedTask.id);
    const fullPayload = {
      ...originalTask,
      ...updatedTask,
      excel_row: updatedTask.excel_row || originalTask?.excel_row || null
    };

    setSecretTasks(prev => sortTasksDeterministically(prev.map(t => t.id === updatedTask.id ? { ...t, ...fullPayload } : t)));
    setModals(prev => ({ ...prev, editSecretTask: null }));
    addToast('success', 'Thành công', 'Cập nhật công việc Văn bản mật thành công');
    setIsSyncing(true);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'secret_tasks', data: fullPayload })
      });
      if (res.ok) {
        await refreshDataFromBackend(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        addToast('danger', 'Lỗi cập nhật', `Không thể lưu vào sheet Tasks_VanBanMat: ${errData.error || res.status}`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Background sync update secret task error:', e);
      addToast('danger', 'Lỗi kết nối', 'Không thể kết nối đến server backend local!');
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteSecretTask = async (taskId) => {
    if (isViewOnly) {
      addToast('danger', 'Từ chối truy cập', 'Tài khoản VIEW chỉ có quyền xem, không thể xóa văn bản mật!');
      return;
    }
    const target = secretTasks.find(t => t.id === taskId);
    if (!target) return;

    if (target.trang_thai === 'Hoàn thành' && !isAdmin) {
      addToast('danger', 'Từ chối truy cập', 'Công việc đã hoàn thành: Chỉ tài khoản Quản trị tối cao (ADMIN) mới có quyền xóa!');
      return;
    }

    const previousTasks = [...secretTasks];

    setSecretTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== target.id)));
    setModals(prev => ({ ...prev, confirmDeleteSecret: null }));
    setIsSyncing(true);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          type: 'secret_tasks',
          id: target.id,
          data: {
            id: target.id,
            excel_row: target.excel_row,
            so_cong_van: target.so_cong_van,
            ten_cong_viec: target.ten_cong_viec,
            trang_thai: target.trang_thai
          },
          userRole: user?.role,
          userDepartment: user?.department
        })
      });

      const resData = await res.json().catch(() => ({}));

      if (!res.ok || resData.success === false) {
        setSecretTasks(previousTasks);
        addToast('danger', 'Lỗi xóa công việc', resData.error || 'Máy chủ Google Sheets từ chối yêu cầu xóa!');
        await refreshDataFromBackend(true);
      } else {
        setSecretTasks(prev => sortTasksDeterministically(prev.filter(t => t.id !== target.id)));
        addToast('success', 'Đã xóa thành công', `Đã xóa vĩnh viễn văn bản mật "${target.ten_cong_viec || target.so_cong_van}" khỏi sheet Tasks_VanBanMat!`);
        await refreshDataFromBackend(true);
      }
    } catch (e) {
      console.error('Lỗi khi xóa công việc VB Mật:', e);
      setSecretTasks(previousTasks);
      addToast('danger', 'Lỗi kết nối máy chủ', `Không thể kết nối đến máy chủ: ${e.message || 'Lỗi mạng'}`);
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleBulkCompleteSecret = async () => {
    if (isViewOnly || selectedSecretTaskIds.length === 0) return;

    const selectedTasks = secretTasks.filter(t => selectedSecretTaskIds.includes(t.id));
    const count = selectedTasks.length;
    if (count === 0) return;

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const todayFormatted = `${dd}/${mm}/${yyyy}`;

    setSecretTasks(prev => sortTasksDeterministically(prev.map(t => {
      if (selectedSecretTaskIds.includes(t.id)) {
        return {
          ...t,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted,
          danh_gia: calculateEvaluation({ ...t, trang_thai: 'Hoàn thành', ngay_hoan_thanh: todayFormatted })
        };
      }
      return t;
    })));
    setSelectedSecretTaskIds([]);
    addToast('success', 'Hoàn thành hàng loạt', `Đã chuyển ${count} công việc VB Mật sang trạng thái "Hoàn thành" và lưu vào Google Sheets!`);
    setIsSyncing(true);

    try {
      await Promise.all(selectedTasks.map(task => {
        const updateData = {
          ...task,
          trang_thai: 'Hoàn thành',
          ngay_hoan_thanh: todayFormatted
        };
        return fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ type: 'secret_tasks', data: updateData })
        });
      }));
      await refreshDataFromBackend(true);
    } catch (e) {
      console.error('Lỗi khi cập nhật hoàn thành hàng loạt VB Mật:', e);
      addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestBulkDeleteSecret = () => {
    if (isViewOnly || selectedSecretTaskIds.length === 0) return;
    if (!isAdmin) {
      const selectedTasks = secretTasks.filter(t => selectedSecretTaskIds.includes(t.id));
      const hasCompleted = selectedTasks.some(t => t.trang_thai === 'Hoàn thành');
      if (hasCompleted) {
        addToast('danger', 'Từ chối truy cập', 'Danh sách đã chọn chứa công việc đã hoàn thành. Chỉ Admin mới có quyền xóa công việc đã hoàn thành!');
        return;
      }
    }
    setModals(prev => ({ ...prev, confirmBulkDeleteSecret: true }));
  };

  const handleConfirmBulkDeleteSecret = async () => {
    if (isViewOnly || selectedSecretTaskIds.length === 0) return;
    setModals(prev => ({ ...prev, confirmBulkDeleteSecret: false }));

    let selectedTasks = secretTasks.filter(t => selectedSecretTaskIds.includes(t.id));
    if (!isAdmin) {
      selectedTasks = selectedTasks.filter(t => t.trang_thai !== 'Hoàn thành');
    }
    const count = selectedTasks.length;
    if (count === 0) {
      addToast('warning', 'Thông báo', 'Không có công việc VB Mật nào hợp lệ để xóa.');
      return;
    }

    const previousTasks = [...secretTasks];
    const idsToDelete = selectedTasks.map(t => t.id);

    setSecretTasks(prev => sortTasksDeterministically(prev.filter(t => !idsToDelete.includes(t.id))));
    setSelectedSecretTaskIds([]);
    setIsSyncing(true);

    try {
      let failedCount = 0;
      let lastErrorMessage = '';

      // Xóa tuần tự theo thứ tự dòng giảm dần để tránh lệch chỉ số dòng trên sheet
      const sortedForDelete = [...selectedTasks].sort((a, b) => (Number(b.excel_row) || 0) - (Number(a.excel_row) || 0));
      for (const task of sortedForDelete) {
        const res = await fetch('/api/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            type: 'secret_tasks',
            id: task.id,
            data: {
              id: task.id,
              excel_row: task.excel_row,
              so_cong_van: task.so_cong_van,
              ten_cong_viec: task.ten_cong_viec
            },
            userRole: user?.role,
            userDepartment: user?.department
          })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false) {
          failedCount++;
          lastErrorMessage = resData.error || 'Lỗi máy chủ';
        }
      }

      if (failedCount > 0) {
        addToast('warning', 'Cảnh báo xóa hàng loạt', `Đã xóa ${count - failedCount}/${count} công việc VB Mật. Lỗi: ${lastErrorMessage}`);
      } else {
        addToast('success', 'Đã xóa hàng loạt', `Đã xóa thành công ${count} công việc Văn bản mật khỏi Google Sheets!`);
      }
      await refreshDataFromBackend(true);
    } catch (e) {
      console.error('Lỗi khi xóa hàng loạt VB Mật:', e);
      setSecretTasks(previousTasks);
      addToast('danger', 'Lỗi kết nối Cloud', `Không thể kết nối đến máy chủ Google Sheets: ${e.message}`);
      await refreshDataFromBackend(true);
    } finally {
      setIsSyncing(false);
    }
  };

  // Refresh Lucide icons whenever state changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (window.lucide) {
        window.lucide.createIcons();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [activeTab, user, modals, tasks, leadershipTasks, partyTasks, secretTasks, selectedTaskIds, selectedLeadershipTaskIds, selectedPartyTaskIds, selectedSecretTaskIds]);

  // If user is not logged in, show Login Screen
  if (!user) {
    return <LoginScreen onLogin={handleLogin} error={loginError} setError={setLoginError} />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {/* Toast System */}
      <ToastContainer toasts={toasts} setToasts={setToasts} />

      {/* Desktop Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        menuAccess={menuAccess}
        onLogout={() => handleLogout(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
      />

      {/* Mobile Navigation Drawer */}
      <MobileDrawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        menuAccess={menuAccess}
        onLogout={() => handleLogout(false)}
      />

      {/* Main Layout Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Topbar */}
        <Topbar
          user={user}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          onLogout={() => handleLogout(false)}
          dbConnected={dbConnected}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed(prev => !prev)}
          tasks={[...visibleTasks, ...visibleLeadershipTasks, ...visiblePartyTasks]}
          onOpenTaskDetail={(task) => setModals(prev => ({ ...prev, taskDetail: task }))}
        />

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-2.5 md:p-4 lg:px-4 lg:py-3.5">
          {activeTab === 'dashboard' && (
            <DashboardView
              tasks={visibleTasks}
              filters={filters}
              setFilters={setFilters}
              categories={categories}
              onOpenDetail={(task) => setModals(prev => ({ ...prev, taskDetail: task }))}
            />
          )}
          {activeTab === 'tasks' && (
            <TasksView
              tasks={visibleTasks}
              employees={employees}
              user={user}
              filters={filters}
              setFilters={setFilters}
              selectedTaskIds={selectedTaskIds}
              setSelectedTaskIds={setSelectedTaskIds}
              onOpenAddTask={() => setModals(prev => ({ ...prev, addTask: true }))}
              onOpenEditTask={(task) => setModals(prev => ({ ...prev, editTask: task }))}
              onOpenDetail={(task) => setModals(prev => ({ ...prev, taskDetail: task }))}
              onConfirmDelete={(id) => setModals(prev => ({ ...prev, confirmDelete: id }))}
              onBulkDelete={handleRequestBulkDelete}
              onBulkComplete={handleBulkComplete}
              onOpenMobileFilter={() => setModals(prev => ({ ...prev, mobileFilter: true }))}
              categories={categories}
              isViewOnly={isViewOnly}
            />
          )}
          {activeTab === 'party-tasks' && (
            <PartyTasksView
              tasks={visiblePartyTasks}
              user={user}
              selectedTaskIds={selectedPartyTaskIds}
              setSelectedTaskIds={setSelectedPartyTaskIds}
              onOpenAddTask={() => setModals(prev => ({ ...prev, addPartyTask: true }))}
              onOpenEditTask={(task) => setModals(prev => ({ ...prev, editPartyTask: task }))}
              onOpenDetail={(task) => setModals(prev => ({ ...prev, partyTaskDetail: task }))}
              onConfirmDelete={(id) => setModals(prev => ({ ...prev, confirmDeleteParty: id }))}
              onBulkDelete={handleRequestBulkDeleteParty}
              onBulkComplete={handleBulkCompleteParty}
              categories={categories}
              isViewOnly={isViewOnly}
              addToast={addToast}
            />
          )}
          {hasSecretTasksAccess && activeTab === 'secret-tasks' && (
            <SecretTasksView
              tasks={secretTasks}
              employees={employees}
              user={user}
              selectedTaskIds={selectedSecretTaskIds}
              setSelectedTaskIds={setSelectedSecretTaskIds}
              onOpenAddTask={() => setModals(prev => ({ ...prev, addSecretTask: true }))}
              onOpenEditTask={(task) => setModals(prev => ({ ...prev, editSecretTask: task }))}
              onOpenDetail={(task) => setModals(prev => ({ ...prev, secretTaskDetail: task }))}
              onConfirmDelete={(id) => setModals(prev => ({ ...prev, confirmDeleteSecret: id }))}
              onBulkDelete={handleRequestBulkDeleteSecret}
              onBulkComplete={handleBulkCompleteSecret}
              categories={categories}
              isViewOnly={isViewOnly}
              addToast={addToast}
            />
          )}
          {activeTab === 'leadership-tasks' && (
            <LeadershipTasksView
              tasks={visibleLeadershipTasks}
              user={user}
              selectedTaskIds={selectedLeadershipTaskIds}
              setSelectedTaskIds={setSelectedLeadershipTaskIds}
              onOpenAddTask={() => setModals(prev => ({ ...prev, addLeadershipTask: true }))}
              onOpenEditTask={(task) => setModals(prev => ({ ...prev, editLeadershipTask: task }))}
              onOpenDetail={(task) => setModals(prev => ({ ...prev, leadershipTaskDetail: task }))}
              onConfirmDelete={(id) => setModals(prev => ({ ...prev, confirmDeleteLeadership: id }))}
              onBulkDelete={handleRequestBulkDeleteLeadership}
              onBulkComplete={handleBulkCompleteLeadership}
              categories={categories}
              isViewOnly={isViewOnly}
              addToast={addToast}
            />
          )}
          {activeTab === 'leadership-reports' && (
            <LeadershipReportsView
              tasks={visibleLeadershipTasks}
              categories={categories}
              user={user}
              addToast={addToast}
            />
          )}
          {activeTab === 'employees' && (
            <EmployeesView
              employees={employees}
              setEmployees={setEmployees}
              categories={categories}
              onRefresh={refreshDataFromBackend}
              addToast={addToast}
            />
          )}
          {activeTab === 'kpi' && <KPIView tasks={visibleTasks} employees={employees} categories={categories} user={user} addToast={addToast} />}
          {activeTab === 'reports' && <ReportsView tasks={visibleTasks} employees={employees} categories={categories} user={user} addToast={addToast} />}
          {activeTab === 'schedule' && <ScheduleView />}
          {activeTab === 'doc-naming' && <DocNamingView user={user} addToast={addToast} />}
          {activeTab === 'kpi-assistant' && <KpiAssistantView user={user} addToast={addToast} />}
          {hasCategoriesAccess && activeTab === 'categories' && (
            <CategoriesView
              subTab="category-agencies"
              categories={categories}
              setCategories={setCategories}
              employees={employees}
              setEmployees={setEmployees}
              accounts={accounts}
              setAccounts={setAccounts}
              user={user}
              setUser={setUser}
              onRefresh={refreshDataFromBackend}
              addToast={addToast}
            />
          )}
          {hasCategoriesAccess && activeTab.startsWith('category-') && (
            <CategoriesView
              subTab={activeTab}
              categories={categories}
              setCategories={setCategories}
              employees={employees}
              setEmployees={setEmployees}
              accounts={accounts}
              setAccounts={setAccounts}
              user={user}
              setUser={setUser}
              onRefresh={refreshDataFromBackend}
              addToast={addToast}
            />
          )}
          {hasSettingsAccess && activeTab === 'settings' && (
            <SettingsView
              user={user}
              setUser={setUser}
              accounts={accounts}
              setAccounts={setAccounts}
              categories={categories}
              onRefresh={refreshDataFromBackend}
              addToast={addToast}
            />
          )}
          {hasMenuManagerAccess && activeTab === 'menu-manager' && window.MenuManagerModule?.MenuManagerPage && (
            <window.MenuManagerModule.MenuManagerPage
              user={user}
              menuConfig={menuAccess?.menuConfig || []}
              accountSuggestions={menuAccess?.accountSuggestions || []}
              onConfigSaved={(updated) => menuAccess?.setMenuConfig(updated)}
              onRefresh={(force) => menuAccess?.refreshMenuConfig(force)}
              addToast={addToast}
            />
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      {modals.addTask && !isViewOnly && (
        <AddTaskModal
          categories={categories}
          employees={employees}
          defaultDepartment={userDept}
          onClose={() => setModals(prev => ({ ...prev, addTask: false }))}
          onSubmit={handleCreateTask}
        />
      )}

      {modals.editTask && !isViewOnly && (
        <EditTaskModal
          task={modals.editTask}
          categories={categories}
          employees={employees}
          onClose={() => setModals(prev => ({ ...prev, editTask: null }))}
          onSubmit={handleUpdateTask}
        />
      )}

      {modals.taskDetail && (
        <TaskDetailModal
          task={modals.taskDetail}
          isViewOnly={isViewOnly}
          onClose={() => setModals(prev => ({ ...prev, taskDetail: null }))}
          onOpenEditTask={(t) => setModals({ ...modals, taskDetail: null, editTask: t })}
          onOpenPrintSubmission={(t) => setModals(prev => ({ ...prev, taskDetail: null, printSubmission: t }))}
        />
      )}

      {/* Leadership Task Modals */}
      {modals.addLeadershipTask && !isViewOnly && (
        <AddLeadershipTaskModal
          categories={categories}
          defaultDepartment={userDept}
          onClose={() => setModals(prev => ({ ...prev, addLeadershipTask: false }))}
          onSubmit={handleCreateLeadershipTask}
        />
      )}

      {modals.editLeadershipTask && !isViewOnly && (
        <EditLeadershipTaskModal
          task={modals.editLeadershipTask}
          categories={categories}
          onClose={() => setModals(prev => ({ ...prev, editLeadershipTask: null }))}
          onSubmit={handleUpdateLeadershipTask}
        />
      )}

      {modals.leadershipTaskDetail && (
        <LeadershipTaskDetailModal
          task={modals.leadershipTaskDetail}
          isViewOnly={isViewOnly}
          onClose={() => setModals(prev => ({ ...prev, leadershipTaskDetail: null }))}
          onOpenEditTask={(t) => setModals(prev => ({ ...prev, leadershipTaskDetail: null, editLeadershipTask: t }))}
          onOpenPrintSubmission={(t) => setModals(prev => ({ ...prev, leadershipTaskDetail: null, printSubmission: t }))}
        />
      )}

      {modals.confirmDeleteLeadership && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa công việc Lãnh đạo giao"
          message="Bạn có chắc chắn muốn xóa công việc này? Thao tác này không thể hoàn tác."
          onClose={() => setModals(prev => ({ ...prev, confirmDeleteLeadership: null }))}
          onConfirm={() => handleDeleteLeadershipTask(modals.confirmDeleteLeadership)}
        />
      )}

      {modals.confirmBulkDeleteLeadership && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa hàng loạt"
          message={`Bạn có chắc chắn muốn xóa ${selectedLeadershipTaskIds.length} công việc đã chọn? Thao tác này sẽ xóa vĩnh viễn dữ liệu khỏi Google Sheets và không thể hoàn tác.`}
          onClose={() => setModals(prev => ({ ...prev, confirmBulkDeleteLeadership: false }))}
          onConfirm={handleConfirmBulkDeleteLeadership}
        />
      )}

      {/* Party Task Modals (Công việc Đảng) */}
      {modals.addPartyTask && !isViewOnly && (
        <AddPartyTaskModal
          categories={categories}
          defaultDepartment={userDept}
          onClose={() => setModals(prev => ({ ...prev, addPartyTask: false }))}
          onSubmit={handleCreatePartyTask}
        />
      )}

      {modals.editPartyTask && !isViewOnly && (
        <EditPartyTaskModal
          task={modals.editPartyTask}
          categories={categories}
          onClose={() => setModals(prev => ({ ...prev, editPartyTask: null }))}
          onSubmit={handleUpdatePartyTask}
        />
      )}

      {modals.partyTaskDetail && (
        <PartyTaskDetailModal
          task={modals.partyTaskDetail}
          isViewOnly={isViewOnly}
          onClose={() => setModals(prev => ({ ...prev, partyTaskDetail: null }))}
          onOpenEditTask={(t) => setModals(prev => ({ ...prev, partyTaskDetail: null, editPartyTask: t }))}
          onOpenPrintSubmission={(t) => setModals(prev => ({ ...prev, partyTaskDetail: null, printSubmission: t }))}
        />
      )}

      {modals.confirmDeleteParty && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa Công việc Đảng"
          message="Bạn có chắc chắn muốn xóa công việc Đảng này khỏi sheet Taks_Dang? Thao tác này không thể hoàn tác."
          onClose={() => setModals(prev => ({ ...prev, confirmDeleteParty: null }))}
          onConfirm={() => handleDeletePartyTask(modals.confirmDeleteParty)}
        />
      )}

      {modals.confirmBulkDeleteParty && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa hàng loạt Công việc Đảng"
          message={`Bạn có chắc chắn muốn xóa ${selectedPartyTaskIds.length} công việc Đảng đã chọn? Thao tác này sẽ xóa vĩnh viễn dữ liệu khỏi sheet Taks_Dang và không thể hoàn tác.`}
          onClose={() => setModals(prev => ({ ...prev, confirmBulkDeleteParty: false }))}
          onConfirm={handleConfirmBulkDeleteParty}
        />
      )}

      {/* Secret Document Task Modals (Quản lý VB Mật) */}
      {hasSecretTasksAccess && modals.addSecretTask && !isViewOnly && (
        <AddSecretTaskModal
          categories={categories}
          employees={employees}
          onClose={() => setModals(prev => ({ ...prev, addSecretTask: false }))}
          onSubmit={handleCreateSecretTask}
        />
      )}

      {hasSecretTasksAccess && modals.editSecretTask && !isViewOnly && (
        <EditSecretTaskModal
          task={modals.editSecretTask}
          categories={categories}
          employees={employees}
          onClose={() => setModals(prev => ({ ...prev, editSecretTask: null }))}
          onSubmit={handleUpdateSecretTask}
        />
      )}

      {hasSecretTasksAccess && modals.secretTaskDetail && (
        <SecretTaskDetailModal
          task={modals.secretTaskDetail}
          isViewOnly={isViewOnly}
          onClose={() => setModals(prev => ({ ...prev, secretTaskDetail: null }))}
          onOpenEditTask={(t) => setModals(prev => ({ ...prev, secretTaskDetail: null, editSecretTask: t }))}
          onOpenPrintSubmission={(t) => setModals(prev => ({ ...prev, secretTaskDetail: null, printSubmission: t }))}
        />
      )}

      {hasSecretTasksAccess && modals.confirmDeleteSecret && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa Văn bản mật"
          message="Bạn có chắc chắn muốn xóa công việc Văn bản mật này khỏi sheet Tasks_VanBanMat? Thao tác này không thể hoàn tác."
          onClose={() => setModals(prev => ({ ...prev, confirmDeleteSecret: null }))}
          onConfirm={() => handleDeleteSecretTask(modals.confirmDeleteSecret)}
        />
      )}

      {hasSecretTasksAccess && modals.confirmBulkDeleteSecret && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa hàng loạt Văn bản mật"
          message={`Bạn có chắc chắn muốn xóa ${selectedSecretTaskIds.length} công việc Văn bản mật đã chọn? Thao tác này sẽ xóa vĩnh viễn dữ liệu khỏi sheet Tasks_VanBanMat và không thể hoàn tác.`}
          onClose={() => setModals(prev => ({ ...prev, confirmBulkDeleteSecret: false }))}
          onConfirm={handleConfirmBulkDeleteSecret}
        />
      )}

      {modals.printSubmission && (
        <SubmissionPrintModal
          task={modals.printSubmission}
          onClose={() => setModals(prev => ({ ...prev, printSubmission: null }))}
          addToast={addToast}
        />
      )}

      {modals.confirmDelete && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa công việc"
          message="Bạn có chắc chắn muốn xóa công việc này? Thao tác này không thể hoàn tác."
          onClose={() => setModals(prev => ({ ...prev, confirmDelete: null }))}
          onConfirm={() => handleDeleteTask(modals.confirmDelete)}
        />
      )}

      {modals.confirmBulkDelete && !isViewOnly && (
        <ConfirmModal
          title="Xác nhận xóa hàng loạt"
          message={`Bạn có chắc chắn muốn xóa ${selectedTaskIds.length} công việc đã chọn? Thao tác này sẽ xóa vĩnh viễn dữ liệu khỏi Google Sheets và không thể hoàn tác.`}
          onClose={() => setModals(prev => ({ ...prev, confirmBulkDelete: false }))}
          onConfirm={handleConfirmBulkDelete}
        />
      )}

      {/* Floating Action Button for Mobile */}
      {!isViewOnly && (
        <button
          onClick={() => setModals(prev => ({ ...prev, addTask: true }))}
          className="hidden"
          title="Thêm công việc mới"
        >
          <Icon name="plus" className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 2. SIDEBAR COMPONENT (DESKTOP)
// ----------------------------------------------------------------------
// 2. DESKTOP SIDEBAR COMPONENT
// ----------------------------------------------------------------------
function Sidebar({ activeTab, setActiveTab, user, menuAccess = null, onLogout, isCollapsed = false, onToggleCollapse }) {
  const isAdmin = user?.role === 'ADMIN';

  const [isCatOpen, setIsCatOpen] = useState(() => activeTab.startsWith('category') || activeTab === 'categories');

  useEffect(() => {
    if (activeTab.startsWith('category') || activeTab === 'categories') {
      setIsCatOpen(true);
    }
  }, [activeTab]);

  const hasSecretAccess = canAccessSecretTasks(user);
  const allMenuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
    {
      id: 'doc-naming',
      label: 'Trợ lý AI định danh mã văn bản',
      labelLine1: 'Trợ lý AI định danh',
      labelLine2: 'mã văn bản',
      icon: 'bot'
    },
    { id: 'kpi-assistant', label: 'Trợ lý chấm KPI', icon: 'clipboard-check' },
    { id: 'tasks', label: 'Quản lý công việc', icon: 'check-square' },
    { id: 'party-tasks', label: 'Quản lý Công việc Đảng', icon: 'flag' },
    { id: 'secret-tasks', label: 'Quản lý VB Mật', icon: 'lock' },
    { id: 'leadership-tasks', label: 'Lãnh đạo giao việc', icon: 'badge-check' },
    { id: 'leadership-reports', label: 'Báo cáo Lãnh đạo giao', icon: 'file-bar-chart-2' },
    { id: 'kpi', label: 'Đánh giá công việc', icon: 'award' },
    { id: 'reports', label: 'Báo cáo tổng hợp', icon: 'bar-chart-3' },
    { id: 'schedule', label: 'Lịch công tác', icon: 'calendar' }
  ];
  const menuItems = allMenuItems
    .filter(item =>
      menuAccess ? menuAccess.isVisibleInSidebar(item.id) : (item.id !== 'secret-tasks' || hasSecretAccess)
    )
    .map(item => {
      if (!menuAccess) return item;
      const customLabel = menuAccess.getMenuLabel(item.id, item.label);
      if (customLabel && customLabel !== item.label) {
        return { ...item, label: customLabel, labelLine1: null, labelLine2: null };
      }
      return item;
    });
  const showCategoriesMenu = menuAccess ? menuAccess.isVisibleInSidebar('categories') : isAdmin;
  const showSettingsMenu = menuAccess ? menuAccess.isVisibleInSidebar('settings') : isAdmin;
  const showMenuManagerMenu = isAdmin && (menuAccess ? menuAccess.isVisibleInSidebar('menu-manager') : true);
  const categoriesLabel = menuAccess ? menuAccess.getMenuLabel('categories', 'Danh mục') : 'Danh mục';
  const settingsLabel = menuAccess ? menuAccess.getMenuLabel('settings', 'Cài đặt hệ thống') : 'Cài đặt hệ thống';
  const menuManagerLabel = menuAccess ? menuAccess.getMenuLabel('menu-manager', 'Quản lý Menu') : 'Quản lý Menu';

  const subMenuItems = [
    { id: 'category-departments', label: 'Phòng ban', icon: 'building-2' },
    { id: 'category-leaders', label: 'Lãnh đạo', icon: 'user-check' },
    { id: 'category-agencies', label: 'Nơi ban hành', icon: 'building' },
    { id: 'category-statuses', label: 'Trạng thái công việc', icon: 'check-circle-2' },
    { id: 'category-employees', label: 'Công chức', icon: 'users-2' },
    { id: 'category-accounts', label: 'Tài khoản', icon: 'shield' }
  ];

  const isCatActive = activeTab === 'categories' || activeTab.startsWith('category-');

  return (
    <aside
      className={`hidden md:flex flex-col bg-white border-r border-slate-200 shrink-0 select-none transition-all duration-300 ease-in-out ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className={`h-16 border-b border-slate-100 flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
            <Icon name="shield-check" className="w-5 h-5" />
          </div>
          <div className={`min-w-0 ${isCollapsed ? 'hidden' : 'block'}`}>
            <h2 className="font-extrabold text-slate-900 leading-tight text-xs uppercase tracking-tight truncate">UBND XÃ ĐỊNH MỸ</h2>
            <span className="text-[11px] font-bold text-blue-600 block leading-tight truncate">QUẢN LÝ CÔNG VIỆC</span>
          </div>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden"
            title="Thu gọn thanh menu (Collapse Sidebar)"
          >
            <Icon name="panel-left-close" className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className={`flex justify-center pb-2.5 border-b border-slate-100 mb-2.5 ${isCollapsed ? 'block' : 'hidden'}`}>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 hover:bg-blue-600 hover:text-white flex items-center justify-center transition-all duration-200 shadow-xs hover:scale-105 active:scale-95 group"
              title="Mở rộng thanh menu (Expand Sidebar)"
            >
              <Icon name="panel-left-open" className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" />
            </button>
          )}
        </div>

        {menuItems.map(item => {
          const active = activeTab === item.id;
          const isDocNaming = item.id === 'doc-naming' || item.id === 'kpi-assistant';

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'} rounded-xl font-medium text-sm transition-all duration-150 ${
                active
                  ? (isDocNaming
                      ? 'bg-purple-50 text-purple-700 font-semibold shadow-xs'
                      : 'bg-blue-50 text-blue-600 font-semibold shadow-xs')
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className={`flex items-center text-left ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                <Icon
                  name={item.icon}
                  className={`w-5 h-5 shrink-0 ${
                    active
                      ? (isDocNaming ? 'text-purple-600' : 'text-blue-600')
                      : 'text-slate-400'
                  }`}
                />

                {!isCollapsed && (
                  item.labelLine1 && item.labelLine2 ? (
                    <div className="flex flex-col text-left leading-tight py-0.5">
                      <span className="text-sm font-semibold block leading-tight">{item.labelLine1}</span>
                      <span className="text-xs font-medium block leading-tight opacity-90">{item.labelLine2}</span>
                    </div>
                  ) : (
                    <span className="text-left">{item.label}</span>
                  )
                )}
              </div>
            </button>
          );
        })}

        {/* Collapsible Danh mục Sub-menu */}
        {showCategoriesMenu && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                if (isCollapsed && onToggleCollapse) {
                  onToggleCollapse();
                }
                setIsCatOpen(prev => !prev);
              }}
              title={isCollapsed ? categoriesLabel : undefined}
              className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'} rounded-xl font-medium text-sm transition-all duration-150 ${
                isCatActive
                  ? 'bg-blue-50 text-blue-600 font-semibold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                <Icon name="folder-tree" className={`w-5 h-5 ${isCatActive ? 'text-blue-600' : 'text-slate-400'}`} />
                <span className={isCollapsed ? 'hidden' : 'inline'}>{categoriesLabel}</span>
              </div>
              <Icon name="chevron-down" className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isCatOpen ? 'rotate-180' : ''} ${isCollapsed ? 'hidden' : 'inline-block'}`} />
            </button>

            <div className={`pl-4 pr-1 space-y-1 mt-1 ${isCollapsed || !isCatOpen ? 'hidden' : 'block'}`}>
              {subMenuItems.map(sub => {
                const isSubActive = activeTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveTab(sub.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isSubActive
                        ? 'bg-blue-600 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon name={sub.subIcon || sub.icon} className={`w-3.5 h-3.5 ${isSubActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showSettingsMenu && (
          <button
            onClick={() => setActiveTab('settings')}
            title={isCollapsed ? settingsLabel : undefined}
            className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'} rounded-xl font-medium text-sm transition-all duration-150 ${
              activeTab === 'settings'
                ? 'bg-blue-50 text-blue-600 font-semibold shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
              <Icon name="settings" className={`w-5 h-5 ${activeTab === 'settings' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span className={isCollapsed ? 'hidden' : 'inline'}>{settingsLabel}</span>
            </div>
          </button>
        )}

        {showMenuManagerMenu && (
          <button
            onClick={() => setActiveTab('menu-manager')}
            title={isCollapsed ? menuManagerLabel : undefined}
            className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'} rounded-xl font-medium text-sm transition-all duration-150 ${
              activeTab === 'menu-manager'
                ? 'bg-blue-50 text-blue-600 font-semibold shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
              <Icon name="sliders-horizontal" className={`w-5 h-5 ${activeTab === 'menu-manager' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span className={isCollapsed ? 'hidden' : 'inline'}>{menuManagerLabel}</span>
            </div>
          </button>
        )}
      </nav>

      {/* Footer Profile & Logout */}
      <div className={`p-3 border-t border-slate-100 ${isCollapsed ? 'flex justify-center' : ''}`}>
        <button
          onClick={onLogout}
          title={isCollapsed ? "Đăng xuất" : undefined}
          className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3.5 py-2.5'} rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors`}
        >
          <Icon name="log-out" className="w-5 h-5" />
          <span className={isCollapsed ? 'hidden' : 'inline'}>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

// ----------------------------------------------------------------------
// 3. TOPBAR COMPONENT
// ----------------------------------------------------------------------
function Topbar({ user, activeTab, setActiveTab, onOpenMobileDrawer, onLogout, dbConnected = true, isSidebarCollapsed = false, onToggleSidebar, tasks = [], onOpenTaskDetail }) {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState('all'); // 'all', 'overdue', 'due'
  const [readNotifIds, setReadNotifIds] = useState(new Set());
  const notifRef = useRef(null);

  // Outside click listener to close popover
  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setIsNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Compute real-time notification list
  const notifications = useMemo(() => {
    const todayTime = new Date().setHours(0, 0, 0, 0);
    const result = [];

    tasks.forEach(t => {
      const st = (t.trang_thai || '').trim();
      if (st === 'Hoàn thành' || st.toLowerCase().includes('hủy')) return;

      const dlTime = parseDateToTimestamp(t.deadline);
      if (!dlTime || dlTime === 0) return;

      if (dlTime < todayTime) {
        // Overdue
        const diffDays = Math.max(1, Math.ceil((todayTime - dlTime) / (1000 * 60 * 60 * 24)));
        result.push({
          id: `notif-overdue-${t.id || t.so_cong_van}`,
          type: 'overdue',
          title: t.ten_cong_viec || 'Công việc chưa đặt tên',
          so_cong_van: t.so_cong_van || '--',
          nguoi_phu_trach: t.nguoi_phu_trach || '--',
          badgeText: `Quá hạn ${diffDays} ngày`,
          badgeColor: 'rose',
          dlTime,
          task: t
        });
      } else if (dlTime >= todayTime && dlTime <= todayTime + (2 * 86400000)) {
        // Due Today or Soon (within 2 days)
        const diffDays = Math.round((dlTime - todayTime) / (1000 * 60 * 60 * 24));
        const badgeText = diffDays === 0 ? 'Hạn chót hôm nay' : `Hạn chót còn ${diffDays} ngày`;
        result.push({
          id: `notif-due-${t.id || t.so_cong_van}`,
          type: 'due',
          title: t.ten_cong_viec || 'Công việc chưa đặt tên',
          so_cong_van: t.so_cong_van || '--',
          nguoi_phu_trach: t.nguoi_phu_trach || '--',
          badgeText: badgeText,
          badgeColor: 'amber',
          dlTime,
          task: t
        });
      }
    });

    // Sort overdue first, then by deadline
    return result.sort((a, b) => {
      if (a.type === 'overdue' && b.type !== 'overdue') return -1;
      if (a.type !== 'overdue' && b.type === 'overdue') return 1;
      return a.dlTime - b.dlTime;
    });
  }, [tasks]);

  // Filtered Notifications based on selected tab ('all', 'overdue', 'due')
  const filteredNotifs = useMemo(() => {
    if (notifFilter === 'overdue') return notifications.filter(n => n.type === 'overdue');
    if (notifFilter === 'due') return notifications.filter(n => n.type === 'due');
    return notifications;
  }, [notifications, notifFilter]);

  // Unread Count
  const unreadCount = useMemo(() => {
    return notifications.filter(n => !readNotifIds.has(n.id)).length;
  }, [notifications, readNotifIds]);

  // Mark all as read
  const handleMarkAllRead = () => {
    const allIds = new Set(notifications.map(n => n.id));
    setReadNotifIds(allIds);
  };

  // Click on a notification item
  const handleItemClick = (notif) => {
    setReadNotifIds(prev => new Set([...prev, notif.id]));
    setIsNotifOpen(false);
    if (onOpenTaskDetail) {
      onOpenTaskDetail(notif.task);
    } else if (setActiveTab) {
      setActiveTab('tasks');
    }
  };

  const getTitle = () => {
    switch (activeTab) {
      case 'dashboard': return 'Dashboard';
      case 'tasks': return 'Quản lý công việc';
      case 'party-tasks': return 'Quản lý Công việc Đảng';
      case 'secret-tasks': return 'Quản lý VB Mật';
      case 'leadership-tasks': return 'Lãnh đạo giao việc';
      case 'leadership-reports': return 'Báo cáo Lãnh đạo giao việc';
      case 'employees': return 'Nhân viên';
      case 'kpi': return 'Đánh giá công việc';
      case 'reports': return 'Báo cáo tổng hợp';
      case 'schedule': return 'Lịch công tác';
      case 'doc-naming': return 'Trợ lý AI định danh mã văn bản';
      case 'kpi-assistant': return 'Trợ lý chấm KPI';
      case 'categories':
      case 'category-departments': return 'Quản lý danh mục - Phòng ban';
      case 'category-leaders': return 'Quản lý danh mục - Lãnh đạo';
      case 'category-agencies': return 'Quản lý danh mục - Nơi ban hành';
      case 'category-statuses': return 'Quản lý danh mục - Trạng thái công việc';
      case 'category-employees': return 'Quản lý danh mục - Công chức';
      case 'category-accounts': return 'Quản lý danh mục - Tài khoản';
      case 'settings': return 'Cài đặt hệ thống';
      case 'menu-manager': return 'Quản lý Menu';
      default: return 'Dashboard';
    }
  };

  const roleColor = user?.role === 'ADMIN'
    ? 'bg-purple-100 text-purple-700 border-purple-200'
    : (user?.role === 'ALL' || user?.department === 'ALL')
      ? 'bg-blue-100 text-blue-700 border-blue-200'
      : user?.role === 'EDIT'
        ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
        : 'bg-amber-100 text-amber-700 border-amber-200';

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 z-20">
      {/* Left: Mobile Toggle, Desktop Sidebar Toggle & Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileDrawer}
          className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
        >
          <i data-lucide="menu" className="w-5 h-5"></i>
        </button>

        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="hidden md:flex items-center justify-center w-9 h-9 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 hover:text-blue-600 hover:bg-blue-50/80 hover:border-blue-200/80 active:scale-95 transition-all duration-200 shadow-2xs group"
            title={isSidebarCollapsed ? "Mở rộng thanh menu (Expand Sidebar)" : "Thu gọn thanh menu (Collapse Sidebar)"}
          >
            <Icon
              name={isSidebarCollapsed ? "panel-left-open" : "panel-left-close"}
              className="w-4.5 h-4.5 transition-transform duration-200 group-hover:scale-110"
            />
          </button>
        )}

        <div>
          <h1 className="text-base md:text-lg font-bold text-slate-900 leading-tight">{getTitle()}</h1>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400">
            <span>Trang chủ</span>
            <span>/</span>
            <span className="text-slate-600 font-medium">{getTitle()}</span>
          </div>
        </div>
      </div>

      {/* Right: Dynamic DB Status Badge, Notifications & User */}
      <div className="flex items-center gap-3 md:gap-4">
        {/* Dynamic Database Connection Status Indicator */}
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border shadow-2xs cursor-default transition-all duration-200 ${
            dbConnected
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
              : 'bg-rose-50 text-rose-700 border-rose-200/80 animate-pulse'
          }`}
          title={dbConnected ? 'Hệ thống đã kết nối thành công với Google Sheets Database' : 'Cảnh báo: Không thể kết nối với Google Sheets Database'}
        >
          <span className="relative flex h-2 w-2">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dbConnected ? 'bg-emerald-400' : 'bg-rose-400'}`}></span>
            <span className={`relative inline-flex rounded-full h-2 w-2 ${dbConnected ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
          </span>
          <span className="hidden sm:inline font-bold">
            {dbConnected ? 'Đã kết nối database' : 'LỖI KẾT NỐI DATABASE'}
          </span>
          <span className="sm:hidden font-bold">
            {dbConnected ? 'DB OK' : 'LỖI DB'}
          </span>
        </div>

        {/* Notification Bell Container with Facebook-style Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setIsNotifOpen(prev => !prev)}
            className={`relative p-2 rounded-xl transition-all duration-200 ${
              isNotifOpen
                ? 'bg-blue-50 text-blue-600 border border-blue-200/80 shadow-2xs'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
            }`}
            title="Thông báo công việc thời gian thực"
          >
            <Icon name="bell" className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-extrabold text-[10px] leading-none ring-2 ring-white shadow-xs animate-pulse">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Facebook-style Notification Dropdown Popover */}
          {isNotifOpen && (
            <div className="absolute right-0 mt-2.5 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-scaleUp">
              {/* Header */}
              <div className="p-3.5 sm:p-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm leading-tight">Thông báo hệ thống</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Cập nhật công việc trễ hạn & đến hạn</p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Đánh dấu đã đọc
                  </button>
                )}
              </div>

              {/* Filter Tabs */}
              <div className="flex border-b border-slate-100 px-3 pt-2 bg-white gap-1">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    notifFilter === 'all'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  Tất cả ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('overdue')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    notifFilter === 'overdue'
                      ? 'bg-rose-50 text-rose-600'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  Quá hạn ({notifications.filter(n => n.type === 'overdue').length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('due')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    notifFilter === 'due'
                      ? 'bg-amber-50 text-amber-600'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  Đến hạn ({notifications.filter(n => n.type === 'due').length})
                </button>
              </div>

              {/* Notification List */}
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {filteredNotifs.length === 0 ? (
                  <div className="p-8 text-center">
                    <Icon name="bell-off" className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-600">Không có thông báo mới</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Tất cả công việc đang trong tiến độ an toàn</p>
                  </div>
                ) : (
                  filteredNotifs.map(n => {
                    const isUnread = !readNotifIds.has(n.id);
                    return (
                      <div
                        key={n.id}
                        onClick={() => handleItemClick(n)}
                        className={`p-3 sm:p-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer group ${
                          isUnread ? 'bg-blue-50/30 font-semibold' : ''
                        }`}
                      >
                        {/* Type Icon Badge */}
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-2xs ${
                          n.type === 'overdue'
                            ? 'bg-rose-50 border border-rose-200/80 text-rose-600'
                            : 'bg-amber-50 border border-amber-200/80 text-amber-600'
                        }`}>
                          <Icon name={n.type === 'overdue' ? 'alert-circle' : 'clock'} className="w-4 h-4" />
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                              n.type === 'overdue'
                                ? 'bg-rose-100/80 text-rose-700 border-rose-200'
                                : 'bg-amber-100/80 text-amber-700 border-amber-200'
                            }`}>
                              {n.badgeText}
                            </span>
                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" title="Chưa đọc"></span>
                            )}
                          </div>
                          <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 leading-snug">
                            {n.title}
                          </h4>
                          <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                            Số CV: <span className="font-bold text-slate-700">{n.so_cong_van}</span> • Phụ trách: {n.nguoi_phu_trach}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="p-2.5 bg-slate-50/70 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setIsNotifOpen(false);
                    if (setActiveTab) setActiveTab('tasks');
                  }}
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                >
                  Xem tất cả công việc →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Info */}
        <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
          <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
            {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
          </div>
          <div className="hidden sm:block text-left">
            <div className="text-xs font-bold text-slate-800 leading-tight">{user?.name}</div>
            <div className="hidden items-center gap-1 mt-0.5">
              <span className={`text-[10px] font-bold px-1.5 py-0.2 border rounded ${roleColor}`}>
                {user?.role}
              </span>
              <span className="text-[10px] text-slate-500 font-medium">({user?.department})</span>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors ml-1"
            title="Đăng xuất khỏi hệ thống"
          >
            <i data-lucide="log-out" className="w-4 h-4"></i>
          </button>
        </div>
      </div>
    </header>
  );
}

// ----------------------------------------------------------------------
// 4. MOBILE DRAWER COMPONENT
// ----------------------------------------------------------------------
function MobileDrawer({ isOpen, onClose, activeTab, setActiveTab, user, menuAccess = null, onLogout }) {
  if (!isOpen) return null;

  const isAdmin = user?.role === 'ADMIN';
  const [isCatOpen, setIsCatOpen] = useState(() => activeTab.startsWith('category') || activeTab === 'categories');

  useEffect(() => {
    if (activeTab.startsWith('category') || activeTab === 'categories') {
      setIsCatOpen(true);
    }
  }, [activeTab]);

  const hasSecretAccess = canAccessSecretTasks(user);
  const allMenuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
    {
      id: 'doc-naming',
      label: 'Trợ lý AI định danh mã văn bản',
      labelLine1: 'Trợ lý AI định danh',
      labelLine2: 'mã văn bản',
      icon: 'bot'
    },
    { id: 'kpi-assistant', label: 'Trợ lý chấm KPI', icon: 'clipboard-check' },
    { id: 'tasks', label: 'Quản lý công việc', icon: 'check-square' },
    { id: 'party-tasks', label: 'Quản lý Công việc Đảng', icon: 'flag' },
    { id: 'secret-tasks', label: 'Quản lý VB Mật', icon: 'lock' },
    { id: 'leadership-tasks', label: 'Lãnh đạo giao việc', icon: 'badge-check' },
    { id: 'leadership-reports', label: 'Báo cáo Lãnh đạo giao', icon: 'file-bar-chart-2' },
    { id: 'kpi', label: 'Đánh giá công việc', icon: 'award' },
    { id: 'reports', label: 'Báo cáo tổng hợp', icon: 'bar-chart-3' },
    { id: 'schedule', label: 'Lịch công tác', icon: 'calendar' }
  ];
  const menuItems = allMenuItems
    .filter(item =>
      menuAccess ? menuAccess.isVisibleInSidebar(item.id) : (item.id !== 'secret-tasks' || hasSecretAccess)
    )
    .map(item => {
      if (!menuAccess) return item;
      const customLabel = menuAccess.getMenuLabel(item.id, item.label);
      if (customLabel && customLabel !== item.label) {
        return { ...item, label: customLabel, labelLine1: null, labelLine2: null };
      }
      return item;
    });
  const showCategoriesMenu = menuAccess ? menuAccess.isVisibleInSidebar('categories') : isAdmin;
  const showSettingsMenu = menuAccess ? menuAccess.isVisibleInSidebar('settings') : isAdmin;
  const showMenuManagerMenu = isAdmin && (menuAccess ? menuAccess.isVisibleInSidebar('menu-manager') : true);
  const categoriesLabel = menuAccess ? menuAccess.getMenuLabel('categories', 'Danh mục') : 'Danh mục';
  const settingsLabel = menuAccess ? menuAccess.getMenuLabel('settings', 'Cài đặt hệ thống') : 'Cài đặt hệ thống';
  const menuManagerLabel = menuAccess ? menuAccess.getMenuLabel('menu-manager', 'Quản lý Menu') : 'Quản lý Menu';

  const subMenuItems = [
    { id: 'category-departments', label: 'Phòng ban', icon: 'building-2' },
    { id: 'category-leaders', label: 'Lãnh đạo', icon: 'user-check' },
    { id: 'category-agencies', label: 'Nơi ban hành', icon: 'building' },
    { id: 'category-statuses', label: 'Trạng thái công việc', icon: 'check-circle-2' },
    { id: 'category-employees', label: 'Công chức', icon: 'users-2' },
    { id: 'category-accounts', label: 'Tài khoản', icon: 'shield' }
  ];

  const isCatActive = activeTab === 'categories' || activeTab.startsWith('category-');

  return (
    <div className="fixed inset-0 z-50 md:hidden flex">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose}></div>

      <div className="relative flex-1 max-w-xs w-full bg-white h-full shadow-2xl flex flex-col z-10 animation-slideRight">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
              UB
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-xs uppercase leading-tight">UBND XÃ ĐỊNH MỸ</h3>
              <p className="text-[11px] font-bold text-blue-600">QUẢN LÝ CÔNG VIỆC</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {menuItems.map(item => {
            const active = activeTab === item.id;
            const isDocNaming = item.id === 'doc-naming' || item.id === 'kpi-assistant';

            return (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); onClose(); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm text-left ${
                  active
                    ? (isDocNaming ? 'bg-purple-50 text-purple-700 font-semibold' : 'bg-blue-50 text-blue-600 font-semibold')
                    : 'text-slate-600'
                }`}
              >
                <i
                  data-lucide={item.icon}
                  className={`w-5 h-5 shrink-0 ${
                    active
                      ? (isDocNaming ? 'text-purple-600' : 'text-blue-600')
                      : 'text-slate-400'
                  }`}
                ></i>

                {item.labelLine1 && item.labelLine2 ? (
                  <div className="flex flex-col text-left leading-tight py-0.5">
                    <span className="text-sm font-semibold block leading-tight">{item.labelLine1}</span>
                    <span className="text-xs font-medium block leading-tight opacity-90">{item.labelLine2}</span>
                  </div>
                ) : (
                  <span className="text-left">{item.label}</span>
                )}
              </button>
            );
          })}

          {showCategoriesMenu && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setIsCatOpen(prev => !prev)}
                className={`w-full flex items-center justify-between px-3 py-3 rounded-xl font-medium text-sm ${
                  isCatActive ? 'bg-blue-50 text-blue-600 font-semibold' : 'text-slate-600'
                }`}
              >
                <div className="flex items-center gap-3">
                  <i data-lucide="folder-tree" className="w-5 h-5"></i>
                  <span>{categoriesLabel}</span>
                </div>
                <i data-lucide="chevron-down" className={`w-4 h-4 transition-transform duration-200 ${isCatOpen ? 'rotate-180' : ''}`}></i>
              </button>

              {isCatOpen && (
                <div className="pl-4 pr-1 space-y-1 mt-1">
                  {subMenuItems.map(sub => {
                    const isSubActive = activeTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => { setActiveTab(sub.id); onClose(); }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium ${
                          isSubActive ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <i data-lucide={sub.icon} className="w-4 h-4"></i>
                        <span>{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {showSettingsMenu && (
            <button
              onClick={() => { setActiveTab('settings'); onClose(); }}
              className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl font-medium text-sm ${activeTab === 'settings' ? 'bg-blue-50 text-blue-600 font-semibold' : 'text-slate-600'}`}
            >
              <i data-lucide="settings" className="w-5 h-5"></i>
              <span>{settingsLabel}</span>
            </button>
          )}

          {showMenuManagerMenu && (
            <button
              onClick={() => { setActiveTab('menu-manager'); onClose(); }}
              className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl font-medium text-sm ${activeTab === 'menu-manager' ? 'bg-blue-50 text-blue-600 font-semibold' : 'text-slate-600'}`}
            >
              <i data-lucide="sliders-horizontal" className="w-5 h-5"></i>
              <span>{menuManagerLabel}</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button
            onClick={() => { onLogout(); onClose(); }}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-rose-600 rounded-xl hover:bg-rose-50"
          >
            <i data-lucide="log-out" className="w-5 h-5"></i>
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// Helper date formatter: Converts any date input (YYYY-MM-DD, ISO string, Excel serial number string/number, DD/MM/YYYY) -> dd/MM/yyyy
function formatDate(dateVal) {
  if (dateVal === null || dateVal === undefined) return '--';
  const rawStr = String(dateVal).trim();
  if (rawStr === '' || rawStr === '--' || rawStr.toLowerCase() === 'khong' || rawStr.toLowerCase() === 'n/a') return '--';

  // 1. Handle numeric / Excel serial number (e.g. 46371, 46185, 47295)
  const num = Number(rawStr);
  if (!isNaN(num) && num > 1000 && num < 100000) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const dt = new Date(excelEpoch.getTime() + Math.floor(num) * 86400000);
    if (!isNaN(dt.getTime())) {
      const day = String(dt.getUTCDate()).padStart(2, '0');
      const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const year = dt.getUTCFullYear();
      return `${day}/${month}/${year}`;
    }
  }

  // 2. Handle DD/MM/YYYY or MM/DD/YYYY or DD-MM-YYYY format
  if (/^\d{1,2}[\/\.-]\d{1,2}[\/\.-]\d{4}$/.test(rawStr)) {
    const parts = rawStr.split(/[\/\.-]/);
    const p1 = parseInt(parts[0], 10);
    const p2 = parseInt(parts[1], 10);
    const year = parts[2];
    let day, month;
    if (p2 > 12) {
      month = p1;
      day = p2;
    } else {
      day = p1;
      month = p2;
    }
    const dayStr = String(day).padStart(2, '0');
    const monthStr = String(month).padStart(2, '0');
    return `${dayStr}/${monthStr}/${year}`;
  }

  // 3. YYYY-MM-DD or YYYY/MM/DD (ISO style)
  if (/^\d{4}[\/\.-]\d{1,2}[\/\.-]\d{1,2}/.test(rawStr)) {
    const dateOnly = rawStr.split('T')[0];
    const parts = dateOnly.split(/[\/\.-]/);
    if (parts.length >= 3) {
      const year = parts[0];
      const month = parts[1].padStart(2, '0');
      const day = parts[2].padStart(2, '0');
      return `${day}/${month}/${year}`;
    }
  }

  // 4. Try JS Date parser as fallback
  const parsedDate = new Date(rawStr);
  if (!isNaN(parsedDate.getTime())) {
    const day = String(parsedDate.getDate()).padStart(2, '0');
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const year = parsedDate.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return rawStr;
}

// Helper function to parse any date representation to a numeric timestamp for precise sorting
function parseDateToTimestamp(dateVal) {
  if (dateVal === null || dateVal === undefined) return 0;
  const rawStr = String(dateVal).trim();
  if (rawStr === '' || rawStr === '--' || rawStr.toLowerCase() === 'khong' || rawStr.toLowerCase() === 'n/a') return 0;

  // 1. Handle numeric / Excel serial number (e.g. 46371, 46185, 47295)
  const num = Number(rawStr);
  if (!isNaN(num) && num > 1000 && num < 100000) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    return excelEpoch.getTime() + Math.floor(num) * 86400000;
  }

  // 2. Handle DD/MM/YYYY or MM/DD/YYYY or DD-MM-YYYY format
  if (/^\d{1,2}[\/\.-]\d{1,2}[\/\.-]\d{4}$/.test(rawStr)) {
    const parts = rawStr.split(/[\/\.-]/);
    const p1 = parseInt(parts[0], 10);
    const p2 = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    let day, month;
    if (p2 > 12) {
      month = p1 - 1;
      day = p2;
    } else {
      day = p1;
      month = p2 - 1;
    }
    return new Date(Date.UTC(year, month, day)).getTime();
  }

  // 3. YYYY-MM-DD or YYYY/MM/DD (ISO style)
  if (/^\d{4}[\/\.-]\d{1,2}[\/\.-]\d{1,2}/.test(rawStr)) {
    const dateOnly = rawStr.split('T')[0];
    const parts = dateOnly.split(/[\/\.-]/);
    if (parts.length >= 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return new Date(Date.UTC(year, month, day)).getTime();
    }
  }

  // 4. Try JS Date parser as fallback
  const parsedDate = new Date(rawStr);
  if (!isNaN(parsedDate.getTime())) {
    return parsedDate.getTime();
  }

  return 0;
}

// Helper function to extract month (1-12) and year from date string or task fallback fields
function parseMonthYear(dateVal, fallbackMonth = null, fallbackYear = null) {
  if (dateVal !== null && dateVal !== undefined) {
    const str = String(dateVal).trim();
    if (str !== '' && str !== '--' && str.toLowerCase() !== 'khong' && str.toLowerCase() !== 'n/a') {
      // 1. YYYY-MM-DD or YYYY/MM/DD
      if (/^\d{4}[\/\.-]\d{1,2}[\/\.-]\d{1,2}/.test(str)) {
        const parts = str.split('T')[0].split(/[\/\.-]/);
        if (parts.length >= 3) {
          return {
            year: parseInt(parts[0], 10),
            month: parseInt(parts[1], 10)
          };
        }
      }

      // 2. DD/MM/YYYY or DD-MM-YYYY
      if (/^\d{1,2}[\/\.-]\d{1,2}[\/\.-]\d{4}/.test(str)) {
        const parts = str.split(/[\/\.-]/);
        if (parts.length >= 3) {
          return {
            month: parseInt(parts[1], 10),
            year: parseInt(parts[2], 10)
          };
        }
      }

      // 3. Fallback to parseDateToTimestamp or Date object
      const ts = parseDateToTimestamp(str);
      if (ts > 0) {
        const d = new Date(ts);
        return {
          month: d.getUTCMonth() + 1,
          year: d.getUTCFullYear()
        };
      }
    }
  }

  const m = fallbackMonth ? parseInt(String(fallbackMonth), 10) : null;
  const y = fallbackYear ? parseInt(String(fallbackYear), 10) : null;
  return {
    month: m && !isNaN(m) && m >= 1 && m <= 12 ? m : null,
    year: y && !isNaN(y) ? y : null
  };
}

function getMidnightTimestamp(dateVal) {
  if (!dateVal) {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (dateVal instanceof Date) {
    return Date.UTC(dateVal.getFullYear(), dateVal.getMonth(), dateVal.getDate());
  }
  return parseDateToTimestamp(dateVal);
}

// Helper function to calculate evaluation dynamically based on status, deadline, completion date, and current date
function calculateEvaluation(task, refDate) {
  if (!task) return '';
  const status = String(task.trang_thai || '').trim();
  const lowerStatus = status.toLowerCase();

  // 1. Tạm dừng hoặc Hủy / Đã hủy -> Cột đánh giá để trống
  if (lowerStatus === 'tạm dừng' || lowerStatus === 'hủy' || lowerStatus === 'đã hủy' || lowerStatus.includes('tạm dừng') || lowerStatus.includes('hủy')) {
    return '';
  }

  const tDeadline = parseDateToTimestamp(task.deadline);

  // 2. Đang thực hiện (hoặc status bao gồm đang thực hiện / quá hạn)
  if (lowerStatus === 'đang thực hiện' || lowerStatus.includes('đang thực hiện') || lowerStatus === 'quá hạn') {
    if (!tDeadline) return '';
    const tCurrent = getMidnightTimestamp(refDate);
    if (tDeadline < tCurrent) return 'Trễ hạn';
    if (tDeadline === tCurrent) return 'Đến hạn';
    return '';
  }

  // 3. Hoàn thành
  if (lowerStatus === 'hoàn thành' || lowerStatus.includes('hoàn thành')) {
    const tHoanThanh = parseDateToTimestamp(task.ngay_hoan_thanh);
    if (!tDeadline || !tHoanThanh) return '';
    if (tDeadline > tHoanThanh) return 'Trước hạn';
    if (tDeadline === tHoanThanh) return 'Đúng hạn';
    if (tDeadline < tHoanThanh) return 'Trễ hạn';
    return '';
  }

  return '';
}

// Helper function to check if a task is overdue based on evaluation (danh_gia) or status
function isTaskOverdue(task) {
  if (!task) return false;

  // 1. Check dynamic evaluation result
  const evalResult = calculateEvaluation(task);
  if (evalResult === 'Trễ hạn') return true;

  // 2. Check danh_gia field if present ("Trễ hạn", "Hoàn Thành Trễ hạn", etc.)
  if (task.danh_gia && typeof task.danh_gia === 'string') {
    const dg = task.danh_gia.toLowerCase().trim();
    if (dg.includes('trễ') || dg.includes('quá hạn') || dg.includes('overdue')) return true;
  }

  // 3. Check trang_thai field ("Trễ hạn", "Quá hạn")
  if (task.trang_thai && typeof task.trang_thai === 'string') {
    const tt = task.trang_thai.toLowerCase().trim();
    if (tt.includes('trễ') || tt.includes('quá hạn')) return true;
  }

  // 4. Check so_ngay_tre field
  if (task.so_ngay_tre) {
    const tre = Number(task.so_ngay_tre);
    if (!isNaN(tre) && tre > 0) return true;
  }

  return false;
}

// Custom DateInput component enforcing DD/MM/YYYY display format and dd/mm/yyyy placeholder
function DateInput({ value, onChange, placeholder = 'dd/mm/yyyy' }) {
  const formatToDisplay = (val) => {
    if (!val) return '';
    const res = formatDate(val);
    return res === '--' ? '' : res;
  };

  const [text, setText] = useState(formatToDisplay(value));
  const hiddenDateRef = useRef(null);

  useEffect(() => {
    setText(formatToDisplay(value));
  }, [value]);

  const handleTextChange = (e) => {
    let raw = e.target.value;
    raw = raw.replace(/[^\d/]/g, '');

    if (raw.length === 2 && !raw.includes('/') && e.nativeEvent?.inputType !== 'deleteContentBackward') {
      raw = raw + '/';
    } else if (raw.length === 5 && raw.split('/').length === 2 && e.nativeEvent?.inputType !== 'deleteContentBackward') {
      raw = raw + '/';
    }

    if (raw.length > 10) raw = raw.substring(0, 10);

    setText(raw);

    if (raw.length === 10) {
      const formatted = formatDate(raw);
      const valToSave = (formatted !== '--') ? formatted : raw;
      onChange(valToSave);
    } else if (raw === '') {
      onChange('');
    }
  };

  const handleHiddenDateChange = (e) => {
    const internalVal = e.target.value;
    if (internalVal) {
      const formatted = formatDate(internalVal);
      const valToSave = (formatted !== '--') ? formatted : internalVal;
      onChange(valToSave);
      setText(valToSave);
    }
  };

  const getPickerValue = (val) => {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const parts = String(val).trim().split('/');
    if (parts.length === 3 && parts[2].length === 4) {
      const p1 = parseInt(parts[0], 10);
      const p2 = parseInt(parts[1], 10);
      const yyyy = parts[2];
      let dd, mm;
      if (p2 > 12) {
        mm = String(p1).padStart(2, '0');
        dd = String(p2).padStart(2, '0');
      } else {
        dd = String(p1).padStart(2, '0');
        mm = String(p2).padStart(2, '0');
      }
      return `${yyyy}-${mm}-${dd}`;
    }
    const ts = parseDateToTimestamp(val);
    if (ts > 0) {
      const d = new Date(ts);
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
    return '';
  };

  return (
    <div className="w-full relative flex items-center">
      <input
        type="text"
        value={text}
        onChange={handleTextChange}
        placeholder={placeholder}
        maxLength={10}
        className="form-input pr-9 w-full font-sans text-xs"
      />
      <input
        type="date"
        ref={hiddenDateRef}
        value={getPickerValue(value)}
        onChange={handleHiddenDateChange}
        className="sr-only opacity-0 w-0 h-0 absolute pointer-events-none"
      />
      <button
        type="button"
        onClick={() => {
          if (hiddenDateRef.current && hiddenDateRef.current.showPicker) {
            hiddenDateRef.current.showPicker();
          } else if (hiddenDateRef.current) {
            hiddenDateRef.current.focus();
          }
        }}
        className="absolute right-2 p-1 text-slate-400 hover:text-blue-600 transition-colors"
        title="Chọn ngày"
      >
        <i data-lucide="calendar" className="w-4 h-4"></i>
      </button>
    </div>
  );
}

// ----------------------------------------------------------------------
// HELPER: Searchable Select / Dropdown Component
// ----------------------------------------------------------------------
function SearchableSelect({
  options = [],
  value = '',
  onChange,
  placeholder = '-- Chọn hoặc tìm kiếm --',
  className = '',
  required = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const q = searchQuery.trim().toLowerCase();
    return options.filter(opt => {
      const labelStr = typeof opt === 'object' ? (opt.label || opt.value || '') : String(opt);
      const subStr = typeof opt === 'object' ? (opt.subtext || '') : '';
      return labelStr.toLowerCase().includes(q) || subStr.toLowerCase().includes(q);
    });
  }, [options, searchQuery]);

  const selectedDisplay = useMemo(() => {
    if (!value) return '';
    const found = options.find(opt => (typeof opt === 'object' ? opt.value : opt) === value);
    if (found) {
      return typeof found === 'object' ? (found.label || found.value) : String(found);
    }
    return String(value);
  }, [options, value]);

  const handleSelect = (itemValue) => {
    onChange(itemValue);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div
        onClick={() => setIsOpen(prev => !prev)}
        className={`form-select flex items-center justify-between cursor-pointer bg-white min-h-[38px] py-1.5 px-3 border border-slate-300 rounded-lg text-xs transition-all ${
          isOpen ? 'ring-2 ring-blue-500 border-blue-500 shadow-sm' : 'hover:border-slate-400'
        }`}
      >
        <span className={value ? 'text-slate-800 font-medium truncate' : 'text-slate-400 font-normal truncate'}>
          {selectedDisplay || placeholder}
        </span>
        <svg className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-blue-600' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-white rounded-xl shadow-xl border border-slate-200 p-2 space-y-1.5 animate-fadeIn max-h-60 flex flex-col">
          <div className="relative shrink-0">
            <input
              type="text"
              autoFocus
              placeholder="Gõ từ khóa tìm kiếm..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <svg className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8" strokeWidth="2"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth="2"></line>
            </svg>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 text-xs px-1"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto max-h-44 space-y-0.5 custom-scrollbar">
            {!required && (
              <div
                onClick={() => handleSelect('')}
                className={`px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors ${
                  !value ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                -- Chưa chọn --
              </div>
            )}

            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt, idx) => {
                const itemVal = typeof opt === 'object' ? opt.value : opt;
                const itemLabel = typeof opt === 'object' ? opt.label : opt;
                const itemSub = typeof opt === 'object' ? opt.subtext : null;
                const isSelected = itemVal === value;

                return (
                  <div
                    key={itemVal + idx}
                    onClick={() => handleSelect(itemVal)}
                    className={`px-3 py-2 text-xs rounded-lg cursor-pointer transition-colors flex items-center justify-between ${
                      isSelected ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="font-semibold leading-tight">{itemLabel}</div>
                      {itemSub && <div className="text-[10px] text-slate-400 font-normal mt-0.5">{itemSub}</div>}
                    </div>
                    {isSelected && (
                      <svg className="w-4 h-4 text-blue-600 shrink-0 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="px-3 py-3 text-xs text-slate-400 text-center font-medium">
                Không tìm thấy kết quả phù hợp
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 5. DASHBOARD VIEW COMPONENT
// ----------------------------------------------------------------------
function DashboardView({ tasks, filters, setFilters, onOpenDetail, categories }) {
  // Extract dynamic department list (reads directly from Settings!A4:A50 via categories.departments)
  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  // Chart references
  const monthlyChartRef = useRef(null);
  const statusChartRef = useRef(null);
  const staffChartRef = useRef(null);

  // Auto-assign current real-time Month & Year on initialization if not set
  useEffect(() => {
    const now = new Date();
    const curMonth = String(now.getMonth() + 1);
    const curYear = String(now.getFullYear());
    if (!filters.month || !filters.year) {
      setFilters(prev => ({
        ...prev,
        month: prev.month || curMonth,
        year: prev.year || curYear
      }));
    }
  }, []);

  // Filter tasks for dashboard view based on department, month, year
  const filteredDashboardTasks = useMemo(() => {
    return tasks.filter(task => {
      // 1. Department Filter
      if (filters.department && filters.department !== '' && filters.department !== 'ALL') {
        const taskDept = (task.phong_ban || '').trim().toLowerCase();
        const filterDept = filters.department.trim().toLowerCase();
        if (taskDept !== filterDept) return false;
      }

      const dateInfo = parseMonthYear(task.ngay_tao, task.thang, task.nam);

      // 2. Month Filter
      if (filters.month !== undefined && filters.month !== null && filters.month !== '' && filters.month !== 'ALL') {
        const filterMonthNum = parseInt(String(filters.month).replace(/[^\d]/g, ''), 10);
        if (!isNaN(filterMonthNum) && filterMonthNum > 0) {
          if (dateInfo.month !== filterMonthNum) return false;
        }
      }

      // 3. Year Filter
      if (filters.year !== undefined && filters.year !== null && filters.year !== '' && filters.year !== 'ALL') {
        const filterYearNum = parseInt(String(filters.year).replace(/[^\d]/g, ''), 10);
        if (!isNaN(filterYearNum) && filterYearNum > 0) {
          if (dateInfo.year !== filterYearNum) return false;
        }
      }
      return true;
    }).sort((a, b) => {
      const timeA = parseDateToTimestamp(a.ngay_tao);
      const timeB = parseDateToTimestamp(b.ngay_tao);
      if (timeA !== timeB) {
        return timeB - timeA;
      }
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }, [tasks, filters.department, filters.month, filters.year]);

  // Compute metrics from filtered tasks
  const total = filteredDashboardTasks.length;
  const inProgress = filteredDashboardTasks.filter(t => t.trang_thai === 'Đang thực hiện').length;
  const completed = filteredDashboardTasks.filter(t => t.trang_thai === 'Hoàn thành').length;
  const overdue = filteredDashboardTasks.filter(t => isTaskOverdue(t)).length;
  const paused = filteredDashboardTasks.filter(t => t.trang_thai === 'Tạm dừng').length;
  const noDeadline = filteredDashboardTasks.filter(t => !t.deadline || t.deadline === '--' || t.deadline.trim() === '').length;

  // Status counts for Pie/Doughnut Chart
  const statusCounts = useMemo(() => {
    const inProg = filteredDashboardTasks.filter(t => t.trang_thai === 'Đang thực hiện').length;
    const comp = filteredDashboardTasks.filter(t => t.trang_thai === 'Hoàn thành').length;
    const pau = filteredDashboardTasks.filter(t => t.trang_thai === 'Tạm dừng').length;
    const canc = filteredDashboardTasks.filter(t => t.trang_thai === 'Hủy' || t.trang_thai === 'Đã hủy').length;
    return { inProg, comp, pau, canc };
  }, [filteredDashboardTasks]);

  // Calculate Top 10 Employees with most tasks
  const staffTaskCounts = useMemo(() => {
    const counts = {};
    filteredDashboardTasks.forEach(t => {
      const emp = t.nguoi_phu_trach && t.nguoi_phu_trach.trim() !== '' ? t.nguoi_phu_trach.trim() : 'Chưa phân công';
      counts[emp] = (counts[emp] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [filteredDashboardTasks]);

  // Aggregate 12-Month Created & Completed Tasks dynamically from real task dates
  const monthlyChartData = useMemo(() => {
    const created = Array(12).fill(0);
    const completed = Array(12).fill(0);

    // Filter tasks by department and year (if specified) to populate all 12 months
    const baseTasks = tasks.filter(t => {
      if (filters.department && filters.department !== '' && filters.department !== 'ALL') {
        const taskDept = (t.phong_ban || '').trim().toLowerCase();
        const filterDept = filters.department.trim().toLowerCase();
        if (taskDept !== filterDept) return false;
      }
      if (filters.year && filters.year !== '' && filters.year !== 'ALL') {
        const filterYearNum = parseInt(String(filters.year).replace(/[^\d]/g, ''), 10);
        const dateInfo = parseMonthYear(t.ngay_tao, t.thang, t.nam);
        if (!isNaN(filterYearNum) && dateInfo.year && Number(dateInfo.year) !== filterYearNum) {
          return false;
        }
      }
      return true;
    });

    baseTasks.forEach(t => {
      // 1. Created task aggregation by month
      const createdInfo = parseMonthYear(t.ngay_tao, t.thang, t.nam);
      if (createdInfo.month >= 1 && createdInfo.month <= 12) {
        created[createdInfo.month - 1] += 1;
      }

      // 2. Completed task aggregation by month
      if (t.trang_thai === 'Hoàn thành') {
        const compDate = t.ngay_hoan_thanh || t.ngay_tao;
        const compInfo = parseMonthYear(compDate, t.thang, t.nam);
        if (compInfo.month >= 1 && compInfo.month <= 12) {
          completed[compInfo.month - 1] += 1;
        }
      }
    });

    return { created, completed };
  }, [tasks, filters.department, filters.year]);

  useEffect(() => {
    // Render Charts using Chart.js if loaded
    if (window.Chart) {
      // 1. Monthly Bar Chart (Cột 1 - Bên trái)
      if (monthlyChartRef.current) {
        const ctx = monthlyChartRef.current.getContext('2d');
        if (monthlyChartRef.current.chartInstance) {
          monthlyChartRef.current.chartInstance.destroy();
        }
        monthlyChartRef.current.chartInstance = new window.Chart(ctx, {
          type: 'bar',
          data: {
            labels: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'],
            datasets: [
              { label: 'CV Tạo mới', data: monthlyChartData.created, backgroundColor: '#3B82F6', borderRadius: 4 },
              { label: 'CV Hoàn thành', data: monthlyChartData.completed, backgroundColor: '#10B981', borderRadius: 4 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'top', labels: { boxWidth: 12, font: { size: 12 } } }
            },
            scales: {
              x: { grid: { display: false } },
              y: { beginAtZero: true, grid: { color: '#F1F5F9' }, ticks: { precision: 0 } }
            }
          }
        });
      }

      // 2. Status Doughnut Chart (Cột 2 - Ở giữa)
      if (statusChartRef.current) {
        const ctxStatus = statusChartRef.current.getContext('2d');
        if (statusChartRef.current.chartInstance) {
          statusChartRef.current.chartInstance.destroy();
        }

        statusChartRef.current.chartInstance = new window.Chart(ctxStatus, {
          type: 'doughnut',
          data: {
            labels: ['Đang thực hiện', 'Hoàn thành', 'Tạm dừng', 'Hủy'],
            datasets: [{
              data: [
                statusCounts.inProg,
                statusCounts.comp,
                statusCounts.pau,
                statusCounts.canc
              ],
              backgroundColor: ['#3B82F6', '#EF4444', '#10B981', '#8B5CF6'],
              borderWidth: 2,
              borderColor: '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                labels: {
                  boxWidth: 10,
                  padding: 10,
                  font: { size: 11, family: 'Inter, sans-serif' }
                }
              },
              tooltip: {
                callbacks: {
                  label: (context) => ` ${context.label}: ${context.parsed} CV`
                }
              }
            },
            cutout: '58%'
          }
        });
      }

      // 3. Staff Horizontal Bar Chart (Cột 3 - Bên phải)
      if (staffChartRef.current) {
        const ctx2 = staffChartRef.current.getContext('2d');
        if (staffChartRef.current.chartInstance) {
          staffChartRef.current.chartInstance.destroy();
        }

        const fullNames = staffTaskCounts.map(item => item.name);
        const shortNames = staffTaskCounts.map(item => item.name.length > 15 ? item.name.substring(0, 14) + '...' : item.name);
        const dataValues = staffTaskCounts.map(item => item.count);

        // Custom plugin to render count numbers at the end of each horizontal bar
        const barValuesPlugin = {
          id: 'barValuesPlugin',
          afterDatasetsDraw(chart) {
            const { ctx } = chart;
            chart.data.datasets.forEach((dataset, i) => {
              const meta = chart.getDatasetMeta(i);
              meta.data.forEach((bar, index) => {
                const val = dataset.data[index];
                if (val !== undefined && val !== null) {
                  ctx.save();
                  ctx.fillStyle = '#475569';
                  ctx.font = '600 11px Inter, sans-serif';
                  ctx.textAlign = 'left';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(val, bar.x + 6, bar.y);
                  ctx.restore();
                }
              });
            });
          }
        };

        staffChartRef.current.chartInstance = new window.Chart(ctx2, {
          type: 'bar',
          data: {
            labels: shortNames,
            datasets: [{
              label: 'Số công việc',
              data: dataValues,
              backgroundColor: '#3B82F6',
              borderRadius: 4,
              barThickness: 14
            }]
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  title: (context) => fullNames[context[0].dataIndex],
                  label: (context) => `Số công việc: ${context.parsed.x}`
                }
              }
            },
            scales: {
              x: {
                beginAtZero: true,
                grid: { color: '#F1F5F9' },
                ticks: { precision: 0 }
              },
              y: {
                grid: { display: false },
                ticks: { font: { size: 11 } }
              }
            }
          },
          plugins: [barValuesPlugin]
        });
      }
    }
  }, [filteredDashboardTasks, statusCounts, staffTaskCounts, monthlyChartData]);

  // Year options generation (5 years: currentYear - 3 to currentYear + 1)
  const yearOptions = useMemo(() => {
    const years = new Set();
    const currentYear = new Date().getFullYear();
    for (let y = currentYear - 3; y <= currentYear + 1; y++) {
      years.add(y);
    }
    tasks.forEach(t => {
      const d = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
      if (d.year) years.add(d.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [tasks]);

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-end gap-3.5">
          {/* Department Filter */}
          <div className="w-full sm:w-48">
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Phòng ban</label>
            <select
              value={filters.department || ''}
              onChange={e => setFilters({ ...filters, department: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả phòng ban --</option>
              {departmentList.map((dept, idx) => (
                <option key={idx} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Month Filter */}
          <div className="w-full sm:w-36">
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Tháng</label>
            <select
              value={filters.month || ''}
              onChange={e => setFilters({ ...filters, month: e.target.value })}
              className="form-select w-full"
            >
              <option value="">Tất cả</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>Tháng {i + 1}</option>
              ))}
            </select>
          </div>

          {/* Year Filter */}
          <div className="w-full sm:w-32">
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Năm</label>
            <select
              value={filters.year || ''}
              onChange={e => setFilters({ ...filters, year: e.target.value })}
              className="form-select w-full"
            >
              <option value="">Tất cả</option>
              {yearOptions.map(y => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
          </div>

          {/* Filter & Reset Action Buttons */}
          <div className="flex items-center gap-2.5 pt-1 sm:pt-0">
            <button
              onClick={() => {
                if (window.lucide) window.lucide.createIcons();
              }}
              className="btn-primary text-xs h-[38px] px-4 font-semibold shadow-xs whitespace-nowrap"
            >
              <i data-lucide="filter" className="w-3.5 h-3.5"></i> Lọc
            </button>
            <button
              onClick={() => {
                const now = new Date();
                setFilters({
                  ...filters,
                  department: '',
                  month: String(now.getMonth() + 1),
                  year: String(now.getFullYear())
                });
              }}
              className="btn-secondary h-[38px] px-3.5 text-xs font-medium text-slate-600 whitespace-nowrap"
              title="Làm mới bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i> Làm mới
            </button>
          </div>
        </div>
      </div>

      {/* 6 KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <KPICard title="Tổng công việc" count={total} color="blue" icon="check-square" sub="+12% so với tháng trước" />
        <KPICard title="Đang thực hiện" count={inProgress} color="sky" icon="clock" sub="Đang xử lý" />
        <KPICard title="Hoàn thành" count={completed} color="emerald" icon="check-circle-2" sub="85% Tỷ lệ hoàn thành" />
        <KPICard title="Quá hạn" count={overdue} color="rose" icon="alert-triangle" sub="Cần đẩy nhanh" />
        <KPICard title="Tạm dừng" count={paused} color="amber" icon="pause-circle" sub="Tạm hoãn" />
        <KPICard title="Không có hạn" count={noDeadline} color="slate" icon="calendar-off" sub="Không có deadline" />
      </div>

      {/* Charts Section */}
      <div className="space-y-5">
        {/* Row 1: Biểu đồ Cột 12 tháng (Full Row / 100% Width) */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
            <i data-lucide="bar-chart-2" className="w-4 h-4 text-blue-600"></i>
            Công việc tạo mới & Hoàn thành theo Tháng
          </h3>
          <div className="h-80 relative">
            <canvas ref={monthlyChartRef}></canvas>
          </div>
        </div>

        {/* Row 2: Biểu đồ Tròn & Biểu đồ Nhân viên (50/50 Layout) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {/* Biểu đồ tròn Trạng thái (50% Width) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
            <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
              <i data-lucide="pie-chart" className="w-4 h-4 text-blue-600"></i>
              Công việc theo trạng thái
            </h3>
            <div className="h-72 relative flex items-center justify-center">
              <canvas ref={statusChartRef}></canvas>
            </div>
          </div>

          {/* Biểu đồ Nhân viên (50% Width) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
            <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
              <i data-lucide="users" className="w-4 h-4 text-blue-600"></i>
              Công việc theo nhân viên
            </h3>
            <div className="h-72 relative">
              <canvas ref={staffChartRef}></canvas>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Tasks Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <i data-lucide="list-todo" className="w-4 h-4 text-blue-600"></i>
            10 Công việc mới cập nhật gần đây
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="custom-table w-full">
            <thead>
              <tr>
                <th>Số công văn</th>
                <th>Tên công việc</th>
                <th>Phòng ban</th>
                <th>Ngày tạo</th>
                <th>Deadline</th>
                <th>Trạng thái</th>
                <th>Đánh giá</th>
                <th className="text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredDashboardTasks.slice(0, 10).map(task => (
                <tr key={task.id}>
                  <td className="align-top whitespace-nowrap">
                    <div className={`font-bold ${isTaskOverdue(task) ? 'text-rose-600' : 'text-slate-900'}`}>{task.so_cong_van || '--'}</div>
                    <div className="text-xs text-slate-500 font-normal mt-0.5">{task.noi_ban_hanh || 'UBND tỉnh An Giang'}</div>
                  </td>
                  <td className="align-top max-w-xs md:max-w-md">
                    <div className="line-clamp-2 text-xs font-medium text-slate-800 leading-relaxed" title={task.ten_cong_viec}>
                      {task.ten_cong_viec}
                    </div>
                  </td>
                  <td className="align-top whitespace-nowrap font-medium text-slate-700 text-xs">{task.phong_ban || 'Kinh tế'}</td>
                  <td className="align-top whitespace-nowrap text-xs text-slate-600">{formatDate(task.ngay_tao)}</td>
                  <td className="align-top whitespace-nowrap text-xs text-slate-600">{formatDate(task.deadline)}</td>
                  <td className="align-top whitespace-nowrap"><StatusBadge status={task.trang_thai} /></td>
                  <td className="align-top whitespace-nowrap"><RatingBadge task={task} rating={calculateEvaluation(task)} /></td>
                  <td className="align-top whitespace-nowrap text-center">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(task)}
                      className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-100/80 bg-blue-50 border border-blue-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                      title="Xem chi tiết"
                    >
                      <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                        <circle cx="12" cy="12" r="3"></circle>
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KPICard({ title, count, color, icon, sub }) {
  const colorMap = {
    blue: 'border-l-blue-600 text-blue-600 bg-blue-50',
    sky: 'border-l-sky-500 text-sky-600 bg-sky-50',
    emerald: 'border-l-emerald-600 text-emerald-600 bg-emerald-50',
    rose: 'border-l-rose-600 text-rose-600 bg-rose-50',
    amber: 'border-l-amber-500 text-amber-600 bg-amber-50',
    slate: 'border-l-slate-500 text-slate-600 bg-slate-100',
  };

  return (
    <div className={`kpi-card border-l-4 ${colorMap[color].split(' ')[0]}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-500">{title}</span>
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${colorMap[color].split(' ').slice(1).join(' ')}`}>
          <i data-lucide={icon} className="w-4 h-4"></i>
        </div>
      </div>
      <div className="text-2xl font-bold text-slate-900 tracking-tight">{count}</div>
      <div className="text-[11px] text-slate-400 font-medium mt-1 truncate">{sub}</div>
    </div>
  );
}

// ----------------------------------------------------------------------
// 6. TASKS VIEW COMPONENT (CORE SCREEN)
// ----------------------------------------------------------------------
function TasksView({
  tasks,
  employees,
  user,
  filters,
  setFilters,
  selectedTaskIds,
  setSelectedTaskIds,
  onOpenAddTask,
  onOpenEditTask,
  onOpenDetail,
  onConfirmDelete,
  onBulkDelete,
  onBulkComplete,
  onOpenMobileFilter,
  categories,
  isViewOnly
}) {
  const isAdmin = user?.role === 'ADMIN';
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const userDept = user?.department || '';
  const isDeptRestricted = !hasAllDeptAccess && userDept && userDept !== 'ALL';

  // Extract dynamic department list (reads directly from Settings!A4:A50 via categories.departments)
  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  // Draft filter state (user selections before pressing "Tìm kiếm")
  const [draftFilters, setDraftFilters] = useState(() => ({
    taskName: '',
    docNo: '',
    department: isDeptRestricted ? userDept : '',
    assignee: '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  }));

  useEffect(() => {
    if (isDeptRestricted) {
      setDraftFilters(prev => ({ ...prev, department: userDept }));
      setActiveFilters(prev => ({ ...prev, department: userDept }));
    }
  }, [isDeptRestricted, userDept]);

  // Dependent Employee list filtered by selected Department in draftFilters (only active employees with status "Đang làm việc")
  const filteredEmployees = useMemo(() => {
    const allEmps = (employees && Array.isArray(employees) && employees.length > 0) ? employees : (window.INITIAL_EMPLOYEES || []);
    const activeEmps = allEmps.filter(emp => isEmployeeActive(emp));
    const targetDept = isDeptRestricted ? userDept : draftFilters.department;
    if (!targetDept || targetDept.trim() === '') {
      return activeEmps;
    }
    return activeEmps.filter(emp => (emp.phong_ban || '').trim().toLowerCase() === targetDept.trim().toLowerCase());
  }, [employees, draftFilters.department, isDeptRestricted, userDept]);

  // Active filter state (applied to table only on "Tìm kiếm" click or Reset)
  const [activeFilters, setActiveFilters] = useState(() => ({
    taskName: '',
    docNo: '',
    department: isDeptRestricted ? userDept : '',
    assignee: '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  }));

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState('id');
  const [sortOrder, setSortOrder] = useState('desc');

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  // Trigger search action
  const handleSearch = () => {
    setActiveFilters({ ...draftFilters });
    setCurrentPage(1);
  };

  // Trigger reset action
  const handleReset = () => {
    const emptyFilters = {
      taskName: '',
      docNo: '',
      department: isDeptRestricted ? userDept : '',
      assignee: '',
      status: '',
      rating: '',
      fromDate: '',
      toDate: ''
    };
    setDraftFilters(emptyFilters);
    setActiveFilters(emptyFilters);
    setCurrentPage(1);
  };

  // Filter logic applied strictly from activeFilters
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      // 1. Tên công việc
      if (activeFilters.taskName && activeFilters.taskName.trim() !== '') {
        const q = activeFilters.taskName.trim().toLowerCase();
        if (!task.ten_cong_viec || !task.ten_cong_viec.toLowerCase().includes(q)) return false;
      }

      // 2. Số công văn
      if (activeFilters.docNo && activeFilters.docNo.trim() !== '') {
        const q = activeFilters.docNo.trim().toLowerCase();
        if (!task.so_cong_van || !task.so_cong_van.toLowerCase().includes(q)) return false;
      }

      // 3. Phòng ban
      if (activeFilters.department && activeFilters.department.trim() !== '') {
        if (!task.phong_ban || task.phong_ban.trim() !== activeFilters.department.trim()) return false;
      }

      // 4. Từ ngày -> Đến ngày theo Ngày tạo (task.ngay_tao)
      const fromTime = activeFilters.fromDate ? parseDateToTimestamp(activeFilters.fromDate) : 0;
      const toTime = activeFilters.toDate ? parseDateToTimestamp(activeFilters.toDate) : 0;

      if (fromTime > 0 || toTime > 0) {
        const taskTime = parseDateToTimestamp(task.ngay_tao);
        if (taskTime === 0) return false;
        if (fromTime > 0 && taskTime < fromTime) return false;
        if (toTime > 0 && taskTime > (toTime + 86400000 - 1)) return false;
      }

      // 5. Người phụ trách
      if (activeFilters.assignee && task.nguoi_phu_trach !== activeFilters.assignee) {
        return false;
      }

      // 6. Trạng thái
      if (activeFilters.status && task.trang_thai !== activeFilters.status) {
        return false;
      }

      // 7. Đánh giá
      if (activeFilters.rating && activeFilters.rating.trim() !== '') {
        const evalVal = calculateEvaluation(task);
        if (evalVal !== activeFilters.rating.trim()) return false;
      }

      return true;
    }).sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      // If sorting by date fields, use parseDateToTimestamp
      if (sortField === 'ngay_tao' || sortField === 'deadline' || sortField === 'ngay_hoan_thanh') {
        const timeA = parseDateToTimestamp(aVal);
        const timeB = parseDateToTimestamp(bVal);
        if (timeA !== timeB) {
          return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
        }
      } else {
        if (aVal === undefined || aVal === null) aVal = '';
        if (bVal === undefined || bVal === null) bVal = '';

        if (aVal !== bVal) {
          if (typeof aVal === 'number' && typeof bVal === 'number') {
            return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
          }
          const comp = String(aVal).localeCompare(String(bVal), 'vi', { numeric: true });
          if (comp !== 0) {
            return sortOrder === 'asc' ? comp : -comp;
          }
        }
      }

      const aId = Number(a.id) || 0;
      const bId = Number(b.id) || 0;
      return sortOrder === 'asc' ? aId - bId : bId - aId;
    });
  }, [tasks, activeFilters, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredTasks.length / pageSize) || 1;
  const paginatedTasks = filteredTasks.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedTaskIds(paginatedTasks.map(t => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const toggleSelectTask = (id) => {
    setSelectedTaskIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleExportExcel = async () => {
    if (!filteredTasks || filteredTasks.length === 0) {
      if (addToast) addToast('warning', 'Không có dữ liệu', 'Không có công việc nào khớp với bộ lọc hiện tại để xuất Excel!');
      return;
    }

    try {
      if (window.XLSX) {
        const excelRows = filteredTasks.map((task, index) => ({
          'STT': index + 1,
          'Số công văn': task.so_cong_van || '',
          'Nơi ban hành': task.noi_ban_hanh || '',
          'Tên công việc': task.ten_cong_viec || '',
          'Mô tả / Nội dung': task.mo_ta || '',
          'Phòng ban': task.phong_ban || '',
          'Người phụ trách': task.nguoi_phu_trach || '',
          'Đơn vị / Người phối hợp': task.don_vi_phoi_hop || '',
          'Ngày tạo': formatDate(task.ngay_tao),
          'Deadline': formatDate(task.deadline),
          'Ngày hoàn thành': formatDate(task.ngay_hoan_thanh),
          'Trạng thái': task.trang_thai || '',
          'Kết quả': task.ket_qua || '',
          'Ghi chú': task.ghi_chu || '',
          'Đánh giá': calculateEvaluation(task)
        }));

        const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
        worksheet['!cols'] = [
          { wch: 6 },  // STT
          { wch: 22 }, // Số công văn
          { wch: 22 }, // Nơi ban hành
          { wch: 45 }, // Tên công việc
          { wch: 35 }, // Mô tả
          { wch: 18 }, // Phòng ban
          { wch: 22 }, // Người phụ trách
          { wch: 14 }, // Ngày tạo
          { wch: 14 }, // Deadline
          { wch: 16 }, // Ngày hoàn thành
          { wch: 16 }, // Trạng thái
          { wch: 25 }, // Kết quả
          { wch: 25 }, // Ghi chú
          { wch: 16 }  // Đánh giá
        ];

        const workbook = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(workbook, worksheet, 'DanhSachCongViec');
        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const filename = `Danh_sach_cong_viec_${dateStr}.xlsx`;
        window.XLSX.writeFile(workbook, filename);
        if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống ${filteredTasks.length} công việc ra tệp ${filename}!`);
        return;
      }

      // Fallback to Backend POST /api/export-excel
      const res = await fetch('/api/export-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: filteredTasks })
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Danh_sach_cong_viec.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();

      if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống file Excel cho ${filteredTasks.length} công việc!`);
    } catch (e) {
      console.error('Export Excel error:', e);
      if (addToast) addToast('danger', 'Lỗi xuất Excel', 'Không thể tạo file Excel. Vui lòng thử lại!');
    }
  };

  return (
    <div className="space-y-2">
      {/* Filter Toolbar (Structured 2-Row 5-Column Grid Layout) */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
        {/* ROW 1: 4 Filter Inputs (Tên CV, Số CV, Phòng ban, Người phụ trách) & Actions (Tìm kiếm, Đặt lại) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
          {/* Col 1: Tên công việc */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
              <i data-lucide="sliders-horizontal" className="w-3.5 h-3.5 text-blue-600"></i>
              <span>Tên công việc</span>
            </label>
            <input
              type="text"
              placeholder="Nhập tên công việc..."
              value={draftFilters.taskName}
              onChange={e => setDraftFilters({ ...draftFilters, taskName: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 2: Số công văn */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Số công văn</label>
            <input
              type="text"
              placeholder="Nhập số công văn..."
              value={draftFilters.docNo}
              onChange={e => setDraftFilters({ ...draftFilters, docNo: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 3: Phòng ban */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Phòng ban</label>
            <select
              value={draftFilters.department}
              disabled={isDeptRestricted}
              onChange={e => {
                if (isDeptRestricted) return;
                const selectedDept = e.target.value;
                setDraftFilters(prev => ({
                  ...prev,
                  department: selectedDept,
                  assignee: ''
                }));
              }}
              className={`form-select w-full ${isDeptRestricted ? 'bg-slate-100 opacity-90 cursor-not-allowed text-slate-700 font-semibold' : ''}`}
            >
              {!isDeptRestricted && <option value="">-- Tất cả phòng ban --</option>}
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Col 4: Người phụ trách (Searchable Dropdown) */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Người phụ trách</label>
            <SearchableSelect
              options={[
                { value: '', label: '-- Tất cả --' },
                ...(filteredEmployees?.map(e => ({
                  value: e.ho_ten,
                  label: e.ho_ten,
                  subtext: e.chuc_vu ? `${e.chuc_vu} - ${e.phong_ban || ''}` : e.phong_ban
                })) || [])
              ]}
              value={draftFilters.assignee}
              onChange={val => setDraftFilters({ ...draftFilters, assignee: val })}
              placeholder="-- Tất cả --"
              required={true}
            />
          </div>

          {/* Col 5: Row 1 Actions (Tìm kiếm & Đặt lại) */}
          <div className="flex items-center gap-2 w-full">
            <button
              onClick={handleSearch}
              className="flex-1 btn-primary text-xs h-[38px] font-semibold whitespace-nowrap shadow-xs justify-center"
              title="Thực hiện tìm kiếm"
            >
              <i data-lucide="search" className="w-3.5 h-3.5"></i> Tìm kiếm
            </button>
            <button
              onClick={handleReset}
              className="flex-1 btn-secondary text-xs h-[38px] font-medium text-slate-600 whitespace-nowrap justify-center"
              title="Đặt lại bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i> Đặt lại
            </button>
          </div>
        </div>

        {/* ROW 2: 4 Filter Inputs (Trạng thái, Đánh giá, Từ ngày, Đến ngày) & Actions (Thêm mới, Xuất Excel) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end pt-1 border-t border-slate-100">
          {/* Col 1: Trạng thái */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Trạng thái</label>
            <select
              value={draftFilters.status}
              onChange={e => setDraftFilters({ ...draftFilters, status: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Hoàn thành">Hoàn thành</option>
              <option value="Đang thực hiện">Đang thực hiện</option>
              <option value="Tạm dừng">Tạm dừng</option>
            </select>
          </div>

          {/* Col 2: Đánh giá */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đánh giá</label>
            <select
              value={draftFilters.rating}
              onChange={e => setDraftFilters({ ...draftFilters, rating: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Trước hạn">Trước hạn</option>
              <option value="Đúng hạn">Đúng hạn</option>
              <option value="Đến hạn">Đến hạn</option>
              <option value="Trễ hạn">Trễ hạn</option>
            </select>
          </div>

          {/* Col 3: Từ ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Từ ngày</label>
            <DateInput
              value={draftFilters.fromDate}
              onChange={val => setDraftFilters({ ...draftFilters, fromDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 4: Đến ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đến ngày</label>
            <DateInput
              value={draftFilters.toDate}
              onChange={val => setDraftFilters({ ...draftFilters, toDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 5: Row 2 Actions (Thêm mới & Xuất Excel) */}
          <div className="flex items-center gap-2 w-full">
            {!isViewOnly ? (
              <button onClick={onOpenAddTask} className="flex-1 btn-primary text-xs h-[38px] font-semibold shadow-xs justify-center">
                <i data-lucide="plus" className="w-3.5 h-3.5"></i> Thêm mới
              </button>
            ) : (
              <div className="flex-1"></div>
            )}
            <button onClick={handleExportExcel} className="flex-1 btn-success text-xs h-[38px] font-semibold shadow-xs justify-center hover:bg-emerald-700 transition-colors" title="Xuất danh sách công việc hiện tại ra file Excel (.xlsx)">
              <i data-lucide="file-spreadsheet" className="w-3.5 h-3.5"></i> Xuất Excel
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedTaskIds.length > 0 && !isViewOnly && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between animate-fadeIn">
          <span className="text-xs font-semibold text-blue-800">
            Đã chọn <strong className="text-blue-900">{selectedTaskIds.length}</strong> công việc
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onBulkComplete} className="btn-success h-8 text-xs">
              <i data-lucide="check-circle" className="w-3.5 h-3.5"></i> Hoàn thành
            </button>
            <button onClick={onBulkDelete} className="btn-secondary h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50">
              <i data-lucide="trash-2" className="w-3.5 h-3.5"></i> Xóa
            </button>
          </div>
        </div>
      )}

      {/* DESKTOP TABLE VIEW */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="custom-table w-full min-w-[1050px]">
            <thead>
              <tr>
                {!isViewOnly && (
                  <th className="w-9 text-center px-1">
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.length > 0 && selectedTaskIds.length === paginatedTasks.length}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-blue-600"
                    />
                  </th>
                )}
                <th className="w-10 text-center px-1">STT</th>
                <th className="w-28 text-left px-2 break-words">Số công văn</th>
                <th className="text-left px-2 min-w-[200px]">Tên công việc</th>
                <th className="w-36 text-left px-2 break-words">Phòng ban phụ trách</th>
                <th className="w-36 text-left px-2 break-words">Đơn vị / Người phối hợp</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Deadline</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Ngày hoàn thành</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Trạng thái</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Đánh giá</th>
                <th className="w-24 text-center px-1">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTasks.map((task, idx) => (
                <tr key={task.id} className={selectedTaskIds.includes(task.id) ? 'bg-blue-50/50' : ''}>
                  {!isViewOnly && (
                    <td className="text-center px-1">
                      <input
                        type="checkbox"
                        checked={selectedTaskIds.includes(task.id)}
                        onChange={() => toggleSelectTask(task.id)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                    </td>
                  )}
                  <td className="text-slate-400 font-mono text-[11px] text-center px-1">{(currentPage - 1) * pageSize + idx + 1}</td>
                  <td className="align-top text-xs px-2 py-2 w-28">
                    <div
                      className={`font-bold cursor-pointer hover:underline leading-tight break-words ${
                        isTaskOverdue(task) ? 'text-rose-600 font-extrabold' : 'text-blue-600'
                      }`}
                      onClick={() => onOpenDetail(task)}
                      title={task.so_cong_van}
                    >
                      {task.so_cong_van || '--'}
                    </div>
                    <div className="text-[10px] text-slate-400 font-normal mt-0.5 truncate" title={task.noi_ban_hanh}>
                      {task.noi_ban_hanh || 'UBND tỉnh'}
                    </div>
                  </td>
                  <td className="align-top py-2 px-2 text-xs font-medium text-slate-900 cursor-pointer hover:text-blue-600 min-w-[200px]" onClick={() => onOpenDetail(task)}>
                    <div className="line-clamp-2 leading-snug" title={task.ten_cong_viec}>
                      {task.ten_cong_viec}
                    </div>
                  </td>
                  <td className="align-top text-xs px-2 py-2 w-32">
                    <div className="text-[10px] text-slate-400 font-normal truncate" title={task.phong_ban}>
                      {task.phong_ban || 'Kinh tế'}
                    </div>
                    <div className="font-bold text-slate-800 text-xs mt-0.5 truncate" title={task.nguoi_phu_trach}>
                      {task.nguoi_phu_trach || 'Chưa phân công'}
                    </div>
                  </td>
                  <td className="align-top text-xs px-2 py-2 w-36">
                    <div className="text-xs font-medium text-slate-700 leading-tight line-clamp-2" title={task.don_vi_phoi_hop || ''}>
                      {task.don_vi_phoi_hop && task.don_vi_phoi_hop !== '--' ? task.don_vi_phoi_hop : ''}
                    </div>
                  </td>
                  <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-24 whitespace-nowrap">{formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : ''}</td>
                  <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-28 whitespace-nowrap">{formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : ''}</td>
                  <td className="align-top text-center py-2 px-1.5 w-28 whitespace-nowrap"><StatusBadge status={task.trang_thai} /></td>
                  <td className="align-top text-center py-2 px-1.5 w-24 whitespace-nowrap"><RatingBadge task={task} rating={calculateEvaluation(task)} /></td>
                  <td className="align-top text-center py-2 px-1 w-24 whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1.5 opacity-100 visible">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(task)}
                        className="p-1.5 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-200/80 bg-slate-100 border border-slate-200 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                        title="Xem chi tiết"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                          <circle cx="12" cy="12" r="3"></circle>
                        </svg>
                      </button>
                      {!isViewOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenEditTask(task)}
                            className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-100/80 bg-blue-50 border border-blue-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                            title="Chỉnh sửa thông tin công việc"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 20h9"></path>
                              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                            </svg>
                          </button>
                          {canDeleteTask(task, isAdmin) ? (
                            <button
                              type="button"
                              onClick={() => onConfirmDelete(task.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-100/80 bg-rose-50 border border-rose-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                              title="Xóa công việc"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                              </svg>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-lg text-slate-300 bg-slate-100 border border-slate-200 cursor-not-allowed opacity-40 inline-flex items-center justify-center"
                              title="Công việc đã hoàn thành: Chỉ Admin mới có quyền xóa"
                            >
                              <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                              </svg>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="form-select h-8 text-xs py-0">
              <option value={10}>10 dòng</option>
              <option value={25}>25 dòng</option>
              <option value={50}>50 dòng</option>
            </select>
            <span>/ Tổng {filteredTasks.length} dòng</span>
          </div>

          <div className="flex items-center gap-1">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-left" className="w-4 h-4"></i>
            </button>
            <span className="px-3 py-1 font-semibold text-slate-700">Trang {currentPage} / {totalPages}</span>
            <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-right" className="w-4 h-4"></i>
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE CARD LIST VIEW (360px - 430px Optimized) */}
      <div className="block md:hidden space-y-3">
        {paginatedTasks.map(task => (
          <div key={task.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
              }`}>
                {task.so_cong_van}
              </span>
              <StatusBadge status={task.trang_thai} />
            </div>

            <h4 onClick={() => onOpenDetail(task)} className="font-bold text-slate-900 text-sm leading-snug cursor-pointer active:text-blue-600">
              {task.ten_cong_viec}
            </h4>

            <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
              <div>
                <span className="block text-[10px] text-slate-400 uppercase font-semibold">Người phụ trách</span>
                <span className="font-medium text-slate-700">{task.nguoi_phu_trach || 'Chưa phân công'}</span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase font-semibold">
                  {formatDate(task.ngay_hoan_thanh) !== '--' ? 'Deadline / Hoàn thành' : 'Deadline'}
                </span>
                <span className="font-mono text-slate-700">
                  {formatDate(task.ngay_hoan_thanh) !== '--'
                    ? `${formatDate(task.deadline)} (Hoàn thành: ${formatDate(task.ngay_hoan_thanh)})`
                    : formatDate(task.deadline)}
                </span>
              </div>
            </div>

            {/* Progress Bar simulation */}
            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full ${task.trang_thai === 'Hoàn thành' ? 'bg-emerald-500' : task.trang_thai === 'Đang thực hiện' ? 'bg-blue-500' : 'bg-amber-500'}`}
                style={{ width: task.trang_thai === 'Hoàn thành' ? '100%' : task.trang_thai === 'Đang thực hiện' ? '50%' : '20%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <RatingBadge task={task} rating={calculateEvaluation(task)} />
              <div className="flex items-center gap-2">
                <button onClick={() => onOpenDetail(task)} className="btn-secondary h-8 px-2.5 text-xs">Chi tiết</button>
                {!isViewOnly && (
                  <button onClick={() => onOpenEditTask(task)} className="btn-primary h-8 px-2.5 text-xs">Sửa</button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  if (status === 'Hoàn thành') {
    return <span className="badge badge-completed"><span className="badge-dot"></span>Hoàn thành</span>;
  }
  if (status === 'Đang thực hiện') {
    return <span className="badge badge-progress"><span className="badge-dot"></span>Đang thực hiện</span>;
  }
  if (status === 'Quá hạn') {
    return <span className="badge badge-overdue"><span className="badge-dot"></span>Quá hạn</span>;
  }
  if (status === 'Tạm dừng') {
    return <span className="badge badge-paused"><span className="badge-dot"></span>Tạm dừng</span>;
  }
  return <span className="badge badge-canceled"><span className="badge-dot"></span>{status}</span>;
}

function RatingBadge({ rating, task }) {
  const evalVal = task ? calculateEvaluation(task) : (rating || '');
  if (evalVal === 'Trước hạn') return <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">Trước hạn</span>;
  if (evalVal === 'Đúng hạn') return <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">Đúng hạn</span>;
  if (evalVal === 'Đến hạn') return <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">Đến hạn</span>;
  if (evalVal === 'Trễ hạn') return <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded">Trễ hạn</span>;
  if (evalVal === 'Tốt') return <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">Trước hạn</span>;
  if (evalVal === 'Hoàn Thành Trễ hạn') return <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded">Trễ hạn</span>;
  return null;
}

// ----------------------------------------------------------------------
// 7. MODAL: THÊM CÔNG VIỆC
// ----------------------------------------------------------------------
function AddTaskModal({ categories, employees, defaultDepartment = '', onClose, onSubmit }) {
  const agencyList = useMemo(() => {
    const defaults = [
      'UBND tỉnh',
      'Sở Tài Chính',
      'Sở Nông nghiệp và PTNT',
      'Chi cục Thủy lợi',
      'Sở Xây dựng',
      'Văn phòng UBND',
      'Sở Công Thương'
    ];
    const catList = categories?.agencies || [];
    return Array.from(new Set([...defaults, ...catList]));
  }, [categories]);

  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  const [formData, setFormData] = useState(() => {
    const initialDept = (defaultDepartment && defaultDepartment !== 'ALL') ? defaultDepartment : (departmentList[0] || 'Phòng Kinh tế');
    return {
      noi_ban_hanh: agencyList[0] || 'UBND tỉnh',
      so_cong_van: '',
      ten_cong_viec: '',
      mo_ta: '',
      phong_ban: initialDept,
      nguoi_phu_trach: '',
      don_vi_phoi_hop: '',
      ngay_tao: formatDate(new Date()),
      deadline: '',
      ket_qua: ''
    };
  });

  // Dependent Employee list filtered by selected Department in AddTaskModal (only active employees with status "Đang làm việc")
  const filteredEmployees = useMemo(() => {
    const allEmps = (employees && Array.isArray(employees) && employees.length > 0) ? employees : (window.INITIAL_EMPLOYEES || []);
    const activeEmps = allEmps.filter(emp => isEmployeeActive(emp));
    if (!formData.phong_ban || formData.phong_ban.trim() === '') {
      return activeEmps;
    }
    return activeEmps.filter(emp => emp.phong_ban === formData.phong_ban);
  }, [employees, formData.phong_ban]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <h3 className="font-bold text-slate-900 text-base">Thêm mới Công việc</h3>
          <button onClick={onClose} disabled={isSubmitting} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Nơi ban hành (Dropdown) & Số công văn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={agencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành..."
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số công văn *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 102/UBND-KT"
                  value={formData.so_cong_van}
                  onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                  className="form-input"
                  required
                />
              </div>
            </div>

            {/* Block 2: Tên công việc / Trích yếu (Textarea) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc / Trích yếu *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả nội dung (Single-line Input) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả nội dung</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 2: Phòng ban & Người phụ trách (Dependent Dropdown) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban *</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => {
                    const selectedDept = e.target.value;
                    setFormData(prev => ({
                      ...prev,
                      phong_ban: selectedDept,
                      nguoi_phu_trach: ''
                    }));
                  }}
                  className="form-select"
                >
                  {departmentList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người phụ trách *</label>
                <SearchableSelect
                  options={filteredEmployees?.map(emp => ({
                    value: emp.ho_ten,
                    label: emp.ho_ten,
                    subtext: emp.chuc_vu ? `${emp.chuc_vu} - ${emp.phong_ban || ''}` : emp.phong_ban
                  })) || []}
                  value={formData.nguoi_phu_trach}
                  onChange={val => setFormData({ ...formData, nguoi_phu_trach: val })}
                  placeholder="-- Chọn hoặc tìm Người phụ trách --"
                  required={false}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị / Người phối hợp</label>
              <input
                type="text"
                placeholder="Ví dụ: Phòng VH-XH, Chi cục Thủy lợi, Nguyễn Văn A..."
                value={formData.don_vi_phoi_hop}
                onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo / Ban hành</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline hoàn thành</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 4: Sản phẩm / Kết quả ban hành (Textarea) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sản phẩm / Kết quả ban hành</label>
              <textarea
                rows={3}
                placeholder="Nhập sản phẩm hoặc kết quả xử lý ban hành..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[140px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu công việc</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// 8. MODAL: CHỈNH SỬA THÔNG TIN CÔNG VIỆC
// ----------------------------------------------------------------------
function EditTaskModal({ task, categories, employees, onClose, onSubmit }) {
  const agencyList = useMemo(() => {
    const defaults = [
      'UBND tỉnh',
      'Sở Tài Chính',
      'Sở Nông nghiệp và PTNT',
      'Chi cục Thủy lợi',
      'Sở Xây dựng',
      'Văn phòng UBND',
      'Sở Công Thương'
    ];
    const catList = categories?.agencies || [];
    const set = new Set([...defaults, ...catList]);
    if (task.noi_ban_hanh && task.noi_ban_hanh.trim() !== '') {
      set.add(task.noi_ban_hanh.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const departmentList = useMemo(() => {
    let catDepts = (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0)
      ? categories.departments
      : (window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị']);
    const set = new Set(catDepts.map(d => String(d || '').trim()).filter(Boolean));
    if (task.phong_ban && task.phong_ban.trim() !== '') {
      set.add(task.phong_ban.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const [formData, setFormData] = useState({
    id: task.id,
    excel_row: task.excel_row || null,
    noi_ban_hanh: task.noi_ban_hanh || agencyList[0] || 'UBND tỉnh',
    so_cong_van: task.so_cong_van || '',
    ten_cong_viec: task.ten_cong_viec || '',
    mo_ta: task.mo_ta || '',
    phong_ban: task.phong_ban || departmentList[0] || 'Phòng Kinh tế',
    nguoi_phu_trach: task.nguoi_phu_trach || '',
    don_vi_phoi_hop: task.don_vi_phoi_hop || '',
    ngay_tao: formatDate(task.ngay_tao) !== '--' ? formatDate(task.ngay_tao) : (task.ngay_tao || ''),
    deadline: formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : (task.deadline || ''),
    ngay_hoan_thanh: formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : (task.ngay_hoan_thanh || ''),
    trang_thai: task.trang_thai || 'Đang thực hiện',
    ket_qua: task.ket_qua || '',
    ghi_chu: task.ghi_chu || '',
    danh_gia: task.danh_gia || ''
  });

  // Dependent Employee list filtered by selected Department in EditTaskModal (only active employees with status "Đang làm việc")
  const filteredEmployees = useMemo(() => {
    const allEmps = (employees && Array.isArray(employees) && employees.length > 0) ? employees : (window.INITIAL_EMPLOYEES || []);
    const activeEmps = allEmps.filter(emp => isEmployeeActive(emp));
    if (!formData.phong_ban || formData.phong_ban.trim() === '') {
      return activeEmps;
    }
    return activeEmps.filter(emp => emp.phong_ban === formData.phong_ban);
  }, [employees, formData.phong_ban]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    if (formData.trang_thai === 'Hoàn thành') {
      if (!formData.ngay_hoan_thanh || !formData.ngay_hoan_thanh.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Ngày hoàn thành thực tế!');
        return;
      }
      if (!formData.ket_qua || !formData.ket_qua.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Sản phẩm / Kết quả ban hành!');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Chỉnh sửa thông tin công việc</h3>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded mt-1 inline-block">
              Mã CV #{task.id} - {task.so_cong_van || 'Chưa có số CV'}
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Nơi ban hành (Dropdown) & Số công văn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={agencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành..."
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số công văn *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 102/UBND-KT"
                  value={formData.so_cong_van}
                  onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                  className="form-input"
                  required
                />
              </div>
            </div>

            {/* Block 2: Tên công việc / Trích yếu (Textarea) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc / Trích yếu *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả nội dung (Single-line Input) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả nội dung</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 2: Phòng ban & Người phụ trách (Dependent Dropdown) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban *</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => {
                    const selectedDept = e.target.value;
                    setFormData(prev => {
                      const isAssigneeValid = (employees || []).some(emp => emp.phong_ban === selectedDept && emp.ho_ten === prev.nguoi_phu_trach && isEmployeeActive(emp));
                      return {
                        ...prev,
                        phong_ban: selectedDept,
                        nguoi_phu_trach: isAssigneeValid ? prev.nguoi_phu_trach : ''
                      };
                    });
                  }}
                  className="form-select"
                >
                  {departmentList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người phụ trách *</label>
                <SearchableSelect
                  options={filteredEmployees?.map(emp => ({
                    value: emp.ho_ten,
                    label: emp.ho_ten,
                    subtext: emp.chuc_vu ? `${emp.chuc_vu} - ${emp.phong_ban || ''}` : emp.phong_ban
                  })) || []}
                  value={formData.nguoi_phu_trach}
                  onChange={val => setFormData({ ...formData, nguoi_phu_trach: val })}
                  placeholder="-- Chọn hoặc tìm Người phụ trách --"
                  required={false}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị / Người phối hợp</label>
              <input
                type="text"
                placeholder="Ví dụ: Phòng VH-XH, Chi cục Thủy lợi, Nguyễn Văn A..."
                value={formData.don_vi_phoi_hop}
                onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo / Ban hành</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline hoàn thành</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Grid 4: Trạng thái & Ngày hoàn thành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái công việc *</label>
                <select
                  value={formData.trang_thai}
                  onChange={e => setFormData({ ...formData, trang_thai: e.target.value })}
                  className="form-select"
                >
                  <option value="Đang thực hiện">Đang thực hiện</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                  <option value="Quá hạn">Quá hạn</option>
                  <option value="Tạm dừng">Tạm dừng</option>
                  <option value="Hủy">Hủy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày hoàn thành thực tế {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
                </label>
                <DateInput
                  value={formData.ngay_hoan_thanh}
                  onChange={val => setFormData({ ...formData, ngay_hoan_thanh: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 5: Sản phẩm / Kết quả ban hành (Textarea) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sản phẩm / Kết quả ban hành {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
              </label>
              <textarea
                rows={3}
                placeholder="Ví dụ: Báo cáo số 45/BC-STC..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[150px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu thay đổi...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu thay đổi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// 9. MODAL: CHI TIẾT CÔNG VIỆC
// ----------------------------------------------------------------------
function TaskDetailModal({ task, isViewOnly, onClose, onOpenEditTask, onOpenPrintSubmission }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl">
        <div className="modal-header">
          <div>
            <span className={`text-xs font-bold px-2 py-0.5 rounded ${
              isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
            }`}>{task.so_cong_van}</span>
            <h3 className="font-bold text-slate-900 text-base mt-1">{task.ten_cong_viec}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <div className="modal-body space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/60 text-xs">
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Nơi ban hành</span>
              <span className="font-medium text-slate-800">{task.noi_ban_hanh}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Người phụ trách</span>
              <span className="font-medium text-slate-800">{task.nguoi_phu_trach || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đơn vị / Người phối hợp</span>
              <span className="font-medium text-slate-800">{task.don_vi_phoi_hop || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Trạng thái</span>
              <StatusBadge status={task.trang_thai} />
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày tạo</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_tao)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Deadline</span>
              <span className="font-mono text-slate-700">{formatDate(task.deadline)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày hoàn thành</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_hoan_thanh)}</span>
            </div>
          </div>

          {/* Description */}
          {task.mo_ta && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-2">Mô tả nội dung</h4>
              <p className="text-sm text-slate-600 bg-white p-3 rounded-xl border border-slate-200">{task.mo_ta}</p>
            </div>
          )}

          {/* Timeline of Updates */}
          <div>
            <h4 className="text-xs font-bold text-slate-700 uppercase mb-3">Lịch sử & Timeline xử lý</h4>
            <div className="space-y-3 pl-4 border-l-2 border-slate-200 text-xs">
              <div className="relative">
                <div className="absolute -left-[21px] top-0 w-3.5 h-3.5 rounded-full bg-blue-600 ring-4 ring-white"></div>
                <div className="font-semibold text-slate-800">Khởi tạo công việc</div>
                <div className="text-slate-400">Tạo ngày {formatDate(task.ngay_tao)} bởi Văn thư Phòng</div>
              </div>
              <div className="relative">
                <div className="absolute -left-[21px] top-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-4 ring-white"></div>
                <div className="font-semibold text-slate-800">Cập nhật tiến độ gần nhất</div>
                <div className="text-slate-500">Trạng thái: <strong>{task.trang_thai}</strong> - Sản phẩm: {task.ket_qua || 'Chưa có sản phẩm'}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer flex items-center justify-between">
          {onOpenPrintSubmission && (
            <button
              type="button"
              onClick={() => onOpenPrintSubmission(task)}
              className="btn-secondary text-xs text-blue-700 border-blue-200 bg-blue-50/80 hover:bg-blue-100 font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <i data-lucide="file-text" className="w-4 h-4"></i> In phiếu trình
            </button>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Đóng
            </button>
            {!isViewOnly && (
              <button type="button" onClick={() => onOpenEditTask(task)} className="btn-primary text-xs">
                <i data-lucide="edit-3" className="w-4 h-4"></i> Chỉnh sửa thông tin
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// SUBMISSION PRINT MODAL (PHIẾU TRÌNH GIẢI QUYẾT CÔNG VIỆC CHUẨN A4)
// ----------------------------------------------------------------------
function SubmissionPrintModal({ task, onClose, addToast }) {
  if (!task) return null;

  const a4PageRef = useRef(null);

  const getTodayVietnameseDate = () => {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = now.getFullYear();
    return `Định Mỹ, ngày ${d} tháng ${m} năm ${y}`;
  };

  const phongBanName = (task.phong_ban || 'Kinh tế').toUpperCase();
  const todayDateStr = getTodayVietnameseDate();

  // Dynamic initial fillings
  const defaultKinhGui = 'Lãnh đạo UBND xã Định Mỹ';

  const defaultVanDeTrinh = task.ten_cong_viec
    ? `V/v ${task.ten_cong_viec}`
    : 'V/v góp ý dự thảo Kế hoạch Đào tạo nâng cao chất lượng lao động ngành nông nghiệp, hình thành lực lượng nông dân số, nông dân chuyên nghiệp và đội ngũ quản trị hợp tác xã hiện đại giai đoạn 2026-2030 trên địa bàn tỉnh An Giang.';

  const defaultCanCu = (() => {
    const soCV = task.so_cong_van ? `Công văn số ${task.so_cong_van}` : 'Công văn số 9959/SNNMT-CCPTNTQLCL';
    const dateStr = formatDate(task.ngay_tao) !== '--' ? ` ngày ${formatDate(task.ngay_tao)}` : ' ngày 14 tháng 8 năm 2026';
    const noiBanHanhStr = (task.noi_ban_hanh && task.noi_ban_hanh !== '--') ? ` của ${task.noi_ban_hanh}` : ' của Sở Nông nghiệp và Môi trường tỉnh An Giang';
    const noiDungStr = (task.mo_ta || task.ten_cong_viec) ? ` v/v ${task.mo_ta || task.ten_cong_viec}` : '';
    return `Thực hiện theo ${soCV}${dateStr}${noiBanHanhStr}${noiDungStr}.`;
  })();

  const defaultTheLoai = 'Công văn';
  const defaultNoiDungVB = task.mo_ta || task.ten_cong_viec || 'góp ý dự thảo Kế hoạch Đào tạo nâng cao chất lượng lao động...';
  const defaultNoiNhan = (task.noi_ban_hanh && task.noi_ban_hanh !== '--') ? task.noi_ban_hanh : (task.noi_ban_hanh || 'Sở Nông nghiệp và Môi trường tỉnh An Giang');
  const defaultNguoiTrinh = task.nguoi_phu_trach || 'Trần Quốc Phong';

  const handlePrint = () => {
    try {
      const pageNode = a4PageRef.current;
      if (!pageNode) {
        window.print();
        return;
      }

      const printHtml = `
        <!DOCTYPE html>
        <html lang="vi">
        <head>
          <meta charset="UTF-8">
          <title>Phiếu trình giải quyết công việc</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 10mm 15mm 10mm 15mm;
            }
            body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              font-family: "Times New Roman", Times, serif;
              font-size: 13pt;
              line-height: 1.35;
              color: #000000;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .a4-page {
              width: 100%;
              min-height: auto;
              padding: 0;
              margin: 0;
              box-shadow: none;
              font-family: "Times New Roman", Times, serif;
              font-size: 13pt;
              line-height: 1.35;
              color: #000000;
            }
            .header-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 15px;
            }
            .header-table td {
              vertical-align: top;
              width: 50%;
              text-align: center;
            }
            .unit-name {
              font-weight: bold;
              font-size: 12pt;
            }
            .nation-title {
              font-weight: bold;
              font-size: 12pt;
              white-space: nowrap;
            }
            .date-text {
              font-style: italic;
              font-size: 12pt;
              margin-top: 4px;
              white-space: nowrap;
            }
            .main-title {
              text-align: center;
              font-weight: bold;
              font-size: 15pt;
              margin: 20px 0 10px 0;
              text-transform: uppercase;
            }
            .recipient-line {
              font-weight: bold;
              margin-bottom: 12px;
              font-size: 13pt;
              text-align: center;
            }
            .issue-section {
              margin-bottom: 15px;
              text-align: justify;
            }
            .content-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 5px;
              margin-bottom: 20px;
            }
            .content-table th, .content-table td {
              border: 1px solid #000000;
              padding: 10px 12px;
              vertical-align: top;
            }
            .content-table th {
              text-align: center;
              font-weight: bold;
              background-color: #f5f5f5;
              font-size: 12pt;
            }
            .signature-box {
              text-align: center;
              margin-top: 10px;
            }
            .signature-title {
              font-weight: bold;
              font-size: 12pt;
            }
            .signature-subtitle {
              font-style: italic;
              font-size: 11pt;
              margin-bottom: 50px;
            }
            .signature-name {
              font-weight: bold;
              font-size: 12pt;
              text-transform: uppercase;
            }
            [contenteditable="true"] {
              outline: none !important;
              background-color: transparent !important;
            }
          </style>
        </head>
        <body>
          ${pageNode.outerHTML.replace(/contenteditable="true"/gi, '').replace(/contenteditable="false"/gi, '')}
        </body>
        </html>
      `;

      let iframe = document.getElementById('print-a4-iframe');
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'print-a4-iframe';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.visibility = 'hidden';
        document.body.appendChild(iframe);
      }

      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(printHtml);
      doc.close();

      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      }, 250);
    } catch (err) {
      console.error('Lỗi in phiếu:', err);
      window.print();
    }
  };

  const handleExportWord = () => {
    try {
      const pageNode = a4PageRef.current;
      let bodyHtml = pageNode ? pageNode.outerHTML : '';
      
      // Remove contenteditable attributes for clean Word document
      bodyHtml = bodyHtml
        .replace(/contenteditable="true"/gi, '')
        .replace(/contenteditable="false"/gi, '');

      const htmlContent = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office'
              xmlns:w='urn:schemas-microsoft-com:office:word'
              xmlns:m='http://schemas.microsoft.com/office/2004/12/omml'
              xmlns='http://www.w3.org/TR/REC-html40'>
        <head>
          <meta charset='utf-8'>
          <title>Phiếu trình giải quyết công việc</title>
          <!--[if gte mso 9]>
          <xml>
            <w:WordDocument>
              <w:View>Print</w:View>
              <w:Zoom>100</w:Zoom>
              <w:DoNotOptimizeForBrowser/>
            </w:WordDocument>
          </xml>
          <![endif]-->
          <style>
            @page Section1 {
              size: 210mm 297mm;
              margin: 15mm 15mm 15mm 20mm;
              mso-header-margin: 36pt;
              mso-footer-margin: 36pt;
              mso-paper-source: 0;
            }
            div.Section1 {
              page: Section1;
            }
            body {
              font-family: 'Times New Roman', Times, serif;
              font-size: 13pt;
              line-height: 1.35;
              color: #000000;
              background-color: #ffffff;
            }
            .a4-page {
              width: 100%;
              padding: 0;
              margin: 0;
              font-family: 'Times New Roman', Times, serif;
              font-size: 13pt;
              line-height: 1.35;
              color: #000000;
            }
            .header-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 15px;
            }
            .header-table td {
              vertical-align: top;
              width: 50%;
              text-align: center;
            }
            .unit-name {
              font-weight: bold;
              font-size: 12pt;
            }
            .nation-title {
              font-weight: bold;
              font-size: 12pt;
              white-space: nowrap;
            }
            .date-text {
              font-style: italic;
              font-size: 12pt;
              margin-top: 4px;
              white-space: nowrap;
            }
            .main-title {
              text-align: center;
              font-weight: bold;
              font-size: 15pt;
              margin: 20px 0 10px 0;
              text-transform: uppercase;
            }
            .recipient-line {
              font-weight: bold;
              margin-bottom: 12px;
              font-size: 13pt;
              text-align: center;
            }
            .issue-section {
              margin-bottom: 15px;
              text-align: justify;
            }
            .content-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 5px;
              margin-bottom: 20px;
            }
            .content-table th, .content-table td {
              border: 1px solid #000000;
              padding: 10px 12px;
              vertical-align: top;
            }
            .content-table th {
              text-align: center;
              font-weight: bold;
              background-color: #f5f5f5;
              font-size: 12pt;
            }
            .signature-box {
              text-align: center;
              margin-top: 10px;
            }
            .signature-title {
              font-weight: bold;
              font-size: 12pt;
            }
            .signature-subtitle {
              font-style: italic;
              font-size: 11pt;
              margin-bottom: 50px;
            }
            .signature-name {
              font-weight: bold;
              font-size: 12pt;
              text-transform: uppercase;
            }
          </style>
        </head>
        <body>
          <div class="Section1">
            ${bodyHtml}
          </div>
        </body>
        </html>
      `;

      const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const cleanSoCV = (task.so_cong_van || `Task_${task.id}`).replace(/[\/\\]/g, '_');
      a.download = `Phieu_trinh_${cleanSoCV}.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (addToast) addToast('success', 'Xuất Word', 'Đã tải xuống tệp Phiếu trình (.doc)');
    } catch (err) {
      console.error('Lỗi xuất Word:', err);
      if (addToast) addToast('danger', 'Lỗi xuất Word', 'Không thể tạo file Word: ' + err.message);
    }
  };

  return (
    <div className="modal-backdrop overflow-y-auto py-6">
      <div className="modal-content max-w-5xl bg-slate-900/90 p-0 overflow-hidden shadow-2xl my-auto rounded-2xl border border-slate-700">
        {/* Top Action Bar */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between no-print border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <Icon name="file-text" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                Soạn thảo & In Phiếu trình giải quyết công việc
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Chuẩn A4</span>
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
            >
              <Icon name="printer" className="w-4 h-4" /> In phiếu
            </button>
            <button
              type="button"
              onClick={handleExportWord}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
            >
              <Icon name="download" className="w-4 h-4" /> Xuất Word (.doc)
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
              <Icon name="x" className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Editable A4 Sheet Container */}
        <div className="p-4 md:p-8 overflow-y-auto max-h-[82vh] bg-slate-900/60 flex justify-center">
          <div className="a4-page shadow-2xl" ref={a4PageRef}>
            {/* Phần Quốc hiệu & Tên cơ quan */}
            <table className="header-table">
              <tbody>
                <tr>
                  <td>
                    <div className="unit-name" contentEditable={true} suppressContentEditableWarning={true}>
                      UBND XÃ ĐỊNH MỸ
                    </div>
                    <div style={{ fontWeight: 'bold', textDecoration: 'underline' }} contentEditable={true} suppressContentEditableWarning={true}>
                      PHÒNG {phongBanName}
                    </div>
                  </td>
                  <td>
                    <div className="nation-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                    <div style={{ fontWeight: 'bold', fontSize: '12pt', textDecoration: 'underline' }} contentEditable={true} suppressContentEditableWarning={true}>
                      Độc lập - Tự do - Hạnh phúc
                    </div>
                    <div className="date-text" contentEditable={true} suppressContentEditableWarning={true}>
                      {todayDateStr}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Tiêu đề phiếu trình */}
            <div className="main-title">PHIẾU TRÌNH GIẢI QUYẾT CÔNG VIỆC</div>

            <div className="recipient-line">
              Kính gửi: <span contentEditable={true} suppressContentEditableWarning={true} style={{ fontWeight: 'normal' }}>{defaultKinhGui}</span>
            </div>

            {/* Vấn đề trình */}
            <div className="issue-section">
              <b>* Vấn đề trình:</b> <span contentEditable={true} suppressContentEditableWarning={true}>{defaultVanDeTrinh}</span>
            </div>

            {/* Bảng nội dung và ý kiến bung rộng */}
            <table className="content-table">
              <thead>
                <tr>
                  <th style={{ width: '58%' }}>NỘI DUNG</th>
                  <th style={{ width: '42%' }}>Ý KIẾN CỦA VĂN PHÒNG HĐND VÀ UBND</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ textAlign: 'justify' }}>
                    <div style={{ marginBottom: '10px', textAlign: 'justify' }} contentEditable={true} suppressContentEditableWarning={true}>
                      <b>- Căn cứ:</b> {defaultCanCu}
                    </div>
                    <div style={{ marginBottom: '10px', textAlign: 'justify' }} contentEditable={true} suppressContentEditableWarning={true}>
                      <b>- Thể loại văn bản:</b> {defaultTheLoai}
                    </div>
                    <div style={{ marginBottom: '10px', textAlign: 'justify' }} contentEditable={true} suppressContentEditableWarning={true}>
                      <b>- Nội dung văn bản:</b> {defaultNoiDungVB}
                    </div>
                    <div style={{ textAlign: 'justify' }} contentEditable={true} suppressContentEditableWarning={true}>
                      <b>- Nơi nhận:</b> {defaultNoiNhan}
                    </div>
                  </td>
                  <td>
                    {/* Ý kiến văn phòng (các dòng dấu chấm phía trên) */}
                    <div style={{ marginBottom: '25px', lineHeight: '1.8' }} contentEditable={true} suppressContentEditableWarning={true}>
                      ..................................................<br />
                      ..................................................<br />
                      ..................................................<br />
                      ..................................................
                    </div>
                    
                    {/* Ngày tháng năm & Ý kiến lãnh đạo UBND xã */}
                    <div style={{ textAlign: 'center', fontStyle: 'italic', marginBottom: '15px', whiteSpace: 'nowrap' }} contentEditable={true} suppressContentEditableWarning={true}>
                      Định Mỹ, ngày ... tháng ... năm 2026
                    </div>
                    <div style={{ textAlign: 'center', fontWeight: 'bold', marginBottom: '40px' }} contentEditable={true} suppressContentEditableWarning={true}>
                      Ý KIẾN CỦA LÃNH ĐẠO UBND XÃ
                    </div>
                    <div style={{ textAlign: 'center' }} contentEditable={true} suppressContentEditableWarning={true}>
                      ..................................................
                    </div>
                  </td>
                </tr>
                <tr>
                  <td colSpan="2" style={{ backgroundColor: '#fbfbfb' }}>
                    <div style={{ fontWeight: 'bold', textAlign: 'center', marginBottom: '8px' }} contentEditable={true} suppressContentEditableWarning={true}>
                      ĐỀ XUẤT CỦA CƠ QUAN TRÌNH (NGƯỜI TRÌNH)
                    </div>
                    <div style={{ textAlign: 'center', marginBottom: '15px' }} contentEditable={true} suppressContentEditableWarning={true}>
                      Kính trình lãnh đạo UBND xã ký phát hành Công văn trên.
                    </div>
                    <div className="signature-box">
                      <div className="signature-title" contentEditable={true} suppressContentEditableWarning={true}>Lãnh đạo phòng, đơn vị/người trình</div>
                      <div className="signature-subtitle" contentEditable={true} suppressContentEditableWarning={true}>(Ký tên, ghi rõ họ tên)</div>
                      <div style={{ height: '40px' }}></div>
                      <div className="signature-name" contentEditable={true} suppressContentEditableWarning={true}>{defaultNguoiTrinh}</div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer controls */}
        <div className="bg-slate-900 p-4 border-t border-slate-800 flex items-center justify-between no-print">
          <span className="text-xs text-slate-400 font-sans flex items-center gap-2">
            <span>Mã công việc: <strong className="text-slate-200">#{task.id}</strong></span>
            <span>•</span>
            <span>Số CV: <strong className="text-blue-400">{task.so_cong_van || '--'}</strong></span>
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3.5 py-1.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer">
              Hủy / Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LEADERSHIP TASKS VIEW (CÔNG VIỆC LÃNH ĐẠO GIAO PHÒNG BAN)
// ----------------------------------------------------------------------
function LeadershipTasksView({
  tasks,
  user,
  selectedTaskIds,
  setSelectedTaskIds,
  onOpenAddTask,
  onOpenEditTask,
  onOpenDetail,
  onConfirmDelete,
  onBulkDelete,
  onBulkComplete,
  categories,
  isViewOnly,
  addToast
}) {
  const isAdmin = user?.role === 'ADMIN';
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const userDept = user?.department || '';
  const isDeptRestricted = !hasAllDeptAccess && userDept && userDept !== 'ALL';

  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  const activeLeadersList = useMemo(() => {
    const raw = categories?.leaders || [];
    const active = raw.filter(item => {
      if (typeof item === 'object' && item !== null) {
        return item.status !== 'Ẩn';
      }
      return true;
    }).map(item => (typeof item === 'object' ? item.name : item)).filter(Boolean);
    if (active.length > 0) return active;
    return ['BT - Trần Thanh Hải', 'CT - Lê Hiền Hoà', 'PCT - Hồ Văn Quí', 'PCT - Huỳnh Ngọc Danh'];
  }, [categories]);

  const [draftFilters, setDraftFilters] = useState(() => ({
    taskName: '',
    docNo: '',
    leader: '',
    department: isDeptRestricted ? userDept : '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  }));

  useEffect(() => {
    if (isDeptRestricted) {
      setDraftFilters(prev => ({ ...prev, department: userDept }));
      setActiveFilters(prev => ({ ...prev, department: userDept }));
    }
  }, [isDeptRestricted, userDept]);

  const [activeFilters, setActiveFilters] = useState(() => ({
    taskName: '',
    docNo: '',
    leader: '',
    department: isDeptRestricted ? userDept : '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  }));

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState('id');
  const [sortOrder, setSortOrder] = useState('desc');

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const handleSearch = () => {
    setActiveFilters({ ...draftFilters });
    setCurrentPage(1);
  };

  const handleReset = () => {
    const emptyFilters = {
      taskName: '',
      docNo: '',
      leader: '',
      department: isDeptRestricted ? userDept : '',
      status: '',
      rating: '',
      fromDate: '',
      toDate: ''
    };
    setDraftFilters(emptyFilters);
    setActiveFilters(emptyFilters);
    setCurrentPage(1);
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      // 1. Tên công việc
      if (activeFilters.taskName && activeFilters.taskName.trim() !== '') {
        const q = activeFilters.taskName.trim().toLowerCase();
        if (!task.ten_cong_viec || !task.ten_cong_viec.toLowerCase().includes(q)) return false;
      }

      // 2. Số công văn
      if (activeFilters.docNo && activeFilters.docNo.trim() !== '') {
        const q = activeFilters.docNo.trim().toLowerCase();
        if (!task.so_cong_van || !task.so_cong_van.toLowerCase().includes(q)) return false;
      }

      // 2.1 Lãnh đạo giao
      if (activeFilters.leader && activeFilters.leader.trim() !== '') {
        const targetLeader = activeFilters.leader.trim().toLowerCase();
        const taskLeader = (task.lanh_dao || '').trim().toLowerCase();
        if (!taskLeader || (taskLeader !== targetLeader && !taskLeader.includes(targetLeader) && !targetLeader.includes(taskLeader))) {
          return false;
        }
      }

      // 3. Phòng ban
      if (activeFilters.department && activeFilters.department.trim() !== '') {
        if (!task.phong_ban || task.phong_ban.trim() !== activeFilters.department.trim()) return false;
      }

      // 4. Từ ngày -> Đến ngày (task.ngay_tao)
      const fromTime = activeFilters.fromDate ? parseDateToTimestamp(activeFilters.fromDate) : 0;
      const toTime = activeFilters.toDate ? parseDateToTimestamp(activeFilters.toDate) : 0;

      if (fromTime > 0 || toTime > 0) {
        const taskTime = parseDateToTimestamp(task.ngay_tao);
        if (taskTime === 0) return false;
        if (fromTime > 0 && taskTime < fromTime) return false;
        if (toTime > 0 && taskTime > (toTime + 86400000 - 1)) return false;
      }

      // 5. Trạng thái
      if (activeFilters.status && task.trang_thai !== activeFilters.status) {
        return false;
      }

      // 6. Đánh giá
      if (activeFilters.rating && activeFilters.rating.trim() !== '') {
        const evalVal = calculateEvaluation(task);
        if (evalVal !== activeFilters.rating.trim()) return false;
      }

      return true;
    }).sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'ngay_tao' || sortField === 'deadline' || sortField === 'ngay_hoan_thanh') {
        const timeA = parseDateToTimestamp(aVal);
        const timeB = parseDateToTimestamp(bVal);
        if (timeA !== timeB) {
          return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
        }
      } else {
        if (aVal === undefined || aVal === null) aVal = '';
        if (bVal === undefined || bVal === null) bVal = '';

        if (aVal !== bVal) {
          if (typeof aVal === 'number' && typeof bVal === 'number') {
            return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
          }
          const comp = String(aVal).localeCompare(String(bVal), 'vi', { numeric: true });
          if (comp !== 0) {
            return sortOrder === 'asc' ? comp : -comp;
          }
        }
      }

      const aId = Number(a.id) || 0;
      const bId = Number(b.id) || 0;
      return sortOrder === 'asc' ? aId - bId : bId - aId;
    });
  }, [tasks, activeFilters, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredTasks.length / pageSize) || 1;
  const paginatedTasks = filteredTasks.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedTaskIds(paginatedTasks.map(t => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const toggleSelectTask = (id) => {
    setSelectedTaskIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleExportExcel = async () => {
    if (!filteredTasks || filteredTasks.length === 0) {
      if (addToast) addToast('warning', 'Không có dữ liệu', 'Không có công việc nào khớp với bộ lọc hiện tại để xuất Excel!');
      return;
    }

    try {
      if (window.XLSX) {
        const excelRows = filteredTasks.map((task, index) => ({
          'STT': index + 1,
          'Mã CV': task.id || '',
          'Lãnh đạo giao': task.lanh_dao || '',
          'Nơi ban hành': task.noi_ban_hanh || '',
          'Số Công văn': task.so_cong_van || '',
          'Tên công việc': task.ten_cong_viec || '',
          'Mô tả': task.mo_ta || '',
          'Phòng ban': task.phong_ban || '',
          'Ngày tạo': formatDate(task.ngay_tao),
          'Deadline': formatDate(task.deadline),
          'Ngày hoàn thành': formatDate(task.ngay_hoan_thanh),
          'Trạng thái': task.trang_thai || '',
          'Kết quả (Sản phẩm, Văn bản ban hành)': task.ket_qua || '',
          'Ghi chú': task.ghi_chu || '',
          'Số ngày còn lại': task.so_ngay_con_lai || '',
          'Số ngày trễ': task.so_ngay_tre || '',
          'Đánh giá': calculateEvaluation(task),
          'Đơn vị phối hợp': task.don_vi_phoi_hop || ''
        }));

        const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
        worksheet['!cols'] = [
          { wch: 6 },  // STT
          { wch: 10 }, // Mã CV
          { wch: 22 }, // Nơi ban hành
          { wch: 22 }, // Số Công văn
          { wch: 45 }, // Tên công việc
          { wch: 35 }, // Mô tả
          { wch: 20 }, // Phòng ban
          { wch: 14 }, // Ngày tạo
          { wch: 14 }, // Deadline
          { wch: 16 }, // Ngày hoàn thành
          { wch: 16 }, // Trạng thái
          { wch: 30 }, // Kết quả
          { wch: 25 }, // Ghi chú
          { wch: 14 }, // Số ngày còn lại
          { wch: 14 }, // Số ngày trễ
          { wch: 16 }, // Đánh giá
          { wch: 25 }  // Đơn vị phối hợp
        ];

        const workbook = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Tasks_LanhDao');
        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const filename = `Cong_viec_Lanh_dao_giao_${dateStr}.xlsx`;
        window.XLSX.writeFile(workbook, filename);
        if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống ${filteredTasks.length} công việc ra tệp ${filename}!`);
        return;
      }

      // Fallback backend
      const res = await fetch('/api/export-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'leadership_tasks', tasks: filteredTasks })
      });
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Cong_viec_Lanh_dao_giao.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống file Excel cho ${filteredTasks.length} công việc!`);
    } catch (e) {
      console.error('Export Excel error:', e);
      if (addToast) addToast('danger', 'Lỗi xuất Excel', 'Không thể tạo file Excel. Vui lòng thử lại!');
    }
  };

  return (
    <div className="space-y-2">
      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
        {/* ROW 1: Tên CV, Số CV, Lãnh đạo giao, Phòng ban, Actions (Tìm kiếm, Đặt lại) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
          {/* Col 1 on desktop: Tên công việc */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
              <i data-lucide="sliders-horizontal" className="w-3.5 h-3.5 text-blue-600"></i>
              <span>Tên công việc / Nội dung</span>
            </label>
            <input
              type="text"
              placeholder="Nhập tên công việc..."
              value={draftFilters.taskName}
              onChange={e => setDraftFilters({ ...draftFilters, taskName: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 2: Số công văn */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Số công văn</label>
            <input
              type="text"
              placeholder="Nhập số công văn..."
              value={draftFilters.docNo}
              onChange={e => setDraftFilters({ ...draftFilters, docNo: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 3: Lãnh đạo giao */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Lãnh đạo giao</label>
            <select
              value={draftFilters.leader}
              onChange={e => setDraftFilters({ ...draftFilters, leader: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả lãnh đạo --</option>
              {activeLeadersList.map(ld => (
                <option key={ld} value={ld}>{ld}</option>
              ))}
            </select>
          </div>

          {/* Col 4: Phòng ban (Đơn vị chủ trì) */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Phòng ban chủ trì</label>
            <select
              value={draftFilters.department}
              disabled={isDeptRestricted}
              onChange={e => {
                if (isDeptRestricted) return;
                setDraftFilters({ ...draftFilters, department: e.target.value });
              }}
              className={`form-select w-full ${isDeptRestricted ? 'bg-slate-100 opacity-90 cursor-not-allowed text-slate-700 font-semibold' : ''}`}
            >
              {!isDeptRestricted && <option value="">-- Tất cả phòng ban --</option>}
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Col 5: Row 1 Actions (Tìm kiếm & Đặt lại) */}
          <div className="flex items-center gap-2 w-full">
            <button
              onClick={handleSearch}
              className="flex-1 btn-primary text-xs h-[38px] font-semibold whitespace-nowrap shadow-xs justify-center"
              title="Thực hiện tìm kiếm"
            >
              <i data-lucide="search" className="w-3.5 h-3.5"></i> Tìm kiếm
            </button>
            <button
              onClick={handleReset}
              className="flex-1 btn-secondary text-xs h-[38px] font-medium text-slate-600 whitespace-nowrap justify-center"
              title="Đặt lại bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i> Đặt lại
            </button>
          </div>
        </div>

        {/* ROW 2: Trạng thái, Đánh giá, Từ ngày, Đến ngày & Actions (Thêm mới, Xuất Excel) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end pt-1 border-t border-slate-100">
          {/* Col 1: Trạng thái */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Trạng thái</label>
            <select
              value={draftFilters.status}
              onChange={e => setDraftFilters({ ...draftFilters, status: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Hoàn thành">Hoàn thành</option>
              <option value="Đang thực hiện">Đang thực hiện</option>
              <option value="Quá hạn">Quá hạn</option>
              <option value="Tạm dừng">Tạm dừng</option>
            </select>
          </div>

          {/* Col 2: Đánh giá */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đánh giá</label>
            <select
              value={draftFilters.rating}
              onChange={e => setDraftFilters({ ...draftFilters, rating: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Trước hạn">Trước hạn</option>
              <option value="Đúng hạn">Đúng hạn</option>
              <option value="Đến hạn">Đến hạn</option>
              <option value="Trễ hạn">Trễ hạn</option>
            </select>
          </div>

          {/* Col 3: Từ ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Từ ngày</label>
            <DateInput
              value={draftFilters.fromDate}
              onChange={val => setDraftFilters({ ...draftFilters, fromDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 4: Đến ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đến ngày</label>
            <DateInput
              value={draftFilters.toDate}
              onChange={val => setDraftFilters({ ...draftFilters, toDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 5: Actions (Thêm mới & Xuất Excel) */}
          <div className="flex items-center gap-2 w-full">
            {!isViewOnly ? (
              <button onClick={onOpenAddTask} className="flex-1 btn-primary text-xs h-[38px] font-semibold shadow-xs justify-center">
                <i data-lucide="plus" className="w-3.5 h-3.5"></i> Thêm mới
              </button>
            ) : (
              <div className="flex-1"></div>
            )}
            <button onClick={handleExportExcel} className="flex-1 btn-success text-xs h-[38px] font-semibold shadow-xs justify-center hover:bg-emerald-700 transition-colors" title="Xuất danh sách công việc lãnh đạo giao ra file Excel (.xlsx)">
              <i data-lucide="file-spreadsheet" className="w-3.5 h-3.5"></i> Xuất Excel
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedTaskIds.length > 0 && !isViewOnly && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between animate-fadeIn">
          <span className="text-xs font-semibold text-blue-800">
            Đã chọn <strong className="text-blue-900">{selectedTaskIds.length}</strong> công việc lãnh đạo giao
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onBulkComplete} className="btn-success h-8 text-xs">
              <i data-lucide="check-circle" className="w-3.5 h-3.5"></i> Hoàn thành
            </button>
            <button onClick={onBulkDelete} className="btn-secondary h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50">
              <i data-lucide="trash-2" className="w-3.5 h-3.5"></i> Xóa
            </button>
          </div>
        </div>
      )}

      {/* DESKTOP TABLE VIEW */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="custom-table w-full min-w-[1050px]">
            <thead>
              <tr>
                {!isViewOnly && (
                  <th className="w-9 text-center px-1">
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.length > 0 && selectedTaskIds.length === paginatedTasks.length}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-blue-600"
                    />
                  </th>
                )}
                <th className="w-10 text-center px-1">STT</th>
                <th className="w-28 text-left px-2 break-words">Số công văn</th>
                <th className="text-left px-2 min-w-[200px]">Tên công việc</th>
                <th className="w-32 text-left px-2 break-words">Phòng ban chủ trì</th>
                <th className="w-36 text-left px-2 break-words">Đơn vị phối hợp</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Deadline</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Ngày hoàn thành</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Trạng thái</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Đánh giá</th>
                <th className="w-24 text-center px-1">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={isViewOnly ? 10 : 11} className="py-12 text-center text-slate-400 text-sm">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <i data-lucide="folder-open" className="w-8 h-8 text-slate-300"></i>
                      <span>Không tìm thấy công việc lãnh đạo giao nào</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task, idx) => (
                  <tr key={task.id} className={selectedTaskIds.includes(task.id) ? 'bg-blue-50/50' : ''}>
                    {!isViewOnly && (
                      <td className="text-center px-1">
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(task.id)}
                          onChange={() => toggleSelectTask(task.id)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                      </td>
                    )}
                    <td className="text-slate-400 font-mono text-[11px] text-center px-1">{(currentPage - 1) * pageSize + idx + 1}</td>
                    <td className="align-top text-xs px-2 py-2 w-28">
                      <div
                        className={`font-bold cursor-pointer hover:underline leading-tight break-words ${
                          isTaskOverdue(task) ? 'text-rose-600 font-extrabold' : 'text-blue-600'
                        }`}
                        onClick={() => onOpenDetail(task)}
                        title={task.so_cong_van}
                      >
                        {task.so_cong_van || '--'}
                      </div>
                      <div className="text-[10px] text-slate-400 font-normal mt-0.5 truncate" title={task.noi_ban_hanh}>
                        {task.noi_ban_hanh || 'UBND tỉnh'}
                      </div>
                      {task.lanh_dao && (
                        <div
                          className="inline-flex items-center gap-1 text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/70 font-semibold mt-1 w-fit max-w-full truncate"
                          title={`Lãnh đạo giao: ${task.lanh_dao}`}
                        >
                          <i data-lucide="user-check" className="w-2.5 h-2.5 shrink-0 text-amber-700"></i>
                          <span className="truncate">{task.lanh_dao}</span>
                        </div>
                      )}
                    </td>
                    <td className="align-top py-2 px-2 text-xs font-medium text-slate-900 cursor-pointer hover:text-blue-600 min-w-[200px]" onClick={() => onOpenDetail(task)}>
                      <div className="line-clamp-2 leading-snug" title={task.ten_cong_viec}>
                        {task.ten_cong_viec}
                      </div>
                      {task.mo_ta && (
                        <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5" title={task.mo_ta}>
                          {task.mo_ta}
                        </div>
                      )}
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-32">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">
                        <i data-lucide="building-2" className="w-3.5 h-3.5 text-slate-400 shrink-0"></i>
                        <span className="leading-tight">{task.phong_ban || 'Kinh tế'}</span>
                      </div>
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-36">
                      <div className="text-xs font-medium text-slate-700 leading-tight line-clamp-2" title={task.don_vi_phoi_hop || ''}>
                        {task.don_vi_phoi_hop && task.don_vi_phoi_hop !== '--' ? task.don_vi_phoi_hop : ''}
                      </div>
                    </td>
                    <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-24 whitespace-nowrap">{formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : ''}</td>
                    <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-28 whitespace-nowrap">{formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : ''}</td>
                    <td className="align-top text-center py-2 px-1.5 w-28 whitespace-nowrap"><StatusBadge status={task.trang_thai} /></td>
                    <td className="align-top text-center py-2 px-1.5 w-24 whitespace-nowrap"><RatingBadge task={task} rating={calculateEvaluation(task)} /></td>
                    <td className="align-top text-center py-2 px-1 w-24 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5 opacity-100 visible">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(task)}
                          className="p-1.5 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-200/80 bg-slate-100 border border-slate-200 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                          title="Xem chi tiết"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                            <circle cx="12" cy="12" r="3"></circle>
                          </svg>
                        </button>
                        {!isViewOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenEditTask(task)}
                              className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-100/80 bg-blue-50 border border-blue-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                              title="Chỉnh sửa thông tin công việc"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 20h9"></path>
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                              </svg>
                            </button>
                            {canDeleteTask(task, isAdmin) ? (
                              <button
                                type="button"
                                onClick={() => onConfirmDelete(task.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-100/80 bg-rose-50 border border-rose-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                                title="Xóa công việc"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="p-1.5 rounded-lg text-slate-300 bg-slate-100 border border-slate-200 cursor-not-allowed opacity-40 inline-flex items-center justify-center"
                                title="Công việc đã hoàn thành: Chỉ Admin mới có quyền xóa"
                              >
                                <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="form-select h-8 text-xs py-0">
              <option value={10}>10 dòng</option>
              <option value={25}>25 dòng</option>
              <option value={50}>50 dòng</option>
              <option value={100}>100 dòng</option>
            </select>
            <span>/ Tổng {filteredTasks.length} dòng</span>
          </div>

          <div className="flex items-center gap-1">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-left" className="w-4 h-4"></i>
            </button>
            <span className="px-3 py-1 font-semibold text-slate-700">Trang {currentPage} / {totalPages}</span>
            <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-right" className="w-4 h-4"></i>
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE CARD LIST VIEW */}
      <div className="block md:hidden space-y-3">
        {paginatedTasks.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-sm">
            Không tìm thấy công việc lãnh đạo giao nào
          </div>
        ) : (
          paginatedTasks.map(task => (
            <div key={task.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                  isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
                }`}>
                  {task.so_cong_van}
                </span>
                <StatusBadge status={task.trang_thai} />
              </div>

              <h4 onClick={() => onOpenDetail(task)} className="font-bold text-slate-900 text-sm leading-snug cursor-pointer active:text-blue-600">
                {task.ten_cong_viec}
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-semibold">Phòng ban chủ trì</span>
                  <span className="font-bold text-slate-800">{task.phong_ban || 'Kinh tế'}</span>
                  {task.lanh_dao && (
                    <span className="block text-[10px] font-semibold text-amber-700 mt-0.5 truncate">
                      LĐ: {task.lanh_dao}
                    </span>
                  )}
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-semibold">
                    {formatDate(task.ngay_hoan_thanh) !== '--' ? 'Deadline / Hoàn thành' : 'Deadline'}
                  </span>
                  <span className="font-mono text-slate-700">
                    {formatDate(task.ngay_hoan_thanh) !== '--'
                      ? `${formatDate(task.deadline)} (HT: ${formatDate(task.ngay_hoan_thanh)})`
                      : formatDate(task.deadline)}
                  </span>
                </div>
              </div>

              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full ${task.trang_thai === 'Hoàn thành' ? 'bg-emerald-500' : task.trang_thai === 'Đang thực hiện' ? 'bg-blue-500' : 'bg-amber-500'}`}
                  style={{ width: task.trang_thai === 'Hoàn thành' ? '100%' : task.trang_thai === 'Đang thực hiện' ? '50%' : '20%' }}
                ></div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <RatingBadge task={task} rating={calculateEvaluation(task)} />
                <div className="flex items-center gap-2">
                  <button onClick={() => onOpenDetail(task)} className="btn-secondary h-8 px-2.5 text-xs">Chi tiết</button>
                  {!isViewOnly && (
                    <button onClick={() => onOpenEditTask(task)} className="btn-primary h-8 px-2.5 text-xs">Sửa</button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: THÊM CÔNG VIỆC LÃNH ĐẠO GIAO PHÒNG BAN (KHÔNG CÓ NGƯỜI PHỤ TRÁCH)
// ----------------------------------------------------------------------
function AddLeadershipTaskModal({ categories, defaultDepartment = '', onClose, onSubmit }) {
  const agencyList = useMemo(() => {
    const defaults = [
      'UBND tỉnh',
      'Sở Tài Chính',
      'Sở Nông nghiệp và PTNT',
      'Chi cục Thủy lợi',
      'Sở Xây dựng',
      'Văn phòng UBND',
      'Sở Công Thương'
    ];
    const catList = categories?.agencies || [];
    return Array.from(new Set([...defaults, ...catList]));
  }, [categories]);

  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  const activeLeadersList = useMemo(() => {
    const raw = categories?.leaders || [];
    const active = raw.filter(item => {
      if (typeof item === 'object' && item !== null) {
        return item.status !== 'Ẩn';
      }
      return true;
    }).map(item => (typeof item === 'object' ? item.name : item)).filter(Boolean);
    if (active.length > 0) return active;
    return ['BT - Trần Thanh Hải', 'CT - Lê Hiền Hoà', 'PCT - Hồ Văn Quí', 'PCT - Huỳnh Ngọc Danh'];
  }, [categories]);

  const [formData, setFormData] = useState(() => {
    const initialDept = (defaultDepartment && defaultDepartment !== 'ALL') ? defaultDepartment : (departmentList[0] || 'Kinh tế');
    return {
      noi_ban_hanh: agencyList[0] || 'UBND tỉnh',
      lanh_dao: activeLeadersList[0] || 'BT - Trần Thanh Hải',
      so_cong_van: '',
      ten_cong_viec: '',
      mo_ta: '',
      phong_ban: initialDept,
      don_vi_phoi_hop: '',
      ngay_tao: formatDate(new Date()),
      deadline: '',
      ket_qua: ''
    };
  });

  // Ensure lanh_dao is synchronized if categories/activeLeadersList finishes loading
  useEffect(() => {
    if (!formData.lanh_dao && activeLeadersList.length > 0) {
      setFormData(prev => ({ ...prev, lanh_dao: activeLeadersList[0] }));
    }
  }, [activeLeadersList]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    const defaultLeader = activeLeadersList[0] || 'BT - Trần Thanh Hải';
    const leaderToSave = (formData.lanh_dao && formData.lanh_dao.trim() !== '') ? formData.lanh_dao.trim() : defaultLeader;
    setIsSubmitting(true);
    try {
      await onSubmit({
        ...formData,
        lanh_dao: leaderToSave
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Thêm mới Công việc Lãnh đạo giao</h3>
            <span className="text-xs font-medium text-slate-500 mt-0.5 block">Phân công trực tiếp cho cấp Phòng ban chủ trì thực hiện</span>
          </div>
          <button onClick={onClose} disabled={isSubmitting} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Lãnh đạo giao việc & Nơi ban hành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="flex items-center gap-1.5">
                    <i data-lucide="user-check" className="w-3.5 h-3.5 text-blue-600"></i>
                    <span>Lãnh đạo giao việc *</span>
                  </span>
                </label>
                <select
                  value={formData.lanh_dao}
                  onChange={e => setFormData({ ...formData, lanh_dao: e.target.value })}
                  className="form-select font-medium text-slate-800"
                  required
                >
                  {activeLeadersList.map(ld => (
                    <option key={ld} value={ld}>{ld}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={agencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành..."
                  required={true}
                />
              </div>
            </div>

            {/* Grid 1.1: Số công văn */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số công văn *</label>
              <input
                type="text"
                placeholder="Ví dụ: 102/UBND-KT"
                value={formData.so_cong_van}
                onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                className="form-input"
                required
              />
            </div>

            {/* Block 2: Tên công việc / Trích yếu */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc / Trích yếu *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả nội dung */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả nội dung</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 2: Phòng ban chủ trì (ĐÃ BỎ HẲN NGƯỜI PHỤ TRÁCH) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban chủ trì (Nhận việc) *</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => setFormData({ ...formData, phong_ban: e.target.value })}
                  className="form-select font-medium text-slate-800"
                  required
                >
                  {departmentList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị phối hợp</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Phòng VH-XH, Chi cục Thủy lợi, Nguyễn Văn A..."
                  value={formData.don_vi_phoi_hop}
                  onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                  className="form-input"
                />
              </div>
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo / Ban hành</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline hoàn thành</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 4: Sản phẩm / Kết quả ban hành */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sản phẩm / Kết quả ban hành</label>
              <textarea
                rows={3}
                placeholder="Nhập sản phẩm hoặc kết quả xử lý ban hành..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[140px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu công việc</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: CHỈNH SỬA CÔNG VIỆC LÃNH ĐẠO GIAO PHÒNG BAN (KHÔNG CÓ NGƯỜI PHỤ TRÁCH)
// ----------------------------------------------------------------------
function EditLeadershipTaskModal({ task, categories, onClose, onSubmit }) {
  const agencyList = useMemo(() => {
    const defaults = [
      'UBND tỉnh',
      'Sở Tài Chính',
      'Sở Nông nghiệp và PTNT',
      'Chi cục Thủy lợi',
      'Sở Xây dựng',
      'Văn phòng UBND',
      'Sở Công Thương'
    ];
    const catList = categories?.agencies || [];
    const set = new Set([...defaults, ...catList]);
    if (task.noi_ban_hanh && task.noi_ban_hanh.trim() !== '') {
      set.add(task.noi_ban_hanh.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const departmentList = useMemo(() => {
    let catDepts = (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0)
      ? categories.departments
      : (window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị']);
    const set = new Set(catDepts.map(d => String(d || '').trim()).filter(Boolean));
    if (task.phong_ban && task.phong_ban.trim() !== '') {
      set.add(task.phong_ban.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const activeLeadersList = useMemo(() => {
    const raw = categories?.leaders || [];
    const active = raw.filter(item => {
      if (typeof item === 'object' && item !== null) {
        return item.status !== 'Ẩn';
      }
      return true;
    }).map(item => (typeof item === 'object' ? item.name : item)).filter(Boolean);
    const set = new Set(active.length > 0 ? active : ['BT - Trần Thanh Hải', 'CT - Lê Hiền Hoà', 'PCT - Hồ Văn Quí', 'PCT - Huỳnh Ngọc Danh']);
    if (task.lanh_dao && task.lanh_dao.trim() !== '') {
      set.add(task.lanh_dao.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const [formData, setFormData] = useState({
    id: task.id,
    excel_row: task.excel_row || null,
    lanh_dao: task.lanh_dao || activeLeadersList[0] || 'BT - Trần Thanh Hải',
    noi_ban_hanh: task.noi_ban_hanh || agencyList[0] || 'UBND tỉnh',
    so_cong_van: task.so_cong_van || '',
    ten_cong_viec: task.ten_cong_viec || '',
    mo_ta: task.mo_ta || '',
    phong_ban: task.phong_ban || departmentList[0] || 'Kinh tế',
    don_vi_phoi_hop: task.don_vi_phoi_hop || '',
    ngay_tao: formatDate(task.ngay_tao) !== '--' ? formatDate(task.ngay_tao) : (task.ngay_tao || ''),
    deadline: formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : (task.deadline || ''),
    ngay_hoan_thanh: formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : (task.ngay_hoan_thanh || ''),
    trang_thai: task.trang_thai || 'Đang thực hiện',
    ket_qua: task.ket_qua || '',
    ghi_chu: task.ghi_chu || '',
    danh_gia: task.danh_gia || ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    if (formData.trang_thai === 'Hoàn thành') {
      if (!formData.ngay_hoan_thanh || !formData.ngay_hoan_thanh.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Ngày hoàn thành thực tế!');
        return;
      }
      if (!formData.ket_qua || !formData.ket_qua.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Sản phẩm / Kết quả ban hành!');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Chỉnh sửa Công việc Lãnh đạo giao</h3>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded mt-1 inline-block">
              Mã CV #{task.id} - {task.so_cong_van || 'Chưa có số CV'}
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Lãnh đạo giao việc & Nơi ban hành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="flex items-center gap-1.5">
                    <i data-lucide="user-check" className="w-3.5 h-3.5 text-blue-600"></i>
                    <span>Lãnh đạo giao việc *</span>
                  </span>
                </label>
                <select
                  value={formData.lanh_dao}
                  onChange={e => setFormData({ ...formData, lanh_dao: e.target.value })}
                  className="form-select font-medium text-slate-800"
                  required
                >
                  {activeLeadersList.map(ld => (
                    <option key={ld} value={ld}>{ld}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={agencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành..."
                  required={true}
                />
              </div>
            </div>

            {/* Grid 1.1: Số công văn */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số công văn *</label>
              <input
                type="text"
                placeholder="Ví dụ: 102/UBND-KT"
                value={formData.so_cong_van}
                onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                className="form-input"
                required
              />
            </div>

            {/* Block 2: Tên công việc / Trích yếu */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc / Trích yếu *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả nội dung */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả nội dung</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 2: Phòng ban chủ trì (ĐÃ BỎ HẲN NGƯỜI PHỤ TRÁCH) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban chủ trì (Nhận việc) *</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => setFormData({ ...formData, phong_ban: e.target.value })}
                  className="form-select font-medium text-slate-800"
                  required
                >
                  {departmentList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị phối hợp</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Phòng VH-XH, Chi cục Thủy lợi, Nguyễn Văn A..."
                  value={formData.don_vi_phoi_hop}
                  onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                  className="form-input"
                />
              </div>
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo / Ban hành</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline hoàn thành</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Grid 4: Trạng thái & Ngày hoàn thành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái công việc *</label>
                <select
                  value={formData.trang_thai}
                  onChange={e => setFormData({ ...formData, trang_thai: e.target.value })}
                  className="form-select"
                >
                  <option value="Đang thực hiện">Đang thực hiện</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                  <option value="Quá hạn">Quá hạn</option>
                  <option value="Tạm dừng">Tạm dừng</option>
                  <option value="Hủy">Hủy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày hoàn thành thực tế {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
                </label>
                <DateInput
                  value={formData.ngay_hoan_thanh}
                  onChange={val => setFormData({ ...formData, ngay_hoan_thanh: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 5: Sản phẩm / Kết quả ban hành */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sản phẩm / Kết quả ban hành {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
              </label>
              <textarea
                rows={3}
                placeholder="Ví dụ: Báo cáo số 45/BC-STC..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>

            {/* Block 6: Ghi chú */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                placeholder="Ghi chú thêm về công việc..."
                value={formData.ghi_chu}
                onChange={e => setFormData({ ...formData, ghi_chu: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[150px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu thay đổi...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu thay đổi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: CHI TIẾT CÔNG VIỆC LÃNH ĐẠO GIAO PHÒNG BAN
// ----------------------------------------------------------------------
function LeadershipTaskDetailModal({ task, isViewOnly, onClose, onOpenEditTask, onOpenPrintSubmission }) {
  if (!task) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl">
        <div className="modal-header">
          <div>
            <span className={`text-xs font-bold px-2 py-0.5 rounded ${
              isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
            }`}>{task.so_cong_van}</span>
            <h3 className="font-bold text-slate-900 text-base mt-1">{task.ten_cong_viec}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <div className="modal-body space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/60 text-xs">
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Lãnh đạo giao việc</span>
              <span className="font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded inline-block border border-amber-200/60">{task.lanh_dao || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Nơi ban hành</span>
              <span className="font-medium text-slate-800">{task.noi_ban_hanh || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Phòng ban chủ trì</span>
              <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded inline-block">{task.phong_ban || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đơn vị phối hợp</span>
              <span className="font-medium text-slate-800">{task.don_vi_phoi_hop || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Trạng thái</span>
              <StatusBadge status={task.trang_thai} />
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đánh giá</span>
              <RatingBadge task={task} rating={calculateEvaluation(task)} />
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày tạo</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_tao)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Deadline</span>
              <span className="font-mono text-slate-700">{formatDate(task.deadline)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày hoàn thành</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_hoan_thanh)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Số ngày còn / trễ</span>
              <span className="font-mono text-slate-700">
                {task.so_ngay_tre ? `Trễ ${task.so_ngay_tre} ngày` : (task.so_ngay_con_lai ? `Còn ${task.so_ngay_con_lai} ngày` : '--')}
              </span>
            </div>
          </div>

          {/* Description */}
          {task.mo_ta && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-2">Mô tả nội dung</h4>
              <p className="text-sm text-slate-600 bg-white p-3 rounded-xl border border-slate-200">{task.mo_ta}</p>
            </div>
          )}

          {/* Kết quả / Sản phẩm */}
          {task.ket_qua && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-2">Kết quả (Sản phẩm, Văn bản ban hành)</h4>
              <p className="text-sm text-slate-800 font-medium bg-emerald-50/50 p-3 rounded-xl border border-emerald-200">{task.ket_qua}</p>
            </div>
          )}

          {/* Ghi chú */}
          {task.ghi_chu && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-2">Ghi chú</h4>
              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">{task.ghi_chu}</p>
            </div>
          )}

          {/* Timeline of Updates */}
          <div>
            <h4 className="text-xs font-bold text-slate-700 uppercase mb-3">Lịch sử & Tiến độ xử lý</h4>
            <div className="space-y-3 pl-4 border-l-2 border-slate-200 text-xs">
              <div className="relative">
                <div className="absolute -left-[21px] top-0 w-3.5 h-3.5 rounded-full bg-blue-600 ring-4 ring-white"></div>
                <div className="font-semibold text-slate-800">Lãnh đạo giao nhiệm vụ cho Phòng ban</div>
                <div className="text-slate-400">Giao ngày {formatDate(task.ngay_tao)} - Đơn vị nhận: {task.phong_ban || 'Kinh tế'}</div>
              </div>
              <div className="relative">
                <div className="absolute -left-[21px] top-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-4 ring-white"></div>
                <div className="font-semibold text-slate-800">Cập nhật tiến độ gần nhất</div>
                <div className="text-slate-500">Trạng thái: <strong>{task.trang_thai}</strong> - Sản phẩm: {task.ket_qua || 'Chưa có sản phẩm'}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer flex items-center justify-between">
          {onOpenPrintSubmission && (
            <button
              type="button"
              onClick={() => onOpenPrintSubmission(task)}
              className="btn-secondary text-xs text-blue-700 border-blue-200 bg-blue-50/80 hover:bg-blue-100 font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <i data-lucide="file-text" className="w-4 h-4"></i> In phiếu trình
            </button>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Đóng
            </button>
            {!isViewOnly && (
              <button type="button" onClick={() => onOpenEditTask(task)} className="btn-primary text-xs">
                <i data-lucide="edit-3" className="w-4 h-4"></i> Chỉnh sửa thông tin
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// 10. EMPLOYEES VIEW COMPONENT
// ----------------------------------------------------------------------
function EmployeesView({ employees, setEmployees, categories, onRefresh, addToast }) {
  const empList = employees || [];
  const [showAddEmpModal, setShowAddEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [deletingEmp, setDeletingEmp] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  });

  // Filter States
  const [filterName, setFilterName] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Pagination States
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterName, filterDepartment, filterStatus, empList]);

  const departmentList = useMemo(() => {
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      return categories.departments;
    }
    return window.INITIAL_CATEGORIES?.departments || ['Phòng Kinh tế', 'Phòng VH - XH', 'Văn phòng UBND'];
  }, [categories]);

  const statusList = useMemo(() => {
    return ['Đang làm việc', 'Tạm nghỉ', 'Nghỉ việc'];
  }, []);

  const filteredEmpList = useMemo(() => {
    return empList.filter(emp => {
      // 1. Filter Name or Code
      if (filterName.trim()) {
        const query = filterName.trim().toLowerCase();
        const matchName = (emp.ho_ten || '').toLowerCase().includes(query);
        const matchCode = (emp.ma_nv || '').toLowerCase().includes(query);
        if (!matchName && !matchCode) return false;
      }

      // 2. Filter Department
      if (filterDepartment) {
        if ((emp.phong_ban || '').toLowerCase() !== filterDepartment.toLowerCase()) {
          return false;
        }
      }

      // 3. Filter Status
      if (filterStatus) {
        const rawEmpSt = emp.trang_thai || emp.ghi_chu || '';
        const empSt = (rawEmpSt === 'Kích hoạt' ? 'Đang làm việc' : rawEmpSt).toLowerCase();
        const targetSt = filterStatus.toLowerCase();
        if (!empSt.includes(targetSt)) {
          return false;
        }
      }

      return true;
    });
  }, [empList, filterName, filterDepartment, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredEmpList.length / pageSize));
  const paginatedEmpList = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEmpList.slice(start, start + pageSize);
  }, [filteredEmpList, currentPage, pageSize]);

  const handleResetFilters = () => {
    setFilterName('');
    setFilterDepartment('');
    setFilterStatus('');
    setCurrentPage(1);
  };

  const [addFormData, setAddFormData] = useState({
    ho_ten: '',
    phong_ban: 'Phòng Kinh tế',
    chuc_vu: 'Chuyên viên',
    trang_thai: 'Đang làm việc'
  });

  const [editFormData, setEditFormData] = useState({
    ma_nv: '',
    ho_ten: '',
    phong_ban: '',
    chuc_vu: '',
    sdt: '',
    email: '',
    ghi_chu: 'Đang làm việc'
  });

  useEffect(() => {
    if (editingEmp) {
      const currentSt = editingEmp.ghi_chu || editingEmp.trang_thai || 'Đang làm việc';
      setEditFormData({
        ma_nv: editingEmp.ma_nv || '',
        ho_ten: editingEmp.ho_ten || '',
        phong_ban: editingEmp.phong_ban || 'Phòng Kinh tế',
        chuc_vu: editingEmp.chuc_vu || 'Chuyên viên',
        sdt: editingEmp.sdt || '',
        email: editingEmp.email || '',
        ghi_chu: currentSt === 'Kích hoạt' ? 'Đang làm việc' : currentSt
      });
    }
  }, [editingEmp]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!addFormData.ho_ten.trim()) {
      alert('Vui lòng nhập Họ và tên công chức!');
      return;
    }

    const maxNum = (empList || []).reduce((max, emp) => {
      const match = (emp.ma_nv || '').match(/\d+/);
      const num = match ? parseInt(match[0], 10) : 0;
      return num > max ? num : max;
    }, 0);
    const tempMaNV = `NV${String(maxNum + 1).padStart(3, '0')}`;
    const newEmp = {
      ma_nv: tempMaNV,
      ho_ten: addFormData.ho_ten.trim(),
      phong_ban: addFormData.phong_ban || 'Phòng Kinh tế',
      chuc_vu: addFormData.chuc_vu || 'Chuyên viên',
      trang_thai: addFormData.trang_thai || 'Đang làm việc',
      ghi_chu: addFormData.trang_thai || 'Đang làm việc'
    };

    // 1. INSTANT OPTIMISTIC UI UPDATE (0ms Latency)
    if (setEmployees) {
      setEmployees(prev => [...(prev || []), newEmp]);
    }
    setShowAddEmpModal(false);
    setAddFormData({
      ho_ten: '',
      phong_ban: 'Phòng Kinh tế',
      chuc_vu: 'Chuyên viên',
      trang_thai: 'Đang làm việc'
    });
    if (addToast) addToast('success', 'Thành công', `Đã thêm công chức "${newEmp.ho_ten}" (${tempMaNV})`);

    // 2. Background Async Server Call
    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'employees', data: newEmp })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (addToast) addToast('danger', 'Lỗi ghi dữ liệu Google Sheets', errData.error || 'Không thể lưu công chức vào Google Sheets!');
      }
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error adding employee:', err);
      if (addToast) addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editFormData.ho_ten.trim()) {
      alert('Vui lòng nhập Họ và tên công chức!');
      return;
    }

    const updatedEmp = {
      ma_nv: editFormData.ma_nv,
      ho_ten: editFormData.ho_ten.trim(),
      phong_ban: editFormData.phong_ban,
      chuc_vu: editFormData.chuc_vu,
      trang_thai: editFormData.ghi_chu || 'Đang làm việc',
      ghi_chu: editFormData.ghi_chu || 'Đang làm việc'
    };

    // 1. INSTANT OPTIMISTIC UI UPDATE (0ms Latency)
    if (setEmployees) {
      setEmployees(prev => (prev || []).map(emp => emp.ma_nv === updatedEmp.ma_nv ? { ...emp, ...updatedEmp } : emp));
    }
    setEditingEmp(null);
    if (addToast) addToast('success', 'Thành công', `Đã cập nhật thông tin công chức "${updatedEmp.ho_ten}"`);

    // 2. Background Async Server Call
    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'employees', data: updatedEmp })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (addToast) addToast('danger', 'Lỗi ghi dữ liệu Google Sheets', errData.error || 'Không thể cập nhật công chức vào Google Sheets!');
      }
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      console.error('Error updating employee:', err);
      if (addToast) addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
      if (onRefresh) {
        await onRefresh();
      }
    }
  };

  const handleDeleteConfirm = async (empToDelete) => {
    // 1. INSTANT OPTIMISTIC UI UPDATE (0ms Latency)
    if (setEmployees) {
      setEmployees(prev => (prev || []).filter(emp => emp.ma_nv !== empToDelete.ma_nv));
    }
    setDeletingEmp(null);
    if (addToast) addToast('success', 'Đã xóa', `Đã xóa công chức "${empToDelete.ho_ten}" khỏi hệ thống`);

    // 2. Background Async Server Call
    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'employees', id: empToDelete.ma_nv, data: { ma_nv: empToDelete.ma_nv } })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (addToast) addToast('danger', 'Lỗi ghi dữ liệu Google Sheets', errData.error || 'Không thể xóa công chức khỏi Google Sheets!');
      }
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      console.error('Error deleting employee:', err);
      if (addToast) addToast('danger', 'Lỗi kết nối Cloud', 'Không thể kết nối đến máy chủ Google Sheets!');
      if (onRefresh) {
        await onRefresh();
      }
    }
  };

  const getStatusBadge = (statusStr) => {
    let rawStatus = (statusStr || '').trim();
    if (!rawStatus || rawStatus === 'Kích hoạt' || rawStatus.includes('Ã') || rawStatus.includes('º') || rawStatus.includes('Â') || rawStatus.includes('?')) {
      rawStatus = 'Đang làm việc';
    }

    const lower = rawStatus.toLowerCase();
    if (lower.includes('tạm nghỉ') || lower.includes('tam nghi')) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
          Tạm nghỉ
        </span>
      );
    }
    if (lower.includes('nghỉ việc') || lower.includes('nghi viec') || lower.includes('đã chuyển') || lower.includes('thôi việc')) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
          Nghỉ việc
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
        Đang làm việc
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Title (Minimalist & Clean, outer card container removed) */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-lg font-bold text-slate-900 leading-tight">Quản lý Công chức / Nhân sự</h2>
          <p className="text-xs text-slate-500">Dữ liệu đồng bộ trực tiếp từ Google Sheets Cloud</p>
        </div>
        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60">
          Hiển thị {filteredEmpList.length} / {empList.length} công chức
        </span>
      </div>

      {/* Filter Bar with "Thêm mới công chức" Button */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-1.5">
            <i data-lucide="filter" className="w-3.5 h-3.5 text-blue-600"></i>
            <span>Bộ lọc tìm kiếm công chức</span>
          </div>
          <button
            onClick={() => setShowAddEmpModal(true)}
            className="btn-primary text-xs h-[32px] px-3 font-semibold shadow-xs inline-flex items-center gap-1.5"
            title="Thêm công chức mới"
          >
            <i data-lucide="user-plus" className="w-3.5 h-3.5"></i>
            <span>Thêm mới công chức</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          {/* 1. Name Filter */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tìm theo tên / Mã NV</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Ví dụ: Nguyễn Văn A..."
                value={filterName}
                onChange={e => setFilterName(e.target.value)}
                className="form-input pl-8"
              />
              <i data-lucide="search" className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5"></i>
            </div>
          </div>

          {/* 2. Department Filter */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Lọc theo Phòng ban</label>
            <select
              value={filterDepartment}
              onChange={e => setFilterDepartment(e.target.value)}
              className="form-select"
            >
              <option value="">-- Tất cả phòng ban --</option>
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* 3. Status Filter */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Lọc theo Trạng thái</label>
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="form-select"
            >
              <option value="">-- Tất cả trạng thái --</option>
              {statusList.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          {/* 4. Action Buttons */}
          <div className="flex items-end gap-2">
            <button
              type="button"
              className="btn-primary text-xs h-[36px] flex-1 font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <i data-lucide="search" className="w-3.5 h-3.5"></i>
              <span>Tìm kiếm</span>
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-secondary text-xs h-[36px] px-3 font-semibold inline-flex items-center justify-center gap-1.5"
              title="Đặt lại bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i>
              <span>Đặt lại</span>
            </button>
          </div>
        </div>
      </div>

      {/* GridView Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="custom-table">
          <thead>
            <tr>
              <th className="w-14 text-center">STT</th>
              <th className="w-28">Mã NV</th>
              <th>Họ và tên</th>
              <th>Phòng ban</th>
              <th>Chức vụ</th>
              <th className="w-36 text-center">Trạng thái</th>
              <th className="w-28 text-center">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {paginatedEmpList.map((emp, idx) => (
              <tr key={emp.ma_nv + idx} className="hover:bg-slate-50/80 transition-colors">
                <td className="text-center font-mono font-semibold text-slate-500">{(currentPage - 1) * pageSize + idx + 1}</td>
                <td className="font-mono font-semibold text-blue-600">{emp.ma_nv}</td>
                <td className="font-bold text-slate-900">{emp.ho_ten}</td>
                <td className="font-medium text-slate-700">{emp.phong_ban || 'Phòng Kinh tế'}</td>
                <td className="font-medium text-slate-700">{emp.chuc_vu || 'Chuyên viên'}</td>
                <td className="text-center">
                  {getStatusBadge(emp.trang_thai || emp.ghi_chu)}
                </td>
                <td className="text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingEmp(emp)}
                      className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 bg-blue-50/60 border border-blue-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                      title="Chỉnh sửa thông tin công chức"
                    >
                      <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEmp(emp)}
                      className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 bg-rose-50/60 border border-rose-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                      title="Xóa công chức"
                    >
                      <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {empList.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-8 text-slate-400 text-xs">
                  Chưa có dữ liệu công chức nào trong sheet Employees.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="form-select h-8 text-xs py-0">
              <option value={10}>10 dòng</option>
              <option value={25}>25 dòng</option>
              <option value={50}>50 dòng</option>
            </select>
            <span>/ Tổng {filteredEmpList.length} dòng</span>
          </div>

          <div className="flex items-center gap-1">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-left" className="w-4 h-4"></i>
            </button>
            <span className="px-3 py-1 font-semibold text-slate-700">Trang {currentPage} / {totalPages}</span>
            <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-right" className="w-4 h-4"></i>
            </button>
          </div>
        </div>
      </div>

      {/* Add Employee Modal */}
      {showAddEmpModal && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md">
            <div className="modal-header">
              <h3 className="font-bold text-slate-900 text-sm">Thêm mới Công chức</h3>
              <button onClick={() => setShowAddEmpModal(false)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
                <i data-lucide="x" className="w-4 h-4"></i>
              </button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Họ và tên *</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Nguyễn Văn A"
                    value={addFormData.ho_ten}
                    onChange={e => setAddFormData({ ...addFormData, ho_ten: e.target.value })}
                    className="form-input"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phòng ban công tác</label>
                    <select
                      value={addFormData.phong_ban}
                      onChange={e => setAddFormData({ ...addFormData, phong_ban: e.target.value })}
                      className="form-select"
                    >
                      {departmentList.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Chức vụ</label>
                    <input
                      type="text"
                      placeholder="Ví dụ: Chuyên viên"
                      value={addFormData.chuc_vu}
                      onChange={e => setAddFormData({ ...addFormData, chuc_vu: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={addFormData.trang_thai}
                    onChange={e => setAddFormData({ ...addFormData, trang_thai: e.target.value })}
                    className="form-select"
                  >
                    {statusList.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setShowAddEmpModal(false)} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
                <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[110px] justify-center">
                  {isSubmitting ? (
                    <>
                      <Spinner className="w-3.5 h-3.5 text-white" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <span>Lưu công chức</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editingEmp && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md">
            <div className="modal-header">
              <h3 className="font-bold text-slate-900 text-sm">Chỉnh sửa Thông tin Công chức ({editingEmp.ma_nv})</h3>
              <button onClick={() => setEditingEmp(null)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
                <i data-lucide="x" className="w-4 h-4"></i>
              </button>
            </div>
            <form onSubmit={handleEditSubmit}>
              <div className="modal-body space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Họ và tên *</label>
                  <input
                    type="text"
                    value={editFormData.ho_ten}
                    onChange={e => setEditFormData({ ...editFormData, ho_ten: e.target.value })}
                    className="form-input"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phòng ban công tác</label>
                    <select
                      value={editFormData.phong_ban}
                      onChange={e => setEditFormData({ ...editFormData, phong_ban: e.target.value })}
                      className="form-select"
                    >
                      {departmentList.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Chức vụ</label>
                    <input
                      type="text"
                      value={editFormData.chuc_vu}
                      onChange={e => setEditFormData({ ...editFormData, chuc_vu: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={editFormData.ghi_chu || 'Đang làm việc'}
                    onChange={e => setEditFormData({ ...editFormData, ghi_chu: e.target.value })}
                    className="form-select"
                  >
                    {statusList.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setEditingEmp(null)} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
                <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[120px] justify-center">
                  {isSubmitting ? (
                    <>
                      <Spinner className="w-3.5 h-3.5 text-white" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <span>Lưu thay đổi</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Employee Modal */}
      {deletingEmp && (
        <ConfirmModal
          title="Xác nhận xóa Công chức"
          message={`Bạn có chắc chắn muốn xóa công chức "${deletingEmp.ho_ten}" (Mã NV: ${deletingEmp.ma_nv})? Thao tác này sẽ xóa hàng dữ liệu khỏi sheet Employees trong file Excel.`}
          onClose={() => setDeletingEmp(null)}
          onConfirm={() => handleDeleteConfirm(deletingEmp)}
        />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 11. KPI VIEW COMPONENT
// ----------------------------------------------------------------------
function KPIView({ tasks = [], employees = [], categories = {}, user, addToast }) {
  const isAdmin = user?.role === 'ADMIN';
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const userDept = user?.department || '';
  const isDeptRestricted = !hasAllDeptAccess && userDept && userDept !== 'ALL';

  const [selectedDept, setSelectedDept] = useState(() => isDeptRestricted ? userDept : '');
  const [selectedEmpName, setSelectedEmpName] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [detailModalInfo, setDetailModalInfo] = useState(null);

  useEffect(() => {
    if (isDeptRestricted) {
      setSelectedDept(userDept);
    }
  }, [isDeptRestricted, userDept]);

  useEffect(() => {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }, [selectedDept, selectedEmpName, selectedMonth, selectedYear]);

  // Department List
  const departmentList = useMemo(() => {
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      return categories.departments;
    }
    return window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH'];
  }, [categories]);

  // Year Options for Year Filter Dropdown (5 years)
  const yearOptions = useMemo(() => {
    const years = new Set();
    const currentYear = new Date().getFullYear();
    for (let y = currentYear - 3; y <= currentYear + 1; y++) {
      years.add(y);
    }
    tasks.forEach(t => {
      const d = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
      if (d.year) years.add(d.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [tasks]);

  // Dependent Employees for Employee Filter Dropdown
  const filteredEmployeesForDropdown = useMemo(() => {
    const targetDept = isDeptRestricted ? userDept : selectedDept;
    if (!targetDept || targetDept === '') return employees;
    return employees.filter(emp => (emp.phong_ban || '').trim().toLowerCase() === targetDept.trim().toLowerCase());
  }, [employees, selectedDept, isDeptRestricted, userDept]);

  // Filter Employees based on active dropdown filters & department restriction
  const filteredEmployees = useMemo(() => {
    const targetDept = isDeptRestricted ? userDept : selectedDept;
    return employees.filter(emp => {
      if (targetDept && targetDept !== '' && (emp.phong_ban || '').trim().toLowerCase() !== targetDept.trim().toLowerCase()) {
        return false;
      }
      if (selectedEmpName && selectedEmpName !== '' && emp.ho_ten !== selectedEmpName) {
        return false;
      }
      return true;
    });
  }, [employees, selectedDept, selectedEmpName, isDeptRestricted, userDept]);

  // Calculate KPI metrics per employee with Month & Year filters
  const kpiData = useMemo(() => {
    const filterMonthNum = selectedMonth ? parseInt(String(selectedMonth), 10) : null;
    const filterYearNum = selectedYear ? parseInt(String(selectedYear), 10) : null;

    return filteredEmployees.map(emp => {
      let empTasks = tasks.filter(t => (t.nguoi_phu_trach || '').trim() === (emp.ho_ten || '').trim());

      // Filter by Month
      if (filterMonthNum && !isNaN(filterMonthNum) && filterMonthNum > 0) {
        empTasks = empTasks.filter(t => {
          const dateInfo = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
          return dateInfo.month === filterMonthNum;
        });
      }

      // Filter by Year
      if (filterYearNum && !isNaN(filterYearNum) && filterYearNum > 0) {
        empTasks = empTasks.filter(t => {
          const dateInfo = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
          return dateInfo.year === filterYearNum;
        });
      }

      const total = empTasks.length;
      const completedTasks = empTasks.filter(t => t.trang_thai === 'Hoàn thành');
      const completed = completedTasks.length;
      const overdueTasks = empTasks.filter(t => isTaskOverdue(t));
      const overdue = overdueTasks.length;
      const rate = total > 0 ? (completed / total) : 0;
      const score = Math.max(0, Math.round(rate * 100 - overdue * 5));

      return {
        ...emp,
        empTasks,
        completedTasks,
        overdueTasks,
        total,
        completed,
        overdue,
        rate: Math.round(rate * 100),
        score
      };
    }).sort((a, b) => b.score - a.score);
  }, [filteredEmployees, tasks, selectedMonth, selectedYear]);

  const handleOpenDetailModal = (emp, type) => {
    let tasksList = [];
    let label = '';
    if (type === 'completed') {
      tasksList = emp.completedTasks;
      label = 'Danh sách Công việc đã Hoàn thành';
    } else if (type === 'overdue') {
      tasksList = emp.overdueTasks;
      label = 'Danh sách Công việc Quá hạn';
    } else {
      tasksList = emp.empTasks;
      label = 'Danh sách Tất cả Công việc';
    }

    setDetailModalInfo({
      emp,
      type,
      label,
      tasksList
    });
  };

  const handleExportModalExcel = (modalData) => {
    if (!modalData || !modalData.tasksList || modalData.tasksList.length === 0) {
      if (addToast) addToast('warning', 'Không có dữ liệu', 'Không có công việc nào để xuất Excel!');
      return;
    }

    try {
      if (window.XLSX) {
        const excelRows = modalData.tasksList.map((task, index) => ({
          'STT': index + 1,
          'Số công văn': task.so_cong_van || '',
          'Nơi ban hành': task.noi_ban_hanh || '',
          'Tên công việc': task.ten_cong_viec || '',
          'Phòng ban': task.phong_ban || '',
          'Người phụ trách': task.nguoi_phu_trach || '',
          'Đơn vị / Người phối hợp': task.don_vi_phoi_hop || '',
          'Ngày tạo': formatDate(task.ngay_tao),
          'Deadline': formatDate(task.deadline),
          'Ngày hoàn thành': formatDate(task.ngay_hoan_thanh),
          'Trạng thái': task.trang_thai || '',
          'Đánh giá': calculateEvaluation(task)
        }));

        const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
        worksheet['!cols'] = [
          { wch: 6 },
          { wch: 22 },
          { wch: 22 },
          { wch: 45 },
          { wch: 18 },
          { wch: 22 },
          { wch: 14 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
          { wch: 16 }
        ];

        const workbook = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(workbook, worksheet, 'KPI_Tasks');
        const sanitizedEmpName = (modalData.emp.ho_ten || 'Emp').replace(/\s+/g, '_');
        const filename = `KPI_${sanitizedEmpName}_${modalData.type}.xlsx`;
        window.XLSX.writeFile(workbook, filename);
        if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống tệp ${filename}!`);
        return;
      }

      // Fallback
      fetch('/api/export-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: modalData.tasksList })
      })
      .then(res => res.blob())
      .then(blob => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `KPI_${(modalData.emp.ho_ten || 'Emp').replace(/\s+/g, '_')}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
        if (addToast) addToast('success', 'Xuất Excel thành công', 'Đã tải xuống file Excel chi tiết!');
      });
    } catch (e) {
      console.error('Export Excel error:', e);
      if (addToast) addToast('danger', 'Lỗi xuất Excel', 'Không thể tạo file Excel. Vui lòng thử lại!');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Info */}
      <div className="flex justify-end px-1">
        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60">
          Hiển thị {kpiData.length} công chức
        </span>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
          <i data-lucide="filter" className="w-3.5 h-3.5 text-blue-600"></i>
          <span>Bộ lọc tra cứu KPI Công chức</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 text-xs items-end">
          {/* Department Filter */}
          <div className="lg:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">Lọc theo Phòng ban</label>
            <select
              value={selectedDept}
              disabled={isDeptRestricted}
              onChange={e => {
                if (isDeptRestricted) return;
                setSelectedDept(e.target.value);
                setSelectedEmpName('');
              }}
              className={`form-select w-full ${isDeptRestricted ? 'bg-slate-100 opacity-90 cursor-not-allowed text-slate-700 font-semibold' : ''}`}
            >
              {!isDeptRestricted && <option value="">-- Tất cả phòng ban --</option>}
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Employee Filter (Searchable Dropdown) */}
          <div className="lg:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">Lọc theo Công chức</label>
            <SearchableSelect
              options={[
                { value: '', label: '-- Tất cả công chức --' },
                ...(filteredEmployeesForDropdown?.map(emp => ({
                  value: emp.ho_ten,
                  label: emp.ho_ten,
                  subtext: emp.chuc_vu ? `${emp.chuc_vu} - ${emp.phong_ban || ''}` : emp.phong_ban
                })) || [])
              ]}
              value={selectedEmpName}
              onChange={val => setSelectedEmpName(val)}
              placeholder="-- Tất cả công chức --"
              required={true}
            />
          </div>

          {/* Month Filter */}
          <div className="lg:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Lọc theo Tháng</label>
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="form-select w-full"
            >
              <option value="">-- Tất cả tháng --</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>Tháng {i + 1}</option>
              ))}
            </select>
          </div>

          {/* Year Filter */}
          <div className="lg:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Lọc theo Năm</label>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(e.target.value)}
              className="form-select w-full"
            >
              <option value="">-- Tất cả năm --</option>
              {yearOptions.map(y => (
                <option key={y} value={String(y)}>Năm {y}</option>
              ))}
            </select>
          </div>

          {/* Action Button */}
          <div className="lg:col-span-2 flex items-end">
            <button
              onClick={() => {
                setSelectedDept(isDeptRestricted ? userDept : '');
                setSelectedEmpName('');
                setSelectedMonth('');
                setSelectedYear('');
              }}
              className="btn-secondary text-xs h-[36px] w-full px-3 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              title="Đặt lại bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i>
              <span>Đặt lại bộ lọc</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Ranking Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="custom-table w-full">
          <thead>
            <tr>
              <th className="w-16 text-center">Hạng</th>
              <th className="text-left">Công chức</th>
              <th className="text-left">Phòng ban & Chức vụ</th>
              <th className="w-24 text-center">Tổng CV</th>
              <th className="w-24 text-center">Hoàn thành</th>
              <th className="w-24 text-center">Quá hạn</th>
              <th className="w-24 text-center">Tỷ lệ %</th>
            </tr>
          </thead>
          <tbody>
            {kpiData.length === 0 ? (
              <tr>
                <td colSpan="7" className="text-center py-8 text-slate-400 text-xs font-medium">
                  Không tìm thấy công chức phù hợp với bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              kpiData.map((emp, idx) => (
                <tr key={emp.ma_nv || idx} className="hover:bg-slate-50/80 transition-colors">
                  <td className="text-center font-bold text-slate-400">#{idx + 1}</td>
                  <td className="text-left">
                    <div className="font-bold text-slate-900">{emp.ho_ten}</div>
                  </td>
                  <td className="text-left text-xs text-slate-500">
                    <div className="font-medium text-slate-700">{emp.phong_ban || '--'}</div>
                    <div className="text-[11px] text-slate-400">{emp.chuc_vu || 'Chuyên viên'}</div>
                  </td>
                  <td className="text-center font-bold">
                    <button
                      onClick={() => handleOpenDetailModal(emp, 'all')}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 hover:scale-105 transition-all font-semibold cursor-pointer shadow-2xs"
                      title="Bấm để xem danh sách tất cả công việc"
                    >
                      {emp.total}
                    </button>
                  </td>
                  <td className="text-center font-bold">
                    <button
                      onClick={() => handleOpenDetailModal(emp, 'completed')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:scale-105 transition-all font-semibold cursor-pointer shadow-2xs"
                      title="Bấm để xem danh sách công việc đã hoàn thành"
                    >
                      {emp.completed}
                    </button>
                  </td>
                  <td className="text-center font-bold">
                    <button
                      onClick={() => handleOpenDetailModal(emp, 'overdue')}
                      className={`px-2.5 py-1 rounded-lg transition-all font-semibold cursor-pointer shadow-2xs ${
                        emp.overdue > 0
                          ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 hover:scale-105'
                          : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                      }`}
                      title="Bấm để xem danh sách công việc quá hạn"
                    >
                      {emp.overdue}
                    </button>
                  </td>
                  <td className="text-center font-mono font-semibold text-slate-700">{emp.rate}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      {detailModalInfo && (
        <div className="modal-backdrop z-50">
          <div className="modal-content max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <i data-lucide="list-checks" className="w-5 h-5 text-blue-600"></i>
                  <span>{detailModalInfo.label} - {detailModalInfo.emp.ho_ten}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Phòng ban: {detailModalInfo.emp.phong_ban || 'N/A'} • Hiển thị {detailModalInfo.tasksList.length} công việc
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExportModalExcel(detailModalInfo)}
                  className="btn-success text-xs h-8 px-3 font-semibold inline-flex items-center gap-1.5 shadow-xs hover:bg-emerald-700 transition-colors"
                  title="Tải tệp Excel danh sách công việc này"
                >
                  <i data-lucide="file-spreadsheet" className="w-3.5 h-3.5"></i>
                  <span>Xuất Excel</span>
                </button>
                <button
                  onClick={() => setDetailModalInfo(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors"
                >
                  <i data-lucide="x" className="w-5 h-5"></i>
                </button>
              </div>
            </div>

            {/* Modal Body Table */}
            <div className="p-4 overflow-y-auto max-h-[60vh]">
              {detailModalInfo.tasksList.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs font-medium">
                  Không có công việc nào trong danh mục này.
                </div>
              ) : (
                <table className="custom-table w-full text-xs">
                  <thead>
                    <tr>
                      <th className="w-10 text-center">STT</th>
                      <th className="w-28">Số công văn</th>
                      <th>Tên công việc</th>
                      <th className="w-24 text-center">Deadline</th>
                      <th className="w-28 text-center">Ngày hoàn thành</th>
                      <th className="w-28 text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailModalInfo.tasksList.map((t, idx) => (
                      <tr key={t.id || idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="text-center font-mono text-slate-500">{idx + 1}</td>
                        <td className="font-semibold text-blue-600">{t.so_cong_van || '--'}</td>
                        <td className="font-medium text-slate-800">{t.ten_cong_viec}</td>
                        <td className="text-center text-xs font-medium text-slate-800">{formatDate(t.deadline) !== '--' ? formatDate(t.deadline) : ''}</td>
                        <td className="text-center text-xs font-medium text-slate-800">{formatDate(t.ngay_hoan_thanh) !== '--' ? formatDate(t.ngay_hoan_thanh) : ''}</td>
                        <td className="text-center"><StatusBadge status={t.trang_thai} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                Tổng số: <strong className="text-slate-800">{detailModalInfo.tasksList.length}</strong> công việc
              </span>
              <button
                onClick={() => setDetailModalInfo(null)}
                className="btn-secondary text-xs h-8 px-4 font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 11b. SCHEDULE VIEW COMPONENT (External Link Card Interface)
// ----------------------------------------------------------------------
function ScheduleView() {
  const scheduleUrl = "http://llvdinhmy.somee.com/llv";
  const displayUrl = "llvdinhmy.somee.com/llv";

  return (
    <div className="w-full max-w-4xl mx-auto py-4 md:py-8 px-2">
      {/* Main Preview Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-md overflow-hidden transition-all duration-300">
        
        {/* Banner / Header with Gradient */}
        <div className="relative bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white p-6 md:p-10 overflow-hidden">
          {/* Subtle Decorative Accents */}
          <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none"></div>
          <div className="absolute left-1/2 -top-10 w-32 h-32 rounded-full bg-blue-400/20 blur-xl pointer-events-none"></div>

          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg shrink-0">
                <Icon name="calendar" className="w-8 h-8 md:w-9 md:h-9 text-white" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 mb-2 backdrop-blur-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Hệ thống sẵn sàng
                </div>
                <h2 className="text-xl md:text-2xl font-black text-white tracking-tight leading-tight">
                  Hệ thống Lịch công tác & Làm việc
                </h2>
              </div>
            </div>

            <a
              href={scheduleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full md:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-white text-blue-700 hover:bg-blue-50 font-bold text-sm shadow-lg transition-all duration-200 active:scale-95 group shrink-0"
            >
              <span>Xem Lịch công tác (Mở tab mới)</span>
              <Icon name="external-link" className="w-4 h-4 text-blue-600 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          </div>
        </div>

        {/* Content & Action Footer Callout */}
        <div className="p-6 md:p-8 bg-white">
          {/* Action Footer Callout */}
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Icon name="link-2" className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">Cổng thông tin Lịch công tác:</p>
                <p className="text-xs font-mono text-blue-600 break-all">{displayUrl}</p>
              </div>
            </div>

            <a
              href={scheduleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors shrink-0 shadow-xs"
            >
              <span>Truy cập ngay</span>
              <Icon name="arrow-right" className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: TRA CỨU QUY TẮC & 32 MÃ LOẠI VĂN BẢN
// ----------------------------------------------------------------------
function DocNamingRulesModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const docTypesList = [
    { code: '01', name: 'Nghị quyết' },
    { code: '02', name: 'Quyết định' },
    { code: '03', name: 'Chỉ thị' },
    { code: '04', name: 'Quy chế' },
    { code: '05', name: 'Quy định' },
    { code: '06', name: 'Thông cáo' },
    { code: '07', name: 'Thông báo' },
    { code: '08', name: 'Hướng dẫn' },
    { code: '09', name: 'Chương trình' },
    { code: '10', name: 'Kế hoạch' },
    { code: '11', name: 'Phương án' },
    { code: '12', name: 'Đề án' },
    { code: '13', name: 'Dự án' },
    { code: '14', name: 'Báo cáo' },
    { code: '15', name: 'Tờ trình' },
    { code: '16', name: 'Giấy ủy quyền' },
    { code: '17', name: 'Phiếu gửi' },
    { code: '18', name: 'Phiếu chuyển' },
    { code: '19', name: 'Phiếu báo' },
    { code: '20', name: 'Biên bản' },
    { code: '21', name: 'Hợp đồng' },
    { code: '22', name: 'Công văn' },
    { code: '23', name: 'Công điện' },
    { code: '24', name: 'Bản ghi nhớ' },
    { code: '25', name: 'Bản thỏa thuận' },
    { code: '26', name: 'Giấy mời' },
    { code: '27', name: 'Giấy giới thiệu' },
    { code: '28', name: 'Giấy nghỉ phép' },
    { code: '29', name: 'Thư công' },
    { code: '30', name: 'Bản đồ' },
    { code: '31', name: 'Bản vẽ kỹ thuật' },
    { code: '32', name: 'Khác' }
  ];

  const agencyCodesList = [
    { code: 'H01.151', name: 'UBND xã Định Mỹ' },
    { code: 'H01.151.01', name: 'Trung tâm Phục vụ hành chính công xã Định Mỹ' },
    { code: 'H01.151.02', name: 'Văn phòng HĐND và UBND xã Định Mỹ' },
    { code: 'H01.151.03', name: 'Phòng Kinh tế xã Định Mỹ' },
    { code: 'H01.151.04', name: 'Phòng Văn hóa - Xã hội xã Định Mỹ' },
    { code: 'H01.151.05', name: 'Trung tâm Dịch vụ tổng hợp xã Định Mỹ' }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animation-fadeIn">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-[#18224b] text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-xs text-white shrink-0">
              <Icon name="book-open" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base tracking-tight uppercase">Tra cứu Quy tắc & 32 Mã loại Văn bản</h3>
              <p className="text-xs text-blue-200/80">UBND XÃ ĐỊNH MỸ • Chuẩn Quyết định 3470/QĐ-UBND & TT 05/2025/TT-BNV</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-slate-800 text-sm">
          {/* Section 1: Agency Codes */}
          <div>
            <h4 className="font-extrabold text-blue-900 text-sm uppercase tracking-tight mb-3 flex items-center gap-2">
              <Icon name="building" className="w-4 h-4 text-blue-600" />
              1. Danh mục Mã định danh điện tử Cơ quan/Đơn vị (UBND Xã Định Mỹ)
            </h4>
            <div className="overflow-hidden border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                    <th className="p-3 w-40">Mã định danh</th>
                    <th className="p-3">Cơ quan / Đơn vị ban hành</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {agencyCodesList.map((item, idx) => (
                    <tr key={idx} className="hover:bg-blue-50/40 transition-colors">
                      <td className="p-3 font-mono font-bold text-blue-700">{item.code}</td>
                      <td className="p-3 font-medium text-slate-800">{item.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2: 32 Document Types Grid */}
          <div>
            <h4 className="font-extrabold text-blue-900 text-sm uppercase tracking-tight mb-3 flex items-center gap-2">
              <Icon name="file-text" className="w-4 h-4 text-blue-600" />
              2. Bảng 32 Mã loại Văn bản chuẩn (Nghị định 30/2020/NĐ-CP)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-xs">
              {docTypesList.map((dt) => (
                <div key={dt.code} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 hover:border-blue-300 hover:bg-blue-50/50 transition-all">
                  <span className="w-7 h-7 rounded-lg bg-blue-600 text-white font-mono font-bold flex items-center justify-center shrink-0 text-xs shadow-2xs">
                    {dt.code}
                  </span>
                  <span className="font-semibold text-slate-800 truncate">{dt.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Formatting Rules */}
          <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-4 space-y-2 text-xs text-slate-700">
            <h4 className="font-bold text-blue-900 flex items-center gap-2 text-sm">
              <Icon name="shield-check" className="w-4 h-4 text-blue-600" />
              3. Cấu trúc Đặt tên File & Mã định danh Văn bản
            </h4>
            <p className="font-mono bg-white p-2 rounded-lg border border-blue-200 text-blue-800 font-bold">
              [Mã cơ quan].[Năm].[Tháng].[Ngày].[Số].[Ký hiệu cơ quan].[Mã loại].[Mở rộng]
            </p>
            <p>• Ví dụ chuẩn: <code className="font-mono font-bold text-blue-700">H01.151.2026.08.25.125.UBND.22.pdf</code></p>
            <p>• Quy tắc ký hiệu: Với <code className="font-mono font-bold">05/GM-UBND</code>, tách <code className="font-mono text-blue-700 font-bold">GM</code> là Giấy mời (mã 26), lấy <code className="font-mono text-blue-700 font-bold">UBND</code> làm Ký hiệu cơ quan ban hành.</p>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors"
          >
            Đóng cửa sổ
          </button>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// 11c. AI DOCUMENT NAMING ASSISTANT VIEW COMPONENT
// ----------------------------------------------------------------------
function DocNamingView({ user, addToast }) {
  const userName = user?.name || 'Quản trị viên Hệ thống';
  const userInitial = userName.charAt(0).toUpperCase() || 'Q';
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);

  const STORAGE_KEY = 'qlcv_doc_naming_messages';
  const CLEARED_KEY = 'qlcv_doc_naming_cleared';

  const WELCOME_MESSAGE = {
    id: 'welcome-ai-msg',
    sender: 'ai',
    text: 'Xin chào! Tôi là Trợ lý AI Định Mỹ, chuyên hỗ trợ bạn đặt tên file và mã định danh văn bản chuẩn xác theo quy định (QĐ 3470/QĐ-UBND & TT 05/2025/TT-BNV). Bạn có thể gửi ảnh chụp, tài liệu, nhập nội dung văn bản hoặc chọn các gợi ý bên dưới để bắt đầu.',
    timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  };

  const [messages, setMessages] = useState(() => {
    try {
      const isCleared = localStorage.getItem(CLEARED_KEY);
      if (isCleared === 'true') return [WELCOME_MESSAGE];
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [WELCOME_MESSAGE];
  });

  const [inputPrompt, setInputPrompt] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef(null);
  const chatBottomRef = useRef(null);

  const scrollToBottom = () => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Persist chat history to localStorage
  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.removeItem(CLEARED_KEY);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
      }
    } catch (e) {}
  }, [messages]);

  // Trigger Confirmation Modal for clear chat
  const handleClearChatRequest = () => {
    setIsConfirmClearOpen(true);
  };

  // Perform persistent clear chat on confirmation
  const handleConfirmClearChat = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(CLEARED_KEY, 'true');
    } catch (e) {}
    setMessages([WELCOME_MESSAGE]);
    setIsConfirmClearOpen(false);
    if (addToast) addToast('Đã xóa đoạn chat thành công!', 'success');
  };

  // Ultra-compact 2 Core Preset Cards
  const presetCards = [
    {
      icon: 'book-open',
      badge: 'TT 05/2025/TT-BNV',
      title: 'Tra cứu 32 Mã loại',
      desc: 'Mở cửa sổ danh mục 32 mã loại văn bản (TT 05/2025/TT-BNV)',
      action: 'modal'
    },
    {
      icon: 'building',
      badge: 'Mã H01.151',
      title: 'Mã định danh Xã',
      desc: 'Tra cứu mã định danh H01.151 và các phòng ban trực thuộc',
      prompt: 'Cho tôi biết mã định danh điện tử của UBND xã Định Mỹ và các phòng ban trực thuộc?'
    }
  ];

  // Clipboard Paste Handler (Ctrl + V)
  const handlePaste = (e) => {
    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData || !clipboardData.items) return;

    const items = Array.from(clipboardData.items);
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;

        if (file.size > 20 * 1024 * 1024) {
          if (addToast) addToast('Ảnh dán quá lớn (tối đa 20MB)', 'error');
          return;
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
          const result = evt.target.result;
          const base64Data = result.split(',')[1] || '';
          const mimeType = file.type || 'image/png';
          const fileName = `Clipboard_Image_${Date.now()}.png`;

          setAttachments(prev => [
            ...prev,
            {
              name: fileName,
              mimeType: mimeType,
              data: base64Data,
              previewUrl: result,
              size: (file.size / 1024).toFixed(1) + ' KB'
            }
          ]);

          if (addToast) addToast('📷 Đã dán ảnh từ bộ nhớ tạm (Clipboard)!', 'success');
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    files.forEach(file => {
      if (file.size > 20 * 1024 * 1024) {
        if (addToast) addToast('Tệp quá lớn (tối đa 20MB)', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = (evt) => {
        const result = evt.target.result;
        const base64Data = result.split(',')[1] || '';
        const mimeType = file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

        setAttachments(prev => [
          ...prev,
          {
            name: file.name,
            mimeType: mimeType,
            data: base64Data,
            previewUrl: mimeType.startsWith('image/') ? result : null,
            size: (file.size / 1024).toFixed(1) + ' KB'
          }
        ]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSendMessage = async (customPrompt) => {
    const promptToSend = typeof customPrompt === 'string' ? customPrompt : inputPrompt;
    if (!promptToSend.trim() && attachments.length === 0) return;

    const userMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: promptToSend,
      attachments: [...attachments],
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMessage]);
    setInputPrompt('');
    const currentAttachments = [...attachments];
    setAttachments([]);
    setIsLoading(true);

    try {
      const historyPayload = messages.map(m => ({
        sender: m.sender,
        text: m.text,
        attachments: m.attachments ? m.attachments.map(a => ({ mimeType: a.mimeType, data: a.data })) : []
      }));

      const res = await fetch('/api/ai/doc-naming', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToSend,
          attachments: currentAttachments.map(a => ({ mimeType: a.mimeType, data: a.data })),
          history: historyPayload
        })
      });

      const data = await res.json();
      if (data.success && data.text) {
        setMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'ai',
            text: data.text,
            timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      } else {
        throw new Error(data.error || 'Không nhận được phản hồi từ hệ thống AI');
      }
    } catch (err) {
      console.error('Error doc naming AI call:', err);
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'ai',
          text: `⚠️ **Lỗi xử lý**: ${err.message}. Vui lòng thử lại hoặc kiểm tra kết nối mạng.`,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      if (addToast) addToast(err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    if (addToast) addToast('Đã sao chép tên file / nội dung!', 'success');
  };

  const extractFileName = (text) => {
    if (!text) return null;

    // 1. Code blocks ```filename ... ``` or ``` ... ```
    const codeBlockMatch = text.match(/```(?:filename)?\s*\n?\s*(H01\.[0-9a-zA-Z\.\-]+(?:\.pdf|\.docx|\.doc)?)\s*\n?\s*```/i);
    if (codeBlockMatch) {
      let fn = codeBlockMatch[1].trim();
      if (!/\.(pdf|docx|doc)$/i.test(fn)) fn += '.pdf';
      return fn;
    }

    // 2. Full filename ending with extension .pdf / .docx / .doc
    const extMatch = text.match(/(H01\.[0-9a-zA-Z\.\-]+\.(?:pdf|docx|doc))/i);
    if (extMatch) {
      return extMatch[1].trim();
    }

    // 3. Full multi-part identifier e.g. H01.151.2026.08.25.125.UBND.22 or H01.151.02.2026.08.20.03.VP.10
    const fullIdMatch = text.match(/(H01\.[0-9a-zA-Z]+(?:\.[0-9a-zA-Z]+){4,}(?:\.pdf|\.docx|\.doc)?)/i);
    if (fullIdMatch) {
      let fn = fullIdMatch[1].trim().replace(/\.$/, '');
      if (!/\.(pdf|docx|doc)$/i.test(fn)) fn += '.pdf';
      return fn;
    }

    // 4. H01. pattern containing a 4-digit year (e.g. 2026)
    const yearMatch = text.match(/(H01\.[0-9a-zA-Z\.\-]*20[2-3][0-9][0-9a-zA-Z\.\-]*)/i);
    if (yearMatch) {
      let fn = yearMatch[1].trim().replace(/\.$/, '');
      if (!/\.(pdf|docx|doc)$/i.test(fn)) fn += '.pdf';
      return fn;
    }

    return null;
  };

  const renderAiTextContent = (text) => {
    const fileName = extractFileName(text);

    if (fileName) {
      let explanation = null;
      const expMatch = text.match(/\*\((.*?)\)\*/s) || text.match(/\((Đã kiểm tra.*?)\)/s);
      if (expMatch) {
        explanation = expMatch[1].trim();
      } else {
        explanation = "Đã kiểm tra đầy đủ các thành phần theo chuẩn Nghị định 30/2020/NĐ-CP & TT 05/2025/TT-BNV";
      }

      return (
        <div className="space-y-3">
          <p className="font-bold text-slate-800 text-sm">Tên file đề xuất:</p>
          
          {/* Filename box with Copy button matching Image 2 */}
          <div className="bg-[#f0f4ff] border border-blue-200/90 rounded-xl p-3 flex items-center justify-between gap-3 shadow-2xs">
            <code className="text-sm font-mono font-bold text-[#2563eb] select-all truncate block">
              {fileName}
            </code>
            <button
              type="button"
              onClick={() => copyToClipboard(fileName)}
              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-100 transition-colors shrink-0 cursor-pointer"
              title="Sao chép tên file"
            >
              <Icon name="copy" className="w-4 h-4" />
            </button>
          </div>

          {/* Explanation line matching Image 2 */}
          <p className="text-xs text-slate-600 italic leading-relaxed">
            *({explanation.startsWith('Đã') ? explanation : `Đã kiểm tra đầy đủ các thành phần: ${explanation}`})*
          </p>
        </div>
      );
    }

    if (window.marked && typeof window.marked.parse === 'function') {
      try {
        return <div className="prose prose-slate prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: window.marked.parse(text) }} />;
      } catch (e) {}
    }
    return <p className="whitespace-pre-wrap text-sm text-slate-800">{text}</p>;
  };

  return (
    <div
      className="flex flex-col h-[calc(100vh-5.5rem)] max-w-6xl mx-auto bg-white rounded-2xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.08),0_8px_10px_-6px_rgba(0,0,0,0.04)] border border-slate-200/90 overflow-hidden"
      onPaste={handlePaste}
    >
      {/* 1. MASTER HEADER BANNER (Top of Floating Card) */}
      <div className="bg-[#18224b] text-white p-3.5 md:p-4 shrink-0 border-b border-blue-900/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/90 backdrop-blur-xs flex items-center justify-center shadow-xs text-white shrink-0">
              <Icon name="sparkles" className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-extrabold text-white text-sm md:text-base uppercase tracking-tight">TRỢ LÝ AI ĐẶT TÊN FILE & MÃ ĐỊNH DANH</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  Gemini API 3.6 Flash
                </span>
              </div>
              <p className="text-[11px] md:text-xs text-blue-200/80 mt-0.5">
                UBND XÃ ĐỊNH MỸ, TỈNH AN GIANG • QĐ 3470/QĐ-UBND & TT 05/2025/TT-BNV
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold backdrop-blur-xs transition-all shadow-2xs cursor-pointer"
            >
              <Icon name="search" className="w-4 h-4" />
              <span>Tra cứu quy tắc & Mã 32</span>
            </button>

            <button
              type="button"
              onClick={handleClearChatRequest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-600/40 border border-red-400/30 text-white text-xs font-semibold backdrop-blur-xs transition-all shadow-2xs cursor-pointer"
              title="Xóa toàn bộ tin nhắn đoạn chat"
            >
              <Icon name="trash-2" className="w-4 h-4" />
              <span>Xóa đoạn chat</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. CHAT MESSAGES BODY (Inside Card with subtle slate background) */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4 bg-slate-50/60">
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} max-w-4xl ${isUser ? 'ml-auto' : 'mr-auto'}`}
            >
              {/* Avatar Icon */}
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs ${
                  isUser
                    ? 'bg-[#3b59df] text-white'
                    : 'bg-[#3b59df] text-white'
                }`}
              >
                {isUser ? (
                  <span className="text-sm font-extrabold">{userInitial}</span>
                ) : (
                  <Icon name="bot" className="w-5 h-5 text-white" />
                )}
              </div>

              {/* Bubble Card */}
              <div
                className={`flex-1 rounded-2xl p-4 shadow-2xs ${
                  isUser
                    ? 'bg-[#3b59df] text-white rounded-tr-xs'
                    : 'bg-white border border-slate-200/90 text-slate-800 rounded-tl-xs'
                }`}
              >
                <div className={`flex items-center justify-between text-xs mb-2 ${isUser ? 'text-blue-100' : 'text-slate-400'}`}>
                  <span className="font-semibold">{isUser ? userName : 'Trợ lý AI Định Mỹ'}</span>
                  <span className="text-[11px]">{msg.timestamp}</span>
                </div>

                {isUser && msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {msg.attachments.map((att, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-blue-700/60 rounded-lg p-1.5 text-xs text-white">
                        {att.previewUrl ? (
                          <img src={att.previewUrl} alt={att.name} className="w-10 h-10 object-cover rounded" />
                        ) : (
                          <Icon name="file-text" className="w-4 h-4 text-blue-200" />
                        )}
                        <span className="truncate max-w-[150px] font-medium">{att.name}</span>
                      </div>
                    ))}
                  </div>
                )}

                {isUser ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>
                ) : (
                  renderAiTextContent(msg.text)
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-start gap-3 max-w-xl">
            <div className="w-9 h-9 rounded-xl bg-[#3b59df] text-white flex items-center justify-center shrink-0 shadow-2xs">
              <Icon name="bot" className="w-5 h-5 animate-pulse" />
            </div>
            <div className="bg-white border border-slate-200/90 rounded-2xl rounded-tl-xs p-4 shadow-2xs flex items-center gap-3">
              <Spinner className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-medium text-slate-600 animate-pulse">
                Đang đọc văn bản và phân tích quy chuẩn mã định danh...
              </span>
            </div>
          </div>
        )}

        <div ref={chatBottomRef} />
      </div>

      {/* 3. FOOTER CONTROLS & INPUT BAR (Bottom of Floating Card) */}
      <div className="bg-white border-t border-slate-200/80 p-3 shrink-0 space-y-2">
        {/* Ultra-thin 2 Core Preset Micro-Cards Grid */}
        {messages.length <= 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {presetCards.map((card, idx) => (
              <div
                key={idx}
                onClick={() => {
                  if (card.action === 'modal') setIsModalOpen(true);
                  else if (card.prompt) handleSendMessage(card.prompt);
                }}
                className="group py-1 px-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/60 shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center gap-2"
                title={card.desc}
              >
                <div className="w-6 h-6 rounded-md bg-white text-blue-600 font-bold flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors border border-blue-100/80 shadow-2xs">
                  <Icon name={card.icon} className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1 flex items-center justify-between gap-1">
                  <h4 className="font-bold text-slate-800 text-[11px] truncate group-hover:text-blue-700 transition-colors">
                    {card.title}
                  </h4>
                  <span className="text-[9px] font-semibold text-slate-400 shrink-0">
                    {card.badge}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Attachments Preview Area */}
        {attachments.length > 0 && (
          <div className="bg-slate-100/90 p-2 rounded-xl border border-slate-200 flex items-center gap-3 overflow-x-auto">
            <span className="text-xs font-bold text-slate-600 shrink-0">Đã đính kèm ({attachments.length}):</span>
            {attachments.map((att, idx) => (
              <div key={idx} className="relative flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-700 shrink-0">
                {att.previewUrl ? (
                  <img src={att.previewUrl} alt={att.name} className="w-7 h-7 object-cover rounded" />
                ) : (
                  <Icon name="file-text" className="w-4 h-4 text-blue-600" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold truncate max-w-[120px]">{att.name}</p>
                  <span className="text-[10px] text-slate-400">{att.size}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  className="ml-1 text-slate-400 hover:text-red-600 transition-colors p-0.5 rounded"
                >
                  <Icon name="x" className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Input Bar Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2 bg-slate-50/80 rounded-2xl p-2 border border-slate-200/90 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100 transition-all shadow-2xs"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*,.pdf,.doc,.docx,.txt"
            multiple
            className="hidden"
          />
          
          {/* Attachment Paperclip Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors shrink-0 border border-slate-200/80 shadow-2xs ml-0.5"
            title="Đính kèm tệp văn bản hoặc ảnh chụp"
          >
            <Icon name="paperclip" className="w-4.5 h-4.5" />
          </button>

          {/* Text Input with Paste Support */}
          <input
            type="text"
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder="Nhập nội dung văn bản, số/ký hiệu, dán ảnh (Ctrl+V) hoặc đính kèm PDF..."
            disabled={isLoading}
            className="flex-1 border-0 focus:outline-none focus:ring-0 text-sm text-slate-800 placeholder:text-slate-400 bg-transparent px-2"
          />

          {/* Send AI Button (Inset inside container with rounded-xl 4 sides) */}
          {(() => {
            const hasData = Boolean(inputPrompt.trim() || attachments.length > 0);
            const isButtonDisabled = isLoading || !hasData;

            return (
              <button
                type="submit"
                disabled={isButtonDisabled}
                className={`px-4 py-2 mr-0.5 rounded-xl font-extrabold text-sm flex items-center gap-2 transition-all duration-200 shrink-0 ${
                  isButtonDisabled
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300/40 opacity-75'
                    : 'bg-[#8382f6] hover:bg-[#7170f5] text-white shadow-md shadow-indigo-400/30 active:scale-95 cursor-pointer'
                }`}
                title={hasData ? 'Gửi cho Trợ lý AI' : 'Vui lòng nhập nội dung hoặc đính kèm tệp để gửi'}
              >
                <svg className="w-4 h-4 text-white fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
                <span>Gửi AI</span>
              </button>
            );
          })()}
        </form>
      </div>

      {/* Modal 32 Mã loại Văn bản */}
      <DocNamingRulesModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />

      {/* Confirmation Dialog Popup for Clear Chat */}
      {isConfirmClearOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 transform transition-all space-y-4">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center shrink-0 border border-amber-100">
                <Icon name="alert-triangle" className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-800 text-base">Xác nhận xóa đoạn chat</h3>
                <p className="text-xs text-slate-400 mt-0.5">Thao tác này không thể hoàn tác</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200/80">
              Bạn có chắc chắn muốn xóa toàn bộ lịch sử đoạn chat này không? Tất cả các tin nhắn và tài liệu đính kèm trong phiên làm việc hiện tại sẽ bị xóa sạch.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmClearOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmClearChat}
                className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-red-600 hover:bg-red-700 shadow-md shadow-red-500/20 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <Icon name="trash-2" className="w-3.5 h-3.5" />
                <span>Xác nhận xóa</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 12. REPORTS VIEW COMPONENT
// ----------------------------------------------------------------------
function ReportsView({ tasks = [], employees = [], categories, user, addToast }) {
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const userDept = user?.department || '';
  const isDeptRestricted = !hasAllDeptAccess && userDept && userDept !== 'ALL';

  // Initial Filter States
  const [selectedDept, setSelectedDept] = useState(() => isDeptRestricted ? userDept : '');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Selected card modal state
  const [modalConfig, setModalConfig] = useState(null);
  // Selected task for detailed view modal
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState(null);

  useEffect(() => {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }, [selectedDept, selectedMonth, selectedYear, fromDate, toDate, modalConfig, selectedTaskForDetail]);

  // Department List
  const departmentList = useMemo(() => {
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      return categories.departments;
    }
    return window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'ĐC - XD', 'VP - TK', 'Tài chính'];
  }, [categories]);

  // Year Options (5 years: currentYear - 3 to currentYear + 1)
  const yearOptions = useMemo(() => {
    const years = new Set();
    const currentYear = new Date().getFullYear();
    for (let y = currentYear - 3; y <= currentYear + 1; y++) {
      years.add(y);
    }
    tasks.forEach(t => {
      const d = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
      if (d.year) years.add(d.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [tasks]);

  // Reset Filters
  const handleResetFilters = () => {
    setSelectedDept(isDeptRestricted ? userDept : '');
    setSelectedMonth('');
    setSelectedYear('');
    setFromDate('');
    setToDate('');
  };

  // Filter Tasks based on active toolbar settings
  const filteredReportTasks = useMemo(() => {
    const activeDept = isDeptRestricted ? userDept : selectedDept;
    const monthNum = selectedMonth ? parseInt(String(selectedMonth), 10) : null;
    const yearNum = selectedYear ? parseInt(String(selectedYear), 10) : null;
    const fromTime = fromDate ? parseDateToTimestamp(fromDate) : 0;
    const toTime = toDate ? (parseDateToTimestamp(toDate) + 86399999) : 0;

    return tasks.filter(t => {
      // 1. Department Filter
      if (activeDept && activeDept !== '') {
        if ((t.phong_ban || '').trim().toLowerCase() !== activeDept.trim().toLowerCase()) {
          return false;
        }
      }
      // 2. Month Filter
      if (monthNum && monthNum > 0) {
        const dInfo = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
        if (dInfo.month !== monthNum) return false;
      }
      // 3. Year Filter
      if (yearNum && yearNum > 0) {
        const dInfo = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh, t.thang, t.nam);
        if (dInfo.year !== yearNum) return false;
      }
      // 4. Date Range Filter (ngay_tao)
      const tTime = parseDateToTimestamp(t.ngay_tao);
      if (fromTime > 0 && tTime < fromTime) return false;
      if (toTime > 0 && tTime > toTime) return false;

      return true;
    });
  }, [tasks, selectedDept, isDeptRestricted, userDept, selectedMonth, selectedYear, fromDate, toDate]);

  // Breakdown metrics for the 6 core cards
  const metrics = useMemo(() => {
    const todayTime = new Date().setHours(0, 0, 0, 0);

    const total = filteredReportTasks;
    const completed = filteredReportTasks.filter(t => (t.trang_thai || '').trim() === 'Hoàn thành');
    
    const inProgressOnTime = filteredReportTasks.filter(t => {
      const st = (t.trang_thai || '').trim();
      if (st !== 'Đang thực hiện') return false;
      const dlTime = parseDateToTimestamp(t.deadline);
      return !t.deadline || dlTime === 0 || dlTime >= todayTime;
    });

    const inProgressOverdue = filteredReportTasks.filter(t => {
      const st = (t.trang_thai || '').trim();
      if (st !== 'Đang thực hiện') return false;
      const dlTime = parseDateToTimestamp(t.deadline);
      return dlTime > 0 && dlTime < todayTime;
    });

    const pausedOrCancelled = filteredReportTasks.filter(t => {
      const st = (t.trang_thai || '').trim().toLowerCase();
      return st === 'tạm dừng' || st === 'tam dung' || st === 'hủy' || st === 'huy' || st === 'hủy bỏ' || st === 'huy bo';
    });

    const noDeadline = filteredReportTasks.filter(t => {
      if (!t.deadline) return true;
      const str = String(t.deadline).trim().toLowerCase();
      return str === '' || str === '--' || str === 'n/a' || str === 'khong' || parseDateToTimestamp(t.deadline) === 0;
    });

    const totalCount = total.length;
    const completedCount = completed.length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    return {
      total,
      completed,
      inProgressOnTime,
      inProgressOverdue,
      pausedOrCancelled,
      noDeadline,
      completionRate
    };
  }, [filteredReportTasks]);

  // Export Modal Tasks to Excel
  const handleExportModalExcel = (taskList, categoryTitle) => {
    if (!window.XLSX) {
      if (addToast) addToast('error', 'Lỗi', 'Thư viện Excel chưa sẵn sàng!');
      else alert('Thư viện Excel chưa sẵn sàng!');
      return;
    }

    try {
      const excelRows = taskList.map((t, idx) => ({
        'STT': idx + 1,
        'Số công văn': t.so_cong_van || '',
        'Nơi ban hành': t.noi_ban_hanh || '',
        'Tên công việc': t.ten_cong_viec || '',
        'Mô tả': t.mo_ta || '',
        'Phòng ban': t.phong_ban || '',
        'Người phụ trách': t.nguoi_phu_trach || '',
        'Ngày tạo': t.ngay_tao || '',
        'Deadline': t.deadline || '',
        'Ngày hoàn thành': t.ngay_hoan_thanh || '',
        'Trạng thái': t.trang_thai || '',
        'Kết quả': t.ket_qua || '',
        'Ghi chú': t.ghi_chu || ''
      }));

      const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
      worksheet['!cols'] = [
        { wch: 6 }, { wch: 20 }, { wch: 20 }, { wch: 40 }, { wch: 30 },
        { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
        { wch: 16 }, { wch: 20 }, { wch: 20 }
      ];

      const workbook = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(workbook, worksheet, 'BaoCaoChiTiet');
      const cleanTitle = (categoryTitle || 'BaoCao_CongViec').replace(/[^a-zA-Z0-9_\-]/g, '_');
      const filename = `${cleanTitle}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      window.XLSX.writeFile(workbook, filename);
      if (addToast) addToast('success', 'Thành công', `Đã xuất tệp Excel "${filename}"`);
    } catch (e) {
      console.error('Error exporting Excel:', e);
      alert('Không thể xuất tệp Excel: ' + e.message);
    }
  };

  // Export All Filtered Report Tasks to Excel
  const handleExportAllReportExcel = () => {
    handleExportModalExcel(filteredReportTasks, 'BaoCao_TongHop_CongViec');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight">Báo cáo Tổng hợp Công việc</h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">Theo dõi, thống kê chi tiết tiến độ công việc theo khoảng thời gian và phòng ban</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportAllReportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs hover:shadow transition-all flex items-center gap-1.5 active:scale-95"
          >
            <Icon name="file-spreadsheet" className="w-4 h-4" />
            <span>Xuất Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Icon name="printer" className="w-4 h-4 text-slate-500" />
            <span>In Báo cáo (PDF)</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Icon name="filter" className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Bộ lọc tra cứu báo cáo</h3>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-slate-500 hover:text-blue-600 flex items-center gap-1 transition-colors"
          >
            <Icon name="rotate-ccw" className="w-3.5 h-3.5" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          {/* Department Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Phòng ban</label>
            <select
              value={isDeptRestricted ? userDept : selectedDept}
              disabled={isDeptRestricted}
              onChange={(e) => setSelectedDept(e.target.value)}
              className={`form-select w-full ${
                isDeptRestricted ? 'bg-slate-100 text-slate-500 cursor-not-allowed font-semibold' : ''
              }`}
            >
              {!isDeptRestricted && <option value="">-- Tất cả phòng ban --</option>}
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* From Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Từ ngày (Ngày tạo)</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full text-xs font-medium border border-slate-200 rounded-xl px-3 py-2 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
            />
          </div>

          {/* To Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Đến ngày (Ngày tạo)</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full text-xs font-medium border border-slate-200 rounded-xl px-3 py-2 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
            />
          </div>

          {/* Month Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Tháng định kỳ</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="form-select w-full"
            >
              <option value="">-- Tất cả tháng --</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          </div>

          {/* Year Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Năm định kỳ</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="form-select w-full"
            >
              <option value="">-- Tất cả năm --</option>
              {yearOptions.map(y => (
                <option key={y} value={y}>Năm {y}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 6 Core Overview Statistics Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-800 text-sm">Thống kê Tổng quan Công việc</h3>
          <span className="text-xs text-slate-500 font-medium">Bấm vào từng thẻ để xem danh sách chi tiết và xuất Excel</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {/* Card 1: Tổng công việc */}
          <div
            onClick={() => setModalConfig({ title: 'Tổng công việc', tasks: metrics.total, theme: 'blue' })}
            className="p-4 bg-blue-50/70 hover:bg-blue-100/70 border border-blue-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">TỔNG CÔNG VIỆC</span>
              <div className="w-8 h-8 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="file-text" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-blue-700 mb-1">{metrics.total.length}</div>
            <div className="text-[11px] text-blue-600 font-semibold flex items-center justify-between">
              <span>Công việc khả dụng</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 2: Đang thực hiện (Đúng hạn) */}
          <div
            onClick={() => setModalConfig({ title: 'Đang thực hiện (Trong hạn)', tasks: metrics.inProgressOnTime, theme: 'sky' })}
            className="p-4 bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">ĐANG THỰC HIỆN</span>
              <div className="w-8 h-8 rounded-xl bg-sky-600/10 text-sky-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="clock" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-sky-700 mb-1">{metrics.inProgressOnTime.length}</div>
            <div className="text-[11px] text-sky-600 font-semibold flex items-center justify-between">
              <span>Đang đúng tiến độ</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 3: Đã hoàn thành */}
          <div
            onClick={() => setModalConfig({ title: 'Đã hoàn thành', tasks: metrics.completed, theme: 'emerald' })}
            className="p-4 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">HOÀN THÀNH</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="check-circle-2" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-emerald-700 mb-1">{metrics.completed.length}</div>
            <div className="text-[11px] text-emerald-600 font-semibold flex items-center justify-between">
              <span>Đạt {metrics.completionRate}% tổng số</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 4: Đang thực hiện trễ hạn */}
          <div
            onClick={() => setModalConfig({ title: 'Đang thực hiện trễ hạn', tasks: metrics.inProgressOverdue, theme: 'rose' })}
            className="p-4 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">ĐANG TRỄ HẠN</span>
              <div className="w-8 h-8 rounded-xl bg-rose-600/10 text-rose-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="alert-triangle" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-rose-700 mb-1">{metrics.inProgressOverdue.length}</div>
            <div className="text-[11px] text-rose-600 font-semibold flex items-center justify-between">
              <span>Quá deadline</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 5: Tạm dừng + Hủy */}
          <div
            onClick={() => setModalConfig({ title: 'Tạm dừng / Hủy bỏ', tasks: metrics.pausedOrCancelled, theme: 'amber' })}
            className="p-4 bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">TẠM DỪNG / HỦY</span>
              <div className="w-8 h-8 rounded-xl bg-amber-600/10 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="pause-circle" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-amber-700 mb-1">{metrics.pausedOrCancelled.length}</div>
            <div className="text-[11px] text-amber-600 font-semibold flex items-center justify-between">
              <span>Đang ngưng/đã hủy</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 6: Không có hạn */}
          <div
            onClick={() => setModalConfig({ title: 'Không có hạn deadline', tasks: metrics.noDeadline, theme: 'purple' })}
            className="p-4 bg-purple-50/70 hover:bg-purple-100/70 border border-purple-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">KHÔNG CÓ HẠN</span>
              <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="calendar-off" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-purple-700 mb-1">{metrics.noDeadline.length}</div>
            <div className="text-[11px] text-purple-600 font-semibold flex items-center justify-between">
              <span>Thường xuyên/thường nhật</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Xem chi tiết →</span>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Modal Component */}
      {modalConfig && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-scaleUp">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  <Icon name="file-text" className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-tight">
                    Danh sách chi tiết: {modalConfig.title}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Tìm thấy <span className="font-bold text-blue-600">{modalConfig.tasks.length}</span> công việc thỏa mãn điều kiện
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportModalExcel(modalConfig.tasks, modalConfig.title)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 active:scale-95"
                >
                  <Icon name="file-spreadsheet" className="w-4 h-4" />
                  <span>Xuất Excel nhóm này</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalConfig(null)}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 flex items-center justify-center transition-colors"
                >
                  <Icon name="x" className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: Task Table */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
              {modalConfig.tasks.length === 0 ? (
                <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <Icon name="inbox" className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-600">Không tìm thấy công việc nào thỏa mãn</p>
                  <p className="text-xs text-slate-400 mt-1">Vui lòng thay đổi mốc thời gian hoặc bộ lọc phòng ban</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 w-12 text-center">STT</th>
                        <th className="px-3 py-2.5 w-32">Số CV</th>
                        <th className="px-3 py-2.5">Tên công việc</th>
                        <th className="px-3 py-2.5 w-36">Phòng ban</th>
                        <th className="px-3 py-2.5 w-36">Người phụ trách</th>
                        <th className="px-3 py-2.5 w-28">Ngày tạo</th>
                        <th className="px-3 py-2.5 w-28">Deadline</th>
                        <th className="px-3 py-2.5 w-32 text-center">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-white font-medium text-slate-800">
                      {modalConfig.tasks.map((t, idx) => {
                        const st = (t.trang_thai || '').trim();
                        let badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
                        if (st === 'Hoàn thành') badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        else if (st === 'Đang thực hiện') badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
                        else if (st === 'Tạm dừng' || st === 'Hủy' || st === 'Hủy bỏ') badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';

                        return (
                          <tr key={t.id || idx} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-3 py-2.5 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTaskForDetail(t)}
                                className="font-bold text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors inline-flex items-center gap-1 group/btn"
                                title="Bấm để xem chi tiết toàn bộ thông tin công việc"
                              >
                                <span>{t.so_cong_van || '--'}</span>
                                <Icon name="external-link" className="w-3 h-3 text-blue-500 opacity-60 group-hover/btn:opacity-100 transition-opacity" />
                              </button>
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTaskForDetail(t)}
                                className="font-bold text-slate-900 hover:text-blue-600 hover:underline text-left transition-colors leading-normal"
                                title="Bấm để xem chi tiết toàn bộ thông tin công việc"
                              >
                                {t.ten_cong_viec || '--'}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">{t.phong_ban || '--'}</td>
                            <td className="px-3 py-2.5 text-slate-700 font-semibold">{t.nguoi_phu_trach || '--'}</td>
                            <td className="px-3 py-2.5 text-slate-500">{t.ngay_tao || '--'}</td>
                            <td className="px-3 py-2.5 text-slate-500">{t.deadline || '--'}</td>
                            <td className="px-3 py-2.5 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass}`}>
                                {st || 'Mới tạo'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalConfig(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs shadow-2xs transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Detail Modal Overlay */}
      {selectedTaskForDetail && (
        <TaskDetailModal
          task={selectedTaskForDetail}
          isViewOnly={true}
          onClose={() => setSelectedTaskForDetail(null)}
        />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 12.0. BATTERY STYLE PROGRESS BAR COMPONENT (THANH TIẾN ĐỘ KIỂU PIN ĐIỆN THOẠI)
// ----------------------------------------------------------------------
function BatteryProgressBar({ rate = 0, overdueCount = 0, size = "md" }) {
  const numericRate = Math.min(100, Math.max(0, Math.round(Number(rate) || 0)));

  // Color Coding Rules:
  // - Green: 80% to 100% (Đầy pin / Hoàn thành tốt)
  // - Blue / Amber: 30% to under 80% (Đang tiến hành / Mức trung bình)
  // - Red / Orange: Under 30% or heavy overdue (Mức thấp / Cần đôn đốc)
  let statusColor = 'green';
  if (numericRate >= 80) {
    statusColor = 'green';
  } else if (numericRate >= 50) {
    statusColor = 'blue';
  } else if (numericRate >= 30) {
    statusColor = 'amber';
  } else {
    statusColor = 'red';
  }

  // Cảnh báo đỏ nếu có việc trễ hạn và tiến độ dưới 50%
  if (overdueCount > 0 && numericRate < 50) {
    statusColor = 'red';
  }

  const colorStyles = {
    green: {
      fill: 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-green-500',
      border: 'border-emerald-300',
      cap: 'bg-emerald-400',
      text: 'text-emerald-700',
      glow: 'shadow-[0_0_10px_rgba(16,185,129,0.3)]',
      badgeBg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      label: 'Đầy pin / Tốt'
    },
    blue: {
      fill: 'bg-gradient-to-r from-blue-500 via-sky-400 to-cyan-500',
      border: 'border-blue-300',
      cap: 'bg-blue-400',
      text: 'text-blue-700',
      glow: 'shadow-[0_0_10px_rgba(59,130,246,0.25)]',
      badgeBg: 'bg-blue-50 border-blue-200 text-blue-700',
      label: 'Khá'
    },
    amber: {
      fill: 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400',
      border: 'border-amber-300',
      cap: 'bg-amber-400',
      text: 'text-amber-700',
      glow: 'shadow-[0_0_10px_rgba(245,158,11,0.25)]',
      badgeBg: 'bg-amber-50 border-amber-200 text-amber-700',
      label: 'Trung bình'
    },
    red: {
      fill: 'bg-gradient-to-r from-rose-600 via-rose-500 to-red-500',
      border: 'border-rose-300',
      cap: 'bg-rose-400',
      text: 'text-rose-700',
      glow: 'shadow-[0_0_10px_rgba(244,63,94,0.3)]',
      badgeBg: 'bg-rose-50 border-rose-200 text-rose-700',
      label: 'Pin yếu / Cần đôn đốc'
    }
  }[statusColor];

  const heightClass = size === 'lg' ? 'h-6' : 'h-5';
  const widthClass = size === 'lg' ? 'w-32' : 'w-24 sm:w-28';
  const capHeight = size === 'lg' ? 'h-3.5' : 'h-2.5';

  return (
    <div className="flex items-center gap-2.5">
      {/* Battery Shell Container */}
      <div
        className="flex items-center select-none"
        title={`Tỷ lệ hoàn thành: ${numericRate}% (${colorStyles.label})`}
      >
        {/* Main Battery Casing with subtle inner bevel */}
        <div
          className={`relative ${widthClass} ${heightClass} p-0.5 rounded-[6px] border-1.5 ${colorStyles.border} bg-slate-100 shadow-2xs overflow-hidden flex items-center`}
        >
          {/* Battery level fill */}
          <div
            className={`h-full rounded-[3px] ${colorStyles.fill} ${colorStyles.glow} transition-all duration-500 ease-out relative`}
            style={{ width: `${numericRate}%` }}
          >
            {/* Glossy reflection on upper half */}
            <div className="w-full h-1/2 bg-white/25 rounded-t-[3px]"></div>
          </div>

          {/* Lightning icon inside when 100% */}
          {numericRate === 100 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <svg className="w-3 h-3 text-white drop-shadow-xs" fill="currentColor" viewBox="0 0 24 24">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
              </svg>
            </div>
          )}
        </div>

        {/* Battery Anode / Terminal Notch (Cực dương pin điện thoại) */}
        <div className={`w-1 ${capHeight} ${colorStyles.cap} rounded-r-[2px] opacity-80 shrink-0`}></div>
      </div>

      {/* Percentage Number Display */}
      <div className="flex items-center gap-1.5">
        <span className={`text-xs font-extrabold tabular-nums ${colorStyles.text} w-10 text-right`}>
          {numericRate}%
        </span>
        {overdueCount > 0 && (
          <span
            className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-600 border border-rose-200"
            title={`${overdueCount} công việc trễ hạn`}
          >
            !
          </span>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// 12.1. LEADERSHIP REPORTS VIEW COMPONENT (BÁO CÁO LÃNH ĐẠO GIAO VIỆC)
// ----------------------------------------------------------------------
function LeadershipReportsView({ tasks = [], categories, user, addToast }) {
  const isAdmin = user?.role === 'ADMIN';
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const userDept = user?.department || '';
  const isDeptRestricted = !hasAllDeptAccess && userDept && userDept !== 'ALL';

  // Initial Filter States
  const [selectedDept, setSelectedDept] = useState(() => isDeptRestricted ? userDept : '');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Selected card / department modal state
  const [modalConfig, setModalConfig] = useState(null);
  // Selected task for detailed view modal
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState(null);

  useEffect(() => {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }, [selectedDept, selectedMonth, selectedYear, fromDate, toDate, modalConfig, selectedTaskForDetail]);

  // Department List from Categories (Settings!A4:A50)
  const departmentList = useMemo(() => {
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      return categories.departments.map(d => String(d || '').trim()).filter(Boolean);
    }
    return (window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Đô thị']).map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  // Year Options
  const yearOptions = useMemo(() => {
    const years = new Set();
    const currentYear = new Date().getFullYear();
    for (let y = currentYear - 3; y <= currentYear + 1; y++) {
      years.add(y);
    }
    tasks.forEach(t => {
      const d = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh);
      if (d.year) years.add(d.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [tasks]);

  // Reset Filters
  const handleResetFilters = () => {
    setSelectedDept(isDeptRestricted ? userDept : '');
    setSelectedMonth('');
    setSelectedYear('');
    setFromDate('');
    setToDate('');
  };

  // Filter Tasks based on active toolbar settings
  const filteredReportTasks = useMemo(() => {
    const activeDept = isDeptRestricted ? userDept : selectedDept;
    const monthNum = selectedMonth ? parseInt(String(selectedMonth), 10) : null;
    const yearNum = selectedYear ? parseInt(String(selectedYear), 10) : null;
    const fromTime = fromDate ? parseDateToTimestamp(fromDate) : 0;
    const toTime = toDate ? (parseDateToTimestamp(toDate) + 86399999) : 0;

    return tasks.filter(t => {
      // 1. Department Filter
      if (activeDept && activeDept !== '') {
        if ((t.phong_ban || '').trim().toLowerCase() !== activeDept.trim().toLowerCase()) {
          return false;
        }
      }
      // 2. Month Filter
      if (monthNum && monthNum > 0) {
        const dInfo = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh);
        if (dInfo.month !== monthNum) return false;
      }
      // 3. Year Filter
      if (yearNum && yearNum > 0) {
        const dInfo = parseMonthYear(t.ngay_tao || t.deadline || t.ngay_hoan_thanh);
        if (dInfo.year !== yearNum) return false;
      }
      // 4. Date Range Filter (ngay_tao)
      const tTime = parseDateToTimestamp(t.ngay_tao);
      if (fromTime > 0 && tTime < fromTime) return false;
      if (toTime > 0 && tTime > toTime) return false;

      return true;
    });
  }, [tasks, selectedDept, isDeptRestricted, userDept, selectedMonth, selectedYear, fromDate, toDate]);

  // Breakdown metrics for the 6 core cards
  const metrics = useMemo(() => {
    const todayTime = new Date().setHours(0, 0, 0, 0);

    const total = filteredReportTasks;
    const completed = filteredReportTasks.filter(t => (t.trang_thai || '').trim().toLowerCase().includes('hoàn thành'));

    const inProgressOnTime = filteredReportTasks.filter(t => {
      const st = (t.trang_thai || '').trim();
      if (st !== 'Đang thực hiện') return false;
      const dlTime = parseDateToTimestamp(t.deadline);
      const isOverdue = dlTime > 0 && dlTime < todayTime;
      return !isOverdue && !isTaskOverdue(t);
    });

    const inProgressOverdue = filteredReportTasks.filter(t => {
      const st = (t.trang_thai || '').trim().toLowerCase();
      if (st.includes('hoàn thành') || st.includes('tạm dừng') || st.includes('hủy')) return false;
      const dlTime = parseDateToTimestamp(t.deadline);
      if (dlTime > 0 && dlTime < todayTime) return true;
      return isTaskOverdue(t);
    });

    const pausedOrCancelled = filteredReportTasks.filter(t => {
      const st = (t.trang_thai || '').trim().toLowerCase();
      return st === 'tạm dừng' || st === 'tam dung' || st === 'hủy' || st === 'huy' || st === 'hủy bỏ' || st === 'huy bo';
    });

    const noDeadline = filteredReportTasks.filter(t => {
      if (!t.deadline) return true;
      const str = String(t.deadline).trim().toLowerCase();
      return str === '' || str === '--' || str === 'n/a' || str === 'khong' || parseDateToTimestamp(t.deadline) === 0;
    });

    const totalCount = total.length;
    const completedCount = completed.length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    return {
      total,
      completed,
      inProgressOnTime,
      inProgressOverdue,
      pausedOrCancelled,
      noDeadline,
      completionRate
    };
  }, [filteredReportTasks]);

  // Department statistics breakdown for table
  const departmentStats = useMemo(() => {
    const deptMap = {};
    departmentList.forEach(dept => {
      deptMap[dept] = { name: dept, total: 0, completed: 0, inProgress: 0, overdue: 0, tasks: [] };
    });

    filteredReportTasks.forEach(t => {
      const deptName = (t.phong_ban || '').trim() || 'Chưa phân loại';
      if (!deptMap[deptName]) {
        deptMap[deptName] = { name: deptName, total: 0, completed: 0, inProgress: 0, overdue: 0, tasks: [] };
      }
      deptMap[deptName].total++;
      deptMap[deptName].tasks.push(t);

      const st = (t.trang_thai || '').trim().toLowerCase();
      if (st.includes('hoàn thành')) {
        deptMap[deptName].completed++;
      } else if (isTaskOverdue(t)) {
        deptMap[deptName].overdue++;
      } else if (st === 'đang thực hiện') {
        deptMap[deptName].inProgress++;
      }
    });

    return Object.values(deptMap)
      .map(d => ({
        ...d,
        rate: d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0
      }))
      .filter(d => (isDeptRestricted ? d.name.toLowerCase() === userDept.toLowerCase() : true))
      .sort((a, b) => b.total - a.total);
  }, [filteredReportTasks, departmentList, isDeptRestricted, userDept]);

  // Department Table Totals
  const departmentTotals = useMemo(() => {
    const totals = departmentStats.reduce((acc, d) => ({
      total: acc.total + d.total,
      completed: acc.completed + d.completed,
      inProgress: acc.inProgress + d.inProgress,
      overdue: acc.overdue + d.overdue
    }), { total: 0, completed: 0, inProgress: 0, overdue: 0 });

    const rate = totals.total > 0 ? Math.round((totals.completed / totals.total) * 100) : 0;
    return { ...totals, rate };
  }, [departmentStats]);

  // Export Tasks to Excel
  const handleExportModalExcel = (taskList, categoryTitle) => {
    if (!window.XLSX) {
      if (addToast) addToast('error', 'Lỗi', 'Thư viện Excel chưa sẵn sàng!');
      else alert('Thư viện Excel chưa sẵn sàng!');
      return;
    }

    try {
      const excelRows = taskList.map((t, idx) => ({
        'STT': idx + 1,
        'Mã CV': t.ma_cv || `LD${String(idx + 1).padStart(3, '0')}`,
        'Số công văn': t.so_cong_van || '',
        'Nơi ban hành': t.noi_ban_hanh || '',
        'Tên công việc': t.ten_cong_viec || '',
        'Mô tả': t.mo_ta || '',
        'Phòng ban chủ trì': t.phong_ban || '',
        'Đơn vị phối hợp': t.don_vi_phoi_hop || '',
        'Ngày tạo': t.ngay_tao || '',
        'Deadline': t.deadline || '',
        'Ngày hoàn thành': t.ngay_hoan_thanh || '',
        'Trạng thái': t.trang_thai || '',
        'Kết quả': t.ket_qua || '',
        'Ghi chú': t.ghi_chu || '',
        'Đánh giá': t.danh_gia || ''
      }));

      const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
      worksheet['!cols'] = [
        { wch: 6 }, { wch: 12 }, { wch: 20 }, { wch: 22 }, { wch: 45 }, { wch: 30 },
        { wch: 20 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 16 },
        { wch: 16 }, { wch: 25 }, { wch: 25 }, { wch: 16 }
      ];

      const workbook = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(workbook, worksheet, 'BaoCao_LanhDao');
      const cleanTitle = (categoryTitle || 'BaoCao_LanhDao_GiaoViec').replace(/[^a-zA-Z0-9_\-]/g, '_');
      const filename = `${cleanTitle}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      window.XLSX.writeFile(workbook, filename);
      if (addToast) addToast('success', 'Thành công', `Đã xuất tệp Excel "${filename}"`);
    } catch (e) {
      console.error('Error exporting Excel:', e);
      alert('Không thể xuất tệp Excel: ' + e.message);
    }
  };

  // Export All Filtered Report Tasks to Excel
  const handleExportAllReportExcel = () => {
    handleExportModalExcel(filteredReportTasks, 'BaoCao_LanhDao_GiaoViec_TongHop');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight">Báo cáo Lãnh đạo giao việc</h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">Theo dõi, thống kê chi tiết tiến độ công việc lãnh đạo giao cho các phòng ban theo khoảng thời gian</p>
        </div>
        <div className="flex gap-2 no-print">
          <button
            type="button"
            onClick={handleExportAllReportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs hover:shadow transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
          >
            <Icon name="file-spreadsheet" className="w-4 h-4" />
            <span>Xuất Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name="printer" className="w-4 h-4 text-slate-500" />
            <span>In Báo cáo (PDF)</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3 no-print">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Icon name="filter" className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Bộ lọc tra cứu báo cáo</h3>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-slate-500 hover:text-blue-600 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Icon name="rotate-ccw" className="w-3.5 h-3.5" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          {/* Department Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Phòng ban chủ trì</label>
            <select
              value={isDeptRestricted ? userDept : selectedDept}
              disabled={isDeptRestricted}
              onChange={(e) => setSelectedDept(e.target.value)}
              className={`form-select w-full ${
                isDeptRestricted ? 'bg-slate-100 text-slate-500 cursor-not-allowed font-semibold' : ''
              }`}
            >
              {!isDeptRestricted && <option value="">-- Tất cả phòng ban --</option>}
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* From Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Từ ngày (Ngày tạo)</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full text-xs font-medium border border-slate-200 rounded-xl px-3 py-2 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
            />
          </div>

          {/* To Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Đến ngày (Ngày tạo)</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full text-xs font-medium border border-slate-200 rounded-xl px-3 py-2 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
            />
          </div>

          {/* Month Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Tháng định kỳ</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="form-select w-full"
            >
              <option value="">-- Tất cả tháng --</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          </div>

          {/* Year Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Năm định kỳ</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="form-select w-full"
            >
              <option value="">-- Tất cả năm --</option>
              {yearOptions.map(y => (
                <option key={y} value={y}>Năm {y}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 6 Core Overview Statistics Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-800 text-sm">Thống kê Tổng quan Công việc Lãnh đạo giao</h3>
          <span className="text-xs text-slate-500 font-medium no-print">Bấm vào từng thẻ để xem danh sách chi tiết và xuất Excel</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {/* Card 1: Tổng công việc */}
          <div
            onClick={() => setModalConfig({ title: 'Tổng công việc Lãnh đạo giao', tasks: metrics.total, theme: 'blue' })}
            className="p-4 bg-blue-50/70 hover:bg-blue-100/70 border border-blue-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">TỔNG CÔNG VIỆC</span>
              <div className="w-8 h-8 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="file-text" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-blue-700 mb-1">{metrics.total.length}</div>
            <div className="text-[11px] text-blue-600 font-semibold flex items-center justify-between">
              <span>Đã ban hành giao</span>
              <span className="group-hover:translate-x-0.5 transition-transform no-print">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 2: Đang thực hiện (Đúng hạn) */}
          <div
            onClick={() => setModalConfig({ title: 'Đang thực hiện (Trong hạn)', tasks: metrics.inProgressOnTime, theme: 'sky' })}
            className="p-4 bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">ĐANG THỰC HIỆN</span>
              <div className="w-8 h-8 rounded-xl bg-sky-600/10 text-sky-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="clock" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-sky-700 mb-1">{metrics.inProgressOnTime.length}</div>
            <div className="text-[11px] text-sky-600 font-semibold flex items-center justify-between">
              <span>Đang đúng tiến độ</span>
              <span className="group-hover:translate-x-0.5 transition-transform no-print">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 3: Đã hoàn thành */}
          <div
            onClick={() => setModalConfig({ title: 'Đã hoàn thành', tasks: metrics.completed, theme: 'emerald' })}
            className="p-4 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">HOÀN THÀNH</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="check-circle-2" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-emerald-700 mb-1">{metrics.completed.length}</div>
            <div className="text-[11px] text-emerald-600 font-semibold flex items-center justify-between">
              <span>Đạt {metrics.completionRate}% tổng số</span>
              <span className="group-hover:translate-x-0.5 transition-transform no-print">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 4: Đang trễ hạn */}
          <div
            onClick={() => setModalConfig({ title: 'Đang trễ hạn', tasks: metrics.inProgressOverdue, theme: 'rose' })}
            className="p-4 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">ĐANG TRỄ HẠN</span>
              <div className="w-8 h-8 rounded-xl bg-rose-600/10 text-rose-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="alert-triangle" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-rose-700 mb-1">{metrics.inProgressOverdue.length}</div>
            <div className="text-[11px] text-rose-600 font-semibold flex items-center justify-between">
              <span>Quá deadline</span>
              <span className="group-hover:translate-x-0.5 transition-transform no-print">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 5: Tạm dừng / Hủy */}
          <div
            onClick={() => setModalConfig({ title: 'Tạm dừng / Hủy bỏ', tasks: metrics.pausedOrCancelled, theme: 'amber' })}
            className="p-4 bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">TẠM DỪNG / HỦY</span>
              <div className="w-8 h-8 rounded-xl bg-amber-600/10 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="pause-circle" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-amber-700 mb-1">{metrics.pausedOrCancelled.length}</div>
            <div className="text-[11px] text-amber-600 font-semibold flex items-center justify-between">
              <span>Đang ngưng/đã hủy</span>
              <span className="group-hover:translate-x-0.5 transition-transform no-print">Xem chi tiết →</span>
            </div>
          </div>

          {/* Card 6: Không có hạn */}
          <div
            onClick={() => setModalConfig({ title: 'Không có hạn deadline', tasks: metrics.noDeadline, theme: 'purple' })}
            className="p-4 bg-purple-50/70 hover:bg-purple-100/70 border border-purple-200/80 rounded-2xl transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">KHÔNG CÓ HẠN</span>
              <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon name="calendar-off" className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-purple-700 mb-1">{metrics.noDeadline.length}</div>
            <div className="text-[11px] text-purple-600 font-semibold flex items-center justify-between">
              <span>Thường xuyên/thường nhật</span>
              <span className="group-hover:translate-x-0.5 transition-transform no-print">Xem chi tiết →</span>
            </div>
          </div>
        </div>
      </div>

      {/* Department Summary Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center shadow-2xs">
              <Icon name="building-2" className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm">Bảng Thống kê Tiến độ theo Phòng ban (Đơn vị chủ trì)</h3>
              <p className="text-xs text-slate-500 font-medium">Tổng hợp số lượng công việc lãnh đạo giao, phân loại theo tiến độ từng phòng ban</p>
            </div>
          </div>
          <span className="text-xs text-slate-500 font-medium no-print">Thống kê tổng hợp số lượng công việc lãnh đạo giao, phân loại theo tiến độ từng phòng ban</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 w-14 text-center">STT</th>
                <th className="px-4 py-3">Phòng ban (Đơn vị chủ trì)</th>
                <th className="px-4 py-3 w-32 text-center">Tổng số việc</th>
                <th className="px-4 py-3 w-32 text-center">Đã hoàn thành</th>
                <th className="px-4 py-3 w-32 text-center">Đang thực hiện</th>
                <th className="px-4 py-3 w-28 text-center">Trễ hạn</th>
                <th className="px-4 py-3 w-56">Tỷ lệ hoàn thành</th>
                <th className="px-4 py-3 w-28 text-center no-print">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white font-medium text-slate-800">
              {departmentStats.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-slate-400">
                    Không có dữ liệu công việc lãnh đạo giao nào trong khoảng thời gian này
                  </td>
                </tr>
              ) : (
                departmentStats.map((d, idx) => (
                  <tr
                    key={d.name}
                    className="hover:bg-slate-50/70 transition-colors group"
                  >
                    <td className="px-4 py-3 text-center font-bold text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{d.name}</span>
                        {d.total > 0 && (
                          <span className="text-[10px] text-blue-600 font-semibold px-1.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/50">
                            {d.total} việc
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {d.total > 0 ? (
                        <button
                          type="button"
                          onClick={() => setModalConfig({
                            title: `Phòng ban: ${d.name} (Tất cả ${d.total} công việc)`,
                            tasks: d.tasks,
                            theme: 'blue'
                          })}
                          className="font-extrabold text-slate-900 text-sm hover:text-blue-600 hover:scale-110 px-2 py-0.5 rounded-lg hover:bg-blue-50 transition-all cursor-pointer inline-block"
                          title={`Bấm để xem danh sách tất cả ${d.total} công việc của ${d.name}`}
                        >
                          {d.total}
                        </button>
                      ) : (
                        <span className="font-bold text-slate-400 text-sm">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {d.completed > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const completedTasks = d.tasks.filter(t => (t.trang_thai || '').toLowerCase().includes('hoàn thành'));
                            setModalConfig({
                              title: `Phòng ban: ${d.name} - Đã hoàn thành (${completedTasks.length} việc)`,
                              tasks: completedTasks,
                              theme: 'emerald'
                            });
                          }}
                          className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 hover:scale-105 transition-all cursor-pointer shadow-2xs"
                          title={`Bấm để xem ${d.completed} công việc đã hoàn thành của ${d.name}`}
                        >
                          {d.completed}
                        </button>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-50 text-slate-400 border border-slate-200">
                          0
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {d.inProgress > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const inProgressTasks = d.tasks.filter(t => (t.trang_thai || '').trim() === 'Đang thực hiện' && !isTaskOverdue(t));
                            setModalConfig({
                              title: `Phòng ban: ${d.name} - Đang thực hiện (${inProgressTasks.length} việc)`,
                              tasks: inProgressTasks,
                              theme: 'sky'
                            });
                          }}
                          className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 hover:scale-105 transition-all cursor-pointer shadow-2xs"
                          title={`Bấm để xem ${d.inProgress} công việc đang thực hiện của ${d.name}`}
                        >
                          {d.inProgress}
                        </button>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-50 text-slate-400 border border-slate-200">
                          0
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {d.overdue > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const overdueTasks = d.tasks.filter(t => isTaskOverdue(t) || ((t.trang_thai || '').trim() === 'Đang thực hiện' && isTaskOverdue(t)));
                            setModalConfig({
                              title: `Phòng ban: ${d.name} - Công việc trễ hạn (${overdueTasks.length} việc)`,
                              tasks: overdueTasks,
                              theme: 'rose'
                            });
                          }}
                          className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 hover:scale-105 transition-all cursor-pointer shadow-2xs"
                          title={`Bấm để xem ${d.overdue} công việc trễ hạn của ${d.name}`}
                        >
                          {d.overdue}
                        </button>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-50 text-slate-400 border border-slate-200">
                          0
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <BatteryProgressBar rate={d.rate} overdueCount={d.overdue} />
                    </td>
                    <td className="px-4 py-3 text-center no-print">
                      <button
                        type="button"
                        onClick={() => setModalConfig({
                          title: `Phòng ban: ${d.name} (Tất cả ${d.total} công việc)`,
                          tasks: d.tasks,
                          theme: 'blue'
                        })}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 border border-blue-200/60 transition-all inline-flex items-center gap-1 cursor-pointer shadow-2xs hover:shadow-xs active:scale-95"
                        title={`Bấm để xem toàn bộ danh sách công việc của ${d.name}`}
                      >
                        <span>Xem</span>
                        <Icon name="chevron-right" className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {departmentStats.length > 0 && (
              <tfoot className="bg-slate-50 font-bold border-t-2 border-slate-200 text-slate-900">
                <tr>
                  <td colSpan="2" className="px-4 py-3 text-right uppercase tracking-wider text-xs">
                    TỔNG CỘNG ({departmentStats.length} phòng ban):
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setModalConfig({
                        title: `Tất cả công việc Lãnh đạo giao (${departmentTotals.total} việc)`,
                        tasks: metrics.total,
                        theme: 'blue'
                      })}
                      className="text-blue-700 text-sm font-extrabold hover:underline cursor-pointer"
                      title="Bấm để xem toàn bộ công việc của tất cả các phòng ban"
                    >
                      {departmentTotals.total}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setModalConfig({
                        title: `Tất cả công việc hoàn thành (${departmentTotals.completed} việc)`,
                        tasks: metrics.completed,
                        theme: 'emerald'
                      })}
                      className="text-emerald-700 text-sm font-extrabold hover:underline cursor-pointer"
                      title="Bấm để xem toàn bộ công việc hoàn thành"
                    >
                      {departmentTotals.completed}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setModalConfig({
                        title: `Tất cả công việc đang thực hiện (${departmentTotals.inProgress} việc)`,
                        tasks: metrics.inProgressOnTime,
                        theme: 'sky'
                      })}
                      className="text-sky-700 text-sm font-extrabold hover:underline cursor-pointer"
                      title="Bấm để xem toàn bộ công việc đang thực hiện"
                    >
                      {departmentTotals.inProgress}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setModalConfig({
                        title: `Tất cả công việc trễ hạn (${departmentTotals.overdue} việc)`,
                        tasks: metrics.inProgressOverdue,
                        theme: 'rose'
                      })}
                      className="text-rose-700 text-sm font-extrabold hover:underline cursor-pointer"
                      title="Bấm để xem toàn bộ công việc trễ hạn"
                    >
                      {departmentTotals.overdue}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <BatteryProgressBar rate={departmentTotals.rate} overdueCount={departmentTotals.overdue} size="lg" />
                  </td>
                  <td className="px-4 py-3 no-print"></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Drill-down Detail Modal Component */}
      {modalConfig && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn no-print">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-scaleUp">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  <Icon name="file-text" className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-tight">
                    Danh sách chi tiết: {modalConfig.title}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Tìm thấy <span className="font-bold text-blue-600">{modalConfig.tasks.length}</span> công việc lãnh đạo giao thỏa mãn
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportModalExcel(modalConfig.tasks, modalConfig.title)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <Icon name="file-spreadsheet" className="w-4 h-4" />
                  <span>Xuất Excel nhóm này</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalConfig(null)}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Icon name="x" className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: Task Table */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
              {modalConfig.tasks.length === 0 ? (
                <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <Icon name="inbox" className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-600">Không tìm thấy công việc nào thỏa mãn</p>
                  <p className="text-xs text-slate-400 mt-1">Vui lòng thay đổi mốc thời gian hoặc bộ lọc phòng ban</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 w-12 text-center">STT</th>
                        <th className="px-3 py-2.5 w-24">Mã CV</th>
                        <th className="px-3 py-2.5 w-32">Số CV</th>
                        <th className="px-3 py-2.5">Tên công việc</th>
                        <th className="px-3 py-2.5 w-32">Phòng ban</th>
                        <th className="px-3 py-2.5 w-32">Đơn vị phối hợp</th>
                        <th className="px-3 py-2.5 w-28">Deadline</th>
                        <th className="px-3 py-2.5 w-32 text-center">Trạng thái</th>
                        <th className="px-3 py-2.5 w-28 text-center">Đánh giá</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-white font-medium text-slate-800">
                      {modalConfig.tasks.map((t, idx) => {
                        const st = (t.trang_thai || '').trim();
                        let badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
                        if (st === 'Hoàn thành') badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        else if (st === 'Đang thực hiện') badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
                        else if (st === 'Tạm dừng' || st === 'Hủy' || st === 'Hủy bỏ') badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';

                        return (
                          <tr key={t.id || idx} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-3 py-2.5 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2.5 font-bold text-blue-700">{t.ma_cv || `LD${String(idx + 1).padStart(3, '0')}`}</td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTaskForDetail(t)}
                                className="font-bold text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors inline-flex items-center gap-1 group/btn cursor-pointer"
                                title="Bấm để xem chi tiết toàn bộ thông tin công việc"
                              >
                                <span>{t.so_cong_van || '--'}</span>
                                <Icon name="external-link" className="w-3 h-3 text-blue-500 opacity-60 group-hover/btn:opacity-100 transition-opacity" />
                              </button>
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTaskForDetail(t)}
                                className="font-bold text-slate-900 hover:text-blue-600 hover:underline text-left transition-colors leading-normal cursor-pointer"
                                title="Bấm để xem chi tiết toàn bộ thông tin công việc"
                              >
                                {t.ten_cong_viec || '--'}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 font-semibold">{t.phong_ban || '--'}</td>
                            <td className="px-3 py-2.5 text-slate-500">{t.don_vi_phoi_hop || '--'}</td>
                            <td className="px-3 py-2.5 text-slate-600">{t.deadline || '--'}</td>
                            <td className="px-3 py-2.5 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass}`}>
                                {st || 'Mới tạo'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <RatingBadge task={t} rating={calculateEvaluation(t)} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalConfig(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs shadow-2xs transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leadership Task Detail Modal Overlay */}
      {selectedTaskForDetail && (
        <LeadershipTaskDetailModal
          task={selectedTaskForDetail}
          isViewOnly={true}
          onClose={() => setSelectedTaskForDetail(null)}
        />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 13. CATEGORIES & SETTINGS VIEWS
// ----------------------------------------------------------------------
function CategoriesView({ subTab, categories, setCategories, employees, setEmployees, accounts, setAccounts, user, setUser, onRefresh, addToast }) {
  const activeCategory = useMemo(() => {
    switch (subTab) {
      case 'category-departments': return 'departments';
      case 'category-leaders': return 'leaders';
      case 'category-agencies': return 'agencies';
      case 'category-statuses': return 'statuses';
      case 'category-employees': return 'employees';
      case 'category-accounts': return 'accounts';
      default: return 'departments';
    }
  }, [subTab]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const departmentsList = categories?.departments || [];
  const [showAddDepartmentModal, setShowAddDepartmentModal] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [deletingDepartment, setDeletingDepartment] = useState(null);
  const [departmentInput, setDepartmentInput] = useState('');
  const [departmentEditInput, setDepartmentEditInput] = useState('');

  // Department Filter & Pagination States
  const [departmentSearchQuery, setDepartmentSearchQuery] = useState('');
  const [departmentCurrentPage, setDepartmentCurrentPage] = useState(1);
  const [departmentPageSize, setDepartmentPageSize] = useState(10);

  const filteredDepartmentsList = useMemo(() => {
    if (!departmentSearchQuery.trim()) return departmentsList;
    const query = departmentSearchQuery.trim().toLowerCase();
    return departmentsList.filter(item => (item || '').toLowerCase().includes(query));
  }, [departmentsList, departmentSearchQuery]);

  useEffect(() => {
    setDepartmentCurrentPage(1);
  }, [subTab, departmentSearchQuery, departmentsList.length]);

  const departmentTotalPages = Math.max(1, Math.ceil(filteredDepartmentsList.length / departmentPageSize));
  const paginatedDepartments = useMemo(() => {
    const start = (departmentCurrentPage - 1) * departmentPageSize;
    return filteredDepartmentsList.slice(start, start + departmentPageSize);
  }, [filteredDepartmentsList, departmentCurrentPage, departmentPageSize]);

  useEffect(() => {
    if (editingDepartment) {
      setDepartmentEditInput(editingDepartment);
    }
  }, [editingDepartment]);

  const handleAddDepartment = async (e) => {
    e.preventDefault();
    if (!departmentInput.trim()) return;
    const name = departmentInput.trim();
    if (departmentsList.includes(name)) {
      alert('Phòng ban này đã tồn tại!');
      return;
    }
    setIsSubmitting(true);
    setCategories(prev => ({ ...prev, departments: Array.from(new Set([...(prev.departments || []), name])) }));
    setShowAddDepartmentModal(false);
    setDepartmentInput('');

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'departments', data: { name } })
      });
      const resData = await res.json().catch(() => ({ success: true }));
      if (resData.success !== false) {
        addToast('success', 'Thành công', `Đã thêm phòng ban "${name}"`);
        if (onRefresh) {
          await onRefresh(true);
        }
      } else {
        alert(resData.error || 'Có lỗi xảy ra khi thêm phòng ban');
        setCategories(prev => ({ ...prev, departments: (prev.departments || []).filter(d => d !== name) }));
      }
    } catch (err) {
      console.error('Error adding department:', err);
      addToast('success', 'Thành công', `Đã thêm phòng ban "${name}"`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditDepartment = async (e) => {
    e.preventDefault();
    if (!departmentEditInput.trim()) return;
    const newName = departmentEditInput.trim();
    const oldName = editingDepartment;
    if (newName !== oldName && departmentsList.includes(newName)) {
      alert('Tên phòng ban này đã tồn tại!');
      return;
    }
    setIsSubmitting(true);
    setCategories(prev => ({
      ...prev,
      departments: (prev.departments || []).map(d => d === oldName ? newName : d)
    }));
    setEditingDepartment(null);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'departments', data: { oldName, newName } })
      });
      const resData = await res.json().catch(() => ({ success: true }));
      if (resData.success !== false) {
        addToast('success', 'Thành công', `Đã cập nhật phòng ban "${newName}"`);
        if (onRefresh) {
          await onRefresh(true);
        }
      } else {
        alert(resData.error || 'Có lỗi xảy ra khi cập nhật phòng ban');
        if (onRefresh) {
          await onRefresh(true);
        }
      }
    } catch (err) {
      console.error('Error updating department:', err);
      addToast('success', 'Thành công', `Đã cập nhật phòng ban "${newName}"`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteDepartment = async (deptToDelete) => {
    setIsSubmitting(true);
    setCategories(prev => ({
      ...prev,
      departments: (prev.departments || []).filter(d => d !== deptToDelete)
    }));
    setDeletingDepartment(null);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'departments', id: deptToDelete, data: { name: deptToDelete } })
      });
      const resData = await res.json().catch(() => ({ success: true }));
      if (resData.success !== false) {
        addToast('success', 'Đã xóa', `Đã xóa phòng ban "${deptToDelete}"`);
        if (onRefresh) {
          await onRefresh(true);
        }
      } else {
        alert(resData.error || 'Có lỗi xảy ra khi xóa phòng ban');
        if (onRefresh) {
          await onRefresh(true);
        }
      }
    } catch (err) {
      console.error('Error deleting department:', err);
      addToast('success', 'Đã xóa', `Đã xóa phòng ban "${deptToDelete}"`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ----------------------------------------------------
  // LEADERS STATE & HANDLERS (Quản lý danh mục - Lãnh đạo)
  // ----------------------------------------------------
  const leadersList = useMemo(() => {
    const raw = categories?.leaders || [];
    return raw.map(item => {
      if (typeof item === 'object' && item !== null) {
        return {
          name: String(item.name || '').trim(),
          status: (item.status === 'Ẩn' || String(item.status).toLowerCase() === 'ẩn') ? 'Ẩn' : 'Hiện'
        };
      }
      return {
        name: String(item || '').trim(),
        status: 'Hiện'
      };
    }).filter(l => l.name);
  }, [categories?.leaders]);

  const [showAddLeaderModal, setShowAddLeaderModal] = useState(false);
  const [editingLeader, setEditingLeader] = useState(null);
  const [deletingLeader, setDeletingLeader] = useState(null);
  const [leaderInputName, setLeaderInputName] = useState('');
  const [leaderInputStatus, setLeaderInputStatus] = useState('Hiện');
  const [leaderEditName, setLeaderEditName] = useState('');
  const [leaderEditStatus, setLeaderEditStatus] = useState('Hiện');

  // Leader Filter & Pagination States
  const [leaderSearchQuery, setLeaderSearchQuery] = useState('');
  const [leaderCurrentPage, setLeaderCurrentPage] = useState(1);
  const [leaderPageSize, setLeaderPageSize] = useState(10);

  const filteredLeadersList = useMemo(() => {
    if (!leaderSearchQuery.trim()) return leadersList;
    const query = leaderSearchQuery.trim().toLowerCase();
    return leadersList.filter(item => (item.name || '').toLowerCase().includes(query));
  }, [leadersList, leaderSearchQuery]);

  useEffect(() => {
    setLeaderCurrentPage(1);
  }, [subTab, leaderSearchQuery, leadersList.length]);

  const leaderTotalPages = Math.max(1, Math.ceil(filteredLeadersList.length / leaderPageSize));
  const paginatedLeaders = useMemo(() => {
    const start = (leaderCurrentPage - 1) * leaderPageSize;
    return filteredLeadersList.slice(start, start + leaderPageSize);
  }, [filteredLeadersList, leaderCurrentPage, leaderPageSize]);

  useEffect(() => {
    if (editingLeader) {
      setLeaderEditName(editingLeader.name || '');
      setLeaderEditStatus(editingLeader.status || 'Hiện');
    }
  }, [editingLeader]);

  const handleAddLeader = async (e) => {
    e.preventDefault();
    if (!leaderInputName.trim()) return;
    const name = leaderInputName.trim();
    const status = leaderInputStatus || 'Hiện';
    if (leadersList.some(l => l.name.toLowerCase() === name.toLowerCase())) {
      alert('Tên lãnh đạo này đã tồn tại trong danh mục!');
      return;
    }
    setIsSubmitting(true);
    const newLeader = { name, status };
    setCategories(prev => ({
      ...prev,
      leaders: [...(prev.leaders || []), newLeader]
    }));
    setShowAddLeaderModal(false);
    setLeaderInputName('');
    setLeaderInputStatus('Hiện');
    addToast('success', 'Thành công', `Đã thêm lãnh đạo "${name}"`);

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'leaders', data: newLeader })
      });
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error adding leader:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditLeader = async (e) => {
    e.preventDefault();
    if (!leaderEditName.trim()) return;
    const newName = leaderEditName.trim();
    const newStatus = leaderEditStatus || 'Hiện';
    const oldName = editingLeader.name;
    if (newName.toLowerCase() !== oldName.toLowerCase() && leadersList.some(l => l.name.toLowerCase() === newName.toLowerCase())) {
      alert('Tên lãnh đạo mới này đã tồn tại trong danh mục!');
      return;
    }
    setIsSubmitting(true);
    setCategories(prev => ({
      ...prev,
      leaders: (prev.leaders || []).map(l => {
        const lName = typeof l === 'object' ? l.name : l;
        return lName === oldName ? { name: newName, status: newStatus } : l;
      })
    }));
    setEditingLeader(null);
    addToast('success', 'Thành công', `Đã cập nhật lãnh đạo "${newName}"`);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'leaders', data: { oldName, newName, status: newStatus, newStatus } })
      });
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error updating leader:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteLeader = async (leaderToDelete) => {
    const targetName = typeof leaderToDelete === 'object' ? leaderToDelete.name : leaderToDelete;
    setIsSubmitting(true);
    setCategories(prev => ({
      ...prev,
      leaders: (prev.leaders || []).filter(l => (typeof l === 'object' ? l.name : l) !== targetName)
    }));
    setDeletingLeader(null);
    addToast('success', 'Đã xóa', `Đã xóa lãnh đạo "${targetName}"`);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'leaders', id: targetName, data: { name: targetName } })
      });
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error deleting leader:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const agenciesList = categories?.agencies || [];
  const [showAddAgencyModal, setShowAddAgencyModal] = useState(false);
  const [editingAgency, setEditingAgency] = useState(null);
  const [deletingAgency, setDeletingAgency] = useState(null);
  const [agencyInput, setAgencyInput] = useState('');
  const [agencyEditInput, setAgencyEditInput] = useState('');

  // Agency Filter & Pagination States
  const [agencySearchQuery, setAgencySearchQuery] = useState('');
  const [agencyCurrentPage, setAgencyCurrentPage] = useState(1);
  const [agencyPageSize, setAgencyPageSize] = useState(10);

  useEffect(() => {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  });

  const filteredAgenciesList = useMemo(() => {
    if (!agencySearchQuery.trim()) return agenciesList;
    const query = agencySearchQuery.trim().toLowerCase();
    return agenciesList.filter(item => (item || '').toLowerCase().includes(query));
  }, [agenciesList, agencySearchQuery]);

  useEffect(() => {
    setAgencyCurrentPage(1);
  }, [subTab, agencySearchQuery, agenciesList.length]);

  const agencyTotalPages = Math.max(1, Math.ceil(filteredAgenciesList.length / agencyPageSize));
  const paginatedAgencies = useMemo(() => {
    const start = (agencyCurrentPage - 1) * agencyPageSize;
    return filteredAgenciesList.slice(start, start + agencyPageSize);
  }, [filteredAgenciesList, agencyCurrentPage, agencyPageSize]);

  useEffect(() => {
    if (editingAgency) {
      setAgencyEditInput(editingAgency);
    }
  }, [editingAgency]);

  const handleAddAgency = async (e) => {
    e.preventDefault();
    if (!agencyInput.trim()) return;
    const name = agencyInput.trim();
    if (agenciesList.includes(name)) {
      alert('Nơi ban hành này đã tồn tại!');
      return;
    }
    setIsSubmitting(true);
    setCategories(prev => ({ ...prev, agencies: [...(prev.agencies || []), name] }));
    setShowAddAgencyModal(false);
    setAgencyInput('');
    addToast('success', 'Thành công', `Đã thêm nơi ban hành "${name}"`);

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'agencies', data: { name } })
      });
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error adding agency:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditAgency = async (e) => {
    e.preventDefault();
    if (!agencyEditInput.trim()) return;
    const newName = agencyEditInput.trim();
    const oldName = editingAgency;
    if (newName !== oldName && agenciesList.includes(newName)) {
      alert('Tên nơi ban hành này đã tồn tại!');
      return;
    }
    setIsSubmitting(true);
    setCategories(prev => ({
      ...prev,
      agencies: (prev.agencies || []).map(a => a === oldName ? newName : a)
    }));
    setEditingAgency(null);
    addToast('success', 'Thành công', `Đã cập nhật nơi ban hành "${newName}"`);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'agencies', data: { oldName, newName } })
      });
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error updating agency:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAgency = async (agencyToDelete) => {
    setIsSubmitting(true);
    setCategories(prev => ({
      ...prev,
      agencies: (prev.agencies || []).filter(a => a !== agencyToDelete)
    }));
    setDeletingAgency(null);
    addToast('success', 'Đã xóa', `Đã xóa nơi ban hành "${agencyToDelete}"`);

    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ type: 'agencies', id: agencyToDelete, data: { name: agencyToDelete } })
      });
      if (onRefresh) {
        await onRefresh(true);
      }
    } catch (err) {
      console.error('Error deleting agency:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-menu Content Views */}
      {activeCategory === 'departments' && (
        <div className="space-y-4">
          {/* Header Toolbar & Action Button */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Danh mục Phòng ban</h3>
              <p className="text-xs text-slate-500">Danh sách các phòng ban, cơ quan đơn vị trực thuộc</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60">
                {departmentSearchQuery.trim() ? `${filteredDepartmentsList.length} / ${departmentsList.length} đơn vị` : `${departmentsList.length} đơn vị`}
              </span>
              <button
                onClick={() => setShowAddDepartmentModal(true)}
                className="btn-primary text-xs h-[38px] px-3.5 font-semibold shadow-xs inline-flex items-center gap-1.5"
              >
                <i data-lucide="plus" className="w-3.5 h-3.5"></i>
                <span>Thêm mới phòng ban</span>
              </button>
            </div>
          </div>

          {/* Search Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Nhập tên phòng ban..."
                  value={departmentSearchQuery}
                  onChange={e => setDepartmentSearchQuery(e.target.value)}
                  className="form-input pl-9 pr-8 text-xs py-2 w-full"
                />
                <i data-lucide="search" className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"></i>
                {departmentSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDepartmentSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    title="Xóa tìm kiếm"
                  >
                    <i data-lucide="x" className="w-3.5 h-3.5"></i>
                  </button>
                )}
              </div>
              {departmentSearchQuery && (
                <button
                  type="button"
                  onClick={() => setDepartmentSearchQuery('')}
                  className="btn-secondary text-xs h-[36px] px-3 font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i>
                  <span>Đặt lại</span>
                </button>
              )}
            </div>
          </div>

          {/* GridView Data Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="custom-table">
              <thead>
                <tr>
                  <th className="w-16 text-center">STT</th>
                  <th>TÊN PHÒNG BAN / CƠ QUAN ĐƠN VỊ</th>
                  <th className="w-36 text-center">TRẠNG THÁI</th>
                  <th className="w-32 text-center">THAO TÁC</th>
                </tr>
              </thead>
              <tbody>
                {paginatedDepartments.map((item, idx) => (
                  <tr key={item + idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="text-center font-mono font-semibold text-slate-500">{(departmentCurrentPage - 1) * departmentPageSize + idx + 1}</td>
                    <td className="font-bold text-slate-900">{item}</td>
                    <td className="text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        Kích hoạt
                      </span>
                    </td>
                    <td className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingDepartment(item)}
                          className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 bg-blue-50/60 border border-blue-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                          title="Chỉnh sửa phòng ban"
                        >
                          <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 20h9"></path>
                            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingDepartment(item)}
                          className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 bg-rose-50/60 border border-rose-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                          title="Xóa phòng ban"
                        >
                          <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredDepartmentsList.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-slate-400 text-xs">
                      {departmentSearchQuery.trim() ? 'Chưa tìm thấy phòng ban nào phù hợp.' : 'Chưa có phòng ban nào trong danh mục.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Pagination Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>Hiển thị</span>
                <select value={departmentPageSize} onChange={e => { setDepartmentPageSize(Number(e.target.value)); setDepartmentCurrentPage(1); }} className="form-select h-8 text-xs py-0">
                  <option value={10}>10 dòng</option>
                  <option value={25}>25 dòng</option>
                  <option value={50}>50 dòng</option>
                </select>
                <span>/ Tổng {filteredDepartmentsList.length} dòng</span>
              </div>

              <div className="flex items-center gap-1">
                <button disabled={departmentCurrentPage === 1} onClick={() => setDepartmentCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
                  <i data-lucide="chevron-left" className="w-4 h-4"></i>
                </button>
                <span className="px-3 py-1 font-semibold text-slate-700">Trang {departmentCurrentPage} / {departmentTotalPages}</span>
                <button disabled={departmentCurrentPage >= departmentTotalPages} onClick={() => setDepartmentCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
                  <i data-lucide="chevron-right" className="w-4 h-4"></i>
                </button>
              </div>
            </div>
          </div>

          {/* Add Department Modal */}
          {showAddDepartmentModal && (
            <div className="modal-backdrop">
              <div className="modal-content max-w-md">
                <div className="modal-header">
                  <h3 className="font-bold text-slate-900 text-sm">Thêm mới Phòng ban</h3>
                  <button onClick={() => setShowAddDepartmentModal(false)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
                    <i data-lucide="x" className="w-4 h-4"></i>
                  </button>
                </div>
                <form onSubmit={handleAddDepartment}>
                  <div className="modal-body space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên Phòng ban / Đơn vị *</label>
                      <input
                        type="text"
                        placeholder="Ví dụ: Phòng Kinh tế"
                        value={departmentInput}
                        onChange={e => setDepartmentInput(e.target.value)}
                        className="form-input"
                        required
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" onClick={() => setShowAddDepartmentModal(false)} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
                    <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[100px] justify-center">
                      {isSubmitting ? (
                        <>
                          <Spinner className="w-3.5 h-3.5 text-white" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu phòng ban</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Edit Department Modal */}
          {editingDepartment && (
            <div className="modal-backdrop">
              <div className="modal-content max-w-md">
                <div className="modal-header">
                  <h3 className="font-bold text-slate-900 text-sm">Chỉnh sửa Phòng ban</h3>
                  <button onClick={() => setEditingDepartment(null)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
                    <i data-lucide="x" className="w-4 h-4"></i>
                  </button>
                </div>
                <form onSubmit={handleEditDepartment}>
                  <div className="modal-body space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên Phòng ban / Đơn vị *</label>
                      <input
                        type="text"
                        value={departmentEditInput}
                        onChange={e => setDepartmentEditInput(e.target.value)}
                        className="form-input"
                        required
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" onClick={() => setEditingDepartment(null)} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
                    <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[120px] justify-center">
                      {isSubmitting ? (
                        <>
                          <Spinner className="w-3.5 h-3.5 text-white" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu thay đổi</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Confirm Delete Department Modal */}
          {deletingDepartment && (
            <ConfirmModal
              title="Xác nhận xóa Phòng ban"
              message={`Bạn có chắc chắn muốn xóa phòng ban "${deletingDepartment}"? Thao tác này sẽ gỡ khỏi danh mục.`}
              onClose={() => setDeletingDepartment(null)}
              onConfirm={() => handleDeleteDepartment(deletingDepartment)}
            />
          )}
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* LEADERS VIEW (Quản lý danh mục - Lãnh đạo) */}
      {/* ---------------------------------------------------- */}
      {activeCategory === 'leaders' && (
        <div className="space-y-4">
          {/* Header Toolbar & Action Button */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Quản lý danh mục - Lãnh đạo</h3>
              <p className="text-xs text-slate-500">Danh sách các đồng chí lãnh đạo phục vụ phân công công việc</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60">
                {leaderSearchQuery.trim() ? `${filteredLeadersList.length} / ${leadersList.length} lãnh đạo` : `${leadersList.length} lãnh đạo`}
              </span>
              <button
                onClick={() => {
                  setLeaderInputName('');
                  setLeaderInputStatus('Hiện');
                  setShowAddLeaderModal(true);
                }}
                className="btn-primary text-xs h-[38px] px-3.5 font-semibold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <i data-lucide="plus" className="w-3.5 h-3.5"></i>
                <span>Thêm mới lãnh đạo</span>
              </button>
            </div>
          </div>

          {/* Search Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Nhập tên / chức danh lãnh đạo cần tìm..."
                  value={leaderSearchQuery}
                  onChange={e => setLeaderSearchQuery(e.target.value)}
                  className="form-input pl-9 pr-8 text-xs py-2 w-full"
                />
                <i data-lucide="search" className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"></i>
                {leaderSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setLeaderSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Xóa tìm kiếm"
                  >
                    <i data-lucide="x" className="w-3.5 h-3.5"></i>
                  </button>
                )}
              </div>
              {leaderSearchQuery && (
                <button
                  type="button"
                  onClick={() => setLeaderSearchQuery('')}
                  className="btn-secondary text-xs h-[36px] px-3 font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i>
                  <span>Đặt lại</span>
                </button>
              )}
            </div>
          </div>

          {/* GridView Data Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="custom-table">
              <thead>
                <tr>
                  <th className="w-16 text-center">STT</th>
                  <th>Tên Lãnh đạo / Chức danh</th>
                  <th className="w-36 text-center">Trạng thái</th>
                  <th className="w-32 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paginatedLeaders.map((item, idx) => (
                  <tr key={(item.name || '') + idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="text-center font-mono font-semibold text-slate-500">
                      {(leaderCurrentPage - 1) * leaderPageSize + idx + 1}
                    </td>
                    <td className="font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center shrink-0">
                          <i data-lucide="user-check" className="w-3.5 h-3.5"></i>
                        </span>
                        <span>{item.name}</span>
                      </div>
                    </td>
                    <td className="text-center">
                      {item.status === 'Hiện' ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Hiện
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                          Ẩn
                        </span>
                      )}
                    </td>
                    <td className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingLeader(item)}
                          className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 bg-blue-50/60 border border-blue-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                          title="Chỉnh sửa thông tin lãnh đạo"
                        >
                          <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 20h9"></path>
                            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingLeader(item)}
                          className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 bg-rose-50/60 border border-rose-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                          title="Xóa lãnh đạo"
                        >
                          <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredLeadersList.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-slate-400 text-xs">
                      {leaderSearchQuery.trim() ? 'Chưa tìm thấy lãnh đạo nào phù hợp.' : 'Chưa có lãnh đạo nào trong danh mục.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Pagination Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>Hiển thị</span>
                <select
                  value={leaderPageSize}
                  onChange={e => { setLeaderPageSize(Number(e.target.value)); setLeaderCurrentPage(1); }}
                  className="form-select h-8 text-xs py-0"
                >
                  <option value={10}>10 dòng</option>
                  <option value={25}>25 dòng</option>
                  <option value={50}>50 dòng</option>
                </select>
                <span>/ Tổng {filteredLeadersList.length} dòng</span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  disabled={leaderCurrentPage === 1}
                  onClick={() => setLeaderCurrentPage(p => p - 1)}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <i data-lucide="chevron-left" className="w-4 h-4"></i>
                </button>
                <span className="px-3 py-1 font-semibold text-slate-700">Trang {leaderCurrentPage} / {leaderTotalPages}</span>
                <button
                  disabled={leaderCurrentPage >= leaderTotalPages}
                  onClick={() => setLeaderCurrentPage(p => p + 1)}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <i data-lucide="chevron-right" className="w-4 h-4"></i>
                </button>
              </div>
            </div>
          </div>

          {/* Add Leader Modal */}
          {showAddLeaderModal && (
            <div className="modal-backdrop">
              <div className="modal-content max-w-md">
                <div className="modal-header">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Thêm mới Lãnh đạo</h3>
                    <p className="text-xs text-slate-500">Thêm đồng chí lãnh đạo phục vụ phân công công việc</p>
                  </div>
                  <button onClick={() => setShowAddLeaderModal(false)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100 cursor-pointer">
                    <i data-lucide="x" className="w-4 h-4"></i>
                  </button>
                </div>
                <form onSubmit={handleAddLeader}>
                  <div className="modal-body space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên Lãnh đạo / Chức danh *</label>
                      <input
                        type="text"
                        placeholder="Ví dụ: BT - Trần Thanh Hải hoặc CT - Lê Hiền Hoà"
                        value={leaderInputName}
                        onChange={e => setLeaderInputName(e.target.value)}
                        className="form-input"
                        required
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Trạng thái hoạt động *</label>
                      <select
                        value={leaderInputStatus}
                        onChange={e => setLeaderInputStatus(e.target.value)}
                        className="form-select font-medium text-slate-800"
                        required
                      >
                        <option value="Hiện">Hiện (Kích hoạt - Hiển thị trong combobox)</option>
                        <option value="Ẩn">Ẩn (Tạm ngưng)</option>
                      </select>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" onClick={() => setShowAddLeaderModal(false)} disabled={isSubmitting} className="btn-secondary text-xs cursor-pointer">Hủy</button>
                    <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[110px] justify-center cursor-pointer">
                      {isSubmitting ? (
                        <>
                          <Spinner className="w-3.5 h-3.5 text-white" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu lãnh đạo</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Edit Leader Modal */}
          {editingLeader && (
            <div className="modal-backdrop">
              <div className="modal-content max-w-md">
                <div className="modal-header">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Chỉnh sửa Lãnh đạo</h3>
                    <p className="text-xs text-slate-500">Cập nhật tên, chức danh và trạng thái hiển thị</p>
                  </div>
                  <button onClick={() => setEditingLeader(null)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100 cursor-pointer">
                    <i data-lucide="x" className="w-4 h-4"></i>
                  </button>
                </div>
                <form onSubmit={handleEditLeader}>
                  <div className="modal-body space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên Lãnh đạo / Chức danh *</label>
                      <input
                        type="text"
                        value={leaderEditName}
                        onChange={e => setLeaderEditName(e.target.value)}
                        className="form-input"
                        required
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Trạng thái hoạt động *</label>
                      <select
                        value={leaderEditStatus}
                        onChange={e => setLeaderEditStatus(e.target.value)}
                        className="form-select font-medium text-slate-800"
                        required
                      >
                        <option value="Hiện">Hiện (Kích hoạt - Hiển thị trong combobox)</option>
                        <option value="Ẩn">Ẩn (Tạm ngưng)</option>
                      </select>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" onClick={() => setEditingLeader(null)} disabled={isSubmitting} className="btn-secondary text-xs cursor-pointer">Hủy</button>
                    <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[120px] justify-center cursor-pointer">
                      {isSubmitting ? (
                        <>
                          <Spinner className="w-3.5 h-3.5 text-white" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu thay đổi</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Confirm Delete Leader Modal */}
          {deletingLeader && (
            <ConfirmModal
              title="Xác nhận xóa Lãnh đạo"
              message={`Bạn có chắc chắn muốn xóa đồng chí lãnh đạo "${deletingLeader.name || deletingLeader}"? Thao tác này sẽ gỡ khỏi danh mục và đồng bộ lên Google Sheets.`}
              onClose={() => setDeletingLeader(null)}
              onConfirm={() => handleDeleteLeader(deletingLeader)}
            />
          )}
        </div>
      )}

      {activeCategory === 'agencies' && (
        <div className="space-y-4">
          {/* Header Toolbar & Action Button */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Danh mục Nơi ban hành</h3>
              <p className="text-xs text-slate-500">Danh sách các cơ quan, đơn vị ban hành văn bản</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60">
                {agencySearchQuery.trim() ? `${filteredAgenciesList.length} / ${agenciesList.length} đơn vị` : `${agenciesList.length} đơn vị`}
              </span>
              <button
                onClick={() => setShowAddAgencyModal(true)}
                className="btn-primary text-xs h-[38px] px-3.5 font-semibold shadow-xs inline-flex items-center gap-1.5"
              >
                <i data-lucide="plus" className="w-3.5 h-3.5"></i>
                <span>Thêm mới nơi ban hành</span>
              </button>
            </div>
          </div>

          {/* Search Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Nhập tên nơi ban hành..."
                  value={agencySearchQuery}
                  onChange={e => setAgencySearchQuery(e.target.value)}
                  className="form-input pl-9 pr-8 text-xs py-2 w-full"
                />
                <i data-lucide="search" className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"></i>
                {agencySearchQuery && (
                  <button
                    type="button"
                    onClick={() => setAgencySearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    title="Xóa tìm kiếm"
                  >
                    <i data-lucide="x" className="w-3.5 h-3.5"></i>
                  </button>
                )}
              </div>
              {agencySearchQuery && (
                <button
                  type="button"
                  onClick={() => setAgencySearchQuery('')}
                  className="btn-secondary text-xs h-[36px] px-3 font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i>
                  <span>Đặt lại</span>
                </button>
              )}
            </div>
          </div>

          {/* GridView Data Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="custom-table">
              <thead>
                <tr>
                  <th className="w-16 text-center">STT</th>
                  <th>Tên Nơi ban hành / Cơ quan đơn vị</th>
                  <th className="w-36 text-center">Trạng thái</th>
                  <th className="w-32 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paginatedAgencies.map((item, idx) => (
                  <tr key={item + idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="text-center font-mono font-semibold text-slate-500">{(agencyCurrentPage - 1) * agencyPageSize + idx + 1}</td>
                    <td className="font-bold text-slate-900">{item}</td>
                    <td className="text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        Kích hoạt
                      </span>
                    </td>
                    <td className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingAgency(item)}
                          className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 bg-blue-50/60 border border-blue-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                          title="Chỉnh sửa nơi ban hành"
                        >
                          <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 20h9"></path>
                            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingAgency(item)}
                          className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 bg-rose-50/60 border border-rose-200/60 transition-colors inline-flex items-center justify-center opacity-100 cursor-pointer shadow-2xs"
                          title="Xóa nơi ban hành"
                        >
                          <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredAgenciesList.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-slate-400 text-xs">
                      {agencySearchQuery.trim() ? 'Chưa tìm thấy nơi ban hành nào phù hợp.' : 'Chưa có nơi ban hành nào trong danh mục.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Pagination Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>Hiển thị</span>
                <select value={agencyPageSize} onChange={e => { setAgencyPageSize(Number(e.target.value)); setAgencyCurrentPage(1); }} className="form-select h-8 text-xs py-0">
                  <option value={10}>10 dòng</option>
                  <option value={25}>25 dòng</option>
                  <option value={50}>50 dòng</option>
                </select>
                <span>/ Tổng {filteredAgenciesList.length} dòng</span>
              </div>

              <div className="flex items-center gap-1">
                <button disabled={agencyCurrentPage === 1} onClick={() => setAgencyCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
                  <i data-lucide="chevron-left" className="w-4 h-4"></i>
                </button>
                <span className="px-3 py-1 font-semibold text-slate-700">Trang {agencyCurrentPage} / {agencyTotalPages}</span>
                <button disabled={agencyCurrentPage >= agencyTotalPages} onClick={() => setAgencyCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
                  <i data-lucide="chevron-right" className="w-4 h-4"></i>
                </button>
              </div>
            </div>
          </div>

          {/* Add Agency Modal */}
          {showAddAgencyModal && (
            <div className="modal-backdrop">
              <div className="modal-content max-w-md">
                <div className="modal-header">
                  <h3 className="font-bold text-slate-900 text-sm">Thêm mới Nơi ban hành</h3>
                  <button onClick={() => setShowAddAgencyModal(false)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
                    <i data-lucide="x" className="w-4 h-4"></i>
                  </button>
                </div>
                <form onSubmit={handleAddAgency}>
                  <div className="modal-body space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên Nơi ban hành / Đơn vị *</label>
                      <input
                        type="text"
                        placeholder="Ví dụ: Chi cục Chăn nuôi Thú y"
                        value={agencyInput}
                        onChange={e => setAgencyInput(e.target.value)}
                        className="form-input"
                        required
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" onClick={() => setShowAddAgencyModal(false)} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
                    <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[100px] justify-center">
                      {isSubmitting ? (
                        <>
                          <Spinner className="w-3.5 h-3.5 text-white" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu đơn vị</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Edit Agency Modal */}
          {editingAgency && (
            <div className="modal-backdrop">
              <div className="modal-content max-w-md">
                <div className="modal-header">
                  <h3 className="font-bold text-slate-900 text-sm">Chỉnh sửa Nơi ban hành</h3>
                  <button onClick={() => setEditingAgency(null)} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
                    <i data-lucide="x" className="w-4 h-4"></i>
                  </button>
                </div>
                <form onSubmit={handleEditAgency}>
                  <div className="modal-body space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên Nơi ban hành / Đơn vị *</label>
                      <input
                        type="text"
                        value={agencyEditInput}
                        onChange={e => setAgencyEditInput(e.target.value)}
                        className="form-input"
                        required
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" onClick={() => setEditingAgency(null)} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
                    <button type="submit" disabled={isSubmitting} className="btn-primary text-xs inline-flex items-center gap-1.5 min-w-[120px] justify-center">
                      {isSubmitting ? (
                        <>
                          <Spinner className="w-3.5 h-3.5 text-white" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu thay đổi</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Confirm Delete Agency Modal */}
          {deletingAgency && (
            <ConfirmModal
              title="Xác nhận xóa Nơi ban hành"
              message={`Bạn có chắc chắn muốn xóa nơi ban hành "${deletingAgency}"? Thao tác này sẽ gỡ khỏi danh mục.`}
              onClose={() => setDeletingAgency(null)}
              onConfirm={() => handleDeleteAgency(deletingAgency)}
            />
          )}
        </div>
      )}

      {activeCategory === 'statuses' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Danh mục Trạng thái công việc</h3>
              <p className="text-xs text-slate-500">Quy trình và trạng thái xử lý nhiệm vụ hệ thống</p>
            </div>
            <span className="text-xs font-semibold text-purple-600 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200/60">
              4 trạng thái chuẩn
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
                <div>
                  <div className="font-bold text-emerald-900 text-xs">Hoàn thành</div>
                  <div className="text-[11px] text-emerald-700">Công việc đã hoàn thành đúng hạn hoặc trễ hạn</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-1 rounded shadow-2xs">Mặc định</span>
            </div>

            <div className="p-4 bg-blue-50/60 border border-blue-200/80 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-blue-500"></span>
                <div>
                  <div className="font-bold text-blue-900 text-xs">Đang thực hiện</div>
                  <div className="text-[11px] text-blue-700">Nhiệm vụ đang trong quá trình tiến hành xử lý</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-blue-700 bg-white px-2 py-1 rounded shadow-2xs">Mặc định</span>
            </div>

            <div className="p-4 bg-amber-50/60 border border-amber-200/80 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                <div>
                  <div className="font-bold text-amber-900 text-xs">Tạm dừng</div>
                  <div className="text-[11px] text-amber-700">Tạm hoãn tiến độ xử lý chờ chỉ đạo thêm</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-amber-700 bg-white px-2 py-1 rounded shadow-2xs">Mặc định</span>
            </div>

            <div className="p-4 bg-rose-50/60 border border-rose-200/80 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-rose-500"></span>
                <div>
                  <div className="font-bold text-rose-900 text-xs">Đã hủy</div>
                  <div className="text-[11px] text-rose-700">Công việc bị hủy bỏ hoặc chuyển cơ quan khác</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-rose-700 bg-white px-2 py-1 rounded shadow-2xs">Mặc định</span>
            </div>
          </div>
        </div>
      )}

      {activeCategory === 'employees' && (
        <EmployeesView
          employees={employees || []}
          setEmployees={setEmployees}
          categories={categories}
          onRefresh={onRefresh}
          addToast={addToast}
        />
      )}

      {activeCategory === 'accounts' && (
        <SettingsView user={user} setUser={setUser} accounts={accounts} setAccounts={setAccounts} categories={categories} onRefresh={onRefresh} addToast={addToast} />
      )}
    </div>
  );
}

function SettingsView({ user, setUser, accounts, setAccounts, categories, onRefresh, addToast }) {
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);

  // Dynamic department list from categories (Sheet Settings!A4:A50)
  const departmentOptions = useMemo(() => {
    let depts = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      depts = categories.departments;
    } else if (window.INITIAL_CATEGORIES?.departments && Array.isArray(window.INITIAL_CATEGORIES.departments)) {
      depts = window.INITIAL_CATEGORIES.departments;
    } else {
      depts = ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Nội vụ', 'Tài chính', 'Tư pháp', 'Quản lý đô thị', 'Tài nguyên & Môi trường'];
    }
    // Filter out blank/whitespace entries and deduplicate
    const cleanDepts = depts
      .map(d => String(d || '').trim())
      .filter(Boolean);
    return Array.from(new Set(cleanDepts));
  }, [categories]);

  const [formData, setFormData] = useState({
    username: '',
    password: '',
    department: '',
    role: 'EDIT',
    name: ''
  });

  // Ensure formData has default department when options load
  useEffect(() => {
    if (!formData.department && departmentOptions.length > 0) {
      setFormData(prev => ({ ...prev, department: departmentOptions[0] }));
    }
  }, [departmentOptions]);

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    if (!formData.username || !formData.password) {
      alert('Vui lòng điền đầy đủ Tài khoản và Mật khẩu!');
      return;
    }
    const cleanUser = formData.username.trim().toLowerCase();
    if (accounts.some(a => (a.username || '').toLowerCase() === cleanUser)) {
      alert('Tên tài khoản này đã tồn tại trong hệ thống!');
      return;
    }

    const selectedDept = formData.department || departmentOptions[0] || 'Kinh tế';

    const newAcc = {
      username: cleanUser,
      password: formData.password.trim(),
      department: selectedDept,
      role: formData.role,
      name: formData.name.trim() || `Cán bộ ${selectedDept}`
    };

    setAccounts([...accounts, newAcc]);
    setShowAddAccountModal(false);
    setFormData({ username: '', password: '', department: departmentOptions[0] || 'Kinh tế', role: 'EDIT', name: '' });

    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'users', data: newAcc })
      });
      if (res.ok) {
        addToast('success', 'Thêm tài khoản thành công', `Tài khoản ${newAcc.username} đã được đồng bộ trực tiếp vào Google Sheets!`);
      } else {
        addToast('success', 'Thêm tài khoản thành công', `Tài khoản ${newAcc.username} đã tạo trên giao diện!`);
      }
      if (onRefresh) await onRefresh(true);
    } catch (err) {
      addToast('success', 'Thêm tài khoản thành công', `Tài khoản ${newAcc.username} đã tạo trên giao diện!`);
      if (onRefresh) await onRefresh(true);
    }
  };

  const handleUpdateAccount = async (e) => {
    e.preventDefault();
    setAccounts(prev => prev.map(acc => acc.username === editingAccount.username ? { ...editingAccount } : acc));

    if (user.username === editingAccount.username) {
      setUser(prev => ({
        ...prev,
        department: editingAccount.department,
        role: editingAccount.role,
        name: editingAccount.name || prev.name
      }));
    }

    setEditingAccount(null);

    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'users', data: editingAccount })
      });
      if (res.ok) {
        addToast('success', 'Lưu thay đổi', `Đã cập nhật thông tin tài khoản ${editingAccount.username} vào Google Sheets!`);
      } else {
        addToast('success', 'Lưu thay đổi', `Đã cập nhật thông tin tài khoản ${editingAccount.username}!`);
      }
      if (onRefresh) await onRefresh(true);
    } catch (err) {
      addToast('success', 'Lưu thay đổi', `Đã cập nhật thông tin tài khoản ${editingAccount.username}!`);
      if (onRefresh) await onRefresh(true);
    }
  };

  const handleDeleteAccount = async (accUsername) => {
    if (accUsername === 'admin') {
      alert('Không thể xóa tài khoản admin hệ thống!');
      return;
    }
    if (confirm(`Bạn có chắc chắn muốn xóa tài khoản "${accUsername}" khỏi Google Sheets?`)) {
      setAccounts(prev => prev.filter(acc => acc.username !== accUsername));
      try {
        const res = await fetch('/api/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'users', id: accUsername, data: { username: accUsername } })
        });
        if (res.ok) {
          addToast('success', 'Đã xóa tài khoản', `Đã xóa tài khoản ${accUsername} khỏi Google Sheets!`);
        } else {
          addToast('success', 'Đã xóa tài khoản', `Đã xóa tài khoản ${accUsername} khỏi hệ thống!`);
        }
        if (onRefresh) await onRefresh(true);
      } catch (err) {
        addToast('success', 'Đã xóa tài khoản', `Đã xóa tài khoản ${accUsername} khỏi hệ thống!`);
        if (onRefresh) await onRefresh(true);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* User Profile Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <i data-lucide="user-check" className="w-5 h-5 text-blue-600"></i>
          <span>Thông tin Phiên đăng nhập Hiện tại</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Tài khoản</label>
            <div className="font-bold text-slate-800">{user.username}</div>
          </div>
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Phòng ban</label>
            <div className="font-bold text-blue-600">{user.department}</div>
          </div>
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Quyền truy cập</label>
            <div className="font-bold text-purple-600">{user.role}</div>
          </div>
        </div>
      </div>

      {/* Sheet Settings K-N Accounts Management Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <i data-lucide="users" className="w-4 h-4 text-blue-600"></i>
              <span>Cấu hình Danh sách Tài khoản (Sheet Settings - Cột K đến N)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Nguồn dữ liệu tài khoản động. Mọi thao tác thêm, sửa, xóa sẽ tự động cập nhật ngay lập tức vào bộ nhớ xác thực mà không cần khởi động lại ứng dụng.</p>
          </div>
          <button
            onClick={() => setShowAddAccountModal(true)}
            className="btn-primary text-xs h-8 whitespace-nowrap shrink-0"
          >
            <i data-lucide="user-plus" className="w-3.5 h-3.5"></i> Thêm tài khoản
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="custom-table">
            <thead>
              <tr>
                <th className="w-12 text-center">STT</th>
                <th>Tài khoản (K)</th>
                <th>Mật khẩu (L)</th>
                <th>Phòng ban (M)</th>
                <th>Quyền (N)</th>
                <th>Họ & Tên cán bộ</th>
                <th className="text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((acc, idx) => (
                <tr key={acc.username}>
                  <td className="text-center text-slate-400 font-mono text-xs">{idx + 1}</td>
                  <td className="font-bold text-blue-600">{acc.username}</td>
                  <td className="font-mono text-slate-600">{acc.password}</td>
                  <td>
                    <span className="font-semibold text-slate-800">{acc.department}</span>
                  </td>
                  <td>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${acc.role === 'ADMIN' ? 'bg-purple-100 text-purple-700 border-purple-200' :
                        acc.role === 'ALL' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                        acc.role === 'EDIT' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                          'bg-amber-100 text-amber-700 border-amber-200'
                      }`}>
                      {acc.role}
                    </span>
                  </td>
                  <td className="text-xs text-slate-700">{acc.name || '--'}</td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-1.5 opacity-100 visible">
                      <button
                        type="button"
                        onClick={() => setEditingAccount({ ...acc })}
                        className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-100/80 bg-blue-50 border border-blue-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                        title="Chỉnh sửa tài khoản"
                      >
                        <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9"></path>
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                        </svg>
                      </button>
                      {acc.username !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAccount(acc.username)}
                          className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-100/80 bg-rose-50 border border-rose-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                          title="Xóa tài khoản"
                        >
                          <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                          </svg>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add Account */}
      {showAddAccountModal && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md">
            <div className="modal-header">
              <h3 className="font-bold text-slate-900 text-sm">Thêm Tài khoản Mới (Sheet Settings K-N)</h3>
              <button onClick={() => setShowAddAccountModal(false)} className="p-1 text-slate-400 hover:bg-slate-100 rounded-lg">
                <i data-lucide="x" className="w-5 h-5"></i>
              </button>
            </div>
            <form onSubmit={handleCreateAccount} className="space-y-4 p-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Tài khoản (Cột K) *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: ubnd.pkt2"
                  value={formData.username}
                  onChange={e => setFormData({ ...formData, username: e.target.value })}
                  className="form-input text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Mật khẩu (Cột L) *</label>
                <input
                  type="text"
                  placeholder="Nhập mật khẩu..."
                  value={formData.password}
                  onChange={e => setFormData({ ...formData, password: e.target.value })}
                  className="form-input text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Họ và Tên cán bộ</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Nguyễn Văn A"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="form-input text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Phòng ban *</label>
                  <select
                    value={formData.department}
                    onChange={e => setFormData({ ...formData, department: e.target.value })}
                    className="form-select text-xs"
                  >
                    {departmentOptions.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Quyền (Cột N) *</label>
                  <select
                    value={formData.role}
                    onChange={e => setFormData({ ...formData, role: e.target.value })}
                    className="form-select text-xs"
                  >
                    <option value="ADMIN">ADMIN (Quản trị hệ thống cao nhất)</option>
                    <option value="ALL">ALL (Xem tổng hợp & chọn tất cả phòng ban)</option>
                    <option value="EDIT">EDIT (Thêm/Sửa/Xóa theo phòng ban)</option>
                    <option value="VIEW">VIEW (Chỉ xem theo phòng ban)</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer pt-3 border-t">
                <button type="button" onClick={() => setShowAddAccountModal(false)} className="btn-secondary text-xs">Hủy</button>
                <button type="submit" className="btn-primary text-xs">Tạo tài khoản</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Account */}
      {editingAccount && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md">
            <div className="modal-header">
              <h3 className="font-bold text-slate-900 text-sm">Chỉnh sửa Tài khoản #{editingAccount.username}</h3>
              <button onClick={() => setEditingAccount(null)} className="p-1 text-slate-400 hover:bg-slate-100 rounded-lg">
                <i data-lucide="x" className="w-5 h-5"></i>
              </button>
            </div>
            <form onSubmit={handleUpdateAccount} className="space-y-4 p-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Tài khoản (Cột K)</label>
                <input
                  type="text"
                  value={editingAccount.username}
                  className="form-input text-xs bg-slate-100"
                  disabled
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Mật khẩu (Cột L) *</label>
                <input
                  type="text"
                  value={editingAccount.password}
                  onChange={e => setEditingAccount({ ...editingAccount, password: e.target.value })}
                  className="form-input text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Họ và Tên cán bộ</label>
                <input
                  type="text"
                  value={editingAccount.name || ''}
                  onChange={e => setEditingAccount({ ...editingAccount, name: e.target.value })}
                  className="form-input text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Phòng ban *</label>
                  <select
                    value={editingAccount.department}
                    onChange={e => setEditingAccount({ ...editingAccount, department: e.target.value })}
                    className="form-select text-xs"
                  >
                    {departmentOptions.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Quyền (Cột N) *</label>
                  <select
                    value={editingAccount.role}
                    onChange={e => setEditingAccount({ ...editingAccount, role: e.target.value })}
                    className="form-select text-xs"
                  >
                    <option value="ADMIN">ADMIN (Quản trị hệ thống cao nhất)</option>
                    <option value="ALL">ALL (Xem tổng hợp & chọn tất cả phòng ban)</option>
                    <option value="EDIT">EDIT (Thêm/Sửa/Xóa theo phòng ban)</option>
                    <option value="VIEW">VIEW (Chỉ xem)</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer pt-3 border-t">
                <button type="button" onClick={() => setEditingAccount(null)} className="btn-secondary text-xs">Hủy</button>
                <button type="submit" className="btn-primary text-xs">Lưu cập nhật</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// 14. TOAST CONTAINER & CONFIRMATION MODAL
// ----------------------------------------------------------------------
function ToastContainer({ toasts, setToasts }) {
  return (
    <div className="toast-container">
      {toasts.map(t => (
        <div key={t.id} className={`toast-item ${t.type}`}>
          <div>
            <div className="text-xs font-bold text-slate-900">{t.title}</div>
            <div className="text-xs text-slate-600">{t.message}</div>
          </div>
          <button onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))} className="text-slate-400 hover:text-slate-600">
            <i data-lucide="x" className="w-4 h-4"></i>
          </button>
        </div>
      ))}
    </div>
  );
}

function ConfirmModal({ title, message, onClose, onConfirm }) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirmClick = async () => {
    setIsSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-sm">
        <div className="modal-header">
          <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
          <button onClick={onClose} disabled={isSubmitting} className="p-1 rounded text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-4 h-4"></i>
          </button>
        </div>
        <div className="modal-body text-xs text-slate-600">
          {message}
        </div>
        <div className="modal-footer">
          <button onClick={onClose} disabled={isSubmitting} className="btn-secondary text-xs">Hủy</button>
          <button onClick={handleConfirmClick} disabled={isSubmitting} className="btn-primary text-xs bg-rose-600 hover:bg-rose-700 border-rose-600 inline-flex items-center gap-1.5 min-w-[110px] justify-center">
            {isSubmitting ? (
              <>
                <Spinner className="w-3.5 h-3.5 text-white" />
                <span>Đang xóa...</span>
              </>
            ) : (
              <span>Xác nhận xóa</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// PARTY TASKS VIEW (QUẢN LÝ CÔNG VIỆC ĐẢNG - SHEET Taks_Dang)
// ----------------------------------------------------------------------
function PartyTasksView({
  tasks,
  user,
  selectedTaskIds,
  setSelectedTaskIds,
  onOpenAddTask,
  onOpenEditTask,
  onOpenDetail,
  onConfirmDelete,
  onBulkDelete,
  onBulkComplete,
  categories,
  isViewOnly,
  addToast
}) {
  const isAdmin = user?.role === 'ADMIN';
  const hasAllDeptAccess = user?.role === 'ADMIN' || user?.role === 'ALL' || user?.department === 'ALL';
  const userDept = user?.department || '';
  const isDeptRestricted = !hasAllDeptAccess && userDept && userDept !== 'ALL';

  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Văn phòng Đảng ủy', 'Ban Xây dựng Đảng', 'Ủy ban Kiểm tra Đảng ủy', 'Khối Dân vận', 'Kinh tế', 'VH - XH', 'Văn phòng UBND'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  // Nguồn dữ liệu Nơi ban hành lấy trực tiếp từ Cột R của sheet Settings (categories.partyAgencies)
  const partyAgencyList = useMemo(() => {
    const colRList = (categories?.partyAgencies && Array.isArray(categories.partyAgencies))
      ? categories.partyAgencies.map(a => String(a || '').trim()).filter(Boolean)
      : [];
    const fromTasks = (tasks || []).map(t => String(t.noi_ban_hanh || '').trim()).filter(Boolean);
    const merged = Array.from(new Set([...colRList, ...fromTasks]));
    if (merged.length > 0) return merged;
    return ['Tỉnh ủy An Giang', 'Huyện ủy Châu Phú', 'Đảng ủy xã Định Mỹ', 'Ban Tổ chức Tỉnh ủy', 'Ủy ban Kiểm tra Tỉnh ủy', 'Ban Tuyên giáo Tỉnh ủy'];
  }, [categories, tasks]);

  const [draftFilters, setDraftFilters] = useState(() => ({
    taskName: '',
    docNo: '',
    agency: '',
    department: isDeptRestricted ? userDept : '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  }));

  useEffect(() => {
    if (isDeptRestricted) {
      setDraftFilters(prev => ({ ...prev, department: userDept }));
      setActiveFilters(prev => ({ ...prev, department: userDept }));
    }
  }, [isDeptRestricted, userDept]);

  const [activeFilters, setActiveFilters] = useState(() => ({
    taskName: '',
    docNo: '',
    agency: '',
    department: isDeptRestricted ? userDept : '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  }));

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState('id');
  const [sortOrder, setSortOrder] = useState('desc');

  const handleSearch = () => {
    setActiveFilters({ ...draftFilters });
    setCurrentPage(1);
  };

  const handleReset = () => {
    const emptyFilters = {
      taskName: '',
      docNo: '',
      agency: '',
      department: isDeptRestricted ? userDept : '',
      status: '',
      rating: '',
      fromDate: '',
      toDate: ''
    };
    setDraftFilters(emptyFilters);
    setActiveFilters(emptyFilters);
    setCurrentPage(1);
  };

  const filteredTasks = useMemo(() => {
    return (tasks || []).filter(task => {
      // 1. Tên công việc
      if (activeFilters.taskName && activeFilters.taskName.trim() !== '') {
        const q = activeFilters.taskName.trim().toLowerCase();
        const matchName = task.ten_cong_viec && task.ten_cong_viec.toLowerCase().includes(q);
        const matchDesc = task.mo_ta && task.mo_ta.toLowerCase().includes(q);
        if (!matchName && !matchDesc) return false;
      }

      // 2. Số công văn
      if (activeFilters.docNo && activeFilters.docNo.trim() !== '') {
        const q = activeFilters.docNo.trim().toLowerCase();
        if (!task.so_cong_van || !task.so_cong_van.toLowerCase().includes(q)) return false;
      }

      // 3. Nơi ban hành
      if (activeFilters.agency && activeFilters.agency.trim() !== '') {
        const targetAgency = activeFilters.agency.trim().toLowerCase();
        const taskAgency = (task.noi_ban_hanh || '').trim().toLowerCase();
        if (!taskAgency || (taskAgency !== targetAgency && !taskAgency.includes(targetAgency))) return false;
      }

      // 4. Phòng ban / Ban Đảng
      if (activeFilters.department && activeFilters.department.trim() !== '') {
        if (!task.phong_ban || task.phong_ban.trim() !== activeFilters.department.trim()) return false;
      }

      // 5. Từ ngày -> Đến ngày (task.ngay_tao)
      const fromTime = activeFilters.fromDate ? parseDateToTimestamp(activeFilters.fromDate) : 0;
      const toTime = activeFilters.toDate ? parseDateToTimestamp(activeFilters.toDate) : 0;

      if (fromTime > 0 || toTime > 0) {
        const taskTime = parseDateToTimestamp(task.ngay_tao);
        if (taskTime === 0) return false;
        if (fromTime > 0 && taskTime < fromTime) return false;
        if (toTime > 0 && taskTime > (toTime + 86400000 - 1)) return false;
      }

      // 6. Trạng thái
      if (activeFilters.status && task.trang_thai !== activeFilters.status) {
        return false;
      }

      // 7. Đánh giá
      if (activeFilters.rating && activeFilters.rating.trim() !== '') {
        const evalVal = calculateEvaluation(task);
        if (evalVal !== activeFilters.rating.trim()) return false;
      }

      return true;
    }).sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'ngay_tao' || sortField === 'deadline' || sortField === 'ngay_hoan_thanh') {
        const timeA = parseDateToTimestamp(aVal);
        const timeB = parseDateToTimestamp(bVal);
        if (timeA !== timeB) {
          return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
        }
      } else {
        if (aVal === undefined || aVal === null) aVal = '';
        if (bVal === undefined || bVal === null) bVal = '';

        if (aVal !== bVal) {
          if (typeof aVal === 'number' && typeof bVal === 'number') {
            return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
          }
          const comp = String(aVal).localeCompare(String(bVal), 'vi', { numeric: true });
          if (comp !== 0) {
            return sortOrder === 'asc' ? comp : -comp;
          }
        }
      }

      const aId = Number(a.id) || 0;
      const bId = Number(b.id) || 0;
      return sortOrder === 'asc' ? aId - bId : bId - aId;
    });
  }, [tasks, activeFilters, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredTasks.length / pageSize) || 1;
  const paginatedTasks = filteredTasks.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedTaskIds(paginatedTasks.map(t => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const toggleSelectTask = (id) => {
    setSelectedTaskIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleExportExcel = async () => {
    if (!filteredTasks || filteredTasks.length === 0) {
      if (addToast) addToast('warning', 'Không có dữ liệu', 'Không có Công việc Đảng nào khớp với bộ lọc hiện tại để xuất Excel!');
      return;
    }

    try {
      if (window.XLSX) {
        const excelRows = filteredTasks.map((task) => ({
          'Mã CV': task.ma_cv || task.id || '',
          'Nơi ban hành': task.noi_ban_hanh || '',
          'Số Công văn': task.so_cong_van || '',
          'Tên công việc': task.ten_cong_viec || '',
          'Mô tả': task.mo_ta || '',
          'Phòng ban': task.phong_ban || '',
          'Ngày tạo': formatDate(task.ngay_tao),
          'Deadline': formatDate(task.deadline),
          'Ngày hoàn thành': formatDate(task.ngay_hoan_thanh),
          'Trạng thái': task.trang_thai || '',
          'Kết quả (Sản phẩm, Văn bản ban hành)': task.ket_qua || '',
          'Ghi chú': task.ghi_chu || '',
          'Số ngày còn lại': task.so_ngay_con_lai || '',
          'Số ngày trễ': task.so_ngay_tre || '',
          'Đánh giá': calculateEvaluation(task) || task.danh_gia || '',
          'Đơn vị phối hợp': task.don_vi_phoi_hop || ''
        }));

        const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
        worksheet['!cols'] = [
          { wch: 10 }, // A: Mã CV
          { wch: 24 }, // B: Nơi ban hành
          { wch: 20 }, // C: Số Công văn
          { wch: 45 }, // D: Tên công việc
          { wch: 35 }, // E: Mô tả
          { wch: 22 }, // F: Phòng ban
          { wch: 14 }, // G: Ngày tạo
          { wch: 14 }, // H: Deadline
          { wch: 16 }, // I: Ngày hoàn thành
          { wch: 16 }, // J: Trạng thái
          { wch: 32 }, // K: Kết quả
          { wch: 25 }, // L: Ghi chú
          { wch: 15 }, // M: Số ngày còn lại
          { wch: 14 }, // N: Số ngày trễ
          { wch: 16 }, // O: Đánh giá
          { wch: 25 }  // P: Đơn vị phối hợp
        ];

        const workbook = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Taks_Dang');
        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const filename = `Danh_sach_Cong_viec_Dang_${dateStr}.xlsx`;
        window.XLSX.writeFile(workbook, filename);
        if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống ${filteredTasks.length} công việc Đảng ra tệp ${filename}!`);
        return;
      }

      const res = await fetch('/api/export-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'party_tasks', tasks: filteredTasks })
      });
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Danh_sach_cong_viec_Dang.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống file Excel cho ${filteredTasks.length} công việc Đảng!`);
    } catch (e) {
      console.error('Export Excel error:', e);
      if (addToast) addToast('danger', 'Lỗi xuất Excel', 'Không thể tạo file Excel. Vui lòng thử lại!');
    }
  };

  return (
    <div className="space-y-2">
      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
        {/* ROW 1: Tên CV, Số CV, Nơi ban hành, Phòng ban / Ban Đảng, Actions (Tìm kiếm, Đặt lại) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
          {/* Col 1: Tên công việc */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
              <i data-lucide="flag" className="w-3.5 h-3.5 text-rose-600"></i>
              <span>Tên công việc Đảng</span>
            </label>
            <input
              type="text"
              placeholder="Nhập tên công việc..."
              value={draftFilters.taskName}
              onChange={e => setDraftFilters({ ...draftFilters, taskName: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 2: Số công văn */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Số công văn</label>
            <input
              type="text"
              placeholder="Nhập số công văn..."
              value={draftFilters.docNo}
              onChange={e => setDraftFilters({ ...draftFilters, docNo: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 3: Nơi ban hành */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Nơi ban hành</label>
            <select
              value={draftFilters.agency}
              onChange={e => setDraftFilters({ ...draftFilters, agency: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả nơi ban hành --</option>
              {partyAgencyList.map(ag => (
                <option key={ag} value={ag}>{ag}</option>
              ))}
            </select>
          </div>

          {/* Col 4: Phòng ban / Ban Đảng chủ trì */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Phòng ban / Ban Đảng</label>
            <select
              value={draftFilters.department}
              disabled={isDeptRestricted}
              onChange={e => {
                if (isDeptRestricted) return;
                setDraftFilters({ ...draftFilters, department: e.target.value });
              }}
              className={`form-select w-full ${isDeptRestricted ? 'bg-slate-100 opacity-90 cursor-not-allowed text-slate-700 font-semibold' : ''}`}
            >
              {!isDeptRestricted && <option value="">-- Tất cả phòng ban --</option>}
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Col 5: Row 1 Actions (Tìm kiếm & Đặt lại) */}
          <div className="flex items-center gap-2 w-full">
            <button
              onClick={handleSearch}
              className="flex-1 btn-primary text-xs h-[38px] font-semibold whitespace-nowrap shadow-xs justify-center"
              title="Thực hiện tìm kiếm"
            >
              <i data-lucide="search" className="w-3.5 h-3.5"></i> Tìm kiếm
            </button>
            <button
              onClick={handleReset}
              className="flex-1 btn-secondary text-xs h-[38px] font-medium text-slate-600 whitespace-nowrap justify-center"
              title="Đặt lại bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i> Đặt lại
            </button>
          </div>
        </div>

        {/* ROW 2: Trạng thái, Đánh giá, Từ ngày, Đến ngày & Actions (Thêm mới, Xuất Excel) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end pt-1 border-t border-slate-100">
          {/* Col 1: Trạng thái */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Trạng thái</label>
            <select
              value={draftFilters.status}
              onChange={e => setDraftFilters({ ...draftFilters, status: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Hoàn thành">Hoàn thành</option>
              <option value="Đang thực hiện">Đang thực hiện</option>
              <option value="Quá hạn">Quá hạn</option>
              <option value="Tạm dừng">Tạm dừng</option>
              <option value="Hủy">Hủy</option>
            </select>
          </div>

          {/* Col 2: Đánh giá */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đánh giá</label>
            <select
              value={draftFilters.rating}
              onChange={e => setDraftFilters({ ...draftFilters, rating: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Trước hạn">Trước hạn</option>
              <option value="Đúng hạn">Đúng hạn</option>
              <option value="Đến hạn">Đến hạn</option>
              <option value="Trễ hạn">Trễ hạn</option>
            </select>
          </div>

          {/* Col 3: Từ ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Từ ngày</label>
            <DateInput
              value={draftFilters.fromDate}
              onChange={val => setDraftFilters({ ...draftFilters, fromDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 4: Đến ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đến ngày</label>
            <DateInput
              value={draftFilters.toDate}
              onChange={val => setDraftFilters({ ...draftFilters, toDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 5: Actions (Thêm mới & Xuất Excel) */}
          <div className="flex items-center gap-2 w-full">
            {!isViewOnly ? (
              <button onClick={onOpenAddTask} className="flex-1 btn-primary text-xs h-[38px] font-semibold shadow-xs justify-center">
                <i data-lucide="plus" className="w-3.5 h-3.5"></i> Thêm mới
              </button>
            ) : (
              <div className="flex-1"></div>
            )}
            <button onClick={handleExportExcel} className="flex-1 btn-success text-xs h-[38px] font-semibold shadow-xs justify-center hover:bg-emerald-700 transition-colors" title="Xuất danh sách Công việc Đảng ra file Excel (.xlsx)">
              <i data-lucide="file-spreadsheet" className="w-3.5 h-3.5"></i> Xuất Excel
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedTaskIds.length > 0 && !isViewOnly && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between animate-fadeIn">
          <span className="text-xs font-semibold text-blue-800">
            Đã chọn <strong className="text-blue-900">{selectedTaskIds.length}</strong> công việc Đảng
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onBulkComplete} className="btn-success h-8 text-xs">
              <i data-lucide="check-circle" className="w-3.5 h-3.5"></i> Hoàn thành
            </button>
            <button onClick={onBulkDelete} className="btn-secondary h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50">
              <i data-lucide="trash-2" className="w-3.5 h-3.5"></i> Xóa
            </button>
          </div>
        </div>
      )}

      {/* DESKTOP TABLE VIEW */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="custom-table w-full min-w-[1050px]">
            <thead>
              <tr>
                {!isViewOnly && (
                  <th className="w-9 text-center px-1">
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.length > 0 && selectedTaskIds.length === paginatedTasks.length}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-blue-600"
                    />
                  </th>
                )}
                <th className="w-12 text-center px-1">Mã CV</th>
                <th className="w-32 text-left px-2 break-words">Số công văn / Nơi ban hành</th>
                <th className="text-left px-2 min-w-[210px]">Tên công việc</th>
                <th className="w-32 text-left px-2 break-words">Phòng ban / Ban Đảng</th>
                <th className="w-32 text-left px-2 break-words">Đơn vị phối hợp</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Ngày tạo</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Deadline</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Ngày hoàn thành</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Trạng thái</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Đánh giá</th>
                <th className="w-24 text-center px-1">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={isViewOnly ? 11 : 12} className="py-12 text-center text-slate-400 text-sm">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <i data-lucide="folder-open" className="w-8 h-8 text-slate-300"></i>
                      <span>Chưa có dữ liệu Công việc Đảng phù hợp với bộ lọc</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task, idx) => (
                  <tr key={task.id || idx} className={selectedTaskIds.includes(task.id) ? 'bg-blue-50/50' : ''}>
                    {!isViewOnly && (
                      <td className="text-center px-1">
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(task.id)}
                          onChange={() => toggleSelectTask(task.id)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                      </td>
                    )}
                    <td className="text-slate-500 font-mono text-[11px] font-semibold text-center px-1">
                      {task.ma_cv || task.id || ((currentPage - 1) * pageSize + idx + 1)}
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-32">
                      <div
                        className={`font-bold cursor-pointer hover:underline leading-tight break-words ${
                          isTaskOverdue(task) ? 'text-rose-600 font-extrabold' : 'text-blue-600'
                        }`}
                        onClick={() => onOpenDetail(task)}
                        title={task.so_cong_van}
                      >
                        {task.so_cong_van || '--'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate" title={task.noi_ban_hanh}>
                        {task.noi_ban_hanh || '--'}
                      </div>
                    </td>
                    <td className="align-top py-2 px-2 text-xs font-medium text-slate-900 cursor-pointer hover:text-blue-600 min-w-[210px]" onClick={() => onOpenDetail(task)}>
                      <div className="line-clamp-2 leading-snug" title={task.ten_cong_viec}>
                        {task.ten_cong_viec}
                      </div>
                      {task.mo_ta && (
                        <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5" title={task.mo_ta}>
                          {task.mo_ta}
                        </div>
                      )}
                      {task.ket_qua && (
                        <div className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 rounded mt-1 inline-block line-clamp-1" title={`Kết quả: ${task.ket_qua}`}>
                          KQ: {task.ket_qua}
                        </div>
                      )}
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-32">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">
                        <i data-lucide="building-2" className="w-3.5 h-3.5 text-slate-400 shrink-0"></i>
                        <span className="leading-tight">{task.phong_ban || '--'}</span>
                      </div>
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-32">
                      <div className="text-xs font-medium text-slate-700 leading-tight line-clamp-2" title={task.don_vi_phoi_hop || ''}>
                        {task.don_vi_phoi_hop && task.don_vi_phoi_hop !== '--' ? task.don_vi_phoi_hop : ''}
                      </div>
                    </td>
                    <td className="text-xs font-medium text-slate-700 align-top text-center py-2 px-1.5 w-24 whitespace-nowrap">{formatDate(task.ngay_tao) !== '--' ? formatDate(task.ngay_tao) : ''}</td>
                    <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-24 whitespace-nowrap">{formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : ''}</td>
                    <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-28 whitespace-nowrap">{formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : ''}</td>
                    <td className="align-top text-center py-2 px-1.5 w-28 whitespace-nowrap"><StatusBadge status={task.trang_thai} /></td>
                    <td className="align-top text-center py-2 px-1.5 w-24 whitespace-nowrap"><RatingBadge task={task} rating={calculateEvaluation(task)} /></td>
                    <td className="align-top text-center py-2 px-1 w-24 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5 opacity-100 visible">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(task)}
                          className="p-1.5 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-200/80 bg-slate-100 border border-slate-200 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                          title="Xem chi tiết"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                            <circle cx="12" cy="12" r="3"></circle>
                          </svg>
                        </button>
                        {!isViewOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenEditTask(task)}
                              className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-100/80 bg-blue-50 border border-blue-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                              title="Chỉnh sửa thông tin Công việc Đảng"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 20h9"></path>
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                              </svg>
                            </button>
                            {canDeleteTask(task, isAdmin) ? (
                              <button
                                type="button"
                                onClick={() => onConfirmDelete(task.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-100/80 bg-rose-50 border border-rose-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                                title="Xóa công việc Đảng"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="p-1.5 rounded-lg text-slate-300 bg-slate-100 border border-slate-200 cursor-not-allowed opacity-40 inline-flex items-center justify-center"
                                title="Công việc đã hoàn thành: Chỉ Admin mới có quyền xóa"
                              >
                                <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="form-select h-8 text-xs py-0">
              <option value={10}>10 dòng</option>
              <option value={25}>25 dòng</option>
              <option value={50}>50 dòng</option>
              <option value={100}>100 dòng</option>
            </select>
            <span>/ Tổng {filteredTasks.length} dòng</span>
          </div>

          <div className="flex items-center gap-1">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-left" className="w-4 h-4"></i>
            </button>
            <span className="px-3 py-1 font-semibold text-slate-700">Trang {currentPage} / {totalPages}</span>
            <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-right" className="w-4 h-4"></i>
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE CARD LIST VIEW */}
      <div className="block md:hidden space-y-3">
        {paginatedTasks.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-sm">
            Không tìm thấy Công việc Đảng nào
          </div>
        ) : (
          paginatedTasks.map(task => (
            <div key={task.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                  isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
                }`}>
                  {task.so_cong_van}
                </span>
                <StatusBadge status={task.trang_thai} />
              </div>

              <h4 onClick={() => onOpenDetail(task)} className="font-bold text-slate-900 text-sm leading-snug cursor-pointer active:text-blue-600">
                {task.ten_cong_viec}
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-semibold">Phòng ban / Nơi ban hành</span>
                  <span className="font-bold text-slate-800">{task.phong_ban || '--'}</span>
                  <span className="block text-[10px] text-slate-500 mt-0.5 truncate">{task.noi_ban_hanh || '--'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-semibold">
                    {formatDate(task.ngay_hoan_thanh) !== '--' ? 'Deadline / Hoàn thành' : 'Deadline'}
                  </span>
                  <span className="font-mono text-slate-700">
                    {formatDate(task.ngay_hoan_thanh) !== '--'
                      ? `${formatDate(task.deadline)} (HT: ${formatDate(task.ngay_hoan_thanh)})`
                      : formatDate(task.deadline)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <RatingBadge task={task} rating={calculateEvaluation(task)} />
                <div className="flex items-center gap-2">
                  <button onClick={() => onOpenDetail(task)} className="btn-secondary h-8 px-2.5 text-xs">Chi tiết</button>
                  {!isViewOnly && (
                    <button onClick={() => onOpenEditTask(task)} className="btn-primary h-8 px-2.5 text-xs">Sửa</button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: THÊM MỚI CÔNG VIỆC ĐẢNG (NGUỒN NƠI BAN HÀNH TỪ CỘT R SHEET SETTINGS)
// ----------------------------------------------------------------------
function AddPartyTaskModal({ categories, defaultDepartment = '', onClose, onSubmit }) {
  // Nguồn dữ liệu Nơi ban hành lấy trực tiếp từ Cột R của sheet Settings (categories.partyAgencies)
  const partyAgencyList = useMemo(() => {
    const colRList = (categories?.partyAgencies && Array.isArray(categories.partyAgencies))
      ? categories.partyAgencies.map(a => String(a || '').trim()).filter(Boolean)
      : [];
    if (colRList.length > 0) {
      return Array.from(new Set(colRList));
    }
    return [
      'Tỉnh ủy An Giang',
      'Huyện ủy Châu Phú',
      'Đảng ủy xã Định Mỹ',
      'Ban Tổ chức Tỉnh ủy',
      'Ủy ban Kiểm tra Tỉnh ủy',
      'Ban Tuyên giáo Tỉnh ủy',
      'Ban Dân vận Tỉnh ủy'
    ];
  }, [categories]);

  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Văn phòng Đảng ủy', 'Ban Xây dựng Đảng', 'Ủy ban Kiểm tra Đảng ủy', 'Khối Dân vận', 'Kinh tế', 'VH - XH', 'Văn phòng UBND'];
    }
    return list.map(d => String(d || '').trim()).filter(Boolean);
  }, [categories]);

  const [formData, setFormData] = useState(() => {
    const initialDept = (defaultDepartment && defaultDepartment !== 'ALL') ? defaultDepartment : (departmentList[0] || 'Kinh tế');
    return {
      noi_ban_hanh: partyAgencyList[0] || '',
      so_cong_van: '',
      ten_cong_viec: '',
      mo_ta: '',
      phong_ban: initialDept,
      don_vi_phoi_hop: '',
      ngay_tao: formatDate(new Date()),
      deadline: '',
      ket_qua: '',
      ghi_chu: ''
    };
  });

  useEffect(() => {
    if (!formData.noi_ban_hanh && partyAgencyList.length > 0) {
      setFormData(prev => ({ ...prev, noi_ban_hanh: partyAgencyList[0] }));
    }
  }, [partyAgencyList]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i data-lucide="flag" className="w-4 h-4 text-rose-600"></i>
              <span>Thêm mới Công việc Đảng</span>
            </h3>
            <span className="text-xs font-medium text-slate-500 mt-0.5 block">Lưu trữ trực tiếp vào Sheet Taks_Dang (Cột A - P)</span>
          </div>
          <button onClick={onClose} disabled={isSubmitting} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Nơi ban hành (Cột R sheet Settings) & Số công văn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={partyAgencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành (Cột R Settings)..."
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số Công văn *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 15-CV/ĐU"
                  value={formData.so_cong_van}
                  onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                  className="form-input"
                  required
                />
              </div>
            </div>

            {/* Block 2: Tên công việc / Trích yếu */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu văn bản Đảng..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả nội dung */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
              <input
                type="text"
                placeholder="Mô tả chi tiết nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 2: Phòng ban (hoặc Ban Đảng chủ trì) & Đơn vị phối hợp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban / Ban Đảng chủ trì *</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => setFormData({ ...formData, phong_ban: e.target.value })}
                  className="form-select font-medium text-slate-800"
                  required
                >
                  {departmentList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị phối hợp</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Ban Tuyên giáo, Chi bộ ấp..."
                  value={formData.don_vi_phoi_hop}
                  onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                  className="form-input"
                />
              </div>
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 4: Kết quả (Sản phẩm, Văn bản ban hành) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kết quả (Sản phẩm, Văn bản ban hành)</label>
              <textarea
                rows={2}
                placeholder="Nhập sản phẩm hoặc văn bản ban hành..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>

            {/* Block 5: Ghi chú */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                placeholder="Ghi chú thêm (nếu có)..."
                value={formData.ghi_chu}
                onChange={e => setFormData({ ...formData, ghi_chu: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[140px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu công việc</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: CHỈNH SỬA CÔNG VIỆC ĐẢNG (NGUỒN NƠI BAN HÀNH TỪ CỘT R SHEET SETTINGS)
// ----------------------------------------------------------------------
function EditPartyTaskModal({ task, categories, onClose, onSubmit }) {
  // Nguồn dữ liệu Nơi ban hành lấy trực tiếp từ Cột R của sheet Settings (categories.partyAgencies)
  const partyAgencyList = useMemo(() => {
    const colRList = (categories?.partyAgencies && Array.isArray(categories.partyAgencies))
      ? categories.partyAgencies.map(a => String(a || '').trim()).filter(Boolean)
      : [];
    const defaults = colRList.length > 0 ? colRList : [
      'Tỉnh ủy An Giang',
      'Huyện ủy Châu Phú',
      'Đảng ủy xã Định Mỹ',
      'Ban Tổ chức Tỉnh ủy',
      'Ủy ban Kiểm tra Tỉnh ủy',
      'Ban Tuyên giáo Tỉnh ủy',
      'Ban Dân vận Tỉnh ủy'
    ];
    const set = new Set(defaults);
    if (task.noi_ban_hanh && task.noi_ban_hanh.trim() !== '') {
      set.add(task.noi_ban_hanh.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const departmentList = useMemo(() => {
    let catDepts = (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0)
      ? categories.departments
      : (window.INITIAL_CATEGORIES?.departments || ['Văn phòng Đảng ủy', 'Ban Xây dựng Đảng', 'Ủy ban Kiểm tra Đảng ủy', 'Khối Dân vận', 'Kinh tế', 'VH - XH', 'Văn phòng UBND']);
    const set = new Set(catDepts.map(d => String(d || '').trim()).filter(Boolean));
    if (task.phong_ban && task.phong_ban.trim() !== '') {
      set.add(task.phong_ban.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const [formData, setFormData] = useState({
    id: task.id,
    ma_cv: task.ma_cv || String(task.id || ''),
    excel_row: task.excel_row || null,
    noi_ban_hanh: task.noi_ban_hanh || partyAgencyList[0] || '',
    so_cong_van: task.so_cong_van || '',
    ten_cong_viec: task.ten_cong_viec || '',
    mo_ta: task.mo_ta || '',
    phong_ban: task.phong_ban || departmentList[0] || 'Kinh tế',
    don_vi_phoi_hop: task.don_vi_phoi_hop || '',
    ngay_tao: formatDate(task.ngay_tao) !== '--' ? formatDate(task.ngay_tao) : (task.ngay_tao || ''),
    deadline: formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : (task.deadline || ''),
    ngay_hoan_thanh: formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : (task.ngay_hoan_thanh || ''),
    trang_thai: task.trang_thai || 'Đang thực hiện',
    ket_qua: task.ket_qua || '',
    ghi_chu: task.ghi_chu || '',
    danh_gia: task.danh_gia || ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    if (formData.trang_thai === 'Hoàn thành') {
      if (!formData.ngay_hoan_thanh || !formData.ngay_hoan_thanh.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Ngày hoàn thành thực tế!');
        return;
      }
      if (!formData.ket_qua || !formData.ket_qua.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Kết quả (Sản phẩm, Văn bản ban hành)!');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i data-lucide="flag" className="w-4 h-4 text-rose-600"></i>
              <span>Chỉnh sửa Công việc Đảng</span>
            </h3>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded mt-1 inline-block">
              Mã CV #{task.ma_cv || task.id} - {task.so_cong_van || 'Chưa có số CV'}
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Nơi ban hành (Cột R sheet Settings) & Số công văn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={partyAgencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành (Cột R Settings)..."
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số Công văn *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 15-CV/ĐU"
                  value={formData.so_cong_van}
                  onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                  className="form-input"
                  required
                />
              </div>
            </div>

            {/* Block 2: Tên công việc */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 2: Phòng ban & Đơn vị phối hợp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban / Ban Đảng chủ trì *</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => setFormData({ ...formData, phong_ban: e.target.value })}
                  className="form-select font-medium text-slate-800"
                  required
                >
                  {departmentList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị phối hợp</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Ban Tuyên giáo, Chi bộ ấp..."
                  value={formData.don_vi_phoi_hop}
                  onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                  className="form-input"
                />
              </div>
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Grid 4: Trạng thái & Ngày hoàn thành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái *</label>
                <select
                  value={formData.trang_thai}
                  onChange={e => setFormData({ ...formData, trang_thai: e.target.value })}
                  className="form-select"
                >
                  <option value="Đang thực hiện">Đang thực hiện</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                  <option value="Quá hạn">Quá hạn</option>
                  <option value="Tạm dừng">Tạm dừng</option>
                  <option value="Hủy">Hủy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày hoàn thành {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
                </label>
                <DateInput
                  value={formData.ngay_hoan_thanh}
                  onChange={val => setFormData({ ...formData, ngay_hoan_thanh: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 5: Kết quả (Sản phẩm, Văn bản ban hành) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kết quả (Sản phẩm, Văn bản ban hành) {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
              </label>
              <textarea
                rows={2}
                placeholder="Ví dụ: Báo cáo số 12-BC/ĐU..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>

            {/* Block 6: Ghi chú */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                placeholder="Ghi chú thêm (nếu có)..."
                value={formData.ghi_chu}
                onChange={e => setFormData({ ...formData, ghi_chu: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[150px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu thay đổi...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu thay đổi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: CHI TIẾT CÔNG VIỆC ĐẢNG
// ----------------------------------------------------------------------
function PartyTaskDetailModal({ task, isViewOnly, onClose, onOpenEditTask, onOpenPrintSubmission }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl">
        <div className="modal-header">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                Mã CV #{task.ma_cv || task.id}
              </span>
              <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
              }`}>{task.so_cong_van}</span>
            </div>
            <h3 className="font-bold text-slate-900 text-base mt-1">{task.ten_cong_viec}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <div className="modal-body space-y-5">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/60 text-xs">
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Nơi ban hành</span>
              <span className="font-semibold text-slate-800">{task.noi_ban_hanh || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Phòng ban / Ban Đảng</span>
              <span className="font-bold text-blue-700">{task.phong_ban || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đơn vị phối hợp</span>
              <span className="font-medium text-slate-800">{task.don_vi_phoi_hop || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Trạng thái</span>
              <StatusBadge status={task.trang_thai} />
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đánh giá</span>
              <RatingBadge task={task} rating={calculateEvaluation(task)} />
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày tạo</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_tao)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Deadline</span>
              <span className="font-mono text-slate-700">{formatDate(task.deadline)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày hoàn thành</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_hoan_thanh)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Còn lại / Trễ</span>
              <span className="font-mono text-slate-700">
                {task.so_ngay_tre ? `Trễ ${task.so_ngay_tre} ngày` : (task.so_ngay_con_lai ? `Còn ${task.so_ngay_con_lai} ngày` : '--')}
              </span>
            </div>
          </div>

          {task.mo_ta && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1.5">Mô tả nội dung</h4>
              <p className="text-sm text-slate-600 bg-white p-3 rounded-xl border border-slate-200">{task.mo_ta}</p>
            </div>
          )}

          {task.ket_qua && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1.5">Kết quả (Sản phẩm, Văn bản ban hành)</h4>
              <p className="text-sm text-emerald-800 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">{task.ket_qua}</p>
            </div>
          )}

          {task.ghi_chu && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1.5">Ghi chú</h4>
              <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">{task.ghi_chu}</p>
            </div>
          )}
        </div>

        <div className="modal-footer flex items-center justify-between">
          {onOpenPrintSubmission && (
            <button
              type="button"
              onClick={() => onOpenPrintSubmission(task)}
              className="btn-secondary text-xs text-blue-700 border-blue-200 bg-blue-50/80 hover:bg-blue-100 font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <i data-lucide="file-text" className="w-4 h-4"></i> In phiếu trình
            </button>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Đóng
            </button>
            {!isViewOnly && (
              <button type="button" onClick={() => onOpenEditTask(task)} className="btn-primary text-xs">
                <i data-lucide="edit-3" className="w-4 h-4"></i> Chỉnh sửa thông tin
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// SECRET DOCUMENT TASKS MODULE (QUẢN LÝ VB MẬT - SHEET Tasks_VanBanMat)
// ----------------------------------------------------------------------
function SecretLevelBadge({ level }) {
  const val = String(level || '').trim();
  if (!val) return <span className="text-[11px] text-slate-400">--</span>;
  const lower = val.toLowerCase();
  if (lower.includes('tuyệt mật')) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md whitespace-nowrap">
        <i data-lucide="shield-alert" className="w-3 h-3 shrink-0"></i>
        <span>{val}</span>
      </span>
    );
  }
  if (lower.includes('tối mật')) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md whitespace-nowrap">
        <i data-lucide="lock" className="w-3 h-3 shrink-0"></i>
        <span>{val}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md whitespace-nowrap">
      <i data-lucide="lock" className="w-3 h-3 shrink-0"></i>
      <span>{val}</span>
    </span>
  );
}

function SecretTasksView({
  tasks,
  employees,
  user,
  selectedTaskIds,
  setSelectedTaskIds,
  onOpenAddTask,
  onOpenEditTask,
  onOpenDetail,
  onConfirmDelete,
  onBulkDelete,
  onBulkComplete,
  categories,
  isViewOnly,
  addToast
}) {
  const isAdmin = user?.role === 'ADMIN';

  // Nguồn dữ liệu Mức độ mật lấy trực tiếp từ Cột S của sheet Settings (categories.secretLevels)
  const secretLevelList = useMemo(() => {
    const colSList = (categories?.secretLevels && Array.isArray(categories.secretLevels))
      ? categories.secretLevels.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    const fromTasks = (tasks || []).map(t => String(t.muc_do || '').trim()).filter(Boolean);
    const merged = Array.from(new Set([...colSList, ...fromTasks]));
    if (merged.length > 0) return merged;
    return ['Mật', 'Tối mật', 'Tuyệt mật'];
  }, [categories, tasks]);

  // Nguồn dữ liệu Phòng ban lấy trực tiếp từ Cột A của sheet Settings (categories.departments), loại bỏ dòng trống
  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Công an xã'];
    }
    const fromTasks = (tasks || []).map(t => String(t.phong_ban || '').trim()).filter(Boolean);
    return Array.from(new Set([...list.map(d => String(d || '').trim()).filter(Boolean), ...fromTasks]));
  }, [categories, tasks]);

  const [draftFilters, setDraftFilters] = useState({
    taskName: '',
    docNo: '',
    secretLevel: '',
    department: '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  });

  const [activeFilters, setActiveFilters] = useState({
    taskName: '',
    docNo: '',
    secretLevel: '',
    department: '',
    status: '',
    rating: '',
    fromDate: '',
    toDate: ''
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState('id');
  const [sortOrder, setSortOrder] = useState('desc');

  const handleSearch = () => {
    setActiveFilters({ ...draftFilters });
    setCurrentPage(1);
  };

  const handleReset = () => {
    const emptyFilters = {
      taskName: '',
      docNo: '',
      secretLevel: '',
      department: '',
      status: '',
      rating: '',
      fromDate: '',
      toDate: ''
    };
    setDraftFilters(emptyFilters);
    setActiveFilters(emptyFilters);
    setCurrentPage(1);
  };

  const filteredTasks = useMemo(() => {
    return (tasks || []).filter(task => {
      // 1. Tên công việc / Mô tả / Nơi ban hành / Phòng ban
      if (activeFilters.taskName && activeFilters.taskName.trim() !== '') {
        const q = activeFilters.taskName.trim().toLowerCase();
        const matchName = task.ten_cong_viec && task.ten_cong_viec.toLowerCase().includes(q);
        const matchDesc = task.mo_ta && task.mo_ta.toLowerCase().includes(q);
        const matchAgency = task.noi_ban_hanh && task.noi_ban_hanh.toLowerCase().includes(q);
        const matchDept = task.phong_ban && task.phong_ban.toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchAgency && !matchDept) return false;
      }

      // 2. Số công văn
      if (activeFilters.docNo && activeFilters.docNo.trim() !== '') {
        const q = activeFilters.docNo.trim().toLowerCase();
        if (!task.so_cong_van || !task.so_cong_van.toLowerCase().includes(q)) return false;
      }

      // 3. Mức độ mật
      if (activeFilters.secretLevel && activeFilters.secretLevel.trim() !== '') {
        const targetLvl = activeFilters.secretLevel.trim().toLowerCase();
        const taskLvl = (task.muc_do || '').trim().toLowerCase();
        if (taskLvl !== targetLvl) return false;
      }

      // 4. Phòng ban phụ trách
      if (activeFilters.department && activeFilters.department.trim() !== '') {
        if ((task.phong_ban || '').trim() !== activeFilters.department.trim()) return false;
      }

      // 5. Từ ngày -> Đến ngày (task.ngay_tao)
      const fromTime = activeFilters.fromDate ? parseDateToTimestamp(activeFilters.fromDate) : 0;
      const toTime = activeFilters.toDate ? parseDateToTimestamp(activeFilters.toDate) : 0;
      if (fromTime > 0 || toTime > 0) {
        const taskTime = parseDateToTimestamp(task.ngay_tao);
        if (taskTime === 0) return false;
        if (fromTime > 0 && taskTime < fromTime) return false;
        if (toTime > 0 && taskTime > (toTime + 86400000 - 1)) return false;
      }

      // 6. Trạng thái
      if (activeFilters.status && task.trang_thai !== activeFilters.status) {
        return false;
      }

      // 7. Đánh giá
      if (activeFilters.rating && activeFilters.rating.trim() !== '') {
        const evalVal = calculateEvaluation(task);
        if (evalVal !== activeFilters.rating.trim()) return false;
      }

      return true;
    }).sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'ngay_tao' || sortField === 'deadline' || sortField === 'ngay_hoan_thanh') {
        const timeA = parseDateToTimestamp(aVal);
        const timeB = parseDateToTimestamp(bVal);
        if (timeA !== timeB) {
          return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
        }
      } else {
        if (aVal === undefined || aVal === null) aVal = '';
        if (bVal === undefined || bVal === null) bVal = '';

        if (aVal !== bVal) {
          if (typeof aVal === 'number' && typeof bVal === 'number') {
            return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
          }
          const comp = String(aVal).localeCompare(String(bVal), 'vi', { numeric: true });
          if (comp !== 0) {
            return sortOrder === 'asc' ? comp : -comp;
          }
        }
      }

      const aId = Number(a.id) || 0;
      const bId = Number(b.id) || 0;
      return sortOrder === 'asc' ? aId - bId : bId - aId;
    });
  }, [tasks, activeFilters, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredTasks.length / pageSize) || 1;
  const paginatedTasks = filteredTasks.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedTaskIds(paginatedTasks.map(t => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const toggleSelectTask = (id) => {
    setSelectedTaskIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleExportExcel = async () => {
    if (!filteredTasks || filteredTasks.length === 0) {
      if (addToast) addToast('warning', 'Không có dữ liệu', 'Không có công việc VB Mật nào khớp với bộ lọc hiện tại để xuất Excel!');
      return;
    }

    try {
      if (window.XLSX) {
        // Xuất đúng thứ tự 17 cột từ Cột A đến Cột Q của sheet Tasks_VanBanMat
        const excelRows = filteredTasks.map((task) => ({
          'Nơi ban hành': task.noi_ban_hanh || '',
          'Số công văn': task.so_cong_van || '',
          'Tên công việc': task.ten_cong_viec || '',
          'Mô tả': task.mo_ta || '',
          'Người phụ trách': task.nguoi_phu_trach || '',
          'Ngày tạo': formatDate(task.ngay_tao) !== '--' ? formatDate(task.ngay_tao) : '',
          'Deadline': formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : '',
          'Ngày hoàn thành': formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : '',
          'Trạng thái': task.trang_thai || '',
          'Kết quả': task.ket_qua || '',
          'Ghi chú': task.ghi_chu || '',
          'Số ngày còn lại': task.so_ngay_con_lai || '',
          'Số ngày trễ': task.so_ngay_tre || '',
          'Đánh giá': calculateEvaluation(task) || task.danh_gia || '',
          'Đơn vị/Người phối hợp': task.don_vi_phoi_hop || '',
          'Mức độ': task.muc_do || '',
          'Phòng ban': task.phong_ban || ''
        }));

        const worksheet = window.XLSX.utils.json_to_sheet(excelRows);
        worksheet['!cols'] = [
          { wch: 24 }, // A: Nơi ban hành
          { wch: 20 }, // B: Số công văn
          { wch: 45 }, // C: Tên công việc
          { wch: 35 }, // D: Mô tả
          { wch: 22 }, // E: Người phụ trách
          { wch: 14 }, // F: Ngày tạo
          { wch: 14 }, // G: Deadline
          { wch: 16 }, // H: Ngày hoàn thành
          { wch: 16 }, // I: Trạng thái
          { wch: 30 }, // J: Kết quả
          { wch: 25 }, // K: Ghi chú
          { wch: 15 }, // L: Số ngày còn lại
          { wch: 14 }, // M: Số ngày trễ
          { wch: 16 }, // N: Đánh giá
          { wch: 25 }, // O: Đơn vị/Người phối hợp
          { wch: 16 }, // P: Mức độ
          { wch: 22 }  // Q: Phòng ban
        ];

        const workbook = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Tasks_VanBanMat');
        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const filename = `Danh_sach_VB_Mat_${dateStr}.xlsx`;
        window.XLSX.writeFile(workbook, filename);
        if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống ${filteredTasks.length} công việc VB Mật ra tệp ${filename}!`);
        return;
      }

      const res = await fetch('/api/export-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'secret_tasks', tasks: filteredTasks })
      });
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Danh_sach_VB_Mat.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      if (addToast) addToast('success', 'Xuất Excel thành công', `Đã tải xuống file Excel cho ${filteredTasks.length} công việc VB Mật!`);
    } catch (e) {
      console.error('Export Excel error:', e);
      if (addToast) addToast('danger', 'Lỗi xuất Excel', 'Không thể tạo file Excel. Vui lòng thử lại!');
    }
  };

  return (
    <div className="space-y-2">
      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
        {/* ROW 1: Tên CV, Số CV, Mức độ mật, Phòng ban, Actions (Tìm kiếm, Đặt lại) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
          {/* Col 1: Tên công việc */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
              <i data-lucide="lock" className="w-3.5 h-3.5 text-rose-600"></i>
              <span>Tên công việc VB Mật</span>
            </label>
            <input
              type="text"
              placeholder="Nhập tên công việc, nơi ban hành..."
              value={draftFilters.taskName}
              onChange={e => setDraftFilters({ ...draftFilters, taskName: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 2: Số công văn */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Số công văn</label>
            <input
              type="text"
              placeholder="Nhập số công văn mật..."
              value={draftFilters.docNo}
              onChange={e => setDraftFilters({ ...draftFilters, docNo: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
              className="form-input w-full"
            />
          </div>

          {/* Col 3: Mức độ mật */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Mức độ mật</label>
            <select
              value={draftFilters.secretLevel}
              onChange={e => setDraftFilters({ ...draftFilters, secretLevel: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả mức độ --</option>
              {secretLevelList.map(lvl => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>

          {/* Col 4: Phòng ban */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Phòng ban</label>
            <select
              value={draftFilters.department}
              onChange={e => setDraftFilters({ ...draftFilters, department: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả phòng ban --</option>
              {departmentList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Col 5: Row 1 Actions (Tìm kiếm & Đặt lại) */}
          <div className="flex items-center gap-2 w-full">
            <button
              onClick={handleSearch}
              className="flex-1 btn-primary text-xs h-[38px] font-semibold whitespace-nowrap shadow-xs justify-center"
              title="Thực hiện tìm kiếm"
            >
              <i data-lucide="search" className="w-3.5 h-3.5"></i> Tìm kiếm
            </button>
            <button
              onClick={handleReset}
              className="flex-1 btn-secondary text-xs h-[38px] font-medium text-slate-600 whitespace-nowrap justify-center"
              title="Đặt lại bộ lọc"
            >
              <i data-lucide="rotate-ccw" className="w-3.5 h-3.5"></i> Đặt lại
            </button>
          </div>
        </div>

        {/* ROW 2: Trạng thái, Đánh giá, Từ ngày, Đến ngày & Actions (Thêm mới, Xuất Excel) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end pt-1 border-t border-slate-100">
          {/* Col 1: Trạng thái */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Trạng thái</label>
            <select
              value={draftFilters.status}
              onChange={e => setDraftFilters({ ...draftFilters, status: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Đang thực hiện">Đang thực hiện</option>
              <option value="Hoàn thành">Hoàn thành</option>
              <option value="Quá hạn">Quá hạn</option>
              <option value="Tạm dừng">Tạm dừng</option>
              <option value="Hủy">Hủy</option>
            </select>
          </div>

          {/* Col 2: Đánh giá */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đánh giá</label>
            <select
              value={draftFilters.rating}
              onChange={e => setDraftFilters({ ...draftFilters, rating: e.target.value })}
              className="form-select w-full"
            >
              <option value="">-- Tất cả --</option>
              <option value="Trước hạn">Trước hạn</option>
              <option value="Đúng hạn">Đúng hạn</option>
              <option value="Đến hạn">Đến hạn</option>
              <option value="Trễ hạn">Trễ hạn</option>
            </select>
          </div>

          {/* Col 3: Từ ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Từ ngày</label>
            <DateInput
              value={draftFilters.fromDate}
              onChange={val => setDraftFilters({ ...draftFilters, fromDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 4: Đến ngày */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Đến ngày</label>
            <DateInput
              value={draftFilters.toDate}
              onChange={val => setDraftFilters({ ...draftFilters, toDate: val })}
              placeholder="dd/mm/yyyy"
            />
          </div>

          {/* Col 5: Actions (Thêm mới & Xuất Excel) */}
          <div className="flex items-center gap-2 w-full">
            {!isViewOnly ? (
              <button onClick={onOpenAddTask} className="flex-1 btn-primary text-xs h-[38px] font-semibold shadow-xs justify-center">
                <i data-lucide="plus" className="w-3.5 h-3.5"></i> Thêm mới
              </button>
            ) : (
              <div className="flex-1"></div>
            )}
            <button onClick={handleExportExcel} className="flex-1 btn-success text-xs h-[38px] font-semibold shadow-xs justify-center hover:bg-emerald-700 transition-colors" title="Xuất danh sách VB Mật ra file Excel (.xlsx)">
              <i data-lucide="file-spreadsheet" className="w-3.5 h-3.5"></i> Xuất Excel
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedTaskIds.length > 0 && !isViewOnly && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between animate-fadeIn">
          <span className="text-xs font-semibold text-blue-800">
            Đã chọn <strong className="text-blue-900">{selectedTaskIds.length}</strong> công việc Văn bản mật
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onBulkComplete} className="btn-success h-8 text-xs">
              <i data-lucide="check-circle" className="w-3.5 h-3.5"></i> Hoàn thành
            </button>
            <button onClick={onBulkDelete} className="btn-secondary h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50">
              <i data-lucide="trash-2" className="w-3.5 h-3.5"></i> Xóa
            </button>
          </div>
        </div>
      )}

      {/* DESKTOP TABLE VIEW */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="custom-table w-full min-w-[1100px]">
            <thead>
              <tr>
                {!isViewOnly && (
                  <th className="w-9 text-center px-1">
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.length > 0 && selectedTaskIds.length === paginatedTasks.length}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-blue-600"
                    />
                  </th>
                )}
                <th className="w-10 text-center px-1">STT</th>
                <th className="w-32 text-left px-2 break-words">Số công văn / Nơi ban hành</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Mức độ mật</th>
                <th className="text-left px-2 min-w-[200px]">Tên công việc</th>
                <th className="w-36 text-left px-2 break-words">Phòng ban phụ trách</th>
                <th className="w-32 text-left px-2 break-words">Đơn vị / Người phối hợp</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Deadline</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Ngày hoàn thành</th>
                <th className="w-28 text-center px-1.5 whitespace-nowrap">Trạng thái</th>
                <th className="w-24 text-center px-1.5 whitespace-nowrap">Đánh giá</th>
                <th className="w-24 text-center px-1">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={isViewOnly ? 11 : 12} className="py-12 text-center text-slate-400 text-sm">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <i data-lucide="lock" className="w-8 h-8 text-slate-300"></i>
                      <span>Chưa có dữ liệu Văn bản mật phù hợp với bộ lọc</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task, idx) => (
                  <tr key={task.id || idx} className={selectedTaskIds.includes(task.id) ? 'bg-blue-50/50' : ''}>
                    {!isViewOnly && (
                      <td className="text-center px-1">
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(task.id)}
                          onChange={() => toggleSelectTask(task.id)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                      </td>
                    )}
                    <td className="text-slate-400 font-mono text-[11px] text-center px-1">{(currentPage - 1) * pageSize + idx + 1}</td>
                    <td className="align-top text-xs px-2 py-2 w-32">
                      <div
                        className={`font-bold cursor-pointer hover:underline leading-tight break-words ${
                          isTaskOverdue(task) ? 'text-rose-600 font-extrabold' : 'text-blue-600'
                        }`}
                        onClick={() => onOpenDetail(task)}
                        title={task.so_cong_van}
                      >
                        {task.so_cong_van || '--'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-normal mt-0.5 truncate" title={task.noi_ban_hanh}>
                        {task.noi_ban_hanh || '--'}
                      </div>
                    </td>
                    <td className="align-top text-center py-2 px-1.5 w-24 whitespace-nowrap">
                      <SecretLevelBadge level={task.muc_do} />
                    </td>
                    <td className="align-top py-2 px-2 text-xs font-medium text-slate-900 cursor-pointer hover:text-blue-600 min-w-[200px]" onClick={() => onOpenDetail(task)}>
                      <div className="line-clamp-2 leading-snug" title={task.ten_cong_viec}>
                        {task.ten_cong_viec}
                      </div>
                      {task.mo_ta && (
                        <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5" title={task.mo_ta}>
                          {task.mo_ta}
                        </div>
                      )}
                      {task.ket_qua && (
                        <div className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 rounded mt-1 inline-block line-clamp-1" title={`Kết quả: ${task.ket_qua}`}>
                          KQ: {task.ket_qua}
                        </div>
                      )}
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-36">
                      {task.phong_ban && task.phong_ban.trim() !== '' ? (
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800" title={task.phong_ban}>
                          <i data-lucide="building-2" className="w-3.5 h-3.5 text-slate-400 shrink-0"></i>
                          <span className="leading-tight break-words">{task.phong_ban}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Chưa phân công</span>
                      )}
                    </td>
                    <td className="align-top text-xs px-2 py-2 w-32">
                      <div className="text-xs font-medium text-slate-700 leading-tight line-clamp-2" title={task.don_vi_phoi_hop || ''}>
                        {task.don_vi_phoi_hop && task.don_vi_phoi_hop !== '--' ? task.don_vi_phoi_hop : ''}
                      </div>
                    </td>
                    <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-24 whitespace-nowrap">{formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : ''}</td>
                    <td className="text-xs font-medium text-slate-800 align-top text-center py-2 px-1.5 w-28 whitespace-nowrap">{formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : ''}</td>
                    <td className="align-top text-center py-2 px-1.5 w-28 whitespace-nowrap"><StatusBadge status={task.trang_thai} /></td>
                    <td className="align-top text-center py-2 px-1.5 w-24 whitespace-nowrap"><RatingBadge task={task} rating={calculateEvaluation(task)} /></td>
                    <td className="align-top text-center py-2 px-1 w-24 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5 opacity-100 visible">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(task)}
                          className="p-1.5 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-200/80 bg-slate-100 border border-slate-200 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                          title="Xem chi tiết"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                            <circle cx="12" cy="12" r="3"></circle>
                          </svg>
                        </button>
                        {!isViewOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenEditTask(task)}
                              className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-100/80 bg-blue-50 border border-blue-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                              title="Chỉnh sửa thông tin VB Mật"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 20h9"></path>
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                              </svg>
                            </button>
                            {canDeleteTask(task, isAdmin) ? (
                              <button
                                type="button"
                                onClick={() => onConfirmDelete(task.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-100/80 bg-rose-50 border border-rose-200/70 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                                title="Xóa công việc VB Mật"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="p-1.5 rounded-lg text-slate-300 bg-slate-100 border border-slate-200 cursor-not-allowed opacity-40 inline-flex items-center justify-center"
                                title="Công việc đã hoàn thành: Chỉ Admin mới có quyền xóa"
                              >
                                <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="form-select h-8 text-xs py-0">
              <option value={10}>10 dòng</option>
              <option value={25}>25 dòng</option>
              <option value={50}>50 dòng</option>
              <option value={100}>100 dòng</option>
            </select>
            <span>/ Tổng {filteredTasks.length} dòng</span>
          </div>

          <div className="flex items-center gap-1">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-left" className="w-4 h-4"></i>
            </button>
            <span className="px-3 py-1 font-semibold text-slate-700">Trang {currentPage} / {totalPages}</span>
            <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
              <i data-lucide="chevron-right" className="w-4 h-4"></i>
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE CARD LIST VIEW */}
      <div className="block md:hidden space-y-3">
        {paginatedTasks.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-sm">
            Không tìm thấy công việc Văn bản mật nào
          </div>
        ) : (
          paginatedTasks.map(task => (
            <div key={task.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                    isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
                  }`}>
                    {task.so_cong_van}
                  </span>
                  <SecretLevelBadge level={task.muc_do} />
                </div>
                <StatusBadge status={task.trang_thai} />
              </div>

              <h4 onClick={() => onOpenDetail(task)} className="font-bold text-slate-900 text-sm leading-snug cursor-pointer active:text-blue-600">
                {task.ten_cong_viec}
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-semibold">Phòng ban phụ trách</span>
                  <span className={`font-bold ${task.phong_ban ? 'text-slate-800' : 'text-slate-400 italic font-normal'}`}>
                    {task.phong_ban || 'Chưa phân công'}
                  </span>
                  <span className="block text-[10px] text-slate-500 mt-0.5 truncate">{task.noi_ban_hanh || '--'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-semibold">
                    {formatDate(task.ngay_hoan_thanh) !== '--' ? 'Deadline / Hoàn thành' : 'Deadline'}
                  </span>
                  <span className="font-mono text-slate-700">
                    {formatDate(task.ngay_hoan_thanh) !== '--'
                      ? `${formatDate(task.deadline)} (HT: ${formatDate(task.ngay_hoan_thanh)})`
                      : formatDate(task.deadline)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <RatingBadge task={task} rating={calculateEvaluation(task)} />
                <div className="flex items-center gap-2">
                  <button onClick={() => onOpenDetail(task)} className="btn-secondary h-8 px-2.5 text-xs">Chi tiết</button>
                  {!isViewOnly && (
                    <button onClick={() => onOpenEditTask(task)} className="btn-primary h-8 px-2.5 text-xs">Sửa</button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: THÊM MỚI VB MẬT (MỨC ĐỘ MẬT LẤY TỪ CỘT S SHEET SETTINGS)
// ----------------------------------------------------------------------
function AddSecretTaskModal({ categories, employees, onClose, onSubmit }) {
  const agencyList = useMemo(() => {
    const defaults = [
      'UBND tỉnh',
      'Sở Tài Chính',
      'Sở Nông nghiệp và PTNT',
      'Chi cục Thủy lợi',
      'Sở Xây dựng',
      'Văn phòng UBND',
      'Sở Công Thương'
    ];
    const catList = categories?.agencies || [];
    return Array.from(new Set([...defaults, ...catList]));
  }, [categories]);

  // Datasource Mức độ mật lấy trực tiếp từ Cột S của sheet Settings (categories.secretLevels)
  const secretLevelList = useMemo(() => {
    const colSList = (categories?.secretLevels && Array.isArray(categories.secretLevels))
      ? categories.secretLevels.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    if (colSList.length > 0) return Array.from(new Set(colSList));
    return ['Mật', 'Tối mật', 'Tuyệt mật'];
  }, [categories]);

  // Datasource Phòng ban lấy trực tiếp từ Cột A của sheet Settings (categories.departments), loại bỏ dòng trống
  const departmentList = useMemo(() => {
    let list = [];
    if (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0) {
      list = categories.departments;
    } else {
      list = window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Công an xã'];
    }
    return Array.from(new Set(list.map(d => String(d || '').trim()).filter(Boolean)));
  }, [categories]);

  const [formData, setFormData] = useState(() => ({
    noi_ban_hanh: agencyList[0] || 'UBND tỉnh',
    so_cong_van: '',
    ten_cong_viec: '',
    mo_ta: '',
    ngay_tao: formatDate(new Date()),
    deadline: '',
    ngay_hoan_thanh: '',
    trang_thai: 'Đang thực hiện',
    ket_qua: '',
    ghi_chu: '',
    don_vi_phoi_hop: '',
    muc_do: secretLevelList[0] || 'Mật',
    phong_ban: ''
  }));

  useEffect(() => {
    if (!formData.muc_do && secretLevelList.length > 0) {
      setFormData(prev => ({ ...prev, muc_do: secretLevelList[0] }));
    }
  }, [secretLevelList]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    if (!formData.muc_do || !formData.muc_do.trim()) {
      alert('Vui lòng chọn Mức độ mật!');
      return;
    }
    if (formData.trang_thai === 'Hoàn thành') {
      if (!formData.ngay_hoan_thanh || !formData.ngay_hoan_thanh.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Ngày hoàn thành thực tế!');
        return;
      }
      if (!formData.ket_qua || !formData.ket_qua.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Kết quả!');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i data-lucide="lock" className="w-4 h-4 text-rose-600"></i>
              <span>Thêm mới Công việc VB Mật</span>
            </h3>
            <span className="text-xs font-medium text-slate-500 mt-0.5 block">Lưu trực tiếp vào Sheet Tasks_VanBanMat (Cột A - Q)</span>
          </div>
          <button onClick={onClose} disabled={isSubmitting} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Nơi ban hành & Số công văn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={agencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành..."
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số công văn *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 05/UBND-M"
                  value={formData.so_cong_van}
                  onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                  className="form-input"
                  required
                />
              </div>
            </div>

            {/* Grid 1.5: Mức độ mật (Cột S Settings) & Phòng ban (Cột A Settings) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="flex items-center gap-1.5">
                    <i data-lucide="shield-alert" className="w-3.5 h-3.5 text-rose-600"></i>
                    <span>Mức độ mật *</span>
                  </span>
                </label>
                <select
                  value={formData.muc_do}
                  onChange={e => setFormData({ ...formData, muc_do: e.target.value })}
                  className="form-select font-semibold text-rose-700"
                  required
                >
                  {secretLevelList.map(lvl => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => setFormData({ ...formData, phong_ban: e.target.value })}
                  className="form-select font-medium text-slate-800"
                >
                  <option value="">-- Chọn phòng ban --</option>
                  {departmentList.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Block 2: Tên công việc */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc / Trích yếu *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu văn bản mật..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Block 4: Đơn vị/Người phối hợp */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị/Người phối hợp</label>
              <input
                type="text"
                placeholder="Ví dụ: Công an xã, Quân sự xã, Nguyễn Văn A..."
                value={formData.don_vi_phoi_hop}
                onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Grid 4: Trạng thái & Ngày hoàn thành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái</label>
                <select
                  value={formData.trang_thai}
                  onChange={e => setFormData({ ...formData, trang_thai: e.target.value })}
                  className="form-select"
                >
                  <option value="Đang thực hiện">Đang thực hiện</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                  <option value="Quá hạn">Quá hạn</option>
                  <option value="Tạm dừng">Tạm dừng</option>
                  <option value="Hủy">Hủy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày hoàn thành {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
                </label>
                <DateInput
                  value={formData.ngay_hoan_thanh}
                  onChange={val => setFormData({ ...formData, ngay_hoan_thanh: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 5: Kết quả */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kết quả {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
              </label>
              <textarea
                rows={2}
                placeholder="Nhập sản phẩm hoặc kết quả xử lý ban hành..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>

            {/* Block 6: Ghi chú */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                placeholder="Ghi chú thêm (nếu có)..."
                value={formData.ghi_chu}
                onChange={e => setFormData({ ...formData, ghi_chu: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[140px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu công việc</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: CHỈNH SỬA VB MẬT (MỨC ĐỘ MẬT LẤY TỪ CỘT S SHEET SETTINGS)
// ----------------------------------------------------------------------
function EditSecretTaskModal({ task, categories, employees, onClose, onSubmit }) {
  const agencyList = useMemo(() => {
    const defaults = [
      'UBND tỉnh',
      'Sở Tài Chính',
      'Sở Nông nghiệp và PTNT',
      'Chi cục Thủy lợi',
      'Sở Xây dựng',
      'Văn phòng UBND',
      'Sở Công Thương'
    ];
    const catList = categories?.agencies || [];
    const set = new Set([...defaults, ...catList]);
    if (task.noi_ban_hanh && task.noi_ban_hanh.trim() !== '') {
      set.add(task.noi_ban_hanh.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  // Datasource Mức độ mật lấy trực tiếp từ Cột S của sheet Settings (categories.secretLevels)
  const secretLevelList = useMemo(() => {
    const colSList = (categories?.secretLevels && Array.isArray(categories.secretLevels))
      ? categories.secretLevels.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    const defaults = colSList.length > 0 ? colSList : ['Mật', 'Tối mật', 'Tuyệt mật'];
    const set = new Set(defaults);
    if (task.muc_do && task.muc_do.trim() !== '') {
      set.add(task.muc_do.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  // Datasource Phòng ban lấy trực tiếp từ Cột A của sheet Settings (categories.departments), loại bỏ dòng trống
  const departmentList = useMemo(() => {
    let catDepts = (categories?.departments && Array.isArray(categories.departments) && categories.departments.length > 0)
      ? categories.departments
      : (window.INITIAL_CATEGORIES?.departments || ['Kinh tế', 'VH - XH', 'Văn phòng UBND', 'Trung tâm PVHCC', 'Trung tâm DVTH', 'Hội đồng nhân dân', 'Công an xã']);
    const set = new Set(catDepts.map(d => String(d || '').trim()).filter(Boolean));
    if (task.phong_ban && task.phong_ban.trim() !== '') {
      set.add(task.phong_ban.trim());
    }
    return Array.from(set);
  }, [categories, task]);

  const [formData, setFormData] = useState({
    id: task.id,
    excel_row: task.excel_row || null,
    noi_ban_hanh: task.noi_ban_hanh || agencyList[0] || 'UBND tỉnh',
    so_cong_van: task.so_cong_van || '',
    ten_cong_viec: task.ten_cong_viec || '',
    mo_ta: task.mo_ta || '',
    ngay_tao: formatDate(task.ngay_tao) !== '--' ? formatDate(task.ngay_tao) : (task.ngay_tao || ''),
    deadline: formatDate(task.deadline) !== '--' ? formatDate(task.deadline) : (task.deadline || ''),
    ngay_hoan_thanh: formatDate(task.ngay_hoan_thanh) !== '--' ? formatDate(task.ngay_hoan_thanh) : (task.ngay_hoan_thanh || ''),
    trang_thai: task.trang_thai || 'Đang thực hiện',
    ket_qua: task.ket_qua || '',
    ghi_chu: task.ghi_chu || '',
    don_vi_phoi_hop: task.don_vi_phoi_hop || '',
    muc_do: task.muc_do || secretLevelList[0] || 'Mật',
    phong_ban: task.phong_ban || ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.ten_cong_viec || !formData.so_cong_van) {
      alert('Vui lòng điền đầy đủ Số công văn và Tên công việc!');
      return;
    }
    if (!formData.muc_do || !formData.muc_do.trim()) {
      alert('Vui lòng chọn Mức độ mật!');
      return;
    }
    if (formData.trang_thai === 'Hoàn thành') {
      if (!formData.ngay_hoan_thanh || !formData.ngay_hoan_thanh.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Ngày hoàn thành thực tế!');
        return;
      }
      if (!formData.ket_qua || !formData.ket_qua.trim()) {
        alert('Khi chọn trạng thái "Hoàn thành", vui lòng nhập Kết quả!');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl max-h-[90vh] flex flex-col">
        <div className="modal-header">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i data-lucide="lock" className="w-4 h-4 text-rose-600"></i>
              <span>Chỉnh sửa Công việc VB Mật</span>
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded inline-block">
                Số CV: {task.so_cong_van || 'Chưa có số CV'}
              </span>
              {task.muc_do && <SecretLevelBadge level={task.muc_do} />}
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto p-4 md:p-6">
            {/* Grid 1: Nơi ban hành & Số công văn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nơi ban hành *</label>
                <SearchableSelect
                  options={agencyList}
                  value={formData.noi_ban_hanh}
                  onChange={val => setFormData({ ...formData, noi_ban_hanh: val })}
                  placeholder="Chọn hoặc tìm Nơi ban hành..."
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số công văn *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 05/UBND-M"
                  value={formData.so_cong_van}
                  onChange={e => setFormData({ ...formData, so_cong_van: e.target.value })}
                  className="form-input"
                  required
                />
              </div>
            </div>

            {/* Grid 1.5: Mức độ mật (Cột S Settings) & Phòng ban (Cột A Settings) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="flex items-center gap-1.5">
                    <i data-lucide="shield-alert" className="w-3.5 h-3.5 text-rose-600"></i>
                    <span>Mức độ mật *</span>
                  </span>
                </label>
                <select
                  value={formData.muc_do}
                  onChange={e => setFormData({ ...formData, muc_do: e.target.value })}
                  className="form-select font-semibold text-rose-700"
                  required
                >
                  {secretLevelList.map(lvl => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban</label>
                <select
                  value={formData.phong_ban}
                  onChange={e => setFormData({ ...formData, phong_ban: e.target.value })}
                  className="form-select font-medium text-slate-800"
                >
                  <option value="">-- Chọn phòng ban --</option>
                  {departmentList.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Block 2: Tên công việc */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công việc / Trích yếu *</label>
              <textarea
                rows={3}
                placeholder="Nhập tên công việc hoặc nội dung trích yếu..."
                value={formData.ten_cong_viec}
                onChange={e => setFormData({ ...formData, ten_cong_viec: e.target.value })}
                className="form-input h-auto py-2"
                required
              ></textarea>
            </div>

            {/* Block 3: Mô tả */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
              <input
                type="text"
                placeholder="Mô tả tóm tắt nội dung nhiệm vụ..."
                value={formData.mo_ta}
                onChange={e => setFormData({ ...formData, mo_ta: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Block 4: Đơn vị/Người phối hợp */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị/Người phối hợp</label>
              <input
                type="text"
                placeholder="Ví dụ: Công an xã, Quân sự xã, Nguyễn Văn A..."
                value={formData.don_vi_phoi_hop}
                onChange={e => setFormData({ ...formData, don_vi_phoi_hop: e.target.value })}
                className="form-input"
              />
            </div>

            {/* Grid 3: Ngày tạo & Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tạo</label>
                <DateInput
                  value={formData.ngay_tao}
                  onChange={val => setFormData({ ...formData, ngay_tao: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline</label>
                <DateInput
                  value={formData.deadline}
                  onChange={val => setFormData({ ...formData, deadline: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Grid 4: Trạng thái & Ngày hoàn thành */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái *</label>
                <select
                  value={formData.trang_thai}
                  onChange={e => setFormData({ ...formData, trang_thai: e.target.value })}
                  className="form-select"
                >
                  <option value="Đang thực hiện">Đang thực hiện</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                  <option value="Quá hạn">Quá hạn</option>
                  <option value="Tạm dừng">Tạm dừng</option>
                  <option value="Hủy">Hủy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày hoàn thành {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
                </label>
                <DateInput
                  value={formData.ngay_hoan_thanh}
                  onChange={val => setFormData({ ...formData, ngay_hoan_thanh: val })}
                  placeholder="dd/mm/yyyy"
                />
              </div>
            </div>

            {/* Block 5: Kết quả */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kết quả {formData.trang_thai === 'Hoàn thành' ? '*' : ''}
              </label>
              <textarea
                rows={2}
                placeholder="Ví dụ: Báo cáo mật số 12/BC-UBND..."
                value={formData.ket_qua}
                onChange={e => setFormData({ ...formData, ket_qua: e.target.value })}
                className="form-input h-auto py-2"
              ></textarea>
            </div>

            {/* Block 6: Ghi chú */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                placeholder="Ghi chú thêm (nếu có)..."
                value={formData.ghi_chu}
                onChange={e => setFormData({ ...formData, ghi_chu: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary">Hủy</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary inline-flex items-center gap-1.5 min-w-[150px] justify-center">
              {isSubmitting ? (
                <>
                  <Spinner className="w-4 h-4 text-white" />
                  <span>Đang lưu thay đổi...</span>
                </>
              ) : (
                <>
                  <i data-lucide="check" className="w-4 h-4"></i>
                  <span>Lưu thay đổi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODAL: CHI TIẾT CÔNG VIỆC VB MẬT
// ----------------------------------------------------------------------
function SecretTaskDetailModal({ task, isViewOnly, onClose, onOpenEditTask, onOpenPrintSubmission }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-2xl">
        <div className="modal-header">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                isTaskOverdue(task) ? 'text-rose-600 bg-rose-50 border border-rose-200' : 'text-blue-600 bg-blue-50'
              }`}>{task.so_cong_van || '--'}</span>
              <SecretLevelBadge level={task.muc_do} />
            </div>
            <h3 className="font-bold text-slate-900 text-base mt-1">{task.ten_cong_viec}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <i data-lucide="x" className="w-5 h-5"></i>
          </button>
        </div>

        <div className="modal-body space-y-5">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/60 text-xs">
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Nơi ban hành</span>
              <span className="font-semibold text-slate-800">{task.noi_ban_hanh || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Phòng ban phụ trách</span>
              <span className="font-bold text-blue-700">{task.phong_ban || 'Chưa phân công'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đơn vị/Người phối hợp</span>
              <span className="font-medium text-slate-800">{task.don_vi_phoi_hop || '--'}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Mức độ mật</span>
              <div className="mt-0.5"><SecretLevelBadge level={task.muc_do} /></div>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Trạng thái</span>
              <div className="mt-0.5"><StatusBadge status={task.trang_thai} /></div>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Đánh giá</span>
              <div className="mt-0.5"><RatingBadge task={task} rating={calculateEvaluation(task)} /></div>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày tạo</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_tao)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Deadline</span>
              <span className="font-mono text-slate-700">{formatDate(task.deadline)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Ngày hoàn thành</span>
              <span className="font-mono text-slate-700">{formatDate(task.ngay_hoan_thanh)}</span>
            </div>
            <div>
              <span className="block text-slate-400 uppercase font-semibold">Số ngày còn lại / trễ</span>
              <span className="font-mono text-slate-700">
                {task.so_ngay_tre && task.so_ngay_tre !== '0'
                  ? `Trễ ${task.so_ngay_tre} ngày`
                  : (task.so_ngay_con_lai !== '' && task.so_ngay_con_lai !== undefined ? `Còn ${task.so_ngay_con_lai} ngày` : '--')}
              </span>
            </div>
          </div>

          {task.mo_ta && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1.5">Mô tả nội dung</h4>
              <p className="text-sm text-slate-600 bg-white p-3 rounded-xl border border-slate-200">{task.mo_ta}</p>
            </div>
          )}

          {task.ket_qua && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1.5">Kết quả</h4>
              <p className="text-sm text-emerald-800 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">{task.ket_qua}</p>
            </div>
          )}

          {task.ghi_chu && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1.5">Ghi chú</h4>
              <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">{task.ghi_chu}</p>
            </div>
          )}
        </div>

        <div className="modal-footer flex items-center justify-between">
          {onOpenPrintSubmission && (
            <button
              type="button"
              onClick={() => onOpenPrintSubmission(task)}
              className="btn-secondary text-xs text-blue-700 border-blue-200 bg-blue-50/80 hover:bg-blue-100 font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <i data-lucide="file-text" className="w-4 h-4"></i> In phiếu trình
            </button>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Đóng
            </button>
            {!isViewOnly && (
              <button type="button" onClick={() => onOpenEditTask(task)} className="btn-primary text-xs">
                <i data-lucide="edit-3" className="w-4 h-4"></i> Chỉnh sửa thông tin
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// MODULE: TRỢ LÝ CHẤM KPI (AI CHATBOT + XUẤT MẪU 02, 3.1, 3.2 .DOCX A4 NGANG)
// ----------------------------------------------------------------------
function KpiAssistantGuideModal({ isOpen, onClose, systemInstruction }) {
  if (!isOpen) return null;

  const axesRef = [
    { id: 1, title: 'Thực hiện các mục tiêu và nhiệm vụ chính trị được giao', max: '30 điểm' },
    { id: 2, title: 'Cụ thể hóa, triển khai thực hiện các chương trình, đề án, kế hoạch, quy định', max: '15 điểm' },
    { id: 3, title: 'Phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số', max: '10 điểm' },
    { id: 4, title: 'Xây dựng Đảng và hệ thống chính trị trong sạch, vững mạnh; đoàn kết nội bộ; PCTN, lãng phí, tiêu cực', max: '5 điểm' },
    { id: 5, title: 'Phát triển văn hóa, con người, bảo đảm an sinh xã hội, nâng cao đời sống nhân dân', max: '5 điểm' },
    { id: 6, title: 'Củng cố quốc phòng, an ninh, giữ vững ổn định CT-XH, nâng cao hiệu quả đối ngoại và hội nhập quốc tế', max: '5 điểm' }
  ];

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-4xl max-h-[88vh] flex flex-col">
        <div className="modal-header">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Icon name="clipboard-check" className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Quy chuẩn chấm KPI & System Instruction cố định</h3>
              <p className="text-[11px] text-slate-500">Quy định 366 & Hướng dẫn số 02-HD/ĐU ngày 06/7/2026 • UBND xã Định Mỹ</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-body overflow-y-auto space-y-4 p-4 md:p-6 text-xs text-slate-700">
          {/* 6 Axes Quick Reference */}
          <div>
            <h4 className="font-bold text-slate-900 uppercase text-[11px] mb-2 flex items-center gap-1.5">
              <Icon name="layers" className="w-3.5 h-3.5 text-indigo-600" />
              <span>Cơ cấu thang điểm 100 (Phần A: 30 điểm • Phần B: 06 Trục — 70 điểm)</span>
            </h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-center w-16">Trục</th>
                    <th className="py-2 px-3 text-left">Nội dung nhiệm vụ</th>
                    <th className="py-2 px-3 text-center w-24">Điểm tối đa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {axesRef.map(a => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 text-center font-bold text-indigo-700">Trục {a.id}</td>
                      <td className="py-2 px-3 text-slate-700">{a.title}</td>
                      <td className="py-2 px-3 text-center font-bold text-slate-900">{a.max}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exact System Instruction */}
          <div>
            <h4 className="font-bold text-slate-900 uppercase text-[11px] mb-2 flex items-center gap-1.5">
              <Icon name="shield-check" className="w-3.5 h-3.5 text-emerald-600" />
              <span>Cấu hình System Instruction cố định đang áp dụng</span>
            </h4>
            <pre className="bg-slate-900 text-slate-100 rounded-xl p-4 text-[11px] leading-relaxed whitespace-pre-wrap font-mono max-h-80 overflow-y-auto border border-slate-800">
              {systemInstruction || 'Đang tải cấu hình System Instruction...'}
            </pre>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-primary text-xs">Đã hiểu</button>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// ISOLATED COMPONENT: CHAT DOCUMENT PREVIEW CARD (CHỈ PHẠM VI TRỢ LÝ CHẤM KPI)
// ----------------------------------------------------------------------
function ChatDocumentPreview({ template, filename, label, kpiData, onDownload, isDownloading, defaultExpanded = true }) {
  const [isCollapsed, setIsCollapsed] = useState(!defaultExpanded);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [previewState, setPreviewState] = useState({ loading: false, html: '', error: '', resolvedName: filename || '' });
  const [isAtBottom, setIsAtBottom] = useState(false);
  const viewportRef = useRef(null);
  const exportMenuRef = useRef(null);

  // Close export dropdown on outside click
  useEffect(() => {
    function handleOutside(e) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setIsExportMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Close fullscreen on Escape
  useEffect(() => {
    if (!isFullscreen) return;
    function handleKey(e) {
      if (e.key === 'Escape') setIsFullscreen(false);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isFullscreen]);

  // Fetch rendered HTML directly from the generated .docx via backend endpoint
  useEffect(() => {
    if (isCollapsed || previewState.html || !kpiData) return;
    let cancelled = false;
    setPreviewState(prev => ({ ...prev, loading: true, error: '' }));

    fetch('/api/ai/kpi-preview-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ template, kpiData })
    })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.html) {
          throw new Error(data.error || `Không thể tạo bản xem trước (HTTP ${res.status})`);
        }
        if (!cancelled) {
          setPreviewState({
            loading: false,
            html: data.html,
            error: '',
            resolvedName: filename || data.filename || ''
          });
        }
      })
      .catch(err => {
        if (!cancelled) {
          setPreviewState({
            loading: false,
            html: '',
            error: err.message || 'Không thể tải bản xem trước tài liệu.',
            resolvedName: filename || ''
          });
        }
      });

    return () => { cancelled = true; };
  }, [template, kpiData, isCollapsed]);

  const handleViewportScroll = () => {
    const el = viewportRef.current;
    if (!el) return;
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
    setIsAtBottom(atEnd);
  };

  const handleQuickScroll = () => {
    const el = viewportRef.current;
    if (!el) return;
    if (isAtBottom) {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  };

  const handlePrintPdf = () => {
    setIsExportMenuOpen(false);
    if (!previewState.html) return;
    try {
      const printHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${previewState.resolvedName || label || 'Bieu_mau_KPI'}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { margin: 0; padding: 0; background: #fff; color: #000; font-family: "Times New Roman", Times, serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .kpi-docx-sheet { font-family: "Times New Roman", Times, serif; color: #000; width: 100%; }
    .kpi-docx-tbl { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 4pt 0; }
    .kpi-docx-tbl-grid th, .kpi-docx-tbl-grid td { border: 1px solid #000; padding: 3pt 4pt; word-wrap: break-word; overflow-wrap: break-word; }
    .kpi-docx-tbl-plain td { border: none; padding: 2pt 4pt; }
  </style>
</head>
<body>${previewState.html}</body>
</html>`;

      let iframe = document.getElementById('kpi-docx-print-iframe');
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'kpi-docx-print-iframe';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
      }
      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(printHtml);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      }, 250);
    } catch (e) {
      console.error('Print KPI PDF error:', e);
    }
  };

  const displayFilename = (previewState.resolvedName || filename || label || template).replace(/\.docx$/i, '');

  const scopedSheetStyles = `
    .kpi-doc-preview-scope .kpi-docx-sheet {
      font-family: "Times New Roman", Times, serif;
      color: #0f172a;
      background: #ffffff;
      padding: 24px 28px;
      min-width: ${template === 'mau31' ? '1060px' : '940px'};
      box-sizing: border-box;
      line-height: 1.32;
    }
    .kpi-doc-preview-scope .kpi-docx-tbl {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin: 6px 0;
    }
    .kpi-doc-preview-scope .kpi-docx-tbl-grid th,
    .kpi-doc-preview-scope .kpi-docx-tbl-grid td {
      border: 1px solid #334155;
      padding: 4px 5px;
      word-wrap: break-word;
      overflow-wrap: break-word;
    }
    .kpi-doc-preview-scope .kpi-docx-tbl-plain td {
      border: none;
      padding: 2px 6px;
    }
  `;

  // Collapsed compact state (clicking re-opens inline preview)
  if (isCollapsed && !isFullscreen) {
    return (
      <div className="rounded-xl bg-[#1e1f22] border border-slate-700/80 px-3.5 py-2.5 flex items-center justify-between gap-3 text-slate-100 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-blue-600 text-white font-extrabold text-[11px] flex items-center justify-center shrink-0 shadow-2xs">
            W
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100 truncate" title={displayFilename}>{displayFilename}</div>
            <div className="text-[10px] text-slate-400 truncate">{label || 'Biểu mẫu KPI Word (.docx • A4 ngang)'}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Icon name="eye" className="w-3.5 h-3.5" />
            <span>Xem trước</span>
          </button>
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => onDownload(template, kpiData, previewState.resolvedName || filename)}
            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Icon name="download" className="w-3.5 h-3.5" />
            <span>Tải .docx</span>
          </button>
        </div>
      </div>
    );
  }

  const cardHeader = (
    <div className="px-3.5 py-2.5 bg-[#202124] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-6 h-6 rounded-md bg-blue-600 text-white font-extrabold text-[11px] flex items-center justify-center shrink-0 shadow-2xs">
          W
        </div>
        <span className="text-xs sm:text-sm font-semibold text-slate-100 truncate" title={displayFilename}>
          {displayFilename}
        </span>
        <span className="hidden sm:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-slate-300 shrink-0">
          A4 ngang
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {/* Export Dropdown Button */}
        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setIsExportMenuOpen(prev => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
            title="Xuất / Tải tài liệu"
          >
            <Icon name="file-down" className="w-3.5 h-3.5" />
            <span>Export</span>
            <Icon name="chevron-down" className="w-3.5 h-3.5 opacity-80" />
          </button>

          {isExportMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-[#2a2b2f] border border-white/15 shadow-2xl py-1.5 z-50 text-xs text-slate-100">
              <button
                type="button"
                disabled={isDownloading}
                onClick={() => {
                  setIsExportMenuOpen(false);
                  onDownload(template, kpiData, previewState.resolvedName || filename);
                }}
                className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Icon name="file-text" className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <div className="font-semibold">Tải file Word (.docx)</div>
                  <div className="text-[10px] text-slate-400">Chuẩn A4 ngang, khóa bảng</div>
                </div>
              </button>
              <button
                type="button"
                disabled={!previewState.html}
                onClick={handlePrintPdf}
                className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Icon name="printer" className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-semibold">In / Lưu PDF (A4 ngang)</div>
                  <div className="text-[10px] text-slate-400">In trực tiếp hoặc xuất PDF</div>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Fullscreen / Expand Button */}
        <button
          type="button"
          onClick={() => setIsFullscreen(prev => !prev)}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title={isFullscreen ? 'Thu nhỏ khung xem trước' : 'Phóng to toàn màn hình'}
        >
          <Icon name={isFullscreen ? 'minimize-2' : 'maximize-2'} className="w-4 h-4" />
        </button>

        {/* Close / Collapse Button */}
        <button
          type="button"
          onClick={() => {
            if (isFullscreen) setIsFullscreen(false);
            else setIsCollapsed(true);
          }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title={isFullscreen ? 'Đóng chế độ toàn màn hình' : 'Thu gọn bản xem trước'}
        >
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const cardViewport = (
    <div className={`relative bg-[#141517] kpi-doc-preview-scope ${isFullscreen ? 'flex-1 min-h-0 flex flex-col p-3 md:p-5' : 'p-2.5 md:p-3.5'}`}>
      <style>{scopedSheetStyles}</style>

      {previewState.loading ? (
        <div className="bg-white/95 rounded-lg py-16 flex flex-col items-center justify-center gap-2.5 text-slate-600">
          <Spinner className="w-5 h-5 text-indigo-600" />
          <span className="text-xs font-medium">Đang kết xuất bản xem trước tài liệu A4 ngang...</span>
        </div>
      ) : previewState.error ? (
        <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-5 text-center space-y-3 text-slate-200">
          <div className="text-xs text-amber-300 font-medium">
            Không thể hiển thị bản xem trước trực tuyến ({previewState.error}). Bạn vẫn có thể tải trực tiếp file Word (.docx) bên dưới.
          </div>
          <button
            type="button"
            onClick={() => onDownload(template, kpiData, previewState.resolvedName || filename)}
            className="btn-primary text-xs inline-flex items-center gap-1.5"
          >
            <Icon name="download" className="w-3.5 h-3.5" />
            <span>Tải file Word (.docx)</span>
          </button>
        </div>
      ) : (
        <div
          ref={viewportRef}
          onScroll={handleViewportScroll}
          className={`rounded-lg bg-white shadow-2xl overflow-auto ${isFullscreen ? 'flex-1 w-full max-w-[1320px] mx-auto' : 'max-h-[430px] w-full'}`}
        >
          <div dangerouslySetInnerHTML={{ __html: previewState.html }} />
        </div>
      )}

      {/* Floating Quick Scroll Button matching reference UI */}
      {!previewState.loading && !previewState.error && previewState.html && (
        <button
          type="button"
          onClick={handleQuickScroll}
          className="absolute bottom-5 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#202124]/90 hover:bg-[#111214] border border-white/20 text-white shadow-lg flex items-center justify-center transition-all hover:scale-105 cursor-pointer z-10"
          title={isAtBottom ? 'Cuộn lên đầu trang' : 'Cuộn xuống cuối trang'}
        >
          <Icon name={isAtBottom ? 'arrow-up' : 'arrow-down'} className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs p-2 md:p-5 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-[#1e1f22] border border-slate-700 shadow-2xl overflow-hidden">
          {cardHeader}
          {cardViewport}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#1e1f22] border border-slate-700/90 shadow-lg overflow-hidden">
      {cardHeader}
      {cardViewport}
    </div>
  );
}

function KpiAssistantView({ user, addToast }) {
  const userName = user?.name || 'Quản trị viên Hệ thống';
  const userInitial = userName.charAt(0).toUpperCase() || 'Q';
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);
  const [systemInstruction, setSystemInstruction] = useState('');
  const [downloadingKey, setDownloadingKey] = useState(null);
  const [manualPreviewMap, setManualPreviewMap] = useState({});

  const STORAGE_KEY = 'qlcv_kpi_assistant_messages';
  const CONTEXT_KEY = 'qlcv_kpi_assistant_context';
  const CLEARED_KEY = 'qlcv_kpi_assistant_cleared';

  const WELCOME_MESSAGE = {
    id: 'welcome-kpi-ai-msg',
    sender: 'ai',
    text: 'Xin chào! Tôi là **Trợ lý chấm KPI UBND xã Định Mỹ** (áp dụng Quy định 366 & Hướng dẫn số 02-HD/ĐU ngày 06/7/2026).\n\nHãy **đính kèm file Kế hoạch công tác cá nhân (Mẫu 01)** hoặc **Danh mục sản phẩm/công việc (Mẫu 02)** dạng `.docx`, `.xlsx`, `.pdf` rồi nhập lệnh (ví dụ: **`Tạo mẫu 02`**, **`Tạo mẫu 3.1 đạt 58 điểm`**, hoặc **`Tạo mẫu 3.1 và mẫu 3.2 Phần A 30, Phần B 58`**) để tự động tính toán khớp 100% và tải về file Word (`.docx`) khổ A4 ngang chuẩn khóa bảng.',
    timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  };

  const [messages, setMessages] = useState(() => {
    try {
      const isCleared = localStorage.getItem(CLEARED_KEY);
      if (isCleared === 'true') return [WELCOME_MESSAGE];
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [WELCOME_MESSAGE];
  });

  const [kpiContext, setKpiContext] = useState(() => {
    try {
      const savedCtx = localStorage.getItem(CONTEXT_KEY);
      if (savedCtx) return JSON.parse(savedCtx);
    } catch (e) {}
    return null;
  });

  const [inputPrompt, setInputPrompt] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef(null);
  const chatBottomRef = useRef(null);

  const scrollToBottom = () => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  useEffect(() => {
    fetch('/api/ai/kpi-config')
      .then(r => r.json())
      .then(d => {
        if (d.success && d.systemInstruction) {
          setSystemInstruction(d.systemInstruction);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.removeItem(CLEARED_KEY);
        // Strip raw base64 data from saved attachments to keep localStorage lightweight
        const compactMsgs = messages.map(m => ({
          ...m,
          attachments: m.attachments
            ? m.attachments.map(a => ({ name: a.name, mimeType: a.mimeType, size: a.size }))
            : undefined
        }));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactMsgs));
      }
    } catch (e) {}
  }, [messages]);

  useEffect(() => {
    try {
      if (kpiContext) {
        localStorage.setItem(CONTEXT_KEY, JSON.stringify(kpiContext));
      } else {
        localStorage.removeItem(CONTEXT_KEY);
      }
    } catch (e) {}
  }, [kpiContext]);

  const handleConfirmClearChat = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(CONTEXT_KEY);
      localStorage.setItem(CLEARED_KEY, 'true');
    } catch (e) {}
    setMessages([WELCOME_MESSAGE]);
    setKpiContext(null);
    setAttachments([]);
    setIsConfirmClearOpen(false);
    if (addToast) addToast('success', 'Đã làm mới phiên', 'Đã xóa lịch sử hội thoại và dữ liệu phiên Trợ lý chấm KPI.');
  };

  const presetCards = [
    {
      icon: 'file-spreadsheet',
      badge: 'Phụ lục 01',
      title: 'Tạo mẫu 02',
      desc: 'Trích xuất đầu việc từ file đã tải lên, tính điểm CV & hệ số quy đổi và xuất Mẫu 02 (.docx)',
      prompt: 'Tạo mẫu 02'
    },
    {
      icon: 'calculator',
      badge: '58/70đ',
      title: 'Tạo mẫu 3.1 đạt 58 điểm',
      desc: 'Tính ngược 6 trục khớp tuyệt đối 58/70 điểm và xuất Mẫu 3.1 (.docx 15 cột A4 ngang)',
      prompt: 'Tạo mẫu 3.1 đạt 58 điểm'
    },
    {
      icon: 'files',
      badge: 'Khớp 100%',
      title: 'Tạo gộp Mẫu 3.1 & 3.2 (88đ)',
      desc: 'Xuất đồng thời Mẫu 3.1 và Mẫu 3.2 (Phần A 30 điểm, Phần B 58 điểm, Tổng 88 điểm)',
      prompt: 'Tạo mẫu 3.1 và mẫu 3.2 với Phần A 30 điểm, Phần B 58 điểm (tổng 88 điểm)'
    },
    {
      icon: 'book-open',
      badge: 'QĐ 366',
      title: 'Xem quy chuẩn & Prompt',
      desc: 'Xem bảng 6 trục điểm tối đa và System Instruction cố định của Trợ lý chấm KPI',
      action: 'guide'
    }
  ];

  const handlePaste = (e) => {
    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData || !clipboardData.items) return;

    const items = Array.from(clipboardData.items);
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;
        if (file.size > 20 * 1024 * 1024) {
          if (addToast) addToast('danger', 'Ảnh quá lớn', 'Dung lượng tối đa cho phép là 20MB.');
          return;
        }
        const reader = new FileReader();
        reader.onload = (evt) => {
          const result = evt.target.result;
          const base64Data = result.split(',')[1] || '';
          setAttachments(prev => [
            ...prev,
            {
              name: `Clipboard_KPI_${Date.now()}.png`,
              mimeType: file.type || 'image/png',
              data: base64Data,
              previewUrl: result,
              size: (file.size / 1024).toFixed(1) + ' KB'
            }
          ]);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    files.forEach(file => {
      if (file.size > 25 * 1024 * 1024) {
        if (addToast) addToast('danger', 'Tệp quá lớn', `Tệp "${file.name}" vượt quá giới hạn 25MB.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = (evt) => {
        const result = evt.target.result;
        const base64Data = result.split(',')[1] || '';
        const lower = file.name.toLowerCase();
        let mimeType = file.type;
        if (!mimeType) {
          if (lower.endsWith('.docx')) mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
          else if (lower.endsWith('.xlsx')) mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          else if (lower.endsWith('.pdf')) mimeType = 'application/pdf';
          else mimeType = 'text/plain';
        }

        setAttachments(prev => [
          ...prev,
          {
            name: file.name,
            mimeType,
            data: base64Data,
            previewUrl: mimeType.startsWith('image/') ? result : null,
            size: (file.size / 1024).toFixed(1) + ' KB'
          }
        ]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleDownloadDocx = async (template, kpiDataPayload, preferredFilename) => {
    const targetData = kpiDataPayload || kpiContext;
    if (!targetData) {
      if (addToast) addToast('warning', 'Thiếu dữ liệu', 'Chưa có dữ liệu KPI để xuất file .docx.');
      return;
    }
    const key = `${template}-${preferredFilename || Date.now()}`;
    setDownloadingKey(key);
    try {
      const res = await fetch('/api/ai/kpi-export-docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ template, kpiData: targetData })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const defaultName = template === 'mau02'
        ? 'Mau_02_Danh_muc_san_pham.docx'
        : template === 'mau31'
          ? 'Mau_3.1_Bang_cham_diem_KPI.docx'
          : 'Mau_3.2_Ban_tu_danh_gia_xep_loai.docx';
      a.download = preferredFilename || defaultName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      if (addToast) addToast('success', 'Tải file thành công', `Đã xuất file Word (${a.download}) khổ A4 ngang chuẩn khóa bảng!`);
    } catch (err) {
      console.error('Download KPI docx error:', err);
      if (addToast) addToast('danger', 'Lỗi xuất file .docx', err.message || 'Không thể tải xuống file Word.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleSendMessage = async (customPrompt) => {
    const promptToSend = typeof customPrompt === 'string' ? customPrompt : inputPrompt;
    if (!promptToSend.trim() && attachments.length === 0) return;

    const userMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: promptToSend || `Đã tải lên ${attachments.length} tệp để phân tích và lập biểu mẫu KPI.`,
      attachments: [...attachments],
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMessage]);
    setInputPrompt('');
    const currentAttachments = [...attachments];
    setAttachments([]);
    setIsLoading(true);

    try {
      const historyPayload = messages.slice(-8).map(m => ({
        sender: m.sender,
        text: m.text
      }));

      const res = await fetch('/api/ai/kpi-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          prompt: promptToSend,
          attachments: currentAttachments.map(a => ({ name: a.name, mimeType: a.mimeType, data: a.data })),
          history: historyPayload,
          kpiContext: kpiContext
        })
      });

      const data = await res.json();
      if (data.success && data.text) {
        if (data.kpiData) {
          setKpiContext(data.kpiData);
        }
        setMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'ai',
            text: data.text,
            model: data.model,
            kpiData: data.kpiData || null,
            generatedFiles: Array.isArray(data.generatedFiles) ? data.generatedFiles : [],
            timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      } else {
        throw new Error(data.error || 'Không nhận được phản hồi từ Trợ lý chấm KPI');
      }
    } catch (err) {
      console.error('Error KPI assistant call:', err);
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'ai',
          text: `⚠️ **Lỗi xử lý**: ${err.message}. Vui lòng thử lại hoặc kiểm tra định dạng tệp tải lên.`,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      if (addToast) addToast('danger', 'Lỗi xử lý KPI', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const fmtViScore = (num) => {
    if (num === null || num === undefined || Number.isNaN(Number(num))) return '--';
    return Number(num).toFixed(2).replace('.', ',');
  };

  const fmtViPct = (ratio) => {
    const pct = Math.round(Number(ratio || 0) * 10000) / 100;
    return `${String(pct).replace('.', ',')}%`;
  };

  const getFileBadge = (name) => {
    const lower = String(name || '').toLowerCase();
    if (lower.endsWith('.docx') || lower.endsWith('.doc')) return { tag: 'DOCX', color: 'bg-blue-100 text-blue-700' };
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) return { tag: 'XLSX', color: 'bg-emerald-100 text-emerald-700' };
    if (lower.endsWith('.pdf')) return { tag: 'PDF', color: 'bg-rose-100 text-rose-700' };
    return { tag: 'FILE', color: 'bg-slate-100 text-slate-700' };
  };

  const renderAiBody = (msg) => {
    const textHtml = (window.marked && typeof window.marked.parse === 'function')
      ? window.marked.parse(msg.text || '')
      : null;

    return (
      <div className="space-y-4">
        {textHtml ? (
          <div className="prose prose-slate prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: textHtml }} />
        ) : (
          <p className="whitespace-pre-wrap text-sm text-slate-800">{msg.text}</p>
        )}

        {/* Bảng tóm tắt 6 trục ngay trong khung chat */}
        {msg.kpiData && Array.isArray(msg.kpiData.axes) && (
          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/30 overflow-hidden">
            <div className="px-3.5 py-2.5 bg-indigo-50/90 border-b border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon name="bar-chart-3" className="w-4 h-4 text-indigo-700" />
                <span className="text-xs font-bold text-indigo-950">
                  Bảng tóm tắt KPI 06 Trục — {msg.kpiData.person?.ho_ten || 'Cá nhân'} ({msg.kpiData.person?.ky_danh_gia || ''})
                </span>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">
                Tổng: {fmtViScore(msg.kpiData.totalScore)}/100đ • {msg.kpiData.classification}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-white/90 text-slate-600 border-b border-indigo-100">
                  <tr>
                    <th className="py-2 px-2.5 text-center w-16">Trục</th>
                    <th className="py-2 px-2.5 text-left">Nội dung trục nhiệm vụ</th>
                    <th className="py-2 px-2.5 text-center w-16">Đầu việc</th>
                    <th className="py-2 px-2.5 text-center w-20">KPI (%)</th>
                    <th className="py-2 px-2.5 text-center w-20">Tối đa</th>
                    <th className="py-2 px-2.5 text-center w-20">Điểm đạt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100/70 bg-white">
                  {msg.kpiData.axes.map(axis => (
                    <tr key={axis.index} className="hover:bg-slate-50/60">
                      <td className="py-1.5 px-2.5 text-center font-bold text-indigo-700">Trục {axis.index}</td>
                      <td className="py-1.5 px-2.5 text-slate-700">{axis.shortTitle}</td>
                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-600">{axis.taskCount}</td>
                      <td className="py-1.5 px-2.5 text-center font-semibold text-blue-700">{fmtViPct(axis.kpiRatio)}</td>
                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-500">{fmtViScore(axis.maxPoints)}</td>
                      <td className="py-1.5 px-2.5 text-center font-bold text-slate-900">{fmtViScore(axis.achievedPoints)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold text-slate-800">
                    <td colSpan={2} className="py-2 px-2.5 text-right">Tổng điểm Phần B (06 Trục):</td>
                    <td className="py-2 px-2.5 text-center font-mono">{msg.kpiData.grandTotals?.col3 || 0}</td>
                    <td className="py-2 px-2.5 text-center text-blue-700">{fmtViPct(msg.kpiData.grandTotals?.kpiRatio)}</td>
                    <td className="py-2 px-2.5 text-center font-mono">70,00</td>
                    <td className="py-2 px-2.5 text-center text-blue-700">{fmtViScore(msg.kpiData.totalPartB)}</td>
                  </tr>
                  <tr className="bg-slate-50/70 font-semibold text-slate-700">
                    <td colSpan={4} className="py-1.5 px-2.5 text-right">Điểm Phần A (Nhóm tiêu chí chung):</td>
                    <td className="py-1.5 px-2.5 text-center font-mono">30,00</td>
                    <td className="py-1.5 px-2.5 text-center">{fmtViScore(msg.kpiData.totalPartA)}</td>
                  </tr>
                  <tr className="bg-indigo-50 font-extrabold text-indigo-950">
                    <td colSpan={4} className="py-2 px-2.5 text-right">TỔNG ĐIỂM TỰ ĐÁNH GIÁ (A + B):</td>
                    <td className="py-2 px-2.5 text-center font-mono">100,00</td>
                    <td className="py-2 px-2.5 text-center text-rose-700">{fmtViScore(msg.kpiData.totalScore)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Khu vực tải file .docx A4 ngang chuẩn khóa bảng */}
            <div className="p-3 bg-white border-t border-indigo-100 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-[11px] font-bold text-slate-600 uppercase flex items-center gap-1.5">
                  <Icon name="file-down" className="w-3.5 h-3.5 text-blue-600" />
                  <span>Xuất & tải file Word (.docx — Khổ A4 ngang, Times New Roman, khóa khung bảng)</span>
                </span>
                {msg.kpiData.mathVerified && (
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    ✓ Đã kiểm chứng khớp số liệu 100%
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'mau02', title: 'Mẫu số 02 (.docx)', sub: 'Danh mục sản phẩm (10 cột)', accent: 'border-blue-200 bg-blue-50/70 text-blue-800' },
                  { id: 'mau31', title: 'Mẫu số 3.1 (.docx)', sub: 'Bảng chấm điểm KPI (15 cột)', accent: 'border-indigo-200 bg-indigo-50/70 text-indigo-800' },
                  { id: 'mau32', title: 'Mẫu số 3.2 (.docx)', sub: 'Bản tự đánh giá & xếp loại', accent: 'border-emerald-200 bg-emerald-50/70 text-emerald-800' }
                ].map(btn => {
                  const matchedGen = (msg.generatedFiles || []).find(f => f.template === btn.id);
                  const isBusy = downloadingKey && downloadingKey.startsWith(`${btn.id}-`);
                  const manualKey = `${msg.id}:${btn.id}`;
                  const isPreviewOpen = Boolean(matchedGen || manualPreviewMap[manualKey]);
                  return (
                    <div
                      key={btn.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-all shadow-2xs ${btn.accent} ${matchedGen ? 'ring-1 ring-offset-1 ring-indigo-300' : ''}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">{btn.title}</div>
                        <div className="text-[10px] opacity-80 truncate">{matchedGen ? matchedGen.filename : btn.sub}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!matchedGen && (
                          <button
                            type="button"
                            onClick={() => setManualPreviewMap(prev => ({ ...prev, [manualKey]: !prev[manualKey] }))}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isPreviewOpen
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white/80 hover:bg-white text-slate-700 border-slate-300/70'
                            }`}
                            title={isPreviewOpen ? 'Ẩn thẻ xem trước' : `Xem trước ${btn.title}`}
                          >
                            <Icon name="eye" className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(downloadingKey)}
                          onClick={() => handleDownloadDocx(btn.id, msg.kpiData, matchedGen?.filename)}
                          className="p-1.5 rounded-lg bg-white/90 hover:bg-white border border-slate-300/70 transition-colors cursor-pointer"
                          title={`Tải xuống ${btn.title}`}
                        >
                          {isBusy ? (
                            <Spinner className="w-3.5 h-3.5" />
                          ) : (
                            <Icon name="download" className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Inline Document Preview Cards ngay trong khung chat */}
        {msg.kpiData && (() => {
          const previewItems = [];
          const seen = new Set();
          (msg.generatedFiles || []).forEach(f => {
            if (!seen.has(f.template)) {
              seen.add(f.template);
              previewItems.push({ template: f.template, filename: f.filename, label: f.label });
            }
          });
          ['mau02', 'mau31', 'mau32'].forEach(tpl => {
            if (!seen.has(tpl) && manualPreviewMap[`${msg.id}:${tpl}`]) {
              seen.add(tpl);
              const metaMap = {
                mau02: 'Mẫu số 02 - Danh mục sản phẩm/công việc',
                mau31: 'Mẫu số 3.1 - Bảng chấm điểm KPI cá nhân',
                mau32: 'Mẫu số 3.2 - Bản tự đánh giá, chấm điểm & xếp loại'
              };
              previewItems.push({ template: tpl, filename: '', label: metaMap[tpl] });
            }
          });

          if (previewItems.length === 0) return null;

          return (
            <div className="space-y-3">
              {previewItems.map(item => (
                <ChatDocumentPreview
                  key={`${msg.id}-preview-${item.template}`}
                  template={item.template}
                  filename={item.filename}
                  label={item.label}
                  kpiData={msg.kpiData}
                  onDownload={handleDownloadDocx}
                  isDownloading={Boolean(downloadingKey && downloadingKey.startsWith(`${item.template}-`))}
                  defaultExpanded={true}
                />
              ))}
            </div>
          );
        })()}
      </div>
    );
  };

  return (
    <div
      className="flex flex-col h-[calc(100vh-5.5rem)] max-w-6xl mx-auto bg-white rounded-2xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.08),0_8px_10px_-6px_rgba(0,0,0,0.04)] border border-slate-200/90 overflow-hidden"
      onPaste={handlePaste}
    >
      {/* 1. MASTER HEADER BANNER */}
      <div className="bg-[#18224b] text-white p-3.5 md:p-4 shrink-0 border-b border-indigo-900/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/90 backdrop-blur-xs flex items-center justify-center shadow-xs text-white shrink-0">
              <Icon name="clipboard-check" className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-extrabold text-white text-sm md:text-base uppercase tracking-tight">TRỢ LÝ CHẤM KPI CÁ NHÂN</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  Quy định 366 • HD 02-HD/ĐU
                </span>
                {kpiContext && kpiContext.person?.ho_ten && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/20 text-blue-200 border border-blue-400/30">
                    Hồ sơ: {kpiContext.person.ho_ten}
                  </span>
                )}
              </div>
              <p className="text-[11px] md:text-xs text-blue-200/80 mt-0.5">
                UBND XÃ ĐỊNH MỸ, TỈNH AN GIANG • PHÂN LOẠI 06 TRỤC & XUẤT FILE WORD (.DOCX) MẪU 02, 3.1, 3.2
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold backdrop-blur-xs transition-all shadow-2xs cursor-pointer"
            >
              <Icon name="book-open" className="w-4 h-4" />
              <span>Quy chuẩn & System Instruction</span>
            </button>

            <button
              type="button"
              onClick={() => setIsConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-600/40 border border-red-400/30 text-white text-xs font-semibold backdrop-blur-xs transition-all shadow-2xs cursor-pointer"
              title="Làm mới phiên làm việc"
            >
              <Icon name="rotate-ccw" className="w-4 h-4" />
              <span>Làm mới phiên</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. CHAT MESSAGES BODY */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4 bg-slate-50/60">
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} max-w-5xl ${isUser ? 'ml-auto' : 'mr-auto'}`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs ${isUser ? 'bg-[#3b59df] text-white' : 'bg-indigo-600 text-white'}`}>
                {isUser ? (
                  <span className="text-sm font-extrabold">{userInitial}</span>
                ) : (
                  <Icon name="clipboard-check" className="w-5 h-5 text-white" />
                )}
              </div>

              <div
                className={`flex-1 rounded-2xl p-4 shadow-2xs min-w-0 ${
                  isUser
                    ? 'bg-[#3b59df] text-white rounded-tr-xs'
                    : 'bg-white border border-slate-200/90 text-slate-800 rounded-tl-xs'
                }`}
              >
                <div className={`flex items-center justify-between text-xs mb-2 ${isUser ? 'text-blue-100' : 'text-slate-400'}`}>
                  <span className="font-semibold">{isUser ? userName : 'Trợ lý chấm KPI Định Mỹ'}</span>
                  <span className="text-[11px]">{msg.timestamp}</span>
                </div>

                {isUser && msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {msg.attachments.map((att, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-blue-700/60 rounded-lg px-2.5 py-1.5 text-xs text-white">
                        {att.previewUrl ? (
                          <img src={att.previewUrl} alt={att.name} className="w-8 h-8 object-cover rounded" />
                        ) : (
                          <Icon name="file-text" className="w-4 h-4 text-blue-200 shrink-0" />
                        )}
                        <span className="truncate max-w-[200px] font-medium">{att.name}</span>
                        {att.size && <span className="text-[10px] opacity-80">({att.size})</span>}
                      </div>
                    ))}
                  </div>
                )}

                {isUser ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>
                ) : (
                  renderAiBody(msg)
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-start gap-3 max-w-xl">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
              <Icon name="clipboard-check" className="w-5 h-5 animate-pulse" />
            </div>
            <div className="bg-white border border-slate-200/90 rounded-2xl rounded-tl-xs p-4 shadow-2xs flex items-center gap-3">
              <Spinner className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-medium text-slate-600 animate-pulse">
                Đang đọc tệp kế hoạch, tính hệ số quy đổi 06 trục và tạo biểu mẫu Word (.docx)...
              </span>
            </div>
          </div>
        )}

        <div ref={chatBottomRef} />
      </div>

      {/* 3. FOOTER CONTROLS & FILE UPLOAD + INPUT BAR */}
      <div className="bg-white border-t border-slate-200/80 p-3 shrink-0 space-y-2">
        {/* Preset Quick Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {presetCards.map((card, idx) => (
            <div
              key={idx}
              onClick={() => {
                if (card.action === 'guide') setIsGuideOpen(true);
                else if (card.prompt) handleSendMessage(card.prompt);
              }}
              className="group py-1.5 px-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 hover:border-indigo-500 hover:bg-indigo-50/60 shadow-2xs transition-all cursor-pointer flex items-center gap-2"
              title={card.desc}
            >
              <div className="w-6 h-6 rounded-md bg-white text-indigo-600 font-bold flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors border border-indigo-100/80 shadow-2xs">
                <Icon name={card.icon} className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1 flex items-center justify-between gap-1">
                <h4 className="font-bold text-slate-800 text-[11px] truncate group-hover:text-indigo-700 transition-colors">
                  {card.title}
                </h4>
                <span className="text-[9px] font-semibold text-slate-400 shrink-0">
                  {card.badge}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Attachments Preview Area */}
        {attachments.length > 0 && (
          <div className="bg-indigo-50/70 p-2 rounded-xl border border-indigo-200/80 flex items-center gap-2.5 overflow-x-auto">
            <span className="text-xs font-bold text-indigo-800 shrink-0">Tệp đính kèm ({attachments.length}):</span>
            {attachments.map((att, idx) => {
              const badge = getFileBadge(att.name);
              return (
                <div key={idx} className="relative flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-700 shrink-0">
                  {att.previewUrl ? (
                    <img src={att.previewUrl} alt={att.name} className="w-7 h-7 object-cover rounded" />
                  ) : (
                    <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${badge.color}`}>{badge.tag}</span>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold truncate max-w-[150px]">{att.name}</p>
                    <span className="text-[10px] text-slate-400">{att.size}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAttachment(idx)}
                    className="ml-1 text-slate-400 hover:text-red-600 transition-colors p-0.5 rounded cursor-pointer"
                  >
                    <Icon name="x" className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Input Bar Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2 bg-slate-50/80 rounded-2xl p-2 border border-slate-200/90 focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100 transition-all shadow-2xs"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".docx,.doc,.xlsx,.xls,.csv,.pdf,.txt,image/*"
            multiple
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            className="px-3 h-9 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200/80 flex items-center gap-1.5 transition-colors shrink-0 shadow-2xs ml-0.5 text-xs font-semibold cursor-pointer"
            title="Tải file Kế hoạch công tác (Mẫu 01) hoặc Danh mục (Mẫu 02): .docx, .xlsx, .pdf"
          >
            <Icon name="upload" className="w-4 h-4" />
            <span className="hidden sm:inline">Tải file Mẫu 01/02</span>
          </button>

          <input
            type="text"
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder="Đính kèm Mẫu 01/02 (.docx, .xlsx, .pdf) rồi nhập lệnh: Tạo mẫu 02, Tạo mẫu 3.1 đạt 58 điểm..."
            disabled={isLoading}
            className="flex-1 border-0 focus:outline-none focus:ring-0 text-sm text-slate-800 placeholder:text-slate-400 bg-transparent px-2"
          />

          {(() => {
            const hasData = Boolean(inputPrompt.trim() || attachments.length > 0);
            const isButtonDisabled = isLoading || !hasData;

            return (
              <button
                type="submit"
                disabled={isButtonDisabled}
                className={`px-4 py-2 mr-0.5 rounded-xl font-extrabold text-sm flex items-center gap-2 transition-all duration-200 shrink-0 ${
                  isButtonDisabled
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300/40 opacity-75'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-400/30 active:scale-95 cursor-pointer'
                }`}
                title={hasData ? 'Gửi cho Trợ lý chấm KPI' : 'Vui lòng nhập lệnh hoặc tải tệp đính kèm'}
              >
                <svg className="w-4 h-4 text-white fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
                <span>Gửi AI</span>
              </button>
            );
          })()}
        </form>
      </div>

      {/* Modal Xem Quy chuẩn & System Instruction */}
      <KpiAssistantGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        systemInstruction={systemInstruction}
      />

      {/* Confirmation Dialog Popup for Clear Chat */}
      {isConfirmClearOpen && (
        <ConfirmModal
          title="Làm mới phiên Trợ lý chấm KPI"
          message="Bạn có chắc chắn muốn xóa toàn bộ lịch sử hội thoại và dữ liệu tệp KPI hiện tại của phiên này?"
          onClose={() => setIsConfirmClearOpen(false)}
          onConfirm={handleConfirmClearChat}
        />
      )}
    </div>
  );
}

// Render React App & Lucide Icons initialization
const rootElement = document.getElementById('root');
const root = ReactDOM.createRoot(rootElement);
root.render(<App />);

// Initialize Lucide Icons after render
setTimeout(() => {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}, 200);
