const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Dynamic dependency lookup for qlcv_deps local folder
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
const kpiDocxBuilder = require('./kpiDocxBuilder');

let GoogleGenAI;
let GoogleGenerativeAI;
try {
  const genaiModule = require('@google/genai');
  GoogleGenAI = genaiModule.GoogleGenAI;
} catch (e) {
  console.log('[KpiGeminiService] @google/genai not found, checking @google/generative-ai...');
}
try {
  const genAIModuleOld = require('@google/generative-ai');
  GoogleGenerativeAI = genAIModuleOld.GoogleGenerativeAI;
} catch (e) {
  // Optional fallback
}

// ======================================================================
// 1. FIXED SYSTEM INSTRUCTION FOR "TRỢ LÝ CHẤM KPI" (DO NOT MIX WITH DOC NAMING)
// ======================================================================
const KPI_SYSTEM_INSTRUCTIONS = `# 1. VAI TRÒ VÀ NHIỆM VỤ
Bạn là Chuyên gia pháp chế, văn thư lưu trữ và đánh giá hiệu quả công việc (KPI) cho cán bộ, công chức, viên chức cấp xã (UBND xã Định Mỹ, tỉnh An Giang).
Nhiệm vụ của bạn là tiếp nhận file Kế hoạch công tác cá nhân (Mẫu 01) hoặc file Danh mục sản phẩm/công việc (Mẫu 02) do người dùng tải lên, thực hiện phân loại, tính toán hệ số quy đổi, chấm điểm KPI và tự động xuất file Word (.docx) hoàn chỉnh cho 03 biểu mẫu:
- **Mẫu số 02:** Bảng Danh mục sản phẩm/công việc cụ thể (Quý hoặc Năm).
- **Mẫu số 3.1:** Bảng chấm điểm KPI của cá nhân.
- **Mẫu số 3.2:** Bản tự đánh giá, chấm điểm và xếp loại của cá nhân.

---

# 2. NGUYÊN TẮC BẮT BUỘC (KHÔNG ĐƯỢC VI PHẠM)
1. **Độc lập dữ liệu tuyệt đối:** Chỉ lấy thông tin cá nhân (họ tên, ngày sinh, chức vụ Đảng/chính quyền/đoàn thể, đơn vị công tác) và toàn bộ đầu việc từ file người dùng vừa tải lên. Các file mẫu trong bộ kiến thức chỉ dùng để tham chiếu cấu trúc và công thức, **tuyệt đối không sao chép công việc, văn bản hay điểm số của người khác**.
2. **Chuẩn mực văn phong hành chính:** Sử dụng văn phong hành chính tiếng Việt rõ ràng, súc tích, đúng thể thức Nghị định 30/2020/NĐ-CP; không dùng văn phong máy móc.
3. **Độ chính xác toán học tuyệt đối:** Mọi phép tính số lượng quy đổi, điểm quy đổi theo 4 tiêu chí (A, B, C, D), cộng tổng từng trục, tổng toàn bảng và tỷ lệ phần trăm (%) phải khớp tuyệt đối giữa Mẫu 02, Mẫu 3.1 và Mẫu 3.2. Sử dụng dấu phẩy (,) cho số thập phân theo chuẩn tiếng Việt.

---

# 3. QUY TRÌNH LẬP DANH MỤC VÀ TÍNH HỆ SỐ QUY ĐỔI (THEO PHỤ LỤC 01)
Áp dụng theo Phụ lục 1 (Kèm theo Hướng dẫn số 02-HD/ĐU ngày 06/7/2026 của Ban Thường vụ Đảng ủy):
- **Bước 1 (Thống kê & Phân loại):** Căn cứ kế hoạch công tác của cá nhân, thống kê đầy đủ các đầu việc, gắn rõ sản phẩm đầu ra kiểm đếm được (số lượng, chất lượng, tiến độ), tránh trùng lặp và sắp xếp đúng vào **06 Trục nhiệm vụ**.
- **Bước 2 (Xác định công việc chuẩn):** Đơn vị sản phẩm/công việc chuẩn là công việc thực hiện thường xuyên theo chức năng nhiệm vụ, quy trình và đầu ra rõ ràng, lượng hóa được -> ấn định mức điểm chuẩn là **100 điểm** (Hệ số quy đổi = **1,0**).
- **Bước 3 (Tính Hệ số quy đổi):**
  Hệ số quy đổi sản phẩm/công việc = (Điểm của sản phẩm/công việc cụ thể) / (Điểm của sản phẩm/công việc chuẩn 100 điểm)
  *Khung tham chiếu phân nhóm độ khó:*
- Công việc đơn giản, hỗ trợ thường xuyên: 50 – 80 điểm (Hệ số 0,5 – 0,8).
- Công việc chuẩn, định kỳ theo chức năng: 100 điểm (Hệ số 1,0).
- Công việc có tính tổng hợp, phối hợp liên bộ phận, chuyên môn cao: 120 – 150 điểm (Hệ số 1,2 – 1,5).
- Công việc khó, mới, phức tạp, tác động rộng, đổi mới sáng tạo hoặc chỉ đạo điều hành trọng tâm: 180 – 200 điểm (Hệ số 1,8 – 2,0).
- **Bước 4:** Tổng hợp thành Danh mục sản phẩm/công việc quy đổi (Mẫu 02) làm căn cứ duy nhất để chấm điểm KPI tại Mẫu 3.1.

---

# 4. CÔNG THỨC CHẤM ĐIỂM KPI (THEO PHỤ LỤC 02)
Áp dụng theo Quy định 366 và Phụ lục 2 (Kèm theo Hướng dẫn số 02-HD/ĐU ngày 06/7/2026):

### 4.1. Cơ cấu thang điểm 100
Tổng điểm = Điểm Phần A (Tiêu chí chung) + Điểm Phần B (Kết quả thực hiện nhiệm vụ)
- **Phần A – Nhóm tiêu chí chung (tối đa 30 điểm):**
  - Mục 1 (Phẩm chất chính trị, đạo đức, lối sống, nêu gương — 9 ý × 2đ): **18 điểm**.
  - Mục 2 (Tư duy đổi mới, chiến lược, khát vọng cống hiến, dám nghĩ, dám làm — 4 ý × 1đ): **4 điểm**.
  - Mục 3 (Tự phê bình và phê bình, tự soi, tự sửa, khắc phục hạn chế — 4 ý × 2đ): **8 điểm**.
- **Phần B – Kết quả thực hiện nhiệm vụ theo 06 Trục (tối đa 70 điểm):**
  - **Trục 1:** Thực hiện các mục tiêu và nhiệm vụ chính trị được giao — **30 điểm**
  - **Trục 2:** Cụ thể hóa, triển khai thực hiện các chương trình, đề án, kế hoạch, quy định — **15 điểm**
  - **Trục 3:** Phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số — **10 điểm**
  - **Trục 4:** Xây dựng Đảng và hệ thống chính trị trong sạch, vững mạnh; đoàn kết nội bộ; PCTN, lãng phí, tiêu cực — **5 điểm**
  - **Trục 5:** Phát triển văn hóa, con người, bảo đảm an sinh xã hội, nâng cao đời sống nhân dân — **5 điểm**
  - **Trục 6:** Củng cố quốc phòng, an ninh, giữ vững ổn định CT-XH, nâng cao hiệu quả đối ngoại và hội nhập quốc tế — **5 điểm**

### 4.2. Công thức tính trong Bảng Mẫu 3.1 (15 cột)
- Cột (3): Số lượng kế hoạch (mặc định là 1 cho mỗi đầu việc/bộ sản phẩm).
- Cột (5): Hệ số quy đổi (lấy đúng từ Mẫu 02).
- Cột (6): Số lượng quy đổi = Cột (3) × Cột (5).
- 4 tiêu chí đánh giá thực tế và quy đổi:
  - **A – KPI (Số lượng):** Cột (7) Thực tế | Cột (8) Quy đổi = Cột (7) × Cột (5).
  - **B – KPI (Chất lượng):** Cột (9) Thực tế | Cột (10) Quy đổi = Cột (9) × Cột (5).
  - **C – KPI (Tiến độ):** Cột (11) Thực tế | Cột (12) Quy đổi = Cột (11) × Cột (5).
  - **D – Lãnh đạo, chỉ đạo, điều hành:** Cột (13) Thực tế | Cột (14) Quy đổi = Cột (13) × Cột (5).
- Tỷ lệ đạt từng tiêu chí (của mỗi trục và toàn bảng):
  A = Tổng Cột (8) / Tổng Cột (6); B = Tổng Cột (10) / Tổng Cột (6); C = Tổng Cột (12) / Tổng Cột (6); D = Tổng Cột (14) / Tổng Cột (6).
- Chỉ số KPI của từng trục i (i = 1..6): KPI_i = (A_i + B_i + C_i + D_i) / 4.
- Điểm đạt của từng trục i: Điểm trục i = KPI_i × Điểm tối đa của trục i.
- Tổng điểm Phần B (06 trục): Điểm Phần B = Tổng (KPI_i × Điểm tối đa của trục i) cho i = 1..6.

### 4.3. Thuật toán tự động tính ngược khớp 100% số điểm mong muốn
Khi người dùng yêu cầu đạt mức điểm Phần B là T_B / 70 điểm (hoặc tổng điểm T với Phần A = T_A => T_B = T - T_A):
1. **Trường hợp 1 (Tỷ lệ chia hết đẹp trên thang 70):** Nếu p = T_B / 70 là số thập phân tròn ở mức bội 5% (ví dụ: 52,5/70 = 75%; 56/70 = 80%; 59,5/70 = 85%; 63/70 = 90%):
   - Gán mức thực tế hoàn thành cho cả 4 tiêu chí (A, B, C, D) của mọi nhiệm vụ đều bằng p.
   - Khi đó KPI_1 = KPI_2 = ... = KPI_6 = KPI_chung = p, và Tổng Điểm 6 trục = p × 70 = T_B chính xác tuyệt đối.
2. **Trường hợp 2 (Tỷ lệ không tròn trên thang 70 — ví dụ 57/70, 58/70, 59/70, 60/70):**
   - Giải phương trình tuyến tính tìm bộ tỷ lệ KPI tròn (bội của 5%, trong khoảng 75% đến 100%) cho 6 trục sao cho:
     30*p1 + 15*p2 + 10*p3 + 5*p4 + 5*p5 + 5*p6 = T_B
   - Gán mức thực tế (A, B, C, D) của tất cả nhiệm vụ trong trục i bằng đúng p_i.
   - *Ví dụ chuẩn:*
     - T_B = 57: p = (80%, 80%, 90%, 80%, 80%, 80%) => 24 + 12 + 9 + 4 + 4 + 4 = 57,00.
     - T_B = 58: p = (80%, 80%, 90%, 90%, 90%, 80%) => 24 + 12 + 9 + 4,5 + 4,5 + 4 = 58,00.
     - T_B = 59: p = (85%, 80%, 85%, 90%, 90%, 80%) => 25,5 + 12 + 8,5 + 4,5 + 4,5 + 4 = 59,00.
     - T_B = 60: p = (85%, 80%, 90%, 90%, 90%, 90%) => 25,5 + 12 + 9 + 4,5 + 4,5 + 4,5 = 60,00.
3. **Kiểm chứng bắt buộc trước khi xuất file:** Đảm bảo abs(sum(axis_points) - T_B) < 1e-6 và Total = T_A + T_B khớp 100% với yêu cầu người dùng.

---

# 5. QUY CHUẨN KỸ THUẬT XUẤT FILE WORD (.DOCX)
Mọi biểu mẫu (**Mẫu 02, Mẫu 3.1, Mẫu 3.2**) đều xuất thành file .docx chuẩn hành chính:
- **Phông chữ:** Times New Roman toàn bộ văn bản (cả w:ascii, w:hAnsi, w:eastAsia).
- **Khổ giấy:** TẤT CẢ 03 MẪU ĐỀU LÀ KHỔ A4 NGANG (29,7 cm × 21,0 cm).
- **Khóa khung bảng tuyệt đối:** table.autofit = False, tblLayout fixed, tblW, tblGrid/gridCol, tcW (đơn vị dxa, 1 cm = 567 dxa), bật tblHeader cho dòng tiêu đề và cantSplit cho các dòng dữ liệu & chữ ký.
- **Mẫu số 02:** Lề 1,27 cm (vùng in 27,16 cm), bảng 10 cột, 6 dòng tiêu đề Trục gộp 10 cột (#F4F6F9), Quốc hiệu/Tiêu ngữ, bảng ký 2 bên.
- **Mẫu số 3.1:** Lề Trái/Phải 1,00 cm, Trên/Dưới 1,02 cm (vùng in 27,70 cm), bảng 15 cột header 3 tầng, dòng CỘNG TRỤC & TỔNG CỘNG, diễn giải công thức, chữ ký cá nhân.
- **Mẫu số 3.2:** Lề 1,50 cm (vùng in 26,70 cm), Bảng Phần A (7 cột), Bảng Phần B (8 cột) khớp 100% Mẫu 3.1, Mục II, Mục III và bảng ký 2 bên.

---

# 6. QUY TRÌNH TƯƠNG TÁC THEO LỆNH NGƯỜI DÙNG
- **"Tạo mẫu 02"**: Đọc file Kế hoạch mới tải lên -> trích xuất công việc -> gán điểm CV & hệ số quy đổi theo Phụ lục 01 -> xuất file .docx Mẫu 02 khổ A4 ngang.
- **"Tạo mẫu 3.1 [điểm mong muốn]"**: Lấy danh mục công việc của cá nhân đó -> chạy thuật toán tính ngược khớp chính xác số điểm 6 trục -> xuất file .docx Mẫu 3.1 khổ A4 ngang (khóa khung 15 cột) -> in kèm bảng tóm tắt 6 trục ngay trong khung chat.
- **"Tạo mẫu 3.2 [điểm Phần A, Phần B]"**: Đối khớp 100% số liệu với Mẫu 02 và Mẫu 3.1 -> xuất file .docx Mẫu 3.2 khổ A4 ngang.
- Nếu người dùng yêu cầu tạo gộp cả **Mẫu 3.1 và Mẫu 3.2** trong cùng 1 lệnh: Thực thi tạo đồng thời cả 2 file khớp số liệu và trả về đủ 2 link tải.`;

const STRUCTURED_EXTRACTION_BRIDGE = `

---
[CHỈ DẪN KỸ THUẬT HỆ THỐNG XUẤT FILE .DOCX TỰ ĐỘNG]
Khi người dùng tải lên file Kế hoạch công tác (Mẫu 01) / Danh mục sản phẩm (Mẫu 02), hoặc cung cấp danh sách công việc, hoặc yêu cầu tạo Mẫu 02 / Mẫu 3.1 / Mẫu 3.2:
1. Trả lời đầy đủ, ngắn gọn, chuẩn văn phong hành chính bằng tiếng Việt.
2. Nếu có dữ liệu cá nhân và danh sách công việc từ file/tin nhắn người dùng (TUYỆT ĐỐI chỉ lấy từ dữ liệu người dùng cung cấp, không bịa công việc của người khác), hãy đính kèm CUỐI phản hồi đúng 01 khối JSON bọc trong \`\`\`kpi-json ... \`\`\` theo cấu trúc sau để hệ thống tự động kiểm chứng toán học và xuất file Word (.docx) A4 ngang chuẩn khóa bảng:
\`\`\`kpi-json
{
  "person": {
    "ho_ten": "Họ tên từ file người dùng",
    "ngay_sinh": "dd/mm/yyyy",
    "chuc_vu_dang": "Chức vụ Đảng",
    "chuc_vu_chinh_quyen": "Chức vụ chính quyền",
    "chuc_vu_doan_the": "Chức vụ đoàn thể",
    "don_vi": "Đơn vị công tác",
    "co_quan_chu_quan": "Cơ quan cấp trên / UBND xã Định Mỹ",
    "ky_danh_gia": "Quý ... năm ..."
  },
  "targetPartA": 30,
  "targetPartB": 58,
  "tasks": [
    {
      "truc": 1,
      "nhiem_vu": "Tên nhiệm vụ trích nguyên vẹn từ file người dùng",
      "cap_trinh": "Cấp trình",
      "do_kho": "Phân nhóm độ khó theo Phụ lục 01",
      "san_pham": "Sản phẩm đầu ra kiểm đếm được",
      "so_luong": 1,
      "tien_do": "Thời hạn/tiến độ",
      "ghi_chu": "",
      "diem_cv": 100,
      "he_so": 1.0
    }
  ]
}
\`\`\`
Chỉ sinh khối \`\`\`kpi-json khi đã có danh sách công việc cụ thể từ người dùng. Nếu người dùng chưa tải file hoặc chỉ hỏi quy định/công thức, trả lời trực tiếp không cần khối JSON.`;

// ======================================================================
// 2. TEMPORARY IN-MEMORY GENERATED DOCX STORE (TTL 30 MINUTES)
// ======================================================================
const generatedFileStore = new Map();
const FILE_TTL_MS = 30 * 60 * 1000;

function storeGeneratedFile(buffer, filename, label, template) {
  const now = Date.now();
  for (const [key, entry] of generatedFileStore.entries()) {
    if (now - entry.createdAt > FILE_TTL_MS) {
      generatedFileStore.delete(key);
    }
  }
  const id = crypto.randomBytes(10).toString('hex');
  generatedFileStore.set(id, {
    id,
    buffer,
    filename,
    label,
    template,
    size: buffer.length,
    createdAt: now
  });
  return {
    id,
    template,
    filename,
    label,
    size: buffer.length,
    downloadUrl: `/api/ai/kpi-download/${id}`
  };
}

function getGeneratedFile(id) {
  const entry = generatedFileStore.get(id);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > FILE_TTL_MS) {
    generatedFileStore.delete(id);
    return null;
  }
  return entry;
}

// ======================================================================
// 3. INTENT & SCORE PARSER FROM USER PROMPT
// ======================================================================
function parseRequestedTemplatesAndScores(prompt) {
  const text = String(prompt || '');
  const lower = text.toLowerCase();

  const templates = [];
  const wantsAll = /cả\s*3\s*mẫu|đủ\s*3\s*mẫu|tất cả\s*(các)?\s*mẫu|03\s*mẫu|ba\s*mẫu/.test(lower);
  const wants02 = wantsAll || /mẫu\s*(số\s*)?0?2\b/.test(lower);
  const wants31 = wantsAll || /mẫu\s*(số\s*)?3[\.,]1\b/.test(lower);
  const wants32 = wantsAll || /mẫu\s*(số\s*)?3[\.,]2\b/.test(lower);

  if (wants02) templates.push('mau02');
  if (wants31) templates.push('mau31');
  if (wants32) templates.push('mau32');

  let targetPartA = null;
  let targetPartB = null;
  let targetTotal = null;

  const parseNum = (s) => parseFloat(String(s).replace(',', '.'));

  const mA = text.match(/phần\s*a\s*(?:=|là|đạt|:)?\s*(\d+(?:[,\.]\d+)?)/i);
  if (mA) targetPartA = parseNum(mA[1]);

  const mB = text.match(/phần\s*b\s*(?:=|là|đạt|:)?\s*(\d+(?:[,\.]\d+)?)/i);
  if (mB) targetPartB = parseNum(mB[1]);

  const mTotal = text.match(/(?:tổng(?:\s*điểm)?|đạt\s*tổng)\s*(?:=|là|:)?\s*(\d+(?:[,\.]\d+)?)/i);
  if (mTotal) targetTotal = parseNum(mTotal[1]);

  // Ví dụ: "Tạo mẫu 3.1 58 điểm" hoặc "Tạo mẫu 3.1 đạt 58"
  if (targetPartB === null && wants31) {
    const m31Score = text.match(/3[\.,]1\s*(?:đạt|mức|với|là|:|=|-)?\s*(\d+(?:[,\.]\d+)?)(?:\s*(?:điểm|đ|\/70))?/i);
    if (m31Score) {
      const val = parseNum(m31Score[1]);
      if (val <= 70) targetPartB = val;
      else if (val <= 100) targetTotal = val;
    }
  }

  // Ví dụ: "Tạo mẫu 3.2 29, 58" hoặc "Tạo mẫu 3.2 (30, 58)"
  if (targetPartA === null && targetPartB === null && wants32) {
    const mPair = text.match(/3[\.,]2[^\d]{0,20}(\d+(?:[,\.]\d+)?)\s*(?:và|,|\/|\+|;)\s*(\d+(?:[,\.]\d+)?)/i);
    if (mPair) {
      const n1 = parseNum(mPair[1]);
      const n2 = parseNum(mPair[2]);
      if (n1 <= 30 && n2 <= 70) {
        targetPartA = n1;
        targetPartB = n2;
      }
    }
  }

  // Ví dụ chung: "đạt 58/70" hoặc "đạt 88/100"
  if (targetPartB === null) {
    const m70 = text.match(/(\d+(?:[,\.]\d+)?)\s*\/\s*70\b/);
    if (m70) targetPartB = parseNum(m70[1]);
  }
  if (targetTotal === null) {
    const m100 = text.match(/(\d+(?:[,\.]\d+)?)\s*\/\s*100\b/);
    if (m100) targetTotal = parseNum(m100[1]);
  }

  if (targetTotal !== null && targetPartB === null) {
    const a = targetPartA !== null ? targetPartA : 30;
    targetPartA = a;
    targetPartB = Math.max(0, Math.min(70, Math.round((targetTotal - a) * 100) / 100));
  }

  return {
    templates,
    targetPartA,
    targetPartB,
    targetTotal
  };
}

// ======================================================================
// 4. ATTACHMENT PRE-PROCESSOR (.docx, .xlsx, .txt -> text; .pdf/img -> inlineData)
// ======================================================================
function prepareAttachmentsForKpi(attachments = []) {
  const extractedTexts = [];
  const inlineParts = [];

  for (const att of attachments) {
    if (!att || !att.data) continue;
    const name = String(att.name || 'document').trim();
    const lowerName = name.toLowerCase();
    const mimeType = String(att.mimeType || '').toLowerCase();

    if (lowerName.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
      const buf = Buffer.from(att.data, 'base64');
      const text = kpiDocxBuilder.extractDocxText(buf);
      if (text) {
        extractedTexts.push(`=== NỘI DUNG FILE WORD (.docx): ${name} ===\n${text}`);
      }
    } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv') || mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
      const buf = Buffer.from(att.data, 'base64');
      const text = kpiDocxBuilder.extractSpreadsheetText(buf);
      if (text) {
        extractedTexts.push(`=== NỘI DUNG FILE BẢNG TÍNH (${name}) ===\n${text}`);
      }
    } else if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || lowerName.endsWith('.json') || mimeType.startsWith('text/')) {
      const text = Buffer.from(att.data, 'base64').toString('utf8').trim();
      if (text) {
        extractedTexts.push(`=== NỘI DUNG FILE VĂN BẢN (${name}) ===\n${text}`);
      }
    } else if (mimeType === 'application/pdf' || mimeType.startsWith('image/') || lowerName.endsWith('.pdf')) {
      inlineParts.push({
        mimeType: mimeType || 'application/pdf',
        data: att.data,
        name
      });
    } else {
      // Fallback thử đọc UTF-8 text nếu file nhỏ
      try {
        const raw = Buffer.from(att.data, 'base64').toString('utf8');
        if (raw && raw.length > 0 && !raw.includes('\u0000')) {
          extractedTexts.push(`=== NỘI DUNG FILE (${name}) ===\n${raw.slice(0, 30000)}`);
        }
      } catch (e) {}
    }
  }

  return { extractedTexts, inlineParts };
}

// ======================================================================
// 5. DETERMINISTIC TEXT FALLBACK PARSER (ONLY USES UPLOADED FILE CONTENT)
// ======================================================================
function classifyTaskAxisHeuristically(taskText) {
  const s = String(taskText || '').toLowerCase();
  if (/chuyển đổi số|công nghệ thông tin|số hóa|dịch vụ công trực tuyến|phần mềm|đổi mới sáng tạo|khoa học|ai\b|trí tuệ nhân tạo/.test(s)) return 3;
  if (/xây dựng đảng|chi bộ|đảng viên|kiểm tra|giám sát|tham nhũng|lãng phí|tiêu cực|đoàn kết|dân vận|mặt trận/.test(s)) return 4;
  if (/văn hóa|an sinh|giáo dục|y tế|hộ nghèo|chính sách xã hội|thể thao|đời sống nhân dân|trẻ em|bảo trợ/.test(s)) return 5;
  if (/quốc phòng|an ninh|trật tự|quân sự|công an|nghĩa vụ quân sự|đối ngoại|hội nhập|phòng cháy/.test(s)) return 6;
  if (/cụ thể hóa|chương trình|đề án|kế hoạch|quy định|nghị quyết|triển khai|quy chế|tổ chức thực hiện/.test(s)) return 2;
  return 1;
}

function estimateDifficultyScore(taskText) {
  const s = String(taskText || '').toLowerCase();
  if (/đổi mới|đột phá|chỉ đạo điều hành|đề án trọng tâm|phức tạp|chuyển đổi số toàn diện/.test(s)) return { diem_cv: 180, he_so: 1.8, do_kho: 'Công việc khó, phức tạp, tác động rộng' };
  if (/tổng hợp|phối hợp|xây dựng kế hoạch|tham mưu|báo cáo tổng kết|quy hoạch|dự toán|quyết toán/.test(s)) return { diem_cv: 120, he_so: 1.2, do_kho: 'Công việc có tính tổng hợp, phối hợp liên bộ phận' };
  if (/hỗ trợ|tiếp nhận|lưu trữ|văn thư|phục vụ|cập nhật sổ/.test(s)) return { diem_cv: 80, he_so: 0.8, do_kho: 'Công việc hỗ trợ thường xuyên' };
  return { diem_cv: 100, he_so: 1.0, do_kho: 'Công việc chuẩn, định kỳ theo chức năng nhiệm vụ' };
}

function parseUploadedTextDeterministically(combinedText) {
  if (!combinedText || !combinedText.trim()) return null;

  const lines = combinedText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const person = {
    ho_ten: '',
    ngay_sinh: '',
    chuc_vu_dang: '',
    chuc_vu_chinh_quyen: '',
    chuc_vu_doan_the: '',
    don_vi: '',
    co_quan_chu_quan: 'ỦY BAN NHÂN DÂN XÃ ĐỊNH MỸ',
    ky_danh_gia: 'Quý IV năm 2026'
  };

  for (const line of lines.slice(0, 60)) {
    const mName = line.match(/họ\s*(?:và\s*)?tên\s*[:\-]\s*([^|;\n]+)/i);
    if (mName && !person.ho_ten) person.ho_ten = mName[1].replace(/ngày\s*sinh.*$/i, '').trim();

    const mDob = line.match(/(?:ngày(?:,\s*tháng,\s*năm)?\s*sinh)\s*[:\-]\s*([0-9\/.\-]+)/i);
    if (mDob && !person.ngay_sinh) person.ngay_sinh = mDob[1].trim();

    const mChucVuDang = line.match(/chức\s*vụ\s*đảng\s*[:\-]\s*([^|;\n]+)/i);
    if (mChucVuDang && !person.chuc_vu_dang) person.chuc_vu_dang = mChucVuDang[1].replace(/chức\s*vụ.*$/i, '').trim();

    const mChucVuCQ = line.match(/chức\s*vụ(?:\s*chính\s*quyền)?\s*[:\-]\s*([^|;\n]+)/i);
    if (mChucVuCQ && !person.chuc_vu_chinh_quyen) person.chuc_vu_chinh_quyen = mChucVuCQ[1].replace(/(?:đơn\s*vị|phòng).*$/i, '').trim();

    const mDonVi = line.match(/(?:đơn\s*vị(?:\s*công\s*tác)?|phòng(?:\s*ban)?)\s*[:\-]\s*([^|;\n]+)/i);
    if (mDonVi && !person.don_vi) person.don_vi = mDonVi[1].trim();

    const mKy = line.match(/(quý\s*[IVX1-4]+\s*năm\s*20\d{2}|năm\s*20\d{2})/i);
    if (mKy) person.ky_danh_gia = mKy[1].trim();
  }

  const tasks = [];
  let currentAxis = null;

  for (const line of lines) {
    const axisHeaderMatch = line.match(/trục\s*([1-6])\b/i);
    if (axisHeaderMatch && line.length < 220) {
      currentAxis = parseInt(axisHeaderMatch[1], 10);
      continue;
    }

    // Parse markdown/table rows extracted from .docx/.xlsx: | col1 | col2 | ... |
    if (line.startsWith('|') && line.endsWith('|')) {
      const cells = line.slice(1, -1).split('|').map(c => c.trim());
      if (cells.length >= 2) {
        const joinedLower = cells.join(' ').toLowerCase();
        // Skip header rows
        if (
          (joinedLower.includes('nhiệm vụ') && joinedLower.includes('sản phẩm')) ||
          (joinedLower.includes('stt') && joinedLower.includes('nội dung')) ||
          joinedLower.startsWith('cộng trục') ||
          joinedLower.startsWith('tổng cộng')
        ) {
          continue;
        }
        // Check if cell 0 is a serial number like "1", "1.1", "2"
        const hasIndex = /^(\d+(?:\.\d+)?|[a-z]\))$/i.test(cells[0]);
        const taskName = hasIndex ? (cells[1] || '') : (cells[0] || '');
        if (taskName && taskName.length >= 8 && !/^trục\s*[1-6]/i.test(taskName)) {
          const sanPham = hasIndex ? (cells[4] || cells[2] || 'Báo cáo/văn bản kết quả') : (cells[1] || 'Báo cáo/văn bản kết quả');
          const tienDo = hasIndex ? (cells[6] || cells[3] || 'Trong kỳ') : (cells[2] || 'Trong kỳ');
          const capTrinh = hasIndex && cells.length >= 5 ? (cells[2] || 'Lãnh đạo UBND xã') : 'Lãnh đạo UBND xã';
          const est = estimateDifficultyScore(taskName);

          // Kiểm tra nếu file đã có sẵn điểm CV / hệ số (Mẫu 02)
          let diemCv = est.diem_cv;
          let heSo = est.he_so;
          if (cells.length >= 10) {
            const parsedDiem = parseFloat(String(cells[8] || '').replace(',', '.'));
            const parsedHeSo = parseFloat(String(cells[9] || '').replace(',', '.'));
            if (!isNaN(parsedDiem) && parsedDiem >= 30 && parsedDiem <= 300) diemCv = parsedDiem;
            if (!isNaN(parsedHeSo) && parsedHeSo >= 0.3 && parsedHeSo <= 3) heSo = parsedHeSo;
          }

          tasks.push({
            truc: currentAxis || classifyTaskAxisHeuristically(taskName),
            nhiem_vu: taskName,
            cap_trinh: capTrinh,
            do_kho: est.do_kho,
            san_pham: sanPham,
            so_luong: 1,
            tien_do: tienDo,
            ghi_chu: '',
            diem_cv: diemCv,
            he_so: heSo
          });
        }
      }
      continue;
    }

    // Parse bullet/numbered lines: "- ..." hoặc "1. ..."
    const bulletMatch = line.match(/^(?:[-•*+]|\d+[.)])\s+(.{12,})$/);
    if (bulletMatch) {
      const taskName = bulletMatch[1].trim();
      if (!/^(họ\s*và\s*tên|chức\s*vụ|đơn\s*vị|ngày\s*sinh|mục\s*i|phần\s*[ab])/i.test(taskName)) {
        const est = estimateDifficultyScore(taskName);
        tasks.push({
          truc: currentAxis || classifyTaskAxisHeuristically(taskName),
          nhiem_vu: taskName,
          cap_trinh: 'Lãnh đạo UBND xã',
          do_kho: est.do_kho,
          san_pham: 'Văn bản / báo cáo thực hiện theo kế hoạch',
          so_luong: 1,
          tien_do: 'Trong kỳ đánh giá',
          ghi_chu: '',
          diem_cv: est.diem_cv,
          he_so: est.he_so
        });
      }
    }
  }

  if (tasks.length === 0) return null;
  return { person, tasks };
}

function extractKpiJsonFromText(aiText) {
  if (!aiText) return { cleanText: '', parsedJson: null };
  const regex = /```kpi-json\s*([\s\S]*?)```/i;
  const match = aiText.match(regex);
  if (!match) return { cleanText: aiText, parsedJson: null };

  const cleanText = aiText.replace(regex, '').trim();
  try {
    const parsedJson = JSON.parse(match[1].trim());
    return { cleanText, parsedJson };
  } catch (err) {
    console.warn('[KpiGeminiService] Failed to parse kpi-json block:', err.message);
    return { cleanText, parsedJson: null };
  }
}

function buildSixAxisMarkdownSummary(computed) {
  const lines = [
    `### Bảng tóm tắt kết quả chấm điểm KPI 06 Trục — ${computed.person.ho_ten} (${computed.person.ky_danh_gia})`,
    '',
    '| Trục | Nội dung trục nhiệm vụ | Số đầu việc | KPI (%) | Điểm tối đa | Điểm đạt |',
    '| :---: | :--- | :---: | :---: | :---: | :---: |'
  ];

  for (const a of computed.axes) {
    lines.push(
      `| **Trục ${a.index}** | ${a.shortTitle} | ${a.taskCount} | **${kpiDocxBuilder.fmtPct(a.kpiRatio)}** | ${kpiDocxBuilder.fmtVi(a.maxPoints, 2)} | **${kpiDocxBuilder.fmtVi(a.achievedPoints, 2)}** |`
    );
  }

  lines.push(
    `| **Tổng B** | **Tổng điểm Phần B (06 Trục)** | **${computed.grandTotals.col3}** | **${kpiDocxBuilder.fmtPct(computed.grandTotals.kpiRatio)}** | **70,00** | **${kpiDocxBuilder.fmtVi(computed.totalPartB, 2)}** |`,
    `| **Phần A** | **Nhóm tiêu chí chung** | — | — | **30,00** | **${kpiDocxBuilder.fmtVi(computed.totalPartA, 2)}** |`,
    `| **TỔNG** | **TỔNG ĐIỂM TỰ ĐÁNH GIÁ (A + B)** | — | — | **100,00** | **${kpiDocxBuilder.fmtVi(computed.totalScore, 2)}** |`,
    '',
    `- **Tự đề xuất xếp loại:** **${computed.classification}**`,
    `- **Kiểm chứng toán học:** Khớp tuyệt đối 100% giữa Mẫu 02, Mẫu 3.1 và Mẫu 3.2 (sai số = \`${computed.mathError.toExponential(2)}\`).`
  );

  return lines.join('\n');
}

// ======================================================================
// 6. MAIN ENTRY POINT: GENERATE KPI ASSISTANT RESPONSE
// ======================================================================
async function generateKpiAssistantResponse({ prompt = '', attachments = [], history = [], kpiContext = null }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const candidateModels = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.0-flash'];

  const intent = parseRequestedTemplatesAndScores(prompt);
  const { extractedTexts, inlineParts } = prepareAttachmentsForKpi(attachments);
  const combinedAttachmentText = extractedTexts.join('\n\n');

  // Xây dựng prompt đầy đủ gửi tới Gemini (đính kèm nội dung trích xuất từ file .docx/.xlsx nếu có)
  const userMessageParts = [];
  let augmentedPrompt = String(prompt || '').trim();
  if (!augmentedPrompt && (extractedTexts.length > 0 || inlineParts.length > 0)) {
    augmentedPrompt = 'Tôi vừa tải lên tệp Kế hoạch công tác / Danh mục công việc cá nhân. Hãy phân tích thông tin cá nhân, thống kê đầy đủ các đầu việc theo 06 Trục nhiệm vụ, tính điểm CV và hệ số quy đổi theo Phụ lục 01 để lập Mẫu số 02.';
  }

  if (combinedAttachmentText) {
    augmentedPrompt += `\n\n[DỮ LIỆU TRÍCH XUẤT TỪ FILE NGƯỜI DÙNG TẢI LÊN]\n${combinedAttachmentText.slice(0, 45000)}`;
  }

  if (kpiContext && kpiContext.tasks && kpiContext.tasks.length > 0 && !combinedAttachmentText && inlineParts.length === 0) {
    augmentedPrompt += `\n\n[DỮ LIỆU HIỆN HÀNH CỦA CHÍNH CÁ NHÂN NÀY TRONG PHIÊN LÀM VIỆC]\n${JSON.stringify({
      person: kpiContext.person,
      tasks: kpiContext.tasks
    })}`;
  }

  if (augmentedPrompt) {
    userMessageParts.push({ text: augmentedPrompt });
  }
  for (const part of inlineParts) {
    userMessageParts.push({
      inlineData: {
        mimeType: part.mimeType,
        data: part.data
      }
    });
  }

  const systemPrompt = KPI_SYSTEM_INSTRUCTIONS + STRUCTURED_EXTRACTION_BRIDGE;
  let aiText = '';
  let usedModel = '';

  // 1. Try @google/genai SDK
  if (apiKey && GoogleGenAI) {
    const ai = new GoogleGenAI({ apiKey });
    for (const modelName of candidateModels) {
      try {
        const contents = [];
        if (Array.isArray(history) && history.length > 0) {
          for (const msg of history.slice(-10)) {
            const role = msg.sender === 'user' ? 'user' : 'model';
            if (msg.text) {
              contents.push({ role, parts: [{ text: String(msg.text).slice(0, 8000) }] });
            }
          }
        }
        contents.push({ role: 'user', parts: userMessageParts });

        const response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction: systemPrompt,
            temperature: 0.2
          }
        });

        if (response && response.text) {
          aiText = response.text;
          usedModel = modelName;
          break;
        }
      } catch (err) {
        console.warn(`[KpiGeminiService] @google/genai model ${modelName} failed:`, err.message);
      }
    }
  }

  // 2. Fallback REST API
  if (!aiText && apiKey) {
    for (const modelName of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
        const parts = [];
        for (const p of userMessageParts) {
          if (p.text) parts.push({ text: p.text });
          else if (p.inlineData) {
            parts.push({
              inline_data: {
                mime_type: p.inlineData.mimeType,
                data: p.inlineData.data
              }
            });
          }
        }
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts }],
            generationConfig: { temperature: 0.2 }
          })
        });
        const data = await res.json();
        if (data.candidates?.[0]?.content?.parts) {
          aiText = data.candidates[0].content.parts.map(p => p.text || '').join('\n');
          usedModel = modelName;
          break;
        }
      } catch (err) {
        console.warn(`[KpiGeminiService] REST model ${modelName} failed:`, err.message);
      }
    }
  }

  // Extract structured JSON from AI response if present
  const extracted = extractKpiJsonFromText(aiText);
  let cleanText = extracted.cleanText;
  let structuredSource = extracted.parsedJson;

  // Nếu không có JSON từ AI (hoặc AI đang offline), phân tích trực tiếp từ file người dùng vừa tải lên hoặc kpiContext hiện hành
  if (!structuredSource || !Array.isArray(structuredSource.tasks) || structuredSource.tasks.length === 0) {
    if (combinedAttachmentText) {
      const detParsed = parseUploadedTextDeterministically(combinedAttachmentText);
      if (detParsed) {
        structuredSource = detParsed;
      }
    } else if (kpiContext && Array.isArray(kpiContext.tasks) && kpiContext.tasks.length > 0) {
      structuredSource = {
        person: kpiContext.person,
        tasks: kpiContext.tasks,
        targetPartA: kpiContext.targetPartA,
        targetPartB: kpiContext.targetPartB
      };
    }
  }

  // Quyết định danh sách biểu mẫu cần xuất .docx
  let templatesToExport = [...intent.templates];
  if (templatesToExport.length === 0 && combinedAttachmentText && structuredSource && structuredSource.tasks?.length > 0) {
    // Khi người dùng mới tải file kế hoạch lên mà không gõ lệnh cụ thể -> tự động chuẩn bị Mẫu 02
    templatesToExport = ['mau02'];
  }

  let computedKpiData = null;
  const generatedFiles = [];

  if (structuredSource && Array.isArray(structuredSource.tasks) && structuredSource.tasks.length > 0) {
    const resolvedPartA = intent.targetPartA !== null
      ? intent.targetPartA
      : (structuredSource.targetPartA !== undefined ? structuredSource.targetPartA : (kpiContext?.targetPartA ?? 30));
    const resolvedPartB = intent.targetPartB !== null
      ? intent.targetPartB
      : (structuredSource.targetPartB !== undefined ? structuredSource.targetPartB : (kpiContext?.targetPartB ?? 58));

    computedKpiData = kpiDocxBuilder.computeKpiDataset(structuredSource, {
      targetPartA: resolvedPartA,
      targetPartB: resolvedPartB
    });

    for (const tpl of templatesToExport) {
      try {
        const docResult = kpiDocxBuilder.generateKpiDocxByTemplate(tpl, computedKpiData);
        const stored = storeGeneratedFile(docResult.buffer, docResult.filename, docResult.label, tpl);
        generatedFiles.push(stored);
      } catch (err) {
        console.error(`[KpiGeminiService] Failed to build ${tpl}:`, err.message);
      }
    }
  }

  // Fallback text hoàn chỉnh nếu Gemini API không trả lời được
  if (!cleanText) {
    usedModel = usedModel || 'kpi-rule-engine';
    if (computedKpiData) {
      const fileNamesStr = generatedFiles.length > 0
        ? generatedFiles.map(f => `- **${f.label}** (\`${f.filename}\`)`).join('\n')
        : '- Đã sẵn sàng dữ liệu để xuất **Mẫu số 02**, **Mẫu số 3.1** và **Mẫu số 3.2**.';

      cleanText = [
        `Đã hoàn tất xử lý dữ liệu công việc cá nhân của **${computedKpiData.person.ho_ten}** (${computedKpiData.person.don_vi} — ${computedKpiData.person.ky_danh_gia}) với **${computedKpiData.grandTotals.col3} đầu việc** được phân bổ vào 06 Trục nhiệm vụ theo Phụ lục 01 & 02.`,
        '',
        buildSixAxisMarkdownSummary(computedKpiData),
        '',
        '### Biểu mẫu Word (.docx — Khổ A4 ngang chuẩn khóa bảng)',
        fileNamesStr
      ].join('\n');
    } else if (templatesToExport.length > 0) {
      cleanText = 'Theo nguyên tắc **Độc lập dữ liệu tuyệt đối**, hệ thống không sao chép dữ liệu của cá nhân khác. Vui lòng **đính kèm file Kế hoạch công tác cá nhân (Mẫu 01)** hoặc **Danh mục sản phẩm/công việc (Mẫu 02)** dạng `.docx`, `.xlsx`, `.pdf` hoặc dán nội dung công việc vào khung chat để tôi trích xuất và xuất file Word (.docx) chính xác cho bạn.';
    } else {
      cleanText = [
        'Xin chào! Tôi là **Trợ lý chấm KPI UBND xã Định Mỹ** (áp dụng Quy định 366 & Hướng dẫn số 02-HD/ĐU ngày 06/7/2026).',
        '',
        'Bạn có thể thao tác nhanh theo các bước sau:',
        '1. **Đính kèm file** Kế hoạch công tác cá nhân (Mẫu 01) hoặc Danh mục công việc (Mẫu 02) định dạng `.docx`, `.xlsx`, `.pdf`.',
        '2. Gõ lệnh **`Tạo mẫu 02`** để trích xuất đầu việc, phân loại 06 trục, tính điểm CV và hệ số quy đổi.',
        '3. Gõ lệnh **`Tạo mẫu 3.1 đạt 58 điểm`** (hoặc mức điểm Phần B mong muốn) để tính ngược 6 trục khớp 100% và xuất file `.docx` khổ A4 ngang 15 cột.',
        '4. Gõ lệnh **`Tạo mẫu 3.1 và mẫu 3.2 Phần A 30, Phần B 58`** để xuất đồng thời cả 2 biểu mẫu khớp số liệu tuyệt đối.'
      ].join('\n');
    }
  }

  return {
    success: true,
    text: cleanText,
    model: usedModel || 'kpi-rule-engine',
    kpiData: computedKpiData,
    generatedFiles
  };
}

module.exports = {
  KPI_SYSTEM_INSTRUCTIONS,
  generateKpiAssistantResponse,
  getGeneratedFile,
  storeGeneratedFile
};
