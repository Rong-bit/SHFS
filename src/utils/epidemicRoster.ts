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
  性別: 'gender',
  身分證: 'idNumber',
  身分證字號: 'idNumber',
  身分證號: 'idNumber',
  '身分證/居留證/護照字號': 'idNumber',
  證號: 'idNumber',
  證號類型: 'idType',
  出生日期: 'birthDate',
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
  聯絡人家用電話: 'contactHomePhone',
  家用電話: 'contactHomePhone',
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
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/？/g, '?')
    .replace(/\?$/, '');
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
  if (!text || text === '無') return text === '無' ? '' : '';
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
  if (text === '男' || text === 'M' || text === 'MALE' || text === '1') return '男';
  if (text === '女' || text === 'F' || text === 'FEMALE' || text === '2') return '女';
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
    const seatNo = (picked.seatNo || '').replace(/\.0$/, '').trim();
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
    const address = picked.addressFull
      ? splitTaiwanAddress(picked.addressFull)
      : {
          city: picked.addressCity || '',
          district: picked.addressDistrict || '',
          detail: picked.addressDetail || '',
        };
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
      contactMobile: (picked.contactMobile || '').replace(/\s+/g, ''),
      contactHomePhone: picked.contactHomePhone || '',
      addressCity: address.city,
      addressDistrict: address.district,
      addressDetail: address.detail,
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

/** 以班級＋座號更新既有學生，保留原 id；其餘新增。 */
export function mergeRoster(
  current: EpidemicStudent[],
  incoming: EpidemicStudent[]
): { students: EpidemicStudent[]; added: number; updated: number } {
  const next = current.map((s) => ({ ...s }));
  const indexByKey = new Map(next.map((s, i) => [rosterKey(s.className, s.seatNo), i]));
  let added = 0;
  let updated = 0;
  for (const row of incoming) {
    const key = rosterKey(row.className, row.seatNo);
    const at = indexByKey.get(key);
    if (at == null) {
      next.push(row);
      indexByKey.set(key, next.length - 1);
      added += 1;
      continue;
    }
    const prev = next[at];
    next[at] = { ...row, id: prev.id };
    updated += 1;
  }
  return { students: next, added, updated };
}
