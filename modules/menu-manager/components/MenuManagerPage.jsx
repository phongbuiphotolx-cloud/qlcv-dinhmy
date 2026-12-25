/**
 * MenuManagerPage Component (`/quan-ly-menu`)
 * Strictly isolated inside modules/menu-manager/components/
 * Only accessible by ADMIN accounts.
 */
(function (root) {
  function MenuIcon({ name, className = 'w-4 h-4' }) {
    const { useRef, useEffect } = React;
    const spanRef = useRef(null);
    useEffect(() => {
      if (spanRef.current && root.lucide && typeof root.lucide.createIcons === 'function') {
        spanRef.current.innerHTML = `<i data-lucide="${name}" class="${className}"></i>`;
        try {
          root.lucide.createIcons({ root: spanRef.current });
        } catch (e) {
          // ignore lucide fallback error
        }
      }
    }, [name, className]);
    return <span ref={spanRef} className="inline-flex items-center justify-center shrink-0"></span>;
  }

  function MenuManagerPage({
    user,
    menuConfig = [],
    accountSuggestions = [],
    onConfigSaved,
    onRefresh,
    addToast
  }) {
    const { useState, useEffect, useMemo } = React;
    const defaultsApi = root.MenuManagerDefaultMenus || {};
    const ROLE_OPTIONS = defaultsApi.ROLE_OPTIONS || ['ADMIN', 'ALL', 'EDIT', 'VIEW'];
    const DEFAULT_MENUS = defaultsApi.DEFAULT_MENUS || [];

    const isAdmin = String(user?.role || '').trim().toUpperCase() === 'ADMIN';

    const [draftItems, setDraftItems] = useState(() =>
      (Array.isArray(menuConfig) && menuConfig.length > 0 ? menuConfig : DEFAULT_MENUS).map(item => ({
        ...item,
        AllowedRoles: Array.isArray(item.AllowedRoles) ? [...item.AllowedRoles] : [],
        AllowedUsers: Array.isArray(item.AllowedUsers) ? [...item.AllowedUsers] : []
      }))
    );
    const [searchQuery, setSearchQuery] = useState('');
    const [editingKey, setEditingKey] = useState(null);
    const [editingNameValue, setEditingNameValue] = useState('');
    const [editingNameError, setEditingNameError] = useState('');
    const [openUserPickerKey, setOpenUserPickerKey] = useState(null);
    const [userPickerFilter, setUserPickerFilter] = useState('');
    const [customUsernameInput, setCustomUsernameInput] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isDirty, setIsDirty] = useState(false);

    const defaultNameByKey = useMemo(() => {
      const map = new Map();
      DEFAULT_MENUS.forEach(m => map.set(m.MenuKey, String(m.MenuName || '').trim()));
      return map;
    }, [DEFAULT_MENUS]);

    useEffect(() => {
      if (!isDirty && Array.isArray(menuConfig) && menuConfig.length > 0) {
        setDraftItems(menuConfig.map(item => ({
          ...item,
          AllowedRoles: Array.isArray(item.AllowedRoles) ? [...item.AllowedRoles] : [],
          AllowedUsers: Array.isArray(item.AllowedUsers) ? [...item.AllowedUsers] : []
        })));
      }
    }, [menuConfig, isDirty]);

    const filteredItems = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return draftItems;
      return draftItems.filter(item =>
        (item.MenuName || '').toLowerCase().includes(q) ||
        (item.MenuKey || '').toLowerCase().includes(q) ||
        (item.Route || '').toLowerCase().includes(q) ||
        (item.AllowedUsers || []).some(u => u.toLowerCase().includes(q)) ||
        (item.AllowedRoles || []).some(r => r.toLowerCase().includes(q))
      );
    }, [draftItems, searchQuery]);

    const filteredAccounts = useMemo(() => {
      const q = userPickerFilter.trim().toLowerCase();
      if (!q) return accountSuggestions;
      return accountSuggestions.filter(acc =>
        (acc.username || '').toLowerCase().includes(q) ||
        (acc.name || '').toLowerCase().includes(q) ||
        (acc.department || '').toLowerCase().includes(q) ||
        (acc.role || '').toLowerCase().includes(q)
      );
    }, [accountSuggestions, userPickerFilter]);

    if (!isAdmin) {
      return (
        <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-rose-200 p-6 text-center shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <MenuIcon name="shield-alert" className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Không có quyền truy cập</h3>
          <p className="text-xs text-slate-600">
            Trang <strong>Quản lý Menu & Phân quyền truy cập</strong> chỉ dành riêng cho tài khoản Quản trị hệ thống (<strong>ADMIN</strong>).
          </p>
        </div>
      );
    }

    const updateItem = (menuKey, updater) => {
      setIsDirty(true);
      setDraftItems(prev => prev.map(item => {
        if (item.MenuKey !== menuKey) return item;
        const next = updater({ ...item });
        // Khóa bảo vệ /quan-ly-menu: ADMIN không thể tự ẩn hoặc tự gỡ quyền ADMIN
        if (menuKey === 'quan_ly_menu') {
          next.IsVisible = true;
          if (!next.AllowedRoles.includes('ADMIN')) {
            next.AllowedRoles = ['ADMIN', ...next.AllowedRoles];
          }
        }
        return next;
      }));
    };

    const toggleVisible = (menuKey) => {
      if (menuKey === 'quan_ly_menu') return;
      updateItem(menuKey, item => ({ ...item, IsVisible: !item.IsVisible }));
    };

    const startEditName = (item) => {
      setEditingKey(item.MenuKey);
      setEditingNameValue(item.MenuName || '');
      setEditingNameError('');
    };

    const cancelEditName = () => {
      setEditingKey(null);
      setEditingNameValue('');
      setEditingNameError('');
    };

    const commitEditName = (menuKey) => {
      const trimmed = String(editingNameValue || '').trim();
      if (!trimmed) {
        setEditingNameError('Tên menu không được để trống');
        return false;
      }
      if (trimmed.length > 120) {
        setEditingNameError('Tên menu tối đa 120 ký tự');
        return false;
      }
      updateItem(menuKey, item => ({ ...item, MenuName: trimmed }));
      setEditingKey(null);
      setEditingNameValue('');
      setEditingNameError('');
      return true;
    };

    const resetSingleMenuName = (menuKey) => {
      const defName = defaultNameByKey.get(menuKey);
      if (!defName) return;
      updateItem(menuKey, item => ({ ...item, MenuName: defName }));
      if (editingKey === menuKey) {
        cancelEditName();
      }
    };

    const toggleAllRolesWildcard = (menuKey) => {
      if (menuKey === 'quan_ly_menu') return;
      updateItem(menuKey, item => {
        const hasWildcard = item.AllowedRoles.includes('*');
        return {
          ...item,
          AllowedRoles: hasWildcard ? ['ADMIN'] : ['*']
        };
      });
    };

    const toggleRole = (menuKey, role) => {
      if (menuKey === 'quan_ly_menu' && role === 'ADMIN') return;
      updateItem(menuKey, item => {
        let roles = [...item.AllowedRoles];
        if (roles.includes('*')) {
          // Khi đang chọn '*', bỏ chọn 1 role sẽ bung ra các role còn lại
          roles = ROLE_OPTIONS.filter(r => r !== role);
        } else if (roles.includes(role)) {
          roles = roles.filter(r => r !== role);
        } else {
          roles.push(role);
          if (ROLE_OPTIONS.every(r => roles.includes(r))) {
            roles = ['*'];
          }
        }
        return { ...item, AllowedRoles: roles };
      });
    };

    const toggleAllowedUser = (menuKey, username) => {
      const clean = String(username || '').trim().toLowerCase();
      if (!clean) return;
      updateItem(menuKey, item => {
        const exists = item.AllowedUsers.includes(clean);
        return {
          ...item,
          AllowedUsers: exists
            ? item.AllowedUsers.filter(u => u !== clean)
            : [...item.AllowedUsers, clean]
        };
      });
    };

    const handleAddCustomUser = (menuKey) => {
      const clean = customUsernameInput.trim().toLowerCase();
      if (!clean) return;
      updateItem(menuKey, item => ({
        ...item,
        AllowedUsers: item.AllowedUsers.includes(clean) ? item.AllowedUsers : [...item.AllowedUsers, clean]
      }));
      setCustomUsernameInput('');
    };

    const handleResetDefaults = () => {
      cancelEditName();
      setDraftItems(DEFAULT_MENUS.map(item => ({
        ...item,
        AllowedRoles: [...item.AllowedRoles],
        AllowedUsers: [...item.AllowedUsers]
      })));
      setIsDirty(true);
      if (addToast) {
        addToast('info', 'Đã nạp cấu hình mặc định', 'Bấm "Lưu cấu hình" để ghi đè lên sheet Menu_Config.');
      }
    };

    const handleSave = async () => {
      let itemsToSave = draftItems;

      if (editingKey) {
        const trimmed = String(editingNameValue || '').trim();
        if (!trimmed) {
          setEditingNameError('Tên menu không được để trống');
          if (addToast) {
            addToast('warning', 'Thiếu tên menu', 'Vui lòng nhập tên menu hợp lệ (không được để trống) trước khi lưu.');
          }
          return;
        }
        if (trimmed.length > 120) {
          setEditingNameError('Tên menu tối đa 120 ký tự');
          if (addToast) {
            addToast('warning', 'Tên menu quá dài', 'Tên menu không được vượt quá 120 ký tự.');
          }
          return;
        }
        itemsToSave = draftItems.map(item =>
          item.MenuKey === editingKey ? { ...item, MenuName: trimmed } : item
        );
        setDraftItems(itemsToSave);
        cancelEditName();
      }

      const emptyItem = itemsToSave.find(i => !String(i.MenuName || '').trim());
      if (emptyItem) {
        if (addToast) {
          addToast('warning', 'Tên menu không hợp lệ', `Tên menu của "${emptyItem.MenuKey}" không được để trống.`);
        }
        return;
      }

      setIsSaving(true);
      try {
        const res = await fetch('/api/menu-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-user-username': user?.username || '',
            'x-user-role': user?.role || ''
          },
          body: JSON.stringify({
            items: itemsToSave,
            actor: {
              username: user?.username,
              role: user?.role
            }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setIsDirty(false);
        if (Array.isArray(data.items)) {
          setDraftItems(data.items);
          if (onConfigSaved) onConfigSaved(data.items);
        } else if (onRefresh) {
          await onRefresh(true);
        }
        if (addToast) {
          addToast('success', 'Lưu thành công', data.message || 'Đã cập nhật cấu hình Menu_Config thành công!');
        }
      } catch (err) {
        console.error('[MenuManagerPage] Lỗi lưu cấu hình:', err);
        if (addToast) {
          addToast('danger', 'Lỗi lưu cấu hình', err.message || 'Không thể lưu cấu hình Menu_Config.');
        }
      } finally {
        setIsSaving(false);
      }
    };

    const visibleCount = draftItems.filter(i => i.IsVisible).length;
    const hiddenCount = draftItems.length - visibleCount;

    return (
      <div className="space-y-4">
        {/* Header & Action Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <MenuIcon name="sliders-horizontal" className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-slate-900 text-sm md:text-base flex items-center gap-2 flex-wrap">
                  <span>Quản lý Menu & Phân quyền truy cập</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200">
                    ADMIN ONLY
                  </span>
                  {isDirty && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      Có thay đổi chưa lưu
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lưu trữ tập trung tại sheet <strong>Menu_Config</strong> (Cột A–F) • Đang hiển thị: <strong>{visibleCount}</strong> • Đang ẩn Sidebar: <strong>{hiddenCount}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onRefresh && onRefresh(true)}
                disabled={isSaving}
                className="btn-secondary text-xs h-9 px-3 inline-flex items-center gap-1.5"
                title="Tải lại từ Google Sheets Menu_Config"
              >
                <MenuIcon name="refresh-cw" className="w-3.5 h-3.5" /> Tải lại
              </button>
              <button
                type="button"
                onClick={handleResetDefaults}
                disabled={isSaving}
                className="btn-secondary text-xs h-9 px-3 text-amber-700 border-amber-200 hover:bg-amber-50 inline-flex items-center gap-1.5"
                title="Khôi phục toàn bộ cấu hình menu mặc định"
              >
                <MenuIcon name="rotate-ccw" className="w-3.5 h-3.5" /> Khôi phục mặc định
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="btn-primary text-xs h-9 px-4 font-bold shadow-xs inline-flex items-center gap-1.5"
              >
                {isSaving ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin inline-block"></span>
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <MenuIcon name="save" className="w-3.5 h-3.5" />
                    <span>Lưu cấu hình</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Search Bar & Rule Hint */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
            <div className="relative flex-1 max-w-md">
              <span className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none inline-flex">
                <MenuIcon name="search" className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên menu, MenuKey, route, role hoặc username..."
                className="form-input w-full pl-9 text-xs h-9"
              />
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <MenuIcon name="info" className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>Tắt <strong>Hiển thị Sidebar</strong> sẽ ẩn mục menu ở thanh trái nhưng đường dẫn/chức năng vẫn hoạt động bình thường.</span>
            </div>
          </div>
        </div>

        {/* Menu Permissions Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="custom-table w-full min-w-[1160px] table-fixed">
              <colgroup>
                <col className="w-[52px]" />
                <col className="w-[270px]" />
                <col className="w-[118px]" />
                <col className="w-[430px]" />
                <col className="w-[290px]" />
              </colgroup>
              <thead>
                <tr>
                  <th className="text-center px-2 whitespace-nowrap">STT</th>
                  <th className="text-left px-3 whitespace-nowrap">Menu & Route</th>
                  <th className="text-center px-2 whitespace-nowrap">Hiển thị Sidebar</th>
                  <th className="text-left px-3 whitespace-nowrap">Nhóm quyền (AllowedRoles)</th>
                  <th className="text-left px-3 whitespace-nowrap">Tài khoản cụ thể (AllowedUsers)</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item, idx) => {
                  const isLocked = item.MenuKey === 'quan_ly_menu';
                  const hasWildcard = item.AllowedRoles.includes('*');
                  const isPickerOpen = openUserPickerKey === item.MenuKey;
                  const isEditingThis = editingKey === item.MenuKey;
                  const defaultName = defaultNameByKey.get(item.MenuKey) || '';
                  const isRenamed = Boolean(defaultName && String(item.MenuName || '').trim() !== defaultName);

                  return (
                    <tr key={item.MenuKey} className={!item.IsVisible ? 'bg-slate-50/80' : ''}>
                      <td className="text-center text-xs font-mono text-slate-400 px-2 align-top py-2.5">{idx + 1}</td>

                      {/* Menu Name (Inline Editable) + Read-only Route & Key */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="min-w-0 space-y-1">
                          {isEditingThis ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  autoFocus
                                  maxLength={120}
                                  value={editingNameValue}
                                  onChange={e => {
                                    setEditingNameValue(e.target.value);
                                    if (editingNameError) setEditingNameError('');
                                  }}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitEditName(item.MenuKey);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      cancelEditName();
                                    }
                                  }}
                                  placeholder="Nhập tên menu..."
                                  className={`form-input h-7 text-xs flex-1 min-w-0 px-2 ${
                                    editingNameError ? 'border-rose-400 focus:border-rose-500' : ''
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={() => commitEditName(item.MenuKey)}
                                  className="h-7 w-7 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                                  title="Áp dụng tên mới (Enter)"
                                >
                                  <MenuIcon name="check" className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelEditName}
                                  className="h-7 w-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 inline-flex items-center justify-center shrink-0 cursor-pointer"
                                  title="Hủy sửa tên (Esc)"
                                >
                                  <MenuIcon name="x" className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              {editingNameError && (
                                <div className="text-[10px] font-semibold text-rose-600">{editingNameError}</div>
                              )}
                            </div>
                          ) : (
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                              <span className="break-words">{item.MenuName}</span>
                              <button
                                type="button"
                                onClick={() => startEditName(item)}
                                className="inline-flex items-center justify-center w-5 h-5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors shrink-0 cursor-pointer"
                                title="Sửa tên hiển thị menu"
                              >
                                <MenuIcon name="pencil" className="w-3 h-3" />
                              </button>
                              {isLocked && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 border border-purple-200 whitespace-nowrap" title="Đã khóa an toàn: ADMIN không thể tự ẩn menu này">
                                  <MenuIcon name="lock" className="w-2.5 h-2.5" /> Khóa an toàn
                                </span>
                              )}
                              {isRenamed && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                                  <span>Đã sửa tên</span>
                                  <button
                                    type="button"
                                    onClick={() => resetSingleMenuName(item.MenuKey)}
                                    className="text-amber-700 hover:text-blue-700 underline decoration-dotted font-bold cursor-pointer ml-0.5"
                                    title={`Khôi phục về tên mặc định: "${defaultName}"`}
                                  >
                                    Khôi phục
                                  </button>
                                </span>
                              )}
                            </div>
                          )}

                          <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 flex-wrap" title="Route và MenuKey chỉ đọc để bảo toàn routing/phân quyền">
                            <span className="text-blue-600 truncate max-w-full">{item.Route}</span>
                            <span className="text-slate-300">•</span>
                            <span className="text-slate-400 truncate max-w-full">{item.MenuKey}</span>
                          </div>
                        </div>
                      </td>

                      {/* IsVisible Toggle */}
                      <td className="text-center px-2 py-2.5 align-top">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => toggleVisible(item.MenuKey)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            item.IsVisible ? 'bg-emerald-500' : 'bg-slate-300'
                          } ${isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                          title={isLocked ? 'Không thể ẩn menu Quản lý Menu của ADMIN' : (item.IsVisible ? 'Đang hiển thị trên Sidebar' : 'Đang ẩn khỏi Sidebar (Route vẫn chạy)')}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              item.IsVisible ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                        <div className={`text-[10px] font-semibold mt-1 whitespace-nowrap ${item.IsVisible ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {item.IsVisible ? 'Hiển thị' : 'Đã ẩn'}
                        </div>
                      </td>

                      {/* AllowedRoles Checkboxes (Single-row non-wrapping layout) */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
                          {!isLocked && (
                            <label className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer select-none transition-colors whitespace-nowrap shrink-0 ${
                              hasWildcard
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}>
                              <input
                                type="checkbox"
                                checked={hasWildcard}
                                onChange={() => toggleAllRolesWildcard(item.MenuKey)}
                                className="hidden"
                              />
                              <span>Tất cả (*)</span>
                            </label>
                          )}

                          {ROLE_OPTIONS.map(role => {
                            const checked = hasWildcard || item.AllowedRoles.includes(role);
                            const roleDisabled = isLocked && role === 'ADMIN';
                            return (
                              <label
                                key={role}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold select-none transition-colors whitespace-nowrap shrink-0 ${
                                  checked
                                    ? (role === 'ADMIN'
                                        ? 'bg-purple-50 text-purple-700 border-purple-300'
                                        : 'bg-blue-50 text-blue-700 border-blue-300')
                                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                } ${roleDisabled ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={roleDisabled}
                                  onChange={() => toggleRole(item.MenuKey, role)}
                                  className="rounded border-slate-300 text-blue-600 w-3 h-3 shrink-0"
                                />
                                <span>{role}</span>
                              </label>
                            );
                          })}
                        </div>
                      </td>

                      {/* AllowedUsers Chips + Quick Picker from Settings!K:O */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.AllowedUsers.map(uname => (
                            <span
                              key={uname}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold"
                            >
                              <span>{uname}</span>
                              <button
                                type="button"
                                onClick={() => toggleAllowedUser(item.MenuKey, uname)}
                                className="text-indigo-400 hover:text-rose-600 cursor-pointer"
                                title={`Bỏ quyền tài khoản ${uname}`}
                              >
                                ×
                              </button>
                            </span>
                          ))}

                          <button
                            type="button"
                            onClick={() => {
                              setOpenUserPickerKey(prev => prev === item.MenuKey ? null : item.MenuKey);
                              setUserPickerFilter('');
                              setCustomUsernameInput('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <MenuIcon name="user-plus" className="w-3 h-3" />
                            <span>Chọn tài khoản</span>
                          </button>
                        </div>

                        {/* Quick Account Picker Popover (Read-only from Settings!K:O) */}
                        {isPickerOpen && (
                          <div className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 shadow-sm space-y-2 max-w-sm">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={userPickerFilter}
                                onChange={e => setUserPickerFilter(e.target.value)}
                                placeholder="Lọc tài khoản từ Settings (K:O)..."
                                className="form-input h-7 text-xs flex-1"
                              />
                              <button
                                type="button"
                                onClick={() => setOpenUserPickerKey(null)}
                                className="px-2 h-7 rounded-lg text-xs text-slate-500 hover:bg-slate-200 cursor-pointer"
                              >
                                Đóng
                              </button>
                            </div>

                            <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 bg-white rounded-lg border border-slate-200">
                              {filteredAccounts.length === 0 ? (
                                <div className="p-2 text-[11px] text-slate-400 text-center">Không tìm thấy tài khoản</div>
                              ) : (
                                filteredAccounts.map(acc => {
                                  const selected = item.AllowedUsers.includes(acc.username);
                                  return (
                                    <label
                                      key={acc.username}
                                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs hover:bg-blue-50/50 cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={selected}
                                          onChange={() => toggleAllowedUser(item.MenuKey, acc.username)}
                                          className="rounded border-slate-300 text-blue-600"
                                        />
                                        <div className="min-w-0">
                                          <div className="font-bold text-slate-800 truncate">{acc.username}</div>
                                          <div className="text-[10px] text-slate-400 truncate">
                                            {acc.name} • {acc.department}
                                          </div>
                                        </div>
                                      </div>
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                        {acc.role}
                                      </span>
                                    </label>
                                  );
                                })
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={customUsernameInput}
                                onChange={e => setCustomUsernameInput(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomUser(item.MenuKey); } }}
                                placeholder="Hoặc nhập username thủ công..."
                                className="form-input h-7 text-xs flex-1"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddCustomUser(item.MenuKey)}
                                className="btn-primary h-7 px-2.5 text-[11px]"
                              >
                                Thêm
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  root.MenuManagerPage = MenuManagerPage;
  if (root.MenuManagerModule) {
    root.MenuManagerModule.MenuManagerPage = MenuManagerPage;
  }
})(typeof window !== 'undefined' ? window : globalThis);
