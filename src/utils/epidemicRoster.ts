import * as XLSX from 'xlsx';
import {
  EpidemicIdType,
  EpidemicStudent,
  EpidemicYesNo,
  epidemicId,
  rosterKey,
} from './epidemicStore';

const HEADER_ALIASES: Record<string, keyof EpidemicStudent | 'addressFull'> = {
  班級: 'className',
  '班級(別)': 'className',
  班級名稱: 'className',
  班級別: 'className',
  座號: 'seatNo',
  姓名: 'name',
  學生姓名: 'name',
  性別: 'gender',
  身分證: 'idNumber',
  身份證: 'idNumber',
  身分證字號: 'idNumber',
  身份證字號: 'idNumber',
  身分證號: 'idNumber',
  '身分證/居留證/護照字號': 'idNumber',
  證號: 'idNumber',
  證號類型: 'idType',
  出生日期: 'birthDate',
  出生年月日: 'birthDate',
  生日: 'birthDate',
  '通訊地址-縣市': 'addressCity',
  縣市: 'addressCity',
  '通訊地址-行政區': 'addressDistrict',
  行政區: 'addressDistrict',
  鄉鎮市區: 'addressDistrict',
  '通訊地址-地址': 'addressDetail',
  地址: 'addressDetail',
  通訊地址: 'addressFull',
  聯絡人姓名: 'contactName',
  '聯絡人姓名(或填寫稱謂)': 'contactName',
  聯絡人: 'contactName',
  家長姓名: 'contactName',
  監護人: 'contactName',
  聯絡人手機號碼: 'contactMobile',
  聯絡人手機: 'contactMobile',
  手機: 'contactMobile',
  家長手機: 'contactMobile',
  學生行動電話: 'contactMobile',
  行動電話: 'contactMobile',
  學生手機: 'contactMobile',
  聯絡人家用電話: 'contactHomePhone',
  家用電話: 'contactHomePhone',
  戶籍電話: 'contactHomePhone',
  市話: 'contactHomePhone',
  聯絡電話: 'phone',
  是否就讀課後照顧班: 'afterSchool',
  '是否就讀課後照顧班？': 'afterSchool',
  就讀地點: 'afterSchoolPlace',
  校外機構名稱: 'offCampusOrg',
};

const CITIES = [
  '臺北市',
  '台北市',
  '新北市',
  '桃園市',
  '臺中市',
  '台中市',
  '臺南市',
  '台南市',
  '高雄市',
  '基隆市',
  '新竹市',
  '嘉義市',
  '新竹縣',
  '苗栗縣',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義縣',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '台東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
];

export interface RosterParseResult {
  students: EpidemicStudent[];
  errors: string[];
  updatedKeys: string[];
}

export function normRosterHeader(header: string): string {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/？/g, '?')
    .replace(/\?$/, '');
}

/** 座號去掉 Excel 的 .0，並把全形數字轉成半形。 */
export function normalizeSeatNo(value: string): string {
  return String(value || '')
    .trim()
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\.0$/, '');
}

export function unwrapExcelText(value: string): string {
  const text = String(value || '').trim();
  const quoted = text.match(/^="([\s\S]*)"$/);
  return (quoted ? quoted[1] : text).trim();
}

/** 轉成通報用的不補零日期，例如 2010/8/5 */
export function formatEpidemicDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}/${value.getMonth() + 1}/${value.getDate()}`;
  }
  const text = unwrapExcelText(String(value ?? '')).trim();
  if (!text || text === '無') return '';
  const adText = text.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})/);
  if (adText) return `${Number(adText[1])}/${Number(adText[2])}/${Number(adText[3])}`;
  const rocText = text.match(/^(?:民國)?\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})/);
  if (rocText) {
    const y = Number(rocText[1]);
    const year = y < 1911 ? y + 1911 : y;
    return `${year}/${Number(rocText[2])}/${Number(rocText[3])}`;
  }
  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) return `${Number(iso[1])}/${Number(iso[2])}/${Number(iso[3])}`;
  const roc = text.match(/^(\d{2,3})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (roc) {
    const y = Number(roc[1]);
    const year = y < 1911 ? y + 1911 : y;
    return `${year}/${Number(roc[2])}/${Number(roc[3])}`;
  }
  if (/^\d+(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial > 20000 && serial < 80000) {
      const utc = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      return `${utc.getUTCFullYear()}/${utc.getUTCMonth() + 1}/${utc.getUTCDate()}`;
    }
  }
  return text;
}

export function formatEpidemicGender(value: unknown): '男' | '女' | '' {
  const text = String(value ?? '').trim().toUpperCase();
  if (text === 'F' || text === 'FEMALE' || text === '2' || text.includes('女')) return '女';
  if (text === '男' || text === 'M' || text === 'MALE' || text === '1' || text.includes('男')) return '男';
  return '';
}

export function formatEpidemicIdType(value: unknown, idNumber: string): EpidemicIdType {
  const text = String(value ?? '').trim();
  if (text.includes('居留')) return '居留證';
  if (text.includes('護照')) return '護照';
  if (text === '無' || text.includes('無證')) return '無';
  if (text.includes('身分')) return '身分證';
  if (!idNumber) return '身分證';
  if (/^[A-Z]{2}\d+/i.test(idNumber)) return '居留證';
  return '身分證';
}

export function formatYesNo(value: unknown, fallback: EpidemicYesNo = '否'): EpidemicYesNo {
  const text = String(value ?? '').trim();
  if (text === '是' || text === 'Y' || text === 'y' || text === 'true') return '是';
  if (text === '否' || text === 'N' || text === 'n' || text === 'false') return '否';
  return fallback;
}

export function splitTaiwanAddress(raw: string): {
  city: string;
  district: string;
  detail: string;
} {
  const text = unwrapExcelText(raw).replace(/\s+/g, '');
  if (!text) return { city: '', district: '', detail: '' };
  const city = CITIES.find((name) => text.startsWith(name));
  if (!city) return { city: '', district: '', detail: text };
  const rest = text.slice(city.length);
  const districtMatch = rest.match(/^(.+?(?:區|鄉|鎮|市))/);
  if (!districtMatch) return { city, district: '', detail: rest };
  return {
    city,
    district: districtMatch[1],
    detail: rest.slice(districtMatch[1].length),
  };
}

/**
 * 名冊常在表頭前有標題列。找到含班級、座號、姓名的那一列，再轉成物件列。
 * 找不到回傳 null。
 */
export function matrixToRosterRecords(matrix: unknown[][]): Record<string, unknown>[] | null {
  let headerAt = -1;
  const limit = Math.min(matrix.length, 40);
  for (let i = 0; i < limit; i += 1) {
    const cells = (matrix[i] || []).map((cell) => normRosterHeader(String(cell ?? '')));
    const classIdx = cells.findIndex((cell) => cell.includes('班級') && cell.length <= 20);
    const seatIdx = cells.findIndex((cell) => cell.includes('座號') && cell.length <= 20);
    const nameIdx = cells.findIndex(
      (cell) =>
        (cell === '姓名' || cell === '學生姓名') &&
        !cell.includes('聯絡') &&
        !cell.includes('家長')
    );
    if (classIdx >= 0 && seatIdx >= 0 && nameIdx >= 0 && new Set([classIdx, seatIdx, nameIdx]).size === 3) {
      headerAt = i;
      break;
    }
  }
  if (headerAt < 0) return null;
  const headers = (matrix[headerAt] || []).map((cell) => String(cell ?? '').replace(/^\uFEFF/, '').trim());
  const rows: Record<string, unknown>[] = [];
  for (let r = headerAt + 1; r < matrix.length; r += 1) {
    const line = matrix[r] || [];
    if (line.every((cell) => String(cell ?? '').trim() === '')) continue;
    const record: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      if (!header) return;
      record[header] = line[index] ?? '';
    });
    rows.push(record);
  }
  return rows;
}

/** Excel 常把 09 開頭的手機存成數字，前導 0 會不見。 */
function normalizeMobile(value: string): string {
  const compact = value.replace(/[\s-]/g, '');
  if (/^9\d{8}$/.test(compact)) return `0${compact}`;
  return compact;
}

function cellText(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return formatEpidemicDate(value);
  return unwrapExcelText(String(value));
}

export function parseStudentRosterRows(rows: Record<string, unknown>[]): RosterParseResult {
  const errors: string[] = [];
  if (rows.length === 0) {
    return { students: [], errors: ['檔案沒有資料列。'], updatedKeys: [] };
  }
  const sample = rows[0];
  const headerMap = new Map<string, keyof EpidemicStudent | 'addressFull'>();
  for (const key of Object.keys(sample)) {
    const normalized = normRosterHeader(key).replace(/\?$/, '');
    const alias = HEADER_ALIASES[normalized] || HEADER_ALIASES[normRosterHeader(key)];
    if (alias) headerMap.set(key, alias);
  }
  const fields = new Set(headerMap.values());
  if (!fields.has('className') || !fields.has('name') || !fields.has('seatNo')) {
    return {
      students: [],
      errors: ['找不到必要欄位。請確認表頭含有班級、座號、姓名。'],
      updatedKeys: [],
    };
  }

  const students: EpidemicStudent[] = [];
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const picked: Partial<Record<keyof EpidemicStudent | 'addressFull', string>> = {};
    for (const [header, field] of headerMap) {
      picked[field] = cellText(row[header]);
    }
    const className = (picked.className || '').trim();
    const name = (picked.name || '').trim();
    const seatNo = normalizeSeatNo(picked.seatNo || '');
    if (!className && !name && !seatNo) return;
    if (!className || !name || !seatNo) {
      errors.push(`第 ${index + 2} 列缺少班級、座號或姓名，已略過。`);
      return;
    }
    const key = rosterKey(className, seatNo);
    if (seen.has(key)) {
      errors.push(`第 ${index + 2} 列與檔內相同班級座號重複（${className} ${seatNo}），已略過。`);
      return;
    }
    seen.add(key);
    const idNumber = (picked.idNumber || '').replace(/\s+/g, '').toUpperCase();
    let city = picked.addressCity || '';
    let district = picked.addressDistrict || '';
    let detail = picked.addressDetail || '';
    if (picked.addressFull) {
      const split = splitTaiwanAddress(picked.addressFull);
      city = split.city;
      district = split.district;
      detail = split.detail;
    } else if (!city && detail) {
      const split = splitTaiwanAddress(detail);
      if (split.city) {
        city = split.city;
        district = split.district || district;
        detail = split.detail;
      }
    }
    students.push({
      id: epidemicId('stu'),
      idType: formatEpidemicIdType(picked.idType, idNumber),
      idNumber,
      name,
      gender: formatEpidemicGender(picked.gender),
      birthDate: formatEpidemicDate(picked.birthDate),
      className,
      seatNo,
      contactName: picked.contactName || '',
      contactMobile: normalizeMobile(picked.contactMobile || ''),
      contactHomePhone: picked.contactHomePhone || '',
      addressCity: city,
      addressDistrict: district,
      addressDetail: detail,
      phone: picked.phone || '',
      afterSchool: formatYesNo(picked.afterSchool),
      afterSchoolPlace: picked.afterSchoolPlace || '',
      offCampusOrg: picked.offCampusOrg || '',
    });
  });

  if (students.length === 0 && errors.length === 0) {
    errors.push('沒有可匯入的學生。');
  }
  return { students, errors, updatedKeys: students.map((s) => rosterKey(s.className, s.seatNo)) };
}

/** 有身分證時以證號對人（換座號不會把填答指到別人）；否則以班級＋座號更新。 */
export function mergeRoster(
  current: EpidemicStudent[],
  incoming: EpidemicStudent[]
): { students: EpidemicStudent[]; added: number; updated: number } {
  const next = current.map((s) => ({ ...s }));
  const byIdNo = new Map<string, number>();
  const bySeat = new Map<string, number>();
  next.forEach((student, index) => {
    if (student.idNumber) byIdNo.set(student.idNumber, index);
    bySeat.set(rosterKey(student.className, student.seatNo), index);
  });
  let added = 0;
  let updated = 0;
  for (const row of incoming) {
    const at =
      (row.idNumber ? byIdNo.get(row.idNumber) : undefined) ??
      bySeat.get(rosterKey(row.className, row.seatNo));
    if (at == null) {
      next.push(row);
      const index = next.length - 1;
      if (row.idNumber) byIdNo.set(row.idNumber, index);
      bySeat.set(rosterKey(row.className, row.seatNo), index);
      added += 1;
      continue;
    }
    const prev = next[at];
    bySeat.delete(rosterKey(prev.className, prev.seatNo));
    const keep = (incomingValue: string, previousValue: string) =>
      incomingValue.trim() ? incomingValue : previousValue;
    next[at] = {
      ...row,
      id: prev.id,
      idType: row.idNumber ? row.idType : prev.idType,
      idNumber: keep(row.idNumber, prev.idNumber),
      gender: row.gender || prev.gender,
      birthDate: keep(row.birthDate, prev.birthDate),
      contactName: keep(row.contactName, prev.contactName),
      contactMobile: keep(row.contactMobile, prev.contactMobile),
      contactHomePhone: keep(row.contactHomePhone, prev.contactHomePhone),
      addressCity: keep(row.addressCity, prev.addressCity),
      addressDistrict: keep(row.addressDistrict, prev.addressDistrict),
      addressDetail: keep(row.addressDetail, prev.addressDetail),
      phone: keep(row.phone, prev.phone),
      afterSchoolPlace: keep(row.afterSchoolPlace, prev.afterSchoolPlace),
      offCampusOrg: keep(row.offCampusOrg, prev.offCampusOrg),
    };
    if (prev.idNumber && prev.idNumber !== next[at].idNumber) byIdNo.delete(prev.idNumber);
    if (next[at].idNumber) byIdNo.set(next[at].idNumber, at);
    bySeat.set(rosterKey(row.className, row.seatNo), at);
    updated += 1;
  }
  return { students: next, added, updated };
}

/** 與學校名冊相同的表頭。學號、血型不列入，匯入時不會讀取。 */
export const STUDENT_ROSTER_TEMPLATE_HEADERS = [
  '班級',
  '座號',
  '身份證',
  '姓名',
  '性別',
  '出生年月日',
  '學生行動電話',
  '家長姓名',
  '通訊地址',
  '戶籍電話',
] as const;

/**
 * 虛構範例，只寫在「填寫說明」供對照。
 * 不可放進「學生名冊」資料列：合併名冊不會刪除舊人，直接匯入會留下假資料。
 */
export const STUDENT_ROSTER_TEMPLATE_EXAMPLE = [
  '二年十一班',
  '1',
  'A123456789',
  '王小明',
  '男',
  '2010年8月5日',
  '0912000000',
  '王大明',
  '高雄市小港區平和路1號',
  '07-8012345',
] as const;

export function buildStudentRosterTemplateBook(): XLSX.WorkBook {
  // 只放表頭與一列空白，方便在 Excel 直接往下填；不要放可匯入的範例列。
  const rows = [
    [...STUDENT_ROSTER_TEMPLATE_HEADERS],
    STUDENT_ROSTER_TEMPLATE_HEADERS.map(() => ''),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [14, 8, 16, 12, 8, 16, 16, 12, 28, 14].map((wch) => ({ wch }));
  const exampleLine = STUDENT_ROSTER_TEMPLATE_HEADERS.map(
    (header, index) => `${header}=${STUDENT_ROSTER_TEMPLATE_EXAMPLE[index]}`
  ).join('；');
  const notes = XLSX.utils.aoa_to_sheet([
    ['學生名冊匯入說明'],
    ['請只在「學生名冊」工作表填寫。此說明頁不會被匯入。'],
    ['必填：班級、座號、姓名。'],
    ['身份證、性別、出生年月日、學生行動電話、家長姓名、通訊地址、戶籍電話會在匯出通報時補上，請盡量填。'],
    ['學號、血型不用填，系統不讀取。'],
    ['出生年月日可寫 2010年8月5日 或 2010/8/5。'],
    ['通訊地址請寫完整，例如高雄市小港區平和路1號。'],
    ['學生行動電話請保留開頭的 0。'],
    ['對照範例（請抄欄位意思到「學生名冊」，不要整列貼回去後直接匯入）：'],
    [exampleLine],
  ]);
  notes['!cols'] = [{ wch: 88 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, '學生名冊');
  XLSX.utils.book_append_sheet(book, notes, '填寫說明');
  return book;
}

export function downloadStudentRosterTemplate(): void {
  XLSX.writeFile(buildStudentRosterTemplateBook(), '學生名冊匯入範本.xlsx');
}

/** 多工作表時取學生最多者；同人數時優先「學生名冊」。 */
export function pickBestRosterParse(
  sheets: Array<{ name: string; matrix: unknown[][] }>
): RosterParseResult | null {
  let best: RosterParseResult | null = null;
  let bestName = '';
  let bestCount = -1;
  for (const { name, matrix } of sheets) {
    const rows = matrixToRosterRecords(matrix);
    if (!rows) continue;
    const parsed = parseStudentRosterRows(rows);
    const count = parsed.students.length;
    const betterCount = count > bestCount;
    const sameCountPreferRoster =
      count === bestCount && name === '學生名冊' && bestName !== '學生名冊';
    if (!best || betterCount || sameCountPreferRoster) {
      best = parsed;
      bestName = name;
      bestCount = count;
    }
  }
  return best;
}
