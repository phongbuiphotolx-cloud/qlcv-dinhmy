const os = require('os');
const path = require('path');
const fs = require('fs');

const depPaths = [
  path.join(os.tmpdir(), 'qlcv_deps', 'node_modules'),
  'C:/Users/buith/AppData/Local/Temp/qlcv_deps/node_modules'
];
for (const p of depPaths) {
  if (fs.existsSync(p)) {
    if (require('module').globalPaths && !require('module').globalPaths.includes(p)) {
      require('module').globalPaths.push(p);
    }
    if (!module.paths.includes(p)) {
      module.paths.unshift(p);
    }
  }
}

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const googleSheets = require('./googleSheets');
const geminiService = require('./geminiService');
const kpiGeminiService = require('./kpiGeminiService');
const kpiDocxBuilder = require('./kpiDocxBuilder');
const { registerMenuConfigRoutes } = require('./modules/menu-manager');

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Logging & UTF-8 Encoding middleware
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    console.log(`[API ${req.method}] ${req.path}`);
  }
  next();
});

// ----------------------------------------------------------------------
// REST API ENDPOINTS
// ----------------------------------------------------------------------

// 1. GET /api/status
app.get('/api/status', async (req, res) => {
  try {
    const data = await googleSheets.getData();
    res.json(data.fileStatus || { lastModified: new Date().toISOString() });
  } catch (err) {
    console.error('Lỗi [GET /api/status]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. GET /api/data (Hỗ trợ In-Memory Cache, Filter & Server-Side Pagination)
app.get('/api/data', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const rawData = await googleSheets.getData(forceRefresh);

    const page = parseInt(req.query.page, 10);
    const limit = parseInt(req.query.limit, 10);

    // Nếu không truyền tham số page/limit, trả về dữ liệu đầy đủ (tương thích ngược 100%)
    if (!page || !limit || isNaN(page) || isNaN(limit)) {
      return res.json(rawData);
    }

    // Server-side filtering đối với danh sách Tasks
    let filteredTasks = [...(rawData.tasks || [])];
    const { department, status, assignee, search } = req.query;

    if (department) {
      filteredTasks = filteredTasks.filter(t => t.phong_ban === department);
    }
    if (status) {
      filteredTasks = filteredTasks.filter(t => t.trang_thai === status);
    }
    if (assignee) {
      filteredTasks = filteredTasks.filter(t => t.nguoi_phu_trach === assignee);
    }
    if (search) {
      const q = String(search).toLowerCase().trim();
      filteredTasks = filteredTasks.filter(t =>
        (t.ten_cong_viec || '').toLowerCase().includes(q) ||
        (t.so_cong_van || '').toLowerCase().includes(q) ||
        (t.mo_ta || '').toLowerCase().includes(q)
      );
    }

    const totalTasks = filteredTasks.length;
    const totalPages = Math.ceil(totalTasks / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedTasks = filteredTasks.slice(startIndex, startIndex + limit);

    res.json({
      tasks: paginatedTasks,
      leadershipTasks: rawData.leadershipTasks || [],
      partyTasks: rawData.partyTasks || [],
      secretTasks: rawData.secretTasks || [],
      totalTasks,
      page,
      limit,
      totalPages,
      employees: rawData.employees || [],
      categories: rawData.categories || {},
      users: rawData.users || [],
      fileStatus: rawData.fileStatus || {}
    });
  } catch (err) {
    console.error('Lỗi [GET /api/data]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2.1 GET /api/tasks (Phân trang riêng danh sách công việc cho API Clients)
app.get('/api/tasks', async (req, res) => {
  try {
    const rawData = await googleSheets.getData();
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;

    let tasks = [...(rawData.tasks || [])];
    const { department, status, assignee, search } = req.query;

    if (department) tasks = tasks.filter(t => t.phong_ban === department);
    if (status) tasks = tasks.filter(t => t.trang_thai === status);
    if (assignee) tasks = tasks.filter(t => t.nguoi_phu_trach === assignee);
    if (search) {
      const q = String(search).toLowerCase().trim();
      tasks = tasks.filter(t =>
        (t.ten_cong_viec || '').toLowerCase().includes(q) ||
        (t.so_cong_van || '').toLowerCase().includes(q)
      );
    }

    const totalTasks = tasks.length;
    const totalPages = Math.ceil(totalTasks / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedTasks = tasks.slice(startIndex, startIndex + limit);

    res.json({
      success: true,
      data: paginatedTasks,
      totalTasks,
      page,
      limit,
      totalPages
    });
  } catch (err) {
    console.error('Lỗi [GET /api/tasks]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2.2 GET /api/leadership-tasks (Danh sách công việc Lãnh đạo giao phòng ban)
app.get('/api/leadership-tasks', async (req, res) => {
  try {
    const rawData = await googleSheets.getData();
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;

    let tasks = [...(rawData.leadershipTasks || [])];
    const { department, status, search } = req.query;

    if (department) tasks = tasks.filter(t => t.phong_ban === department);
    if (status) tasks = tasks.filter(t => t.trang_thai === status);
    if (search) {
      const q = String(search).toLowerCase().trim();
      tasks = tasks.filter(t =>
        (t.ten_cong_viec || '').toLowerCase().includes(q) ||
        (t.so_cong_van || '').toLowerCase().includes(q) ||
        (t.ma_cv || '').toLowerCase().includes(q) ||
        (t.mo_ta || '').toLowerCase().includes(q)
      );
    }

    const totalTasks = tasks.length;
    const totalPages = Math.ceil(totalTasks / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedTasks = tasks.slice(startIndex, startIndex + limit);

    res.json({
      success: true,
      data: paginatedTasks,
      totalTasks,
      page,
      limit,
      totalPages
    });
  } catch (err) {
    console.error('Lỗi [GET /api/leadership-tasks]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2.3 GET /api/party-tasks (Danh sách Quản lý Công việc Đảng - Sheet Taks_Dang)
app.get('/api/party-tasks', async (req, res) => {
  try {
    const rawData = await googleSheets.getData();
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;

    let tasks = [...(rawData.partyTasks || [])];
    const { department, status, search } = req.query;

    if (department) tasks = tasks.filter(t => t.phong_ban === department);
    if (status) tasks = tasks.filter(t => t.trang_thai === status);
    if (search) {
      const q = String(search).toLowerCase().trim();
      tasks = tasks.filter(t =>
        (t.ten_cong_viec || '').toLowerCase().includes(q) ||
        (t.so_cong_van || '').toLowerCase().includes(q) ||
        (t.ma_cv || '').toLowerCase().includes(q) ||
        (t.mo_ta || '').toLowerCase().includes(q)
      );
    }

    const totalTasks = tasks.length;
    const totalPages = Math.ceil(totalTasks / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedTasks = tasks.slice(startIndex, startIndex + limit);

    res.json({
      success: true,
      data: paginatedTasks,
      totalTasks,
      page,
      limit,
      totalPages
    });
  } catch (err) {
    console.error('Lỗi [GET /api/party-tasks]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2.4 GET /api/secret-tasks (Danh sách Quản lý VB Mật - Sheet Tasks_VanBanMat)
app.get('/api/secret-tasks', async (req, res) => {
  try {
    const rawData = await googleSheets.getData();
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;

    let tasks = [...(rawData.secretTasks || [])];
    const { status, muc_do, department, assignee, search } = req.query;

    if (status) tasks = tasks.filter(t => t.trang_thai === status);
    if (muc_do) tasks = tasks.filter(t => t.muc_do === muc_do);
    if (department) tasks = tasks.filter(t => t.phong_ban === department);
    if (assignee) tasks = tasks.filter(t => t.nguoi_phu_trach === assignee);
    if (search) {
      const q = String(search).toLowerCase().trim();
      tasks = tasks.filter(t =>
        (t.ten_cong_viec || '').toLowerCase().includes(q) ||
        (t.so_cong_van || '').toLowerCase().includes(q) ||
        (t.noi_ban_hanh || '').toLowerCase().includes(q) ||
        (t.mo_ta || '').toLowerCase().includes(q)
      );
    }

    const totalTasks = tasks.length;
    const totalPages = Math.ceil(totalTasks / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedTasks = tasks.slice(startIndex, startIndex + limit);

    res.json({
      success: true,
      data: paginatedTasks,
      totalTasks,
      page,
      limit,
      totalPages
    });
  } catch (err) {
    console.error('Lỗi [GET /api/secret-tasks]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. POST /api/add
app.post('/api/add', async (req, res) => {
  try {
    const { type = 'tasks', data } = req.body || {};
    const result = await googleSheets.addItem(type, data);
    googleSheets.clearDataCache();
    res.json(result);
  } catch (err) {
    console.error('Lỗi [POST /api/add]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. POST /api/update
app.post('/api/update', async (req, res) => {
  try {
    const { type = 'tasks', data } = req.body || {};
    const result = await googleSheets.updateItem(type, data);
    googleSheets.clearDataCache();
    res.json(result);
  } catch (err) {
    console.error('Lỗi [POST /api/update]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. POST /api/delete
app.post('/api/delete', async (req, res) => {
  try {
    const { type = 'tasks', id, data, userRole, userDepartment } = req.body || {};
    const targetId = id || data?.id;

    const isLeadershipType = type === 'leadership_tasks' || type === 'leadership-tasks' || type === 'tasks_lanh_dao';
    const isPartyType = type === 'party_tasks' || type === 'party-tasks' || type === 'taks_dang' || type === 'tasks_dang';
    const isSecretType = type === 'secret_tasks' || type === 'secret-tasks' || type === 'tasks_vanbanmat' || type === 'van_ban_mat' || type === 'vb_mat';

    if (type === 'tasks' || isLeadershipType || isPartyType || isSecretType) {
      const currentData = await googleSheets.getData();
      const list = (type === 'tasks')
        ? (currentData.tasks || [])
        : isPartyType
          ? (currentData.partyTasks || [])
          : isSecretType
            ? (currentData.secretTasks || [])
            : (currentData.leadershipTasks || []);
      const targetTask = list.find(t =>
        String(t.id) === String(targetId) ||
        (t.ma_cv && String(t.ma_cv) === String(targetId)) ||
        (data?.ma_cv && t.ma_cv && String(t.ma_cv).toLowerCase() === String(data.ma_cv).toLowerCase())
      ) || data;
      const isUserAdmin = userRole === 'ADMIN';

      if (targetTask && targetTask.trang_thai === 'Hoàn thành' && !isUserAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Từ chối truy cập: Chỉ tài khoản Quản trị tối cao (ADMIN) mới có quyền xóa công việc đã hoàn thành!'
        });
      }
    }

    const result = await googleSheets.deleteItem(type, targetId, data);
    googleSheets.clearDataCache();
    if (result && result.success === false) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    console.error('Lỗi [POST /api/delete]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5.1. POST /api/login (Xác thực đăng nhập thời gian thực trực tiếp từ Google Sheets)
app.post('/api/login', async (req, res) => {
  try {
    const { username = '', password = '' } = req.body || {};
    const cleanUser = String(username).trim().toLowerCase();
    const cleanPass = String(password).trim();

    if (!cleanUser) {
      return res.status(400).json({ success: false, error: 'Tên đăng nhập không được để trống.' });
    }

    // Truy vấn trực tiếp từ Google Sheets (bypass cache, so sánh mật khẩu chính xác 100%)
    const users = await googleSheets.getUsersRealtime();
    const matchedUser = users.find(u =>
      (u.username || '').trim().toLowerCase() === cleanUser &&
      String(u.password || '').trim() === cleanPass
    );

    if (matchedUser) {
      res.json({
        success: true,
        user: {
          username: matchedUser.username,
          name: matchedUser.name || matchedUser.username,
          department: matchedUser.department,
          role: matchedUser.role,
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
        }
      });
    } else {
      res.status(401).json({ success: false, error: 'Tài khoản hoặc mật khẩu không chính xác.' });
    }
  } catch (err) {
    console.error('Lỗi [POST /api/login]:', err.message);
    res.status(500).json({ success: false, error: 'Lỗi hệ thống khi xác thực tài khoản: ' + err.message });
  }
});

// 6. POST /api/export-excel
app.post('/api/export-excel', async (req, res) => {
  try {
    const XLSX = require('xlsx');
    const { tasks = [], type = 'tasks' } = req.body || {};

    const isLeadership = type === 'leadership_tasks' || type === 'leadership-tasks' || type === 'tasks_lanh_dao';
    const isParty = type === 'party_tasks' || type === 'party-tasks' || type === 'taks_dang' || type === 'tasks_dang';
    const isSecret = type === 'secret_tasks' || type === 'secret-tasks' || type === 'tasks_vanbanmat' || type === 'van_ban_mat' || type === 'vb_mat';

    let excelRows;
    let colWidths;
    let sheetName = isSecret ? 'Tasks_VanBanMat' : (isParty ? 'CongViec_Dang' : (isLeadership ? 'LanhDao_GiaoViec' : 'CongViec'));
    let defaultFilename = isSecret ? 'Danh_sach_VB_Mat.xlsx' : (isParty ? 'Danh_sach_cong_viec_Dang.xlsx' : (isLeadership ? 'Cong_viec_Lanh_dao_giao.xlsx' : 'Danh_sach_cong_viec.xlsx'));

    if (isSecret) {
      excelRows = tasks.map((task) => ({
        'Nơi ban hành': task.noi_ban_hanh || '',
        'Số công văn': task.so_cong_van || '',
        'Tên công việc': task.ten_cong_viec || '',
        'Mô tả': task.mo_ta || '',
        'Người phụ trách': task.nguoi_phu_trach || '',
        'Ngày tạo': task.ngay_tao || '',
        'Deadline': task.deadline || '',
        'Ngày hoàn thành': task.ngay_hoan_thanh || '',
        'Trạng thái': task.trang_thai || '',
        'Kết quả': task.ket_qua || '',
        'Ghi chú': task.ghi_chu || '',
        'Số ngày còn lại': task.so_ngay_con_lai || '',
        'Số ngày trễ': task.so_ngay_tre || '',
        'Đánh giá': googleSheets.calculateEvaluation ? googleSheets.calculateEvaluation(task) : (task.danh_gia || ''),
        'Đơn vị/Người phối hợp': task.don_vi_phoi_hop || '',
        'Mức độ': task.muc_do || '',
        'Phòng ban': task.phong_ban || ''
      }));

      colWidths = [
        { wch: 24 }, // A: Nơi ban hành
        { wch: 22 }, // B: Số công văn
        { wch: 45 }, // C: Tên công việc
        { wch: 35 }, // D: Mô tả
        { wch: 22 }, // E: Người phụ trách
        { wch: 14 }, // F: Ngày tạo
        { wch: 14 }, // G: Deadline
        { wch: 16 }, // H: Ngày hoàn thành
        { wch: 16 }, // I: Trạng thái
        { wch: 30 }, // J: Kết quả
        { wch: 25 }, // K: Ghi chú
        { wch: 16 }, // L: Số ngày còn lại
        { wch: 14 }, // M: Số ngày trễ
        { wch: 16 }, // N: Đánh giá
        { wch: 25 }, // O: Đơn vị/Người phối hợp
        { wch: 16 }, // P: Mức độ
        { wch: 22 }  // Q: Phòng ban
      ];
    } else if (isParty) {
      excelRows = tasks.map((task, index) => ({
        'STT': index + 1,
        'Mã CV': task.ma_cv || `CVD${String(index + 1).padStart(3, '0')}`,
        'Nơi ban hành': task.noi_ban_hanh || '',
        'Số Công văn': task.so_cong_van || '',
        'Tên công việc': task.ten_cong_viec || '',
        'Mô tả': task.mo_ta || '',
        'Phòng ban': task.phong_ban || '',
        'Ngày tạo': task.ngay_tao || '',
        'Deadline': task.deadline || '',
        'Ngày hoàn thành': task.ngay_hoan_thanh || '',
        'Trạng thái': task.trang_thai || '',
        'Kết quả (Sản phẩm, Văn bản ban hành)': task.ket_qua || '',
        'Ghi chú': task.ghi_chu || '',
        'Số ngày còn lại': task.so_ngay_con_lai || '',
        'Số ngày trễ': task.so_ngay_tre || '',
        'Đánh giá': googleSheets.calculateEvaluation ? googleSheets.calculateEvaluation(task) : (task.danh_gia || ''),
        'Đơn vị phối hợp': task.don_vi_phoi_hop || ''
      }));

      colWidths = [
        { wch: 6 },  // STT
        { wch: 12 }, // Mã CV
        { wch: 24 }, // Nơi ban hành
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
        { wch: 16 }, // Số ngày còn lại
        { wch: 14 }, // Số ngày trễ
        { wch: 16 }, // Đánh giá
        { wch: 25 }  // Đơn vị phối hợp
      ];
    } else if (isLeadership) {
      excelRows = tasks.map((task, index) => ({
        'STT': index + 1,
        'Mã CV': task.ma_cv || `LD${String(index + 1).padStart(3, '0')}`,
        'Lãnh đạo giao': task.lanh_dao || '',
        'Nơi ban hành': task.noi_ban_hanh || '',
        'Số công văn': task.so_cong_van || '',
        'Tên công việc': task.ten_cong_viec || '',
        'Mô tả': task.mo_ta || '',
        'Phòng ban chủ trì': task.phong_ban || '',
        'Đơn vị / Người phối hợp': task.don_vi_phoi_hop || '',
        'Ngày tạo': task.ngay_tao || '',
        'Deadline': task.deadline || '',
        'Ngày hoàn thành': task.ngay_hoan_thanh || '',
        'Trạng thái': task.trang_thai || '',
        'Kết quả': task.ket_qua || '',
        'Ghi chú': task.ghi_chu || '',
        'Số ngày còn lại': task.so_ngay_con_lai || '',
        'Số ngày trễ': task.so_ngay_tre || '',
        'Đánh giá': googleSheets.calculateEvaluation ? googleSheets.calculateEvaluation(task) : (task.danh_gia || '')
      }));

      colWidths = [
        { wch: 6 },  // STT
        { wch: 12 }, // Mã CV
        { wch: 22 }, // Lãnh đạo giao
        { wch: 22 }, // Nơi ban hành
        { wch: 22 }, // Số công văn
        { wch: 45 }, // Tên công việc
        { wch: 35 }, // Mô tả
        { wch: 20 }, // Phòng ban chủ trì
        { wch: 25 }, // Đơn vị / Người phối hợp
        { wch: 14 }, // Ngày tạo
        { wch: 14 }, // Deadline
        { wch: 16 }, // Ngày hoàn thành
        { wch: 16 }, // Trạng thái
        { wch: 25 }, // Kết quả
        { wch: 25 }, // Ghi chú
        { wch: 16 }, // Số ngày còn lại
        { wch: 14 }, // Số ngày trễ
        { wch: 16 }  // Đánh giá
      ];
    } else {
      excelRows = tasks.map((task, index) => ({
        'STT': index + 1,
        'Số công văn': task.so_cong_van || '',
        'Nơi ban hành': task.noi_ban_hanh || '',
        'Tên công việc': task.ten_cong_viec || '',
        'Mô tả': task.mo_ta || '',
        'Phòng ban': task.phong_ban || '',
        'Người phụ trách': task.nguoi_phu_trach || '',
        'Đơn vị / Người phối hợp': task.don_vi_phoi_hop || '',
        'Ngày tạo': task.ngay_tao || '',
        'Deadline': task.deadline || '',
        'Ngày hoàn thành': task.ngay_hoan_thanh || '',
        'Trạng thái': task.trang_thai || '',
        'Kết quả': task.ket_qua || '',
        'Ghi chú': task.ghi_chu || '',
        'Đánh giá': googleSheets.calculateEvaluation ? googleSheets.calculateEvaluation(task) : (task.danh_gia || '')
      }));

      colWidths = [
        { wch: 6 },  // STT
        { wch: 22 }, // Số công văn
        { wch: 22 }, // Nơi ban hành
        { wch: 45 }, // Tên công việc
        { wch: 35 }, // Mô tả
        { wch: 18 }, // Phòng ban
        { wch: 22 }, // Người phụ trách
        { wch: 25 }, // Đơn vị / Người phối hợp
        { wch: 14 }, // Ngày tạo
        { wch: 14 }, // Deadline
        { wch: 16 }, // Ngày hoàn thành
        { wch: 16 }, // Trạng thái
        { wch: 25 }, // Kết quả
        { wch: 25 }, // Ghi chú
        { wch: 16 }  // Đánh giá
      ];
    }

    const worksheet = XLSX.utils.json_to_sheet(excelRows);
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${defaultFilename}"`);
    res.send(buffer);
  } catch (err) {
    console.error('Lỗi [POST /api/export-excel]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. POST /api/ai/doc-naming (Trợ lý AI định danh mã văn bản & đặt tên file UBND xã Định Mỹ)
app.post('/api/ai/doc-naming', async (req, res) => {
  try {
    const { prompt = '', attachments = [], history = [] } = req.body || {};
    const result = await geminiService.generateDocNamingResponse({ prompt, attachments, history });
    res.json(result);
  } catch (err) {
    console.error('Lỗi [POST /api/ai/doc-naming]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. GET /api/ai/kpi-config (Xem cấu hình System Instruction & quy chuẩn Trợ lý chấm KPI)
app.get('/api/ai/kpi-config', (req, res) => {
  res.json({
    success: true,
    module: 'Trợ lý chấm KPI',
    route: '/tro-ly-cham-kpi',
    systemInstruction: kpiGeminiService.KPI_SYSTEM_INSTRUCTIONS,
    axes: kpiDocxBuilder.AXES_CONFIG,
    templates: [
      { id: 'mau02', label: 'Mẫu số 02 - Bảng Danh mục sản phẩm/công việc cụ thể', orientation: 'A4 ngang (29,7 × 21,0 cm)', columns: 10 },
      { id: 'mau31', label: 'Mẫu số 3.1 - Bảng chấm điểm KPI của cá nhân', orientation: 'A4 ngang (29,7 × 21,0 cm)', columns: 15 },
      { id: 'mau32', label: 'Mẫu số 3.2 - Bản tự đánh giá, chấm điểm và xếp loại', orientation: 'A4 ngang (29,7 × 21,0 cm)', columns: 'Phần A (7 cột) & Phần B (8 cột)' }
    ]
  });
});

// 9. POST /api/ai/kpi-assistant (Trợ lý chấm KPI — hoàn toàn độc lập với Trợ lý định danh mã văn bản)
app.post('/api/ai/kpi-assistant', async (req, res) => {
  try {
    const { prompt = '', attachments = [], history = [], kpiContext = null } = req.body || {};
    const result = await kpiGeminiService.generateKpiAssistantResponse({
      prompt,
      attachments,
      history,
      kpiContext
    });
    res.json(result);
  } catch (err) {
    console.error('Lỗi [POST /api/ai/kpi-assistant]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 10. POST /api/ai/kpi-export-docx (Xuất trực tiếp file Word .docx A4 ngang chuẩn khóa bảng - stateless)
app.post('/api/ai/kpi-export-docx', (req, res) => {
  try {
    const { template = 'mau31', kpiData } = req.body || {};
    if (!kpiData || (!Array.isArray(kpiData.tasks) && !Array.isArray(kpiData.axes))) {
      return res.status(400).json({
        success: false,
        error: 'Thiếu dữ liệu KPI cá nhân để xuất file .docx. Vui lòng tải file Kế hoạch công tác (Mẫu 01) hoặc Danh mục công việc (Mẫu 02) trước.'
      });
    }
    const { buffer, filename } = kpiDocxBuilder.generateKpiDocxByTemplate(template, kpiData);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.send(buffer);
  } catch (err) {
    console.error('Lỗi [POST /api/ai/kpi-export-docx]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 11. GET /api/ai/kpi-download/:fileId (Tải file .docx đã sinh trong phiên)
app.get('/api/ai/kpi-download/:fileId', (req, res) => {
  try {
    const entry = kpiGeminiService.getGeneratedFile(req.params.fileId);
    if (!entry) {
      return res.status(404).json({ success: false, error: 'Liên kết tải file đã hết hạn. Vui lòng nhấn nút tải trực tiếp trên khung chat để xuất lại file.' });
    }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"; filename*=UTF-8''${encodeURIComponent(entry.filename)}`);
    res.send(entry.buffer);
  } catch (err) {
    console.error('Lỗi [GET /api/ai/kpi-download]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 12. POST /api/ai/kpi-preview-html (Render trực tiếp từ file .docx A4 ngang sang HTML để xem trước trong khung chat)
app.post('/api/ai/kpi-preview-html', (req, res) => {
  try {
    const { template = 'mau31', kpiData } = req.body || {};
    if (!kpiData || (!Array.isArray(kpiData.tasks) && !Array.isArray(kpiData.axes))) {
      return res.status(400).json({
        success: false,
        error: 'Thiếu dữ liệu KPI để xem trước tài liệu.'
      });
    }
    const preview = kpiDocxBuilder.generateKpiPreviewHtml(template, kpiData);
    res.json({ success: true, ...preview });
  } catch (err) {
    console.error('Lỗi [POST /api/ai/kpi-preview-html]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 13. Isolated Menu Manager Module API Routes (GET/PUT /api/menu-config)
registerMenuConfigRoutes(app);

// Static file serving & SPA fallback
app.use(express.static(__dirname));
app.use(express.static(process.cwd()));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint không tồn tại' });
  }

  // Explicit check in process.cwd() and __dirname
  const cwdFilePath = path.join(process.cwd(), req.path);
  if (fs.existsSync(cwdFilePath) && fs.statSync(cwdFilePath).isFile()) {
    return res.sendFile(cwdFilePath);
  }

  const dirFilePath = path.join(__dirname, req.path);
  if (fs.existsSync(dirFilePath) && fs.statSync(dirFilePath).isFile()) {
    return res.sendFile(dirFilePath);
  }

  if (/\.(js|jsx|css|ico|png|jpg|jpeg|svg|json|woff2?|ttf|map)$/i.test(req.path)) {
    return res.status(404).send('Static asset not found');
  }

  const indexPath = fs.existsSync(path.join(process.cwd(), 'index.html'))
    ? path.join(process.cwd(), 'index.html')
    : path.join(__dirname, 'index.html');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.sendFile(indexPath);
});

// Start Server (Chỉ lắng nghe cổng khi chạy ở môi trường Standalone / Local)
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log('==========================================================');
    console.log(` QLCV UBND Node.js Backend & Web Server running on port ${PORT}`);
    console.log(` Frontend: http://localhost:${PORT}/`);
    console.log(` API Endpoints: http://localhost:${PORT}/api/data`);
    console.log(` Database: Google Sheets API`);
    console.log('==========================================================');
  });
}

// Export app cho Vercel Serverless Function
module.exports = app;
