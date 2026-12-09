import {
  EPIDEMIC_SYMPTOMS,
  EpidemicReport,
  EpidemicState,
  EpidemicStudent,
  classStudentCount,
  teacherCountForClass,
} from './epidemicStore';
import { formatEpidemicDate } from './epidemicRoster';

/** 與校園傳染病「上呼吸道感染」通報匯入範本同一列欄名 */
export const EPIDEMIC_CSV_HEADER =
  '通報單位名稱(註1)必填,證號類型(註2),身分證/居留證/護照字號,身分類別(註3),姓名,性別(註4),出生日期,班級(別)(註5),座號(註6),班級學(幼)生總人數,班級老師/教保員/托育人員/工作人員總人數(註6),任教班級/單位(註7),辦公室/單位總人數(註7),職稱(註8),是否就讀課後照顧班？(註9),就讀地點(註10),校外機構名稱(註6),聯絡人姓名(或填寫稱謂)(註6),聯絡人手機號碼(註6),聯絡人家用電話(註6),通訊地址-縣市,通訊地址-行政區,通訊地址-地址,聯絡電話(註7、註8),發病日期,學校/機構接獲家長通知日期,發病症狀(註11),是否就醫(註12),就醫紀錄-就醫日期,就醫紀錄-就醫院所名稱,就醫紀錄-醫師診斷,就醫紀錄-是否住院(註12),就醫紀錄-住院日期,就醫紀錄-住院情形(註13),上呼吸道感染-流感快篩結果(註14),上呼吸道感染-COVID-19快篩結果(註15),上呼吸道感染-抗病毒藥劑使用(註16),上呼吸道感染-本季已接種流感疫苗日期,上呼吸道感染-本季已接種COVID-19疫苗日期,個案家人是否有疑似症狀？(註12),個案家人症狀紀錄-與個案關係,個案家人症狀紀錄-發病日,個案家人症狀紀錄-是否就醫(註12),個案家人症狀紀錄-就醫地點,個案家人症狀紀錄-醫師診斷,是否請假？(註12),請假起始日,請假結束日,最後入校日,備註';

export function epidemicCsvHeaders(): string[] {
  return EPIDEMIC_CSV_HEADER.split(',');
}

function csvCell(value: string): string {
  const text = value ?? '';
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** 手機以 Excel 文字公式寫出，避免前導 0 消失。 */
export function excelPhoneFormula(phone: string): string {
  const digits = String(phone || '').replace(/\s+/g, '');
  if (!digits) return '';
  if (!/^\d+$/.test(digits)) return digits;
  return `="${digits}"`;
}

export function epidemicExportFileName(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `通報匯入_上呼吸道感染_${y}${m}${d}.csv`;
}

function dateCell(value: string): string {
  const formatted = formatEpidemicDate(value);
  return formatted;
}

export function buildEpidemicCsvRow(
  state: EpidemicState,
  student: EpidemicStudent,
  report: EpidemicReport
): string[] {
  const soughtCare = report.soughtCare === '是';
  const family = report.familySymptomatic === '是';
  const onLeave = report.onLeave === '是';
  const afterSchool = report.afterSchool || student.afterSchool || '否';
  const careDate = soughtCare ? dateCell(report.careDate) : '無';
  const careFacility = soughtCare ? report.careFacility : '無';
  const diagnosis = soughtCare ? report.diagnosis : '無';
  const hospitalized = soughtCare ? report.hospitalized || '否' : '否';
  const knownSymptoms = EPIDEMIC_SYMPTOMS.filter((symptom) => report.symptoms.includes(symptom));
  const extraSymptoms = report.symptoms.filter(
    (symptom) => !EPIDEMIC_SYMPTOMS.includes(symptom as (typeof EPIDEMIC_SYMPTOMS)[number])
  );
  return [
    state.unitName.trim(),
    student.idType || '身分證',
    student.idNumber,
    '學(幼)生',
    student.name,
    student.gender,
    dateCell(student.birthDate),
    student.className,
    student.seatNo,
    String(classStudentCount(state.students, student.className)),
    String(teacherCountForClass(state, student.className)),
    '',
    '',
    '',
    afterSchool,
    afterSchool === '是' ? report.afterSchoolPlace || student.afterSchoolPlace : '',
    afterSchool === '是' ? report.offCampusOrg || student.offCampusOrg : '',
    student.contactName,
    excelPhoneFormula(student.contactMobile),
    student.contactHomePhone,
    student.addressCity,
    student.addressDistrict,
    student.addressDetail,
    student.phone,
    dateCell(report.onsetDate),
    dateCell(report.notifiedDate),
    [...knownSymptoms, ...extraSymptoms].join(','),
    report.soughtCare,
    careDate,
    careFacility,
    diagnosis,
    hospitalized,
    soughtCare && report.hospitalized === '是' ? dateCell(report.hospitalDate) : '',
    soughtCare && report.hospitalized === '是' ? report.hospitalStatus : '',
    report.fluRapid || '未篩檢',
    report.covidRapid || '未篩檢',
    report.antiviral || '未使用',
    dateCell(report.fluVaccineDate),
    dateCell(report.covidVaccineDate),
    report.familySymptomatic,
    family ? report.familyRelation : '',
    family ? dateCell(report.familyOnset) : '',
    family ? report.familySoughtCare : '',
    family ? report.familyFacility : '',
    family ? report.familyDiagnosis : '',
    report.onLeave,
    onLeave ? dateCell(report.leaveStart) : '',
    onLeave ? dateCell(report.leaveEnd) : '',
    dateCell(report.lastSchoolDate),
    report.note,
  ];
}

export function buildEpidemicCsv(
  state: EpidemicState,
  reports: EpidemicReport[]
): string {
  const lines = [EPIDEMIC_CSV_HEADER];
  const byId = new Map(state.students.map((s) => [s.id, s]));
  for (const report of reports) {
    const student = byId.get(report.studentId);
    if (!student) continue;
    const cells = buildEpidemicCsvRow(state, student, report).map(csvCell);
    lines.push(cells.join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
