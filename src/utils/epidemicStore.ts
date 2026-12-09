/** 衛生組學生疫調：完整名冊只存本機，不進學生填寫頁。 */

export const EPIDEMIC_STORAGE_KEY = 'shfs_epidemic_v1';

export type EpidemicIdType = '身分證' | '居留證' | '護照' | '無';
export type EpidemicYesNo = '是' | '否';
export type EpidemicRapid = '陽性' | '陰性' | '未篩檢';

export interface EpidemicStudent {
  id: string;
  idType: EpidemicIdType;
  idNumber: string;
  name: string;
  gender: '男' | '女' | '';
  birthDate: string;
  className: string;
  seatNo: string;
  contactName: string;
  contactMobile: string;
  contactHomePhone: string;
  addressCity: string;
  addressDistrict: string;
  addressDetail: string;
  phone: string;
  afterSchool: EpidemicYesNo;
  afterSchoolPlace: string;
  offCampusOrg: string;
}

/** 單次疫調填答（不含身分證、地址、電話） */
export interface EpidemicReport {
  id: string;
  studentId: string;
  onsetDate: string;
  notifiedDate: string;
  symptoms: string[];
  soughtCare: EpidemicYesNo;
  careDate: string;
  careFacility: string;
  diagnosis: string;
  hospitalized: EpidemicYesNo;
  hospitalDate: string;
  hospitalStatus: string;
  fluRapid: EpidemicRapid;
  covidRapid: EpidemicRapid;
  antiviral: string;
  fluVaccineDate: string;
  covidVaccineDate: string;
  familySymptomatic: EpidemicYesNo;
  familyRelation: string;
  familyOnset: string;
  familySoughtCare: '' | EpidemicYesNo;
  familyFacility: string;
  familyDiagnosis: string;
  onLeave: EpidemicYesNo;
  leaveStart: string;
  leaveEnd: string;
  lastSchoolDate: string;
  note: string;
  afterSchool: EpidemicYesNo;
  afterSchoolPlace: string;
  offCampusOrg: string;
  submittedAt: number;
  source: 'staff' | 'student';
}

export interface EpidemicClassMeta {
  className: string;
  teacherCount: number;
}

export type EpidemicRemotePath = 'shfs_epidemic' | 'shfs_patrol_epidemic';

export interface EpidemicState {
  unitName: string;
  formToken: string;
  remotePath: EpidemicRemotePath | '';
  students: EpidemicStudent[];
  reports: EpidemicReport[];
  classMeta: EpidemicClassMeta[];
}

export const EPIDEMIC_SYMPTOMS = [
  '發燒 (耳溫≧38℃)',
  '肌肉痠痛',
  '頭痛',
  '極度倦怠感',
  '咳嗽',
  '喉嚨痛',
  '呼吸急促',
  '流鼻水',
] as const;

export const emptyEpidemicState = (): EpidemicState => ({
  unitName: '',
  formToken: '',
  remotePath: '',
  students: [],
  reports: [],
  classMeta: [],
});

export function epidemicId(prefix: string): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export function newEpidemicFormToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function emptyEpidemicReportDraft(
  student?: Pick<EpidemicStudent, 'afterSchool' | 'afterSchoolPlace' | 'offCampusOrg'>
): Omit<EpidemicReport, 'id' | 'studentId' | 'submittedAt' | 'source'> {
  return {
    onsetDate: '',
    notifiedDate: '',
    symptoms: [],
    soughtCare: '否',
    careDate: '',
    careFacility: '',
    diagnosis: '',
    hospitalized: '否',
    hospitalDate: '',
    hospitalStatus: '',
    fluRapid: '未篩檢',
    covidRapid: '未篩檢',
    antiviral: '未使用',
    fluVaccineDate: '',
    covidVaccineDate: '',
    familySymptomatic: '否',
    familyRelation: '',
    familyOnset: '',
    familySoughtCare: '',
    familyFacility: '',
    familyDiagnosis: '',
    onLeave: '否',
    leaveStart: '',
    leaveEnd: '',
    lastSchoolDate: '',
    note: '',
    afterSchool: student?.afterSchool || '否',
    afterSchoolPlace: student?.afterSchoolPlace || '',
    offCampusOrg: student?.offCampusOrg || '',
  };
}

function asYesNo(value: unknown, fallback: EpidemicYesNo = '否'): EpidemicYesNo {
  return value === '是' || value === '否' ? value : fallback;
}

function sanitizeStudent(raw: unknown): EpidemicStudent | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Partial<EpidemicStudent>;
  const className = String(row.className || '').trim();
  const name = String(row.name || '').trim();
  const seatNo = String(row.seatNo || '').trim();
  if (!className || !name || !seatNo) return null;
  const idType = row.idType;
  return {
    id: String(row.id || epidemicId('stu')),
    idType:
      idType === '居留證' || idType === '護照' || idType === '無' || idType === '身分證'
        ? idType
        : '身分證',
    idNumber: String(row.idNumber || '').trim(),
    name,
    gender: row.gender === '男' || row.gender === '女' ? row.gender : '',
    birthDate: String(row.birthDate || '').trim(),
    className,
    seatNo,
    contactName: String(row.contactName || '').trim(),
    contactMobile: String(row.contactMobile || '').trim(),
    contactHomePhone: String(row.contactHomePhone || '').trim(),
    addressCity: String(row.addressCity || '').trim(),
    addressDistrict: String(row.addressDistrict || '').trim(),
    addressDetail: String(row.addressDetail || '').trim(),
    phone: String(row.phone || '').trim(),
    afterSchool: asYesNo(row.afterSchool),
    afterSchoolPlace: String(row.afterSchoolPlace || '').trim(),
    offCampusOrg: String(row.offCampusOrg || '').trim(),
  };
}

function sanitizeReport(raw: unknown): EpidemicReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Partial<EpidemicReport>;
  const studentId = String(row.studentId || '').trim();
  if (!studentId) return null;
  const symptoms = Array.isArray(row.symptoms)
    ? row.symptoms.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  return {
    id: String(row.id || epidemicId('rpt')),
    studentId,
    onsetDate: String(row.onsetDate || '').trim(),
    notifiedDate: String(row.notifiedDate || '').trim(),
    symptoms,
    soughtCare: asYesNo(row.soughtCare),
    careDate: String(row.careDate || '').trim(),
    careFacility: String(row.careFacility || '').trim(),
    diagnosis: String(row.diagnosis || '').trim(),
    hospitalized: asYesNo(row.hospitalized),
    hospitalDate: String(row.hospitalDate || '').trim(),
    hospitalStatus: String(row.hospitalStatus || '').trim(),
    fluRapid:
      row.fluRapid === '陽性' || row.fluRapid === '陰性' || row.fluRapid === '未篩檢'
        ? row.fluRapid
        : '未篩檢',
    covidRapid:
      row.covidRapid === '陽性' || row.covidRapid === '陰性' || row.covidRapid === '未篩檢'
        ? row.covidRapid
        : '未篩檢',
    antiviral: String(row.antiviral || '未使用').trim() || '未使用',
    fluVaccineDate: String(row.fluVaccineDate || '').trim(),
    covidVaccineDate: String(row.covidVaccineDate || '').trim(),
    familySymptomatic: asYesNo(row.familySymptomatic),
    familyRelation: String(row.familyRelation || '').trim(),
    familyOnset: String(row.familyOnset || '').trim(),
    familySoughtCare:
      row.familySoughtCare === '是' || row.familySoughtCare === '否' ? row.familySoughtCare : '',
    familyFacility: String(row.familyFacility || '').trim(),
    familyDiagnosis: String(row.familyDiagnosis || '').trim(),
    onLeave: asYesNo(row.onLeave),
    leaveStart: String(row.leaveStart || '').trim(),
    leaveEnd: String(row.leaveEnd || '').trim(),
    lastSchoolDate: String(row.lastSchoolDate || '').trim(),
    note: String(row.note || '').trim(),
    afterSchool: asYesNo(row.afterSchool),
    afterSchoolPlace: String(row.afterSchoolPlace || '').trim(),
    offCampusOrg: String(row.offCampusOrg || '').trim(),
    submittedAt: Number(row.submittedAt) || Date.now(),
    source: row.source === 'student' ? 'student' : 'staff',
  };
}

export function normalizeEpidemicState(raw: unknown): EpidemicState {
  const base = emptyEpidemicState();
  if (!raw || typeof raw !== 'object') return base;
  const row = raw as Partial<EpidemicState>;
  const students = Array.isArray(row.students)
    ? row.students.map(sanitizeStudent).filter((s): s is EpidemicStudent => Boolean(s))
    : [];
  const reports = Array.isArray(row.reports)
    ? row.reports.map(sanitizeReport).filter((s): s is EpidemicReport => Boolean(s))
    : [];
  const classMeta = Array.isArray(row.classMeta)
    ? row.classMeta
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const meta = item as Partial<EpidemicClassMeta>;
          const className = String(meta.className || '').trim();
          if (!className) return null;
          const teacherCount = Number(meta.teacherCount);
          return {
            className,
            teacherCount: Number.isFinite(teacherCount) && teacherCount >= 0 ? teacherCount : 1,
          };
        })
        .filter((s): s is EpidemicClassMeta => Boolean(s))
    : [];
  return {
    unitName: String(row.unitName || '').trim(),
    formToken: String(row.formToken || '').trim(),
    remotePath:
      row.remotePath === 'shfs_epidemic' || row.remotePath === 'shfs_patrol_epidemic'
        ? row.remotePath
        : '',
    students,
    reports,
    classMeta,
  };
}

export function loadEpidemicState(): EpidemicState {
  if (typeof localStorage === 'undefined') return emptyEpidemicState();
  try {
    const raw = localStorage.getItem(EPIDEMIC_STORAGE_KEY);
    if (!raw) return emptyEpidemicState();
    return normalizeEpidemicState(JSON.parse(raw));
  } catch {
    return emptyEpidemicState();
  }
}

export function saveEpidemicState(state: EpidemicState): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(EPIDEMIC_STORAGE_KEY, JSON.stringify(normalizeEpidemicState(state)));
}

export function rosterKey(className: string, seatNo: string): string {
  return `${className.trim()}||${seatNo.trim()}`;
}

export function classStudentCount(students: EpidemicStudent[], className: string): number {
  return students.filter((s) => s.className === className).length;
}

export function teacherCountForClass(state: EpidemicState, className: string): number {
  const found = state.classMeta.find((m) => m.className === className);
  return found ? found.teacherCount : 1;
}

export function sortedClassNames(students: EpidemicStudent[]): string[] {
  return Array.from(new Set(students.map((s) => s.className))).sort((a, b) =>
    a.localeCompare(b, 'zh-Hant')
  );
}
