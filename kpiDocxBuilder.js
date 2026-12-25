const os = require('os');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');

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

let XLSX = null;
try {
  XLSX = require('xlsx');
} catch (e) {
  console.warn('[KpiDocxBuilder] xlsx module not loaded:', e.message);
}

// ======================================================================
// 1. CONSTANTS: 6 AXES & PART A CRITERIA (PHỤ LỤC 01 & 02 - QĐ 366)
// ======================================================================
const AXES_CONFIG = [
  {
    index: 1,
    code: 'I',
    title: 'Trục 1: Thực hiện các mục tiêu và nhiệm vụ chính trị được giao',
    shortTitle: 'Thực hiện các mục tiêu và nhiệm vụ chính trị được giao',
    maxPoints: 30
  },
  {
    index: 2,
    code: 'II',
    title: 'Trục 2: Cụ thể hóa, triển khai thực hiện các chương trình, đề án, kế hoạch, quy định',
    shortTitle: 'Cụ thể hóa, triển khai thực hiện các chương trình, đề án, kế hoạch, quy định',
    maxPoints: 15
  },
  {
    index: 3,
    code: 'III',
    title: 'Trục 3: Phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số',
    shortTitle: 'Phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số',
    maxPoints: 10
  },
  {
    index: 4,
    code: 'IV',
    title: 'Trục 4: Xây dựng Đảng và hệ thống chính trị trong sạch, vững mạnh; đoàn kết nội bộ; phòng, chống tham nhũng, lãng phí, tiêu cực',
    shortTitle: 'Xây dựng Đảng và hệ thống chính trị trong sạch, vững mạnh; đoàn kết nội bộ; PCTN, lãng phí, tiêu cực',
    maxPoints: 5
  },
  {
    index: 5,
    code: 'V',
    title: 'Trục 5: Phát triển văn hóa, con người, bảo đảm an sinh xã hội, nâng cao đời sống nhân dân',
    shortTitle: 'Phát triển văn hóa, con người, bảo đảm an sinh xã hội, nâng cao đời sống nhân dân',
    maxPoints: 5
  },
  {
    index: 6,
    code: 'VI',
    title: 'Trục 6: Củng cố quốc phòng, an ninh, giữ vững ổn định chính trị - xã hội, nâng cao hiệu quả đối ngoại và hội nhập quốc tế',
    shortTitle: 'Củng cố quốc phòng, an ninh, giữ vững ổn định CT-XH, nâng cao hiệu quả đối ngoại và hội nhập quốc tế',
    maxPoints: 5
  }
];

const PART_A_GROUPS = [
  {
    code: '1',
    title: 'Phẩm chất chính trị, đạo đức, lối sống và ý thức tổ chức kỷ luật, nêu gương',
    maxPoints: 18,
    items: [
      { code: '1.1', text: 'Tuyệt đối trung thành với Đảng, Tổ quốc và Nhân dân; kiên định chủ nghĩa Mác - Lênin, tư tưởng Hồ Chí Minh, mục tiêu độc lập dân tộc và chủ nghĩa xã hội.', maxPoints: 2 },
      { code: '1.2', text: 'Chấp hành nghiêm đường lối, chủ trương của Đảng, chính sách, pháp luật của Nhà nước và các quy định của địa phương, cơ quan, đơn vị.', maxPoints: 2 },
      { code: '1.3', text: 'Có bản lĩnh chính trị vững vàng; kiên quyết đấu tranh bảo vệ nền tảng tư tưởng của Đảng, phản bác các quan điểm sai trái, thù địch.', maxPoints: 2 },
      { code: '1.4', text: 'Giữ gìn phẩm chất đạo đức cách mạng, lối sống trong sáng, giản dị, trung thực, khiêm tốn, chân thành; không tham nhũng, lãng phí, tiêu cực.', maxPoints: 2 },
      { code: '1.5', text: 'Thực hiện nghiêm trách nhiệm nêu gương của cán bộ, đảng viên, công chức, viên chức trong công tác và đời sống.', maxPoints: 2 },
      { code: '1.6', text: 'Chấp hành nghiêm nguyên tắc tập trung dân chủ, quy chế làm việc, kỷ luật, kỷ cương hành chính và văn hóa công vụ.', maxPoints: 2 },
      { code: '1.7', text: 'Giữ gìn đoàn kết nội bộ; phối hợp tốt với đồng nghiệp, cơ quan, đơn vị trong thực hiện nhiệm vụ được giao.', maxPoints: 2 },
      { code: '1.8', text: 'Gần dân, trọng dân, lắng nghe, tiếp thu ý kiến chính đáng và giải quyết kịp thời kiến nghị của Nhân dân.', maxPoints: 2 },
      { code: '1.9', text: 'Thực hiện nghiêm quy định về những điều đảng viên, cán bộ, công chức không được làm và nghĩa vụ công dân nơi cư trú.', maxPoints: 2 }
    ]
  },
  {
    code: '2',
    title: 'Tư duy đổi mới, tầm nhìn chiến lược, khát vọng cống hiến, dám nghĩ, dám làm, dám chịu trách nhiệm',
    maxPoints: 4,
    items: [
      { code: '2.1', text: 'Chủ động nghiên cứu, học tập nâng cao trình độ chuyên môn, nghiệp vụ, lý luận chính trị và kỹ năng số phục vụ công tác.', maxPoints: 1 },
      { code: '2.2', text: 'Có tư duy đổi mới, sáng tạo trong tham mưu, đề xuất giải pháp cải tiến quy trình giải quyết công việc.', maxPoints: 1 },
      { code: '2.3', text: 'Có khát vọng cống hiến, tinh thần trách nhiệm cao, tận tụy với công việc, vì lợi ích chung của tập thể và Nhân dân.', maxPoints: 1 },
      { code: '2.4', text: 'Dám nghĩ, dám làm, dám đột phá, dám chịu trách nhiệm trước tập thể và cấp trên về kết quả thực hiện nhiệm vụ.', maxPoints: 1 }
    ]
  },
  {
    code: '3',
    title: 'Tự phê bình và phê bình, tự soi, tự sửa, khắc phục hạn chế, khuyết điểm',
    maxPoints: 8,
    items: [
      { code: '3.1', text: 'Thẳng thắn, trung thực, khách quan trong tự phê bình và phê bình; cầu thị lắng nghe ý kiến góp ý của tập thể, đồng nghiệp.', maxPoints: 2 },
      { code: '3.2', text: 'Thường xuyên tự soi, tự sửa, nhận diện sớm các biểu hiện suy thoái, hạn chế trong thực thi công vụ.', maxPoints: 2 },
      { code: '3.3', text: 'Chủ động xây dựng kế hoạch và thực hiện khắc phục kịp thời, hiệu quả các hạn chế, khuyết điểm đã được chỉ ra.', maxPoints: 2 },
      { code: '3.4', text: 'Không né tránh, đùn đẩy trách nhiệm; nghiêm túc rút kinh nghiệm nhằm nâng cao chất lượng công tác kỳ tiếp theo.', maxPoints: 2 }
    ]
  }
];

// ======================================================================
// 2. VIETNAMESE NUMBER FORMATTING & MATH HELPERS
// ======================================================================
function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function round4(n) {
  return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
}

function fmtVi(num, decimals = 2) {
  if (num === null || num === undefined || num === '' || Number.isNaN(Number(num))) return '';
  const fixed = Number(num).toFixed(decimals);
  return fixed.replace('.', ',');
}

function fmtPct(ratio) {
  const pct = round2(Number(ratio || 0) * 100);
  const str = Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  return `${str}%`;
}

function classifyScore(totalScore) {
  const s = Number(totalScore) || 0;
  if (s >= 90) return 'Hoàn thành xuất sắc nhiệm vụ';
  if (s >= 70) return 'Hoàn thành tốt nhiệm vụ';
  if (s >= 50) return 'Hoàn thành nhiệm vụ';
  return 'Không hoàn thành nhiệm vụ';
}

/**
 * Thuật toán tính ngược chính xác bộ tỷ lệ KPI (p1..p6) sao cho:
 * 30*p1 + 15*p2 + 10*p3 + 5*p4 + 5*p5 + 5*p6 === targetPartB (sai số < 1e-6)
 */
function solveAxisRatios(targetPartB) {
  const target = Math.max(0, Math.min(70, round2(targetPartB)));

  // Bảng nghiệm chuẩn ưu tiên khớp ví dụ trong System Instruction
  const canonicalPresets = {
    52.5: [0.75, 0.75, 0.75, 0.75, 0.75, 0.75],
    56: [0.80, 0.80, 0.80, 0.80, 0.80, 0.80],
    57: [0.80, 0.80, 0.90, 0.80, 0.80, 0.80],
    58: [0.80, 0.80, 0.90, 0.90, 0.90, 0.80],
    59: [0.85, 0.80, 0.85, 0.90, 0.90, 0.80],
    59.5: [0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
    60: [0.85, 0.80, 0.90, 0.90, 0.90, 0.90],
    63: [0.90, 0.90, 0.90, 0.90, 0.90, 0.90],
    66.5: [0.95, 0.95, 0.95, 0.95, 0.95, 0.95],
    70: [1.00, 1.00, 1.00, 1.00, 1.00, 1.00]
  };
  if (canonicalPresets[target]) {
    return canonicalPresets[target];
  }

  // Trường hợp 1: Tỷ lệ chia hết đẹp bội 5% trên thang 70
  const uniform = target / 70;
  const nearest5 = Math.round(uniform * 20) / 20;
  if (Math.abs(nearest5 * 70 - target) < 1e-6 && nearest5 >= 0 && nearest5 <= 1) {
    return [nearest5, nearest5, nearest5, nearest5, nearest5, nearest5];
  }

  // Trường hợp 2: Tìm bộ tỷ lệ bội 5% tối ưu trong [0.75, 1.00] (hoặc mở rộng [0.50, 1.00] nếu điểm thấp)
  const minGrid = target >= 52.5 ? 15 : 10; // 15 -> 75%, 10 -> 50%
  const maxGrid = 20; // 20 -> 100%
  const targetScaled = Math.round(target * 20); // 30*k1 + 15*k2 + 10*k3 + 5*k4 + 5*k5 + 5*k6 = target * 20

  let bestSolution = null;
  let bestPenalty = Infinity;
  const idealK = uniform * 20;

  if (Math.abs(target * 20 - targetScaled) < 1e-6 && targetScaled % 5 === 0) {
    for (let k1 = minGrid; k1 <= maxGrid; k1++) {
      for (let k2 = minGrid; k2 <= maxGrid; k2++) {
        for (let k3 = minGrid; k3 <= maxGrid; k3++) {
          const rem = targetScaled - (30 * k1 + 15 * k2 + 10 * k3);
          if (rem < 15 * minGrid || rem > 15 * maxGrid) continue;
          const sum456 = rem / 5;
          if (!Number.isInteger(sum456)) continue;

          // Chia đều sum456 cho k4, k5, k6 (chênh tối đa 1 nấc 5%)
          const base = Math.floor(sum456 / 3);
          const extra = sum456 - base * 3;
          const k4 = base + (extra >= 1 ? 1 : 0);
          const k5 = base + (extra >= 2 ? 1 : 0);
          const k6 = base;

          if (k4 < minGrid || k4 > maxGrid || k5 < minGrid || k5 > maxGrid || k6 < minGrid || k6 > maxGrid) continue;

          const ks = [k1, k2, k3, k4, k5, k6];
          const variance = ks.reduce((acc, k) => acc + Math.pow(k - idealK, 2), 0);
          const spread = Math.max(...ks) - Math.min(...ks);
          const penalty = variance + spread * 0.5;
          if (penalty < bestPenalty) {
            bestPenalty = penalty;
            bestSolution = ks.map(k => round4(k / 20));
          }
        }
      }
    }
  }

  if (bestSolution) return bestSolution;

  // Fallback chính xác (nếu điểm lẻ không chia hết 0,25đ): điều chỉnh chính xác trên Trục 1 (hoặc dùng tỷ lệ đều)
  const p = round4(uniform);
  const sumOthers = round4(p * 40); // 15 + 10 + 5 + 5 + 5 = 40
  const p1Exact = round4((target - sumOthers) / 30);
  if (p1Exact >= 0 && p1Exact <= 1) {
    return [p1Exact, p, p, p, p, p];
  }
  return [uniform, uniform, uniform, uniform, uniform, uniform];
}

/**
 * Chuẩn hóa & tính toán toàn bộ dữ liệu KPI cho Mẫu 02, Mẫu 3.1 và Mẫu 3.2
 */
function computeKpiDataset(rawInput = {}, options = {}) {
  const person = {
    ho_ten: String(rawInput.person?.ho_ten || '....................................').trim(),
    ngay_sinh: String(rawInput.person?.ngay_sinh || '..../..../......').trim(),
    chuc_vu_dang: String(rawInput.person?.chuc_vu_dang || 'Đảng viên').trim(),
    chuc_vu_chinh_quyen: String(rawInput.person?.chuc_vu_chinh_quyen || 'Công chức').trim(),
    chuc_vu_doan_the: String(rawInput.person?.chuc_vu_doan_the || 'Không').trim(),
    don_vi: String(rawInput.person?.don_vi || 'UBND xã Định Mỹ').trim(),
    co_quan_chu_quan: String(rawInput.person?.co_quan_chu_quan || 'ỦY BAN NHÂN DÂN XÃ ĐỊNH MỸ').trim(),
    ky_danh_gia: String(rawInput.person?.ky_danh_gia || 'Quý IV năm 2026').trim(),
    dia_danh: String(rawInput.person?.dia_danh || 'Định Mỹ').trim()
  };

  // Xác định điểm mục tiêu Phần A & Phần B
  let targetPartA = options.targetPartA !== undefined && options.targetPartA !== null
    ? Number(options.targetPartA)
    : (rawInput.targetPartA !== undefined && rawInput.targetPartA !== null ? Number(rawInput.targetPartA) : 30);
  targetPartA = Math.max(0, Math.min(30, round2(targetPartA)));

  let targetPartB = options.targetPartB !== undefined && options.targetPartB !== null
    ? Number(options.targetPartB)
    : (rawInput.targetPartB !== undefined && rawInput.targetPartB !== null ? Number(rawInput.targetPartB) : 58);

  if (options.targetTotal !== undefined && options.targetTotal !== null && options.targetPartB === undefined) {
    targetPartB = round2(Number(options.targetTotal) - targetPartA);
  }
  targetPartB = Math.max(0, Math.min(70, round2(targetPartB)));

  const axisRatios = Array.isArray(options.axisRatios) && options.axisRatios.length === 6
    ? options.axisRatios.map(Number)
    : solveAxisRatios(targetPartB);

  // Gom nhóm các công việc vào 6 trục
  const rawTasks = Array.isArray(rawInput.tasks) ? rawInput.tasks : [];
  const tasksByAxis = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

  rawTasks.forEach((t, idx) => {
    let axisNum = parseInt(t.truc || t.axis || 1, 10);
    if (isNaN(axisNum) || axisNum < 1 || axisNum > 6) axisNum = 1;

    const diemCv = Number(t.diem_cv || t.diem || 100);
    const validDiemCv = isNaN(diemCv) || diemCv <= 0 ? 100 : diemCv;
    const heSo = t.he_so !== undefined && t.he_so !== '' && !isNaN(Number(t.he_so))
      ? round2(Number(t.he_so))
      : round2(validDiemCv / 100);
    const soLuong = t.so_luong !== undefined && t.so_luong !== '' && !isNaN(Number(t.so_luong))
      ? Number(t.so_luong)
      : 1;

    tasksByAxis[axisNum].push({
      id: idx + 1,
      truc: axisNum,
      nhiem_vu: String(t.nhiem_vu || t.ten_cong_viec || '').trim(),
      cap_trinh: String(t.cap_trinh || 'Lãnh đạo UBND xã').trim(),
      do_kho: String(t.do_kho || 'Công việc chuẩn theo chức năng nhiệm vụ').trim(),
      san_pham: String(t.san_pham || t.ket_qua || 'Báo cáo / văn bản theo quy định').trim(),
      so_luong: soLuong,
      tien_do: String(t.tien_do || 'Trong kỳ đánh giá').trim(),
      ghi_chu: String(t.ghi_chu || '').trim(),
      diem_cv: validDiemCv,
      he_so: heSo
    });
  });

  // Đảm bảo mọi trục có ít nhất 1 mục mô tả nếu người dùng muốn tính đủ 6 trục
  // (Nếu 1 trục trống trong kế hoạch cá nhân, vẫn đánh dấu rõ "Không phát sinh" hay giữ đúng tỉ lệ 0 nếu không có nhiệm vụ —
  // Tuy nhiên để phương trình 6 trục khớp tuyệt đối T_B theo yêu cầu Phần 4.3, nếu một trục không có nhiệm vụ thì vẫn giữ tỷ lệ axisRatio hoặc tự động tổng hợp từ các trục có dữ liệu)
  const axesComputed = [];
  let grandCol3 = 0;
  let grandCol6 = 0;
  let grandCol8 = 0;
  let grandCol10 = 0;
  let grandCol12 = 0;
  let grandCol14 = 0;
  let totalPartB = 0;

  for (const cfg of AXES_CONFIG) {
    const p = axisRatios[cfg.index - 1];
    const axisTasks = tasksByAxis[cfg.index] || [];

    let sumCol3 = 0;
    let sumCol6 = 0;
    let sumCol8 = 0;
    let sumCol10 = 0;
    let sumCol12 = 0;
    let sumCol14 = 0;

    const computedRows = axisTasks.map((task, idx) => {
      const col3 = Number(task.so_luong) || 1;
      const col5 = round2(task.he_so);
      const col6 = round4(col3 * col5);

      const col7 = p;
      const col8 = round4(col7 * col5 * col3);
      const col9 = p;
      const col10 = round4(col9 * col5 * col3);
      const col11 = p;
      const col12 = round4(col11 * col5 * col3);
      const col13 = p;
      const col14 = round4(col13 * col5 * col3);

      sumCol3 += col3;
      sumCol6 += col6;
      sumCol8 += col8;
      sumCol10 += col10;
      sumCol12 += col12;
      sumCol14 += col14;

      return {
        ...task,
        tt: `${cfg.index}.${idx + 1}`,
        col3,
        col5,
        col6: round2(col6),
        col7: round2(col7 * 100), // %
        col8: round2(col8),
        col9: round2(col9 * 100),
        col10: round2(col10),
        col11: round2(col11 * 100),
        col12: round2(col12),
        col13: round2(col13 * 100),
        col14: round2(col14)
      };
    });

    const ratioA = sumCol6 > 0 ? sumCol8 / sumCol6 : p;
    const ratioB = sumCol6 > 0 ? sumCol10 / sumCol6 : p;
    const ratioC = sumCol6 > 0 ? sumCol12 / sumCol6 : p;
    const ratioD = sumCol6 > 0 ? sumCol14 / sumCol6 : p;
    const kpiRatio = (ratioA + ratioB + ratioC + ratioD) / 4;
    const achievedPoints = round4(kpiRatio * cfg.maxPoints);

    grandCol3 += sumCol3;
    grandCol6 += sumCol6;
    grandCol8 += sumCol8;
    grandCol10 += sumCol10;
    grandCol12 += sumCol12;
    grandCol14 += sumCol14;
    totalPartB += achievedPoints;

    axesComputed.push({
      ...cfg,
      targetRatio: p,
      taskCount: computedRows.length,
      tasks: computedRows,
      sumCol3: round2(sumCol3),
      sumCol6: round2(sumCol6),
      sumCol8: round2(sumCol8),
      sumCol10: round2(sumCol10),
      sumCol12: round2(sumCol12),
      sumCol14: round2(sumCol14),
      ratioA: round4(ratioA),
      ratioB: round4(ratioB),
      ratioC: round4(ratioC),
      ratioD: round4(ratioD),
      kpiRatio: round4(kpiRatio),
      achievedPoints: round2(achievedPoints)
    });
  }

  const grandRatioA = grandCol6 > 0 ? grandCol8 / grandCol6 : (targetPartB / 70);
  const grandRatioB = grandCol6 > 0 ? grandCol10 / grandCol6 : (targetPartB / 70);
  const grandRatioC = grandCol6 > 0 ? grandCol12 / grandCol6 : (targetPartB / 70);
  const grandRatioD = grandCol6 > 0 ? grandCol14 / grandCol6 : (targetPartB / 70);
  const grandKpiRatio = (grandRatioA + grandRatioB + grandRatioC + grandRatioD) / 4;

  const totalPartBRounded = round2(totalPartB);
  const totalScore = round2(targetPartA + totalPartBRounded);
  const mathError = Math.abs(totalPartB - targetPartB);

  // Tính chi tiết Phần A (30 điểm), tự động trừ điểm hợp lý ở mục 3.3 / 3.2 nếu targetPartA < 30
  let deductRemaining = round2(30 - targetPartA);
  const partADeductOrder = ['3.3', '3.2', '2.2', '3.1', '3.4', '2.1', '2.3', '2.4'];
  const partADeductions = {};
  for (const code of partADeductOrder) {
    if (deductRemaining <= 1e-6) break;
    let itemMax = 1;
    for (const g of PART_A_GROUPS) {
      const f = g.items.find(it => it.code === code);
      if (f) itemMax = f.maxPoints;
    }
    const maxDeductHere = Math.min(deductRemaining, itemMax);
    partADeductions[code] = round2(maxDeductHere);
    deductRemaining = round2(deductRemaining - maxDeductHere);
  }

  const partAGroupsComputed = PART_A_GROUPS.map(g => {
    let groupAchieved = 0;
    const items = g.items.map(it => {
      const deduct = partADeductions[it.code] || 0;
      const achieved = round2(it.maxPoints - deduct);
      groupAchieved += achieved;
      return {
        ...it,
        achieved,
        ensured: deduct === 0,
        note: deduct > 0 ? `Cần tiếp tục nâng cao, tự giảm ${fmtVi(deduct, deduct % 1 === 0 ? 0 : 1)} điểm` : ''
      };
    });
    return {
      ...g,
      achieved: round2(groupAchieved),
      items
    };
  });

  return {
    person,
    targetPartA,
    targetPartB,
    totalPartA: targetPartA,
    totalPartB: totalPartBRounded,
    totalScore,
    classification: classifyScore(totalScore),
    mathVerified: mathError < 1e-4,
    mathError,
    axes: axesComputed,
    partAGroups: partAGroupsComputed,
    grandTotals: {
      col3: round2(grandCol3),
      col6: round2(grandCol6),
      col8: round2(grandCol8),
      col10: round2(grandCol10),
      col12: round2(grandCol12),
      col14: round2(grandCol14),
      ratioA: round4(grandRatioA),
      ratioB: round4(grandRatioB),
      ratioC: round4(grandRatioC),
      ratioD: round4(grandRatioD),
      kpiRatio: round4(grandKpiRatio)
    }
  };
}

// ======================================================================
// 3. PURE NODE.JS ZIP READER (FOR .DOCX) & SPREADSHEET READER (FOR .XLSX)
// ======================================================================
function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function readZipEntries(buffer) {
  const entries = {};
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return entries;

  const cdEntriesCount = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  for (let i = 0; i < cdEntriesCount && pos < buffer.length; i++) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
    const compressionMethod = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const fileNameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);
    const fileName = buffer.slice(pos + 46, pos + 46 + fileNameLen).toString('utf8');

    pos += 46 + fileNameLen + extraLen + commentLen;

    // Read local header to find exact data offset
    if (localHeaderOffset + 30 <= buffer.length && buffer.readUInt32LE(localHeaderOffset) === 0x04034b50) {
      const lhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
      const lhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const compressedData = buffer.slice(dataStart, dataStart + compressedSize);

      try {
        if (compressionMethod === 0) {
          entries[fileName] = compressedData;
        } else if (compressionMethod === 8) {
          entries[fileName] = zlib.inflateRawSync(compressedData);
        }
      } catch (e) {
        // Skip unreadable entry
      }
    }
  }
  return entries;
}

function extractTextFromWordXml(xml) {
  const lines = [];
  // Extract tables row by row and standalone paragraphs
  // Replace table cells and rows with markers so structure stays crystal clear for AI
  let cleaned = xml
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<w:br\b[^>]*\/>/g, '\n');

  // Parse body elements sequentially: tables and paragraphs
  const bodyMatch = cleaned.match(/<w:body[^>]*>([\s\S]*?)<\/w:body>/);
  const body = bodyMatch ? bodyMatch[1] : cleaned;

  const tokenRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
  const tokens = body.match(tokenRegex) || [];

  for (const token of tokens) {
    if (token.startsWith('<w:tbl')) {
      const rows = token.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
      for (const row of rows) {
        const cells = row.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
        const cellTexts = cells.map(cell => {
          const ps = cell.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [cell];
          return ps
            .map(p => {
              const ts = p.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) || [];
              return ts.map(t => decodeXmlEntities(t.replace(/<[^>]+>/g, ''))).join('');
            })
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        });
        if (cellTexts.some(Boolean)) {
          lines.push('| ' + cellTexts.join(' | ') + ' |');
        }
      }
      lines.push('');
    } else {
      const ts = token.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) || [];
      const text = ts.map(t => decodeXmlEntities(t.replace(/<[^>]+>/g, ''))).join('').trim();
      if (text) lines.push(text);
    }
  }
  return lines.join('\n').trim();
}

function extractDocxText(buffer) {
  try {
    const entries = readZipEntries(buffer);
    const docBuf = entries['word/document.xml'];
    if (!docBuf) return '';
    return extractTextFromWordXml(docBuf.toString('utf8'));
  } catch (err) {
    console.error('[KpiDocxBuilder] extractDocxText error:', err.message);
    return '';
  }
}

function extractSpreadsheetText(buffer) {
  if (!XLSX) return '';
  try {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    const parts = [];
    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      parts.push(`=== SHEET: ${sheetName} ===`);
      for (const r of rows) {
        const vals = r.map(c => String(c || '').trim());
        if (vals.some(Boolean)) {
          parts.push('| ' + vals.join(' | ') + ' |');
        }
      }
    }
    return parts.join('\n').trim();
  } catch (err) {
    console.error('[KpiDocxBuilder] extractSpreadsheetText error:', err.message);
    return '';
  }
}

// ======================================================================
// 4. PURE NODE.JS ZIP WRITER (CRC32 + DEFLATE -> STANDARD .DOCX)
// ======================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(fileMap) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, content] of Object.entries(fileMap)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const crc = crc32(dataBuf);
    const compressed = zlib.deflateRawSync(dataBuf);

    // Local file header (30 bytes + name)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4); // version needed
    lh.writeUInt16LE(0x0800, 6); // UTF-8 flag
    lh.writeUInt16LE(8, 8); // deflate
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compressed.length, 18);
    lh.writeUInt32LE(dataBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    localParts.push(lh, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(compressed.length, 20);
    ch.writeUInt32LE(dataBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);

    centralParts.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const entryCount = Object.keys(fileMap).length;

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entryCount, 8);
  eocd.writeUInt16LE(entryCount, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

// ======================================================================
// 5. OPENXML (WORDPROCESSINGML) HELPER PRIMITIVES
// ======================================================================
const CM_TO_DXA = 567;
function cm(val) {
  return Math.round(val * CM_TO_DXA);
}

function escXml(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wRun(text, opts = {}) {
  const size = Math.round((opts.size || 11) * 2); // half-points
  const rPr = [
    `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>`,
    opts.bold ? '<w:b/><w:bCs/>' : '',
    opts.italic ? '<w:i/><w:iCs/>' : '',
    opts.underline ? '<w:u w:val="single"/>' : '',
    opts.color ? `<w:color w:val="${opts.color}"/>` : '',
    `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`
  ].filter(Boolean).join('');

  const lines = String(text === null || text === undefined ? '' : text).split('\n');
  const inner = lines
    .map((line, i) => `${i > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escXml(line)}</w:t>`)
    .join('');

  return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
}

function wPara(runsOrText, opts = {}) {
  const jc = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const before = opts.spaceBefore !== undefined ? opts.spaceBefore : 30;
  const after = opts.spaceAfter !== undefined ? opts.spaceAfter : 30;
  const line = opts.line || 260;
  const spacing = `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
  const indent = opts.firstLine ? `<w:ind w:firstLine="${opts.firstLine}"/>` : '';
  const keepNext = opts.keepNext ? '<w:keepNext/>' : '';
  const pPr = `<w:pPr>${jc}${spacing}${indent}${keepNext}</w:pPr>`;

  const body = Array.isArray(runsOrText)
    ? runsOrText.join('')
    : wRun(runsOrText, opts);

  return `<w:p>${pPr}${body}</w:p>`;
}

function wCell(contentXml, widthDxa, opts = {}) {
  const tcPrParts = [
    `<w:tcW w:w="${widthDxa}" w:type="dxa"/>`,
    opts.gridSpan && opts.gridSpan > 1 ? `<w:gridSpan w:val="${opts.gridSpan}"/>` : '',
    opts.vMerge === 'restart' ? '<w:vMerge w:val="restart"/>' : (opts.vMerge === 'continue' ? '<w:vMerge/>' : ''),
    opts.shading ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>` : '',
    `<w:vAlign w:val="${opts.vAlign || 'center'}"/>`,
    `<w:tcMar><w:top w:w="${opts.padY || 55}" w:type="dxa"/><w:bottom w:w="${opts.padY || 55}" w:type="dxa"/><w:left w:w="${opts.padX || 80}" w:type="dxa"/><w:right w:w="${opts.padX || 80}" w:type="dxa"/></w:tcMar>`
  ].filter(Boolean).join('');

  const inner = contentXml && contentXml.trim().startsWith('<w:p')
    ? contentXml
    : wPara(contentXml || '', {
        align: opts.align || 'left',
        bold: opts.bold,
        italic: opts.italic,
        size: opts.size || 10,
        color: opts.color,
        spaceBefore: 15,
        spaceAfter: 15,
        line: 240
      });

  return `<w:tc><w:tcPr>${tcPrParts}</w:tcPr>${inner}</w:tc>`;
}

function wRow(cellsXml, opts = {}) {
  const trPrParts = [
    opts.isHeader ? '<w:tblHeader/>' : '',
    '<w:cantSplit/>'
  ].filter(Boolean).join('');
  return `<w:tr><w:trPr>${trPrParts}</w:trPr>${cellsXml.join('')}</w:tr>`;
}

function wTable(colWidthsDxa, rowsXml, opts = {}) {
  const totalW = colWidthsDxa.reduce((a, b) => a + b, 0);
  const borderXml = opts.noBorders
    ? `<w:tblBorders>
        <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>
        <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
       </w:tblBorders>`
    : `<w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
       </w:tblBorders>`;

  const gridCols = colWidthsDxa.map(w => `<w:gridCol w:w="${w}"/>`).join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalW}" w:type="dxa"/>
      <w:tblLayout w:type="fixed"/>
      <w:jc w:val="center"/>
      ${borderXml}
    </w:tblPr>
    <w:tblGrid>${gridCols}</w:tblGrid>
    ${rowsXml.join('')}
  </w:tbl>`;
}

function buildNationalHeaderTable(totalWidthDxa, person, formLabel) {
  const leftW = Math.round(totalWidthDxa * 0.44);
  const rightW = totalWidthDxa - leftW;
  const now = new Date();
  const dateLine = `${person.dia_danh || 'Định Mỹ'}, ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`;

  const leftContent = [
    wPara(String(person.co_quan_chu_quan || 'ỦY BAN NHÂN DÂN XÃ ĐỊNH MỸ').toUpperCase(), { align: 'center', bold: true, size: 11, spaceBefore: 0, spaceAfter: 20 }),
    wPara(String(person.don_vi || '').toUpperCase(), { align: 'center', bold: true, underline: true, size: 11, spaceBefore: 0, spaceAfter: 20 })
  ].join('');

  const rightContent = [
    wPara('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { align: 'center', bold: true, size: 11, spaceBefore: 0, spaceAfter: 20 }),
    wPara('Độc lập - Tự do - Hạnh phúc', { align: 'center', bold: true, underline: true, size: 12, spaceBefore: 0, spaceAfter: 40 }),
    wPara(dateLine, { align: 'center', italic: true, size: 11, spaceBefore: 0, spaceAfter: 20 })
  ].join('');

  const rows = [];
  if (formLabel) {
    rows.push(
      wRow([
        wCell('', leftW, { align: 'left' }),
        wCell(wPara(formLabel, { align: 'right', bold: true, italic: true, size: 11, spaceBefore: 0, spaceAfter: 30 }), rightW)
      ])
    );
  }
  rows.push(
    wRow([
      wCell(leftContent, leftW, { vAlign: 'top' }),
      wCell(rightContent, rightW, { vAlign: 'top' })
    ])
  );

  return wTable([leftW, rightW], rows, { noBorders: true });
}

function buildSignatureTable(totalWidthDxa, leftTitle, leftSub, rightTitle, rightSub, signerName) {
  const halfW = Math.floor(totalWidthDxa / 2);
  const rightW = totalWidthDxa - halfW;

  const leftCellContent = [
    wPara(leftTitle, { align: 'center', bold: true, size: 11, spaceBefore: 120, spaceAfter: 20 }),
    wPara(leftSub || '(Ký, ghi rõ họ tên và đóng dấu)', { align: 'center', italic: true, size: 10.5, spaceBefore: 0, spaceAfter: 600 }),
    wPara('', { align: 'center', size: 11, spaceBefore: 240, spaceAfter: 20 })
  ].join('');

  const rightCellContent = [
    wPara(rightTitle, { align: 'center', bold: true, size: 11, spaceBefore: 120, spaceAfter: 20 }),
    wPara(rightSub || '(Ký, ghi rõ họ tên)', { align: 'center', italic: true, size: 10.5, spaceBefore: 0, spaceAfter: 600 }),
    wPara(signerName || '', { align: 'center', bold: true, size: 11, spaceBefore: 240, spaceAfter: 20 })
  ].join('');

  return wTable(
    [halfW, rightW],
    [wRow([wCell(leftCellContent, halfW, { vAlign: 'top' }), wCell(rightCellContent, rightW, { vAlign: 'top' })])],
    { noBorders: true }
  );
}

function wrapDocxPackage(bodyXml, pageMarginsDxa) {
  // A4 Landscape: 29.7 cm (16838 dxa) x 21.0 cm (11906 dxa)
  const sectPr = `<w:sectPr>
    <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
    <w:pgMar w:top="${pageMarginsDxa.top}" w:right="${pageMarginsDxa.right}" w:bottom="${pageMarginsDxa.bottom}" w:left="${pageMarginsDxa.left}" w:header="708" w:footer="708" w:gutter="0"/>
  </w:sectPr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXml}
    ${sectPr}
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="22"/><w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZipBuffer({
    '[Content_Types].xml': contentTypesXml,
    '_rels/.rels': relsXml,
    'word/document.xml': documentXml,
    'word/styles.xml': stylesXml,
    'word/_rels/document.xml.rels': docRelsXml
  });
}

// ======================================================================
// 6. GENERATE MẪU SỐ 02 (A4 NGANG, 10 CỘT = 27,16 CM, LỀ 1,27 CM)
// ======================================================================
function buildMau02Docx(computed) {
  const colWidthsCm = [1.00, 5.50, 2.75, 3.76, 6.00, 1.45, 2.65, 1.75, 1.25, 1.05];
  const colWidths = colWidthsCm.map(cm);
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  const p = computed.person;

  const headers = [
    'TT',
    'Nhiệm vụ theo quý',
    'Cấp trình',
    'Độ khó, mới, phức tạp; phạm vi tác động',
    'Sản phẩm và yêu cầu đầu ra',
    'Số lượng',
    'Tiến độ hoàn thành',
    'Ghi chú',
    'Điểm CV',
    'Hệ số quy đổi'
  ];

  const tableRows = [];
  tableRows.push(
    wRow(
      headers.map((h, i) => wCell(h, colWidths[i], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' })),
      { isHeader: true }
    )
  );

  for (const axis of computed.axes) {
    tableRows.push(
      wRow([
        wCell(`${axis.code}. ${axis.title}`, totalW, {
          gridSpan: 10,
          align: 'left',
          bold: true,
          size: 10.5,
          shading: 'F4F6F9'
        })
      ])
    );

    if (axis.tasks.length === 0) {
      tableRows.push(
        wRow([
          wCell('Không phát sinh nhiệm vụ cụ thể trong kỳ', totalW, {
            gridSpan: 10,
            align: 'center',
            italic: true,
            size: 10,
            color: '666666'
          })
        ])
      );
    } else {
      for (const t of axis.tasks) {
        tableRows.push(
          wRow([
            wCell(t.tt, colWidths[0], { align: 'center', size: 10 }),
            wCell(t.nhiem_vu, colWidths[1], { align: 'left', size: 10 }),
            wCell(t.cap_trinh, colWidths[2], { align: 'left', size: 10 }),
            wCell(t.do_kho, colWidths[3], { align: 'left', size: 10 }),
            wCell(t.san_pham, colWidths[4], { align: 'left', size: 10 }),
            wCell(String(t.so_luong), colWidths[5], { align: 'center', size: 10 }),
            wCell(t.tien_do, colWidths[6], { align: 'center', size: 10 }),
            wCell(t.ghi_chu, colWidths[7], { align: 'left', size: 10 }),
            wCell(String(t.diem_cv), colWidths[8], { align: 'center', bold: true, size: 10 }),
            wCell(fmtVi(t.he_so, 2), colWidths[9], { align: 'center', bold: true, size: 10 })
          ])
        );
      }
    }
  }

  const body = [
    buildNationalHeaderTable(totalW, p, 'Mẫu số 02'),
    wPara('BẢNG DANH MỤC SẢN PHẨM/CÔNG VIỆC CỤ THỂ', { align: 'center', bold: true, size: 13.5, spaceBefore: 120, spaceAfter: 30 }),
    wPara(`(${p.ky_danh_gia})`, { align: 'center', italic: true, size: 11.5, spaceBefore: 0, spaceAfter: 100 }),
    wPara([
      wRun('Họ và tên: ', { bold: true, size: 11 }),
      wRun(`${p.ho_ten}   |   `, { size: 11 }),
      wRun('Chức vụ: ', { bold: true, size: 11 }),
      wRun(`${p.chuc_vu_chinh_quyen}   |   `, { size: 11 }),
      wRun('Đơn vị công tác: ', { bold: true, size: 11 }),
      wRun(p.don_vi, { size: 11 })
    ], { align: 'left', spaceBefore: 20, spaceAfter: 100 }),
    wTable(colWidths, tableRows),
    wPara('', { spaceBefore: 60, spaceAfter: 0 }),
    buildSignatureTable(
      totalW,
      'XÁC NHẬN CỦA LÃNH ĐẠO ĐƠN VỊ',
      '(Ký, ghi rõ họ tên và đóng dấu)',
      'NGƯỜI LẬP DANH MỤC',
      '(Ký, ghi rõ họ tên)',
      p.ho_ten
    )
  ].join('\n');

  const m = cm(1.27);
  return wrapDocxPackage(body, { top: m, right: m, bottom: m, left: m });
}

// ======================================================================
// 7. GENERATE MẪU SỐ 3.1 (A4 NGANG, 15 CỘT = 27,70 CM, L/R 1,00 CM, T/B 1,02 CM)
// ======================================================================
function buildMau31Docx(computed) {
  const colWidthsCm = [5.80, 4.70, 1.00, 1.70, 1.25, 1.30, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 2.75];
  const colWidths = colWidthsCm.map(cm);
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  const p = computed.person;

  const tableRows = [];

  // Header Tier 1 (vMerge restart for cols 0..5 & 14; gridSpan=2 for A, B, C, D)
  tableRows.push(
    wRow([
      wCell('Nhiệm vụ', colWidths[0], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' }),
      wCell('Sản phẩm', colWidths[1], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' }),
      wCell('SL', colWidths[2], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' }),
      wCell('Tiến độ', colWidths[3], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' }),
      wCell('Hệ số quy đổi', colWidths[4], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' }),
      wCell('SL quy đổi', colWidths[5], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' }),
      wCell('A - KPI (Số lượng)', colWidths[6] + colWidths[7], { align: 'center', bold: true, size: 9, shading: 'E9EEF5', gridSpan: 2 }),
      wCell('B - KPI (Chất lượng)', colWidths[8] + colWidths[9], { align: 'center', bold: true, size: 9, shading: 'E9EEF5', gridSpan: 2 }),
      wCell('C - KPI (Tiến độ)', colWidths[10] + colWidths[11], { align: 'center', bold: true, size: 9, shading: 'E9EEF5', gridSpan: 2 }),
      wCell('D - LĐ, chỉ đạo, ĐH', colWidths[12] + colWidths[13], { align: 'center', bold: true, size: 9, shading: 'E9EEF5', gridSpan: 2 }),
      wCell('Ghi chú', colWidths[14], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5', vMerge: 'restart' })
    ], { isHeader: true })
  );

  // Header Tier 2
  tableRows.push(
    wRow([
      wCell('', colWidths[0], { shading: 'E9EEF5', vMerge: 'continue' }),
      wCell('', colWidths[1], { shading: 'E9EEF5', vMerge: 'continue' }),
      wCell('', colWidths[2], { shading: 'E9EEF5', vMerge: 'continue' }),
      wCell('', colWidths[3], { shading: 'E9EEF5', vMerge: 'continue' }),
      wCell('', colWidths[4], { shading: 'E9EEF5', vMerge: 'continue' }),
      wCell('', colWidths[5], { shading: 'E9EEF5', vMerge: 'continue' }),
      wCell('Thực tế', colWidths[6], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Quy đổi', colWidths[7], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Thực tế', colWidths[8], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Quy đổi', colWidths[9], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Thực tế', colWidths[10], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Quy đổi', colWidths[11], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Thực tế', colWidths[12], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('Quy đổi', colWidths[13], { align: 'center', bold: true, size: 8.5, shading: 'E9EEF5' }),
      wCell('', colWidths[14], { shading: 'E9EEF5', vMerge: 'continue' })
    ], { isHeader: true })
  );

  // Header Tier 3: (1) -> (15)
  tableRows.push(
    wRow(
      colWidths.map((w, idx) => wCell(`(${idx + 1})`, w, { align: 'center', italic: true, bold: true, size: 8.5, shading: 'F1F5F9' })),
      { isHeader: true }
    )
  );

  for (const axis of computed.axes) {
    // Axis header merged 15 columns
    tableRows.push(
      wRow([
        wCell(`${axis.code}. ${axis.title} (Tối đa ${axis.maxPoints} điểm)`, totalW, {
          gridSpan: 15,
          align: 'left',
          bold: true,
          size: 9.5,
          shading: 'F4F6F9'
        })
      ])
    );

    if (axis.tasks.length === 0) {
      tableRows.push(
        wRow([
          wCell('Không phát sinh đầu việc trong trục này', totalW, {
            gridSpan: 15,
            align: 'center',
            italic: true,
            size: 9,
            color: '666666'
          })
        ])
      );
    } else {
      for (const t of axis.tasks) {
        tableRows.push(
          wRow([
            wCell(`${t.tt}. ${t.nhiem_vu}`, colWidths[0], { align: 'left', size: 9 }),
            wCell(t.san_pham, colWidths[1], { align: 'left', size: 9 }),
            wCell(String(t.col3), colWidths[2], { align: 'center', size: 9 }),
            wCell(t.tien_do, colWidths[3], { align: 'center', size: 8.5 }),
            wCell(fmtVi(t.col5, 2), colWidths[4], { align: 'center', size: 9 }),
            wCell(fmtVi(t.col6, 2), colWidths[5], { align: 'center', size: 9 }),
            wCell(`${fmtVi(t.col7, 0)}%`, colWidths[6], { align: 'center', size: 8.5 }),
            wCell(fmtVi(t.col8, 2), colWidths[7], { align: 'center', size: 9 }),
            wCell(`${fmtVi(t.col9, 0)}%`, colWidths[8], { align: 'center', size: 8.5 }),
            wCell(fmtVi(t.col10, 2), colWidths[9], { align: 'center', size: 9 }),
            wCell(`${fmtVi(t.col11, 0)}%`, colWidths[10], { align: 'center', size: 8.5 }),
            wCell(fmtVi(t.col12, 2), colWidths[11], { align: 'center', size: 9 }),
            wCell(`${fmtVi(t.col13, 0)}%`, colWidths[12], { align: 'center', size: 8.5 }),
            wCell(fmtVi(t.col14, 2), colWidths[13], { align: 'center', size: 9 }),
            wCell(t.ghi_chu, colWidths[14], { align: 'left', size: 8.5 })
          ])
        );
      }
    }

    // CỘNG TRỤC row
    const mergedFirst2W = colWidths[0] + colWidths[1];
    tableRows.push(
      wRow([
        wCell(`CỘNG TRỤC ${axis.index}`, mergedFirst2W, { gridSpan: 2, align: 'right', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell(String(axis.sumCol3), colWidths[2], { align: 'center', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell('', colWidths[3], { shading: 'F8FAFC' }),
        wCell('', colWidths[4], { shading: 'F8FAFC' }),
        wCell(fmtVi(axis.sumCol6, 2), colWidths[5], { align: 'center', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell(fmtPct(axis.ratioA), colWidths[6], { align: 'center', bold: true, size: 8.5, shading: 'F8FAFC' }),
        wCell(fmtVi(axis.sumCol8, 2), colWidths[7], { align: 'center', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell(fmtPct(axis.ratioB), colWidths[8], { align: 'center', bold: true, size: 8.5, shading: 'F8FAFC' }),
        wCell(fmtVi(axis.sumCol10, 2), colWidths[9], { align: 'center', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell(fmtPct(axis.ratioC), colWidths[10], { align: 'center', bold: true, size: 8.5, shading: 'F8FAFC' }),
        wCell(fmtVi(axis.sumCol12, 2), colWidths[11], { align: 'center', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell(fmtPct(axis.ratioD), colWidths[12], { align: 'center', bold: true, size: 8.5, shading: 'F8FAFC' }),
        wCell(fmtVi(axis.sumCol14, 2), colWidths[13], { align: 'center', bold: true, size: 9, shading: 'F8FAFC' }),
        wCell(`KPI: ${fmtPct(axis.kpiRatio)} (${fmtVi(axis.achievedPoints, 2)}/${axis.maxPoints}đ)`, colWidths[14], { align: 'center', bold: true, size: 8.5, shading: 'F8FAFC', color: '1D4ED8' })
      ])
    );
  }

  // TỔNG CỘNG row
  const gt = computed.grandTotals;
  const mergedFirst2W = colWidths[0] + colWidths[1];
  tableRows.push(
    wRow([
      wCell('TỔNG CỘNG TOÀN BẢNG (6 TRỤC)', mergedFirst2W, { gridSpan: 2, align: 'right', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell(String(gt.col3), colWidths[2], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell('', colWidths[3], { shading: 'E2E8F0' }),
      wCell('', colWidths[4], { shading: 'E2E8F0' }),
      wCell(fmtVi(gt.col6, 2), colWidths[5], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell(fmtPct(gt.ratioA), colWidths[6], { align: 'center', bold: true, size: 9, shading: 'E2E8F0' }),
      wCell(fmtVi(gt.col8, 2), colWidths[7], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell(fmtPct(gt.ratioB), colWidths[8], { align: 'center', bold: true, size: 9, shading: 'E2E8F0' }),
      wCell(fmtVi(gt.col10, 2), colWidths[9], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell(fmtPct(gt.ratioC), colWidths[10], { align: 'center', bold: true, size: 9, shading: 'E2E8F0' }),
      wCell(fmtVi(gt.col12, 2), colWidths[11], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell(fmtPct(gt.ratioD), colWidths[12], { align: 'center', bold: true, size: 9, shading: 'E2E8F0' }),
      wCell(fmtVi(gt.col14, 2), colWidths[13], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' }),
      wCell(`Phần B: ${fmtVi(computed.totalPartB, 2)}/70đ`, colWidths[14], { align: 'center', bold: true, size: 9, shading: 'E2E8F0', color: 'B91C1C' })
    ])
  );

  const axisDetailText = computed.axes
    .map(a => `Trục ${a.index}: ${fmtPct(a.kpiRatio)} × ${a.maxPoints} = ${fmtVi(a.achievedPoints, 2)}đ`)
    .join('; ');

  const summaryBlock = [
    wPara('TỔNG HỢP KẾT QUẢ CHẤM ĐIỂM KPI:', { bold: true, size: 11, spaceBefore: 120, spaceAfter: 30 }),
    wPara(`- Tỷ lệ hoàn thành chung các tiêu chí: A = ${fmtPct(gt.ratioA)}; B = ${fmtPct(gt.ratioB)}; C = ${fmtPct(gt.ratioC)}; D = ${fmtPct(gt.ratioD)} => KPI chung = (A + B + C + D)/4 = ${fmtPct(gt.kpiRatio)}.`, { size: 10.5 }),
    wPara(`- Chi tiết điểm 06 Trục (Phần B): ${axisDetailText}.`, { size: 10.5 }),
    wPara(`- Tổng điểm Phần B (Kết quả thực hiện nhiệm vụ): ${fmtVi(computed.totalPartB, 2)} / 70,00 điểm.`, { bold: true, size: 10.5 }),
    wPara(`- Tổng điểm Phần A (Nhóm tiêu chí chung): ${fmtVi(computed.totalPartA, 2)} / 30,00 điểm.`, { bold: true, size: 10.5 }),
    wPara(`- TỔNG ĐIỂM TỰ ĐÁNH GIÁ (A + B): ${fmtVi(computed.totalScore, 2)} / 100,00 điểm — Tự đề xuất xếp loại: ${computed.classification}.`, { bold: true, size: 11, color: '1E3A8A', spaceAfter: 80 })
  ].join('\n');

  const sigRight = wTable(
    [Math.round(totalW * 0.55), totalW - Math.round(totalW * 0.55)],
    [
      wRow([
        wCell('', Math.round(totalW * 0.55)),
        wCell(
          [
            wPara('NGƯỜI TỰ ĐÁNH GIÁ, CHẤM ĐIỂM', { align: 'center', bold: true, size: 11, spaceBefore: 60, spaceAfter: 20 }),
            wPara('(Ký, ghi rõ họ tên)', { align: 'center', italic: true, size: 10.5, spaceBefore: 0, spaceAfter: 560 }),
            wPara(p.ho_ten, { align: 'center', bold: true, size: 11, spaceBefore: 200, spaceAfter: 20 })
          ].join(''),
          totalW - Math.round(totalW * 0.55)
        )
      ])
    ],
    { noBorders: true }
  );

  const body = [
    buildNationalHeaderTable(totalW, p, 'Mẫu số 3.1'),
    wPara('BẢNG CHẤM ĐIỂM KPI CỦA CÁ NHÂN', { align: 'center', bold: true, size: 13.5, spaceBefore: 100, spaceAfter: 20 }),
    wPara(`(${p.ky_danh_gia})`, { align: 'center', italic: true, size: 11, spaceBefore: 0, spaceAfter: 80 }),
    wPara([
      wRun('Họ và tên: ', { bold: true, size: 10.5 }),
      wRun(`${p.ho_ten}   |   `, { size: 10.5 }),
      wRun('Chức vụ: ', { bold: true, size: 10.5 }),
      wRun(`${p.chuc_vu_chinh_quyen}   |   `, { size: 10.5 }),
      wRun('Đơn vị: ', { bold: true, size: 10.5 }),
      wRun(p.don_vi, { size: 10.5 })
    ], { spaceBefore: 10, spaceAfter: 80 }),
    wTable(colWidths, tableRows),
    summaryBlock,
    sigRight
  ].join('\n');

  return wrapDocxPackage(body, { top: cm(1.02), right: cm(1.00), bottom: cm(1.02), left: cm(1.00) });
}

// ======================================================================
// 8. GENERATE MẪU SỐ 3.2 (A4 NGANG, LỀ 1,50 CM, VÙNG IN = 26,70 CM)
// ======================================================================
function buildMau32Docx(computed) {
  const colsACm = [1.20, 16.50, 1.80, 1.80, 1.60, 1.60, 2.20]; // 26.70 cm
  const colsA = colsACm.map(cm);
  const totalW = colsA.reduce((a, b) => a + b, 0);

  const colsBCm = [1.00, 4.20, 7.60, 7.60, 1.40, 1.40, 1.50, 2.00]; // 26.70 cm
  const colsB = colsBCm.map(cm);
  const p = computed.person;

  // Bảng Phần A
  const rowsA = [
    wRow([
      wCell('TT', colsA[0], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' }),
      wCell('Tiêu chí / Nội dung đánh giá', colsA[1], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' }),
      wCell('Đảm bảo (X)', colsA[2], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Không đảm bảo', colsA[3], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Điểm tối đa', colsA[4], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Điểm đạt', colsA[5], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Ghi chú', colsA[6], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' })
    ], { isHeader: true })
  ];

  for (const g of computed.partAGroups) {
    rowsA.push(
      wRow([
        wCell(g.code, colsA[0], { align: 'center', bold: true, size: 10, shading: 'F4F6F9' }),
        wCell(g.title, colsA[1], { align: 'left', bold: true, size: 10, shading: 'F4F6F9' }),
        wCell('', colsA[2], { shading: 'F4F6F9' }),
        wCell('', colsA[3], { shading: 'F4F6F9' }),
        wCell(fmtVi(g.maxPoints, 2), colsA[4], { align: 'center', bold: true, size: 10, shading: 'F4F6F9' }),
        wCell(fmtVi(g.achieved, 2), colsA[5], { align: 'center', bold: true, size: 10, shading: 'F4F6F9' }),
        wCell('', colsA[6], { shading: 'F4F6F9' })
      ])
    );
    for (const it of g.items) {
      rowsA.push(
        wRow([
          wCell(it.code, colsA[0], { align: 'center', size: 10 }),
          wCell(it.text, colsA[1], { align: 'left', size: 10 }),
          wCell(it.ensured ? 'X' : '', colsA[2], { align: 'center', bold: true, size: 10 }),
          wCell(it.ensured ? '' : 'X', colsA[3], { align: 'center', bold: true, size: 10 }),
          wCell(fmtVi(it.maxPoints, 2), colsA[4], { align: 'center', size: 10 }),
          wCell(fmtVi(it.achieved, 2), colsA[5], { align: 'center', size: 10 }),
          wCell(it.note, colsA[6], { align: 'left', italic: true, size: 9.5 })
        ])
      );
    }
  }

  rowsA.push(
    wRow([
      wCell('TỔNG CỘNG PHẦN A (NHÓM TIÊU CHÍ CHUNG)', colsA[0] + colsA[1] + colsA[2] + colsA[3], { gridSpan: 4, align: 'right', bold: true, size: 10.5, shading: 'E2E8F0' }),
      wCell('30,00', colsA[4], { align: 'center', bold: true, size: 10.5, shading: 'E2E8F0' }),
      wCell(fmtVi(computed.totalPartA, 2), colsA[5], { align: 'center', bold: true, size: 10.5, shading: 'E2E8F0', color: '1D4ED8' }),
      wCell('', colsA[6], { shading: 'E2E8F0' })
    ])
  );

  // Bảng Phần B
  const rowsB = [
    wRow([
      wCell('TT', colsB[0], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' }),
      wCell('Trục công việc', colsB[1], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' }),
      wCell('Mục tiêu, nhiệm vụ đề ra', colsB[2], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' }),
      wCell('Kết quả sản phẩm thực tế', colsB[3], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' }),
      wCell('KPI (%)', colsB[4], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Điểm tối đa', colsB[5], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Điểm đạt', colsB[6], { align: 'center', bold: true, size: 9.5, shading: 'E9EEF5' }),
      wCell('Ghi chú', colsB[7], { align: 'center', bold: true, size: 10, shading: 'E9EEF5' })
    ], { isHeader: true })
  ];

  for (const axis of computed.axes) {
    const taskLines = axis.tasks.length > 0
      ? axis.tasks.map((t, i) => `- ${t.nhiem_vu}`).join('\n')
      : '- Thực hiện nhiệm vụ thường xuyên theo phân công của cơ quan, đơn vị.';
    const prodLines = axis.tasks.length > 0
      ? axis.tasks.map((t, i) => `- ${t.san_pham} (${t.tien_do})`).join('\n')
      : `- Đạt tỷ lệ KPI ${fmtPct(axis.kpiRatio)} theo đánh giá tại Mẫu số 3.1.`;

    rowsB.push(
      wRow([
        wCell(String(axis.index), colsB[0], { align: 'center', bold: true, size: 10 }),
        wCell(`Trục ${axis.index}: ${axis.shortTitle}`, colsB[1], { align: 'left', bold: true, size: 9.5 }),
        wCell(taskLines, colsB[2], { align: 'left', size: 9.5 }),
        wCell(prodLines, colsB[3], { align: 'left', size: 9.5 }),
        wCell(fmtPct(axis.kpiRatio), colsB[4], { align: 'center', bold: true, size: 10 }),
        wCell(fmtVi(axis.maxPoints, 2), colsB[5], { align: 'center', size: 10 }),
        wCell(fmtVi(axis.achievedPoints, 2), colsB[6], { align: 'center', bold: true, size: 10 }),
        wCell(`Khớp Mẫu 3.1 (${axis.taskCount} việc)`, colsB[7], { align: 'left', size: 9 })
      ])
    );
  }

  rowsB.push(
    wRow([
      wCell('TỔNG CỘNG PHẦN B (06 TRỤC NHIỆM VỤ)', colsB[0] + colsB[1] + colsB[2] + colsB[3], { gridSpan: 4, align: 'right', bold: true, size: 10, shading: 'F1F5F9' }),
      wCell(fmtPct(computed.grandTotals.kpiRatio), colsB[4], { align: 'center', bold: true, size: 10, shading: 'F1F5F9' }),
      wCell('70,00', colsB[5], { align: 'center', bold: true, size: 10, shading: 'F1F5F9' }),
      wCell(fmtVi(computed.totalPartB, 2), colsB[6], { align: 'center', bold: true, size: 10, shading: 'F1F5F9', color: '1D4ED8' }),
      wCell('', colsB[7], { shading: 'F1F5F9' })
    ])
  );

  rowsB.push(
    wRow([
      wCell('TỔNG ĐIỂM TỰ ĐÁNH GIÁ (A + B)', colsB[0] + colsB[1] + colsB[2] + colsB[3] + colsB[4], { gridSpan: 5, align: 'right', bold: true, size: 11, shading: 'E2E8F0' }),
      wCell('100,00', colsB[5], { align: 'center', bold: true, size: 11, shading: 'E2E8F0' }),
      wCell(fmtVi(computed.totalScore, 2), colsB[6], { align: 'center', bold: true, size: 11, shading: 'E2E8F0', color: 'B91C1C' }),
      wCell(computed.classification, colsB[7], { align: 'center', bold: true, size: 9.5, shading: 'E2E8F0' })
    ])
  );

  const dotsLine = '................................................................................................................................................................................';

  const body = [
    buildNationalHeaderTable(totalW, p, 'Mẫu số 3.2'),
    wPara('BẢN TỰ ĐÁNH GIÁ, CHẤM ĐIỂM VÀ XẾP LOẠI CỦA CÁ NHÂN', { align: 'center', bold: true, size: 13.5, spaceBefore: 100, spaceAfter: 20 }),
    wPara(`(${p.ky_danh_gia})`, { align: 'center', italic: true, size: 11.5, spaceBefore: 0, spaceAfter: 100 }),
    wPara([wRun('1. Họ và tên: ', { bold: true, size: 11 }), wRun(`${p.ho_ten}          `, { size: 11 }), wRun('Ngày, tháng, năm sinh: ', { bold: true, size: 11 }), wRun(p.ngay_sinh, { size: 11 })]),
    wPara([wRun('2. Chức vụ Đảng: ', { bold: true, size: 11 }), wRun(`${p.chuc_vu_dang}          `, { size: 11 }), wRun('Chức vụ chính quyền: ', { bold: true, size: 11 }), wRun(p.chuc_vu_chinh_quyen, { size: 11 })]),
    wPara([wRun('3. Chức vụ đoàn thể: ', { bold: true, size: 11 }), wRun(`${p.chuc_vu_doan_the}          `, { size: 11 }), wRun('Đơn vị công tác: ', { bold: true, size: 11 }), wRun(p.don_vi, { size: 11 })]),
    wPara('I. TỰ ĐÁNH GIÁ, CHẤM ĐIỂM KẾT QUẢ THỰC HIỆN NHIỆM VỤ', { bold: true, size: 11.5, spaceBefore: 100, spaceAfter: 40 }),
    wPara('A. NHÓM TIÊU CHÍ CHUNG (Tối đa 30 điểm)', { bold: true, size: 11, spaceBefore: 40, spaceAfter: 40 }),
    wTable(colsA, rowsA),
    wPara('B. KẾT QUẢ THỰC HIỆN NHIỆM VỤ THEO 06 TRỤC (Tối đa 70 điểm - Đối khớp 100% Mẫu số 3.1)', { bold: true, size: 11, spaceBefore: 140, spaceAfter: 40 }),
    wTable(colsB, rowsB),
    wPara('II. TỰ ĐỀ XUẤT XẾP LOẠI CHẤT LƯỢNG', { bold: true, size: 11.5, spaceBefore: 120, spaceAfter: 40 }),
    wPara(`Căn cứ kết quả tự đánh giá, chấm điểm đạt ${fmtVi(computed.totalScore, 2)}/100 điểm (Phần A: ${fmtVi(computed.totalPartA, 2)}/30 điểm; Phần B: ${fmtVi(computed.totalPartB, 2)}/70 điểm), cá nhân tự đề xuất xếp loại chất lượng: ${computed.classification}.`, { size: 11, firstLine: 450 }),
    wPara('III. NHẬN XÉT, ĐÁNH GIÁ CỦA CẤP CÓ THẨM QUYỀN', { bold: true, size: 11.5, spaceBefore: 100, spaceAfter: 40 }),
    wPara(dotsLine, { size: 10.5, spaceBefore: 40, spaceAfter: 40 }),
    wPara(dotsLine, { size: 10.5, spaceBefore: 40, spaceAfter: 40 }),
    wPara(dotsLine, { size: 10.5, spaceBefore: 40, spaceAfter: 80 }),
    buildSignatureTable(
      totalW,
      'XÁC NHẬN CỦA LÃNH ĐẠO ĐƠN VỊ',
      '(Ký, ghi rõ họ tên và đóng dấu)',
      'CÁ NHÂN TỰ ĐÁNH GIÁ',
      '(Ký, ghi rõ họ tên)',
      p.ho_ten
    )
  ].join('\n');

  const m = cm(1.50);
  return wrapDocxPackage(body, { top: m, right: m, bottom: m, left: m });
}

function generateKpiDocxByTemplate(templateName, kpiData) {
  const computed = kpiData && kpiData.axes && kpiData.partAGroups
    ? kpiData
    : computeKpiDataset(kpiData || {});

  const cleanName = String(computed.person?.ho_ten || 'CaNhan')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'CaNhan';

  const tpl = String(templateName || '').toLowerCase().trim();
  if (tpl === 'mau02' || tpl === 'mau_02' || tpl === '02') {
    return {
      buffer: buildMau02Docx(computed),
      filename: `Mau_02_Danh_muc_san_pham_${cleanName}.docx`,
      label: 'Mẫu số 02 - Danh mục sản phẩm/công việc'
    };
  }
  if (tpl === 'mau31' || tpl === 'mau_31' || tpl === '3.1' || tpl === '31') {
    return {
      buffer: buildMau31Docx(computed),
      filename: `Mau_3.1_Bang_cham_diem_KPI_${cleanName}.docx`,
      label: 'Mẫu số 3.1 - Bảng chấm điểm KPI cá nhân'
    };
  }
  if (tpl === 'mau32' || tpl === 'mau_32' || tpl === '3.2' || tpl === '32') {
    return {
      buffer: buildMau32Docx(computed),
      filename: `Mau_3.2_Ban_tu_danh_gia_xep_loai_${cleanName}.docx`,
      label: 'Mẫu số 3.2 - Bản tự đánh giá, chấm điểm & xếp loại'
    };
  }
  throw new Error(`Không hỗ trợ biểu mẫu "${templateName}". Vui lòng chọn mau02, mau31 hoặc mau32.`);
}

// ======================================================================
// 9. REAL .DOCX BUFFER -> SCOPED A4 LANDSCAPE HTML PREVIEW RENDERER
// ======================================================================
function escHtml(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderRunXmlToHtml(runXml) {
  const rPrMatch = runXml.match(/<w:rPr[^>]*>([\s\S]*?)<\/w:rPr>/);
  const rPr = rPrMatch ? rPrMatch[1] : '';

  const styles = [];
  if (/<w:b\b(?![^>]*w:val="0")/.test(rPr)) styles.push('font-weight:700');
  if (/<w:i\b(?![^>]*w:val="0")/.test(rPr)) styles.push('font-style:italic');
  if (/<w:u\b(?![^>]*w:val="none")/.test(rPr)) styles.push('text-decoration:underline');

  const colorMatch = rPr.match(/<w:color\b[^>]*w:val="([0-9A-Fa-f]{6})"/);
  if (colorMatch && colorMatch[1].toLowerCase() !== '000000') {
    styles.push(`color:#${colorMatch[1]}`);
  }

  const szMatch = rPr.match(/<w:sz\b[^>]*w:val="(\d+)"/);
  if (szMatch) {
    const pt = parseInt(szMatch[1], 10) / 2;
    styles.push(`font-size:${pt}pt`);
  }

  // Extract <w:t> and <w:br/> in exact order
  const parts = runXml.match(/<w:br\b[^>]*\/>|<w:t\b[^>]*>[\s\S]*?<\/w:t>/g) || [];
  let inner = '';
  for (const part of parts) {
    if (part.startsWith('<w:br')) {
      inner += '<br/>';
    } else {
      const txt = decodeXmlEntities(part.replace(/<[^>]+>/g, ''));
      inner += escHtml(txt);
    }
  }
  if (!inner) return '';
  return styles.length > 0 ? `<span style="${styles.join(';')}">${inner}</span>` : inner;
}

function renderParaXmlToHtml(paraXml, inTable = false) {
  const pPrMatch = paraXml.match(/<w:pPr[^>]*>([\s\S]*?)<\/w:pPr>/);
  const pPr = pPrMatch ? pPrMatch[1] : '';

  const styles = ['margin:0', 'line-height:1.3'];
  const jcMatch = pPr.match(/<w:jc\b[^>]*w:val="([^"]+)"/);
  if (jcMatch) {
    const alignMap = { left: 'left', center: 'center', right: 'right', both: 'justify' };
    if (alignMap[jcMatch[1]]) styles.push(`text-align:${alignMap[jcMatch[1]]}`);
  }

  const spMatch = pPr.match(/<w:spacing\b[^>]*>/);
  if (spMatch) {
    const beforeM = spMatch[0].match(/w:before="(\d+)"/);
    const afterM = spMatch[0].match(/w:after="(\d+)"/);
    if (beforeM && !inTable) {
      const pt = Math.min(24, Math.round((parseInt(beforeM[1], 10) / 20) * 10) / 10);
      if (pt > 0) styles.push(`margin-top:${pt}pt`);
    }
    if (afterM && !inTable) {
      const pt = Math.min(36, Math.round((parseInt(afterM[1], 10) / 20) * 10) / 10);
      if (pt > 0) styles.push(`margin-bottom:${pt}pt`);
    }
  }

  const indMatch = pPr.match(/<w:ind\b[^>]*w:firstLine="(\d+)"/);
  if (indMatch) {
    const pt = Math.round((parseInt(indMatch[1], 10) / 20) * 10) / 10;
    styles.push(`text-indent:${pt}pt`);
  }

  const runs = paraXml.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
  const inner = runs.map(renderRunXmlToHtml).join('');
  return `<p style="${styles.join(';')}">${inner || '&nbsp;'}</p>`;
}

function renderTableXmlToHtml(tblXml) {
  const tblPrMatch = tblXml.match(/<w:tblPr[^>]*>([\s\S]*?)<\/w:tblPr>/);
  const tblPr = tblPrMatch ? tblPrMatch[1] : '';
  const isBorderless = /<w:top\b[^>]*w:val="none"/.test(tblPr);

  const gridCols = (tblXml.match(/<w:gridCol\b[^>]*w:w="(\d+)"/g) || []).map(tag => {
    const m = tag.match(/w:w="(\d+)"/);
    return m ? parseInt(m[1], 10) : 1000;
  });
  const totalGridW = gridCols.reduce((a, b) => a + b, 0) || 1;
  const colPcts = gridCols.map(w => ((w / totalGridW) * 100).toFixed(3));

  // Parse all rows and cells into a logical matrix to resolve vMerge -> rowspan accurately
  const trList = tblXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
  const parsedRows = [];

  for (const trXml of trList) {
    const isHeaderRow = /<w:tblHeader\b/.test(trXml);
    const tcList = trXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
    const cells = [];
    let colCursor = 0;

    for (const tcXml of tcList) {
      const tcPrMatch = tcXml.match(/<w:tcPr[^>]*>([\s\S]*?)<\/w:tcPr>/);
      const tcPr = tcPrMatch ? tcPrMatch[1] : '';

      const spanMatch = tcPr.match(/<w:gridSpan\b[^>]*w:val="(\d+)"/);
      const colspan = spanMatch ? parseInt(spanMatch[1], 10) : 1;

      let vMerge = null;
      if (/<w:vMerge\b[^>]*w:val="restart"/.test(tcPr)) vMerge = 'restart';
      else if (/<w:vMerge\b/.test(tcPr)) vMerge = 'continue';

      const shdMatch = tcPr.match(/<w:shd\b[^>]*w:fill="([0-9A-Fa-f]{6})"/);
      const bg = shdMatch ? `#${shdMatch[1]}` : '';

      const vAlignMatch = tcPr.match(/<w:vAlign\b[^>]*w:val="([^"]+)"/);
      const vAlign = vAlignMatch ? vAlignMatch[1] : 'middle';

      const ps = tcXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
      const htmlContent = ps.map(p => renderParaXmlToHtml(p, true)).join('');

      cells.push({
        colStart: colCursor,
        colspan,
        rowspan: 1,
        vMerge,
        skip: false,
        bg,
        vAlign,
        isHeaderRow,
        htmlContent
      });
      colCursor += colspan;
    }

    parsedRows.push({ isHeaderRow, cells });
  }

  // Resolve vertical merges (vMerge) into HTML rowspan
  for (let r = 0; r < parsedRows.length; r++) {
    for (const cell of parsedRows[r].cells) {
      if (cell.vMerge === 'restart') {
        let span = 1;
        for (let r2 = r + 1; r2 < parsedRows.length; r2++) {
          const below = parsedRows[r2].cells.find(c => c.colStart === cell.colStart);
          if (below && below.vMerge === 'continue') {
            below.skip = true;
            span++;
          } else {
            break;
          }
        }
        cell.rowspan = span;
      }
    }
  }

  const colgroup = colPcts.length > 0
    ? `<colgroup>${colPcts.map(pct => `<col style="width:${pct}%"/>`).join('')}</colgroup>`
    : '';

  const tableClass = isBorderless ? 'kpi-docx-tbl kpi-docx-tbl-plain' : 'kpi-docx-tbl kpi-docx-tbl-grid';
  const rowsHtml = parsedRows.map(row => {
    const tds = row.cells
      .filter(c => !c.skip)
      .map(c => {
        const tag = row.isHeaderRow && !isBorderless ? 'th' : 'td';
        const attrs = [];
        if (c.colspan > 1) attrs.push(`colspan="${c.colspan}"`);
        if (c.rowspan > 1) attrs.push(`rowspan="${c.rowspan}"`);
        const cellStyles = [`vertical-align:${c.vAlign === 'top' ? 'top' : (c.vAlign === 'bottom' ? 'bottom' : 'middle')}`];
        if (c.bg) cellStyles.push(`background-color:${c.bg}`);
        attrs.push(`style="${cellStyles.join(';')}"`);
        return `<${tag} ${attrs.join(' ')}>${c.htmlContent}</${tag}>`;
      })
      .join('');
    return `<tr>${tds}</tr>`;
  }).join('');

  return `<table class="${tableClass}">${colgroup}<tbody>${rowsHtml}</tbody></table>`;
}

function convertDocxBufferToHtml(buffer) {
  const entries = readZipEntries(buffer);
  const docBuf = entries['word/document.xml'];
  if (!docBuf) {
    throw new Error('Không đọc được nội dung word/document.xml từ tệp .docx');
  }
  const xml = docBuf.toString('utf8');
  const bodyMatch = xml.match(/<w:body[^>]*>([\s\S]*?)<\/w:body>/);
  const body = bodyMatch ? bodyMatch[1] : xml;

  // Match top-level <w:tbl> and <w:p> (tables are matched completely before standalone paragraphs)
  const tokens = body.match(/<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g) || [];
  const blocks = tokens.map(tok => tok.startsWith('<w:tbl') ? renderTableXmlToHtml(tok) : renderParaXmlToHtml(tok, false));

  return `<div class="kpi-docx-sheet">${blocks.join('\n')}</div>`;
}

function generateKpiPreviewHtml(templateName, kpiData) {
  const { buffer, filename, label } = generateKpiDocxByTemplate(templateName, kpiData);
  const html = convertDocxBufferToHtml(buffer);
  return {
    template: String(templateName || '').toLowerCase().trim(),
    filename,
    label,
    orientation: 'landscape',
    size: buffer.length,
    html
  };
}

module.exports = {
  AXES_CONFIG,
  PART_A_GROUPS,
  fmtVi,
  fmtPct,
  classifyScore,
  solveAxisRatios,
  computeKpiDataset,
  extractDocxText,
  extractSpreadsheetText,
  buildMau02Docx,
  buildMau31Docx,
  buildMau32Docx,
  generateKpiDocxByTemplate,
  convertDocxBufferToHtml,
  generateKpiPreviewHtml
};
