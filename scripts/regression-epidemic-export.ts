/**
 * 上呼吸道感染通報 CSV 與學生名冊匯入。
 * 執行：npx tsx scripts/regression-epidemic-export.ts
 */
import assert from 'node:assert/strict';
import {
  EPIDEMIC_CSV_HEADER,
  buildEpidemicCsv,
  buildEpidemicCsvRow,
  epidemicCsvHeaders,
  epidemicExportFileName,
  excelPhoneFormula,
} from '../src/utils/epidemicExport';
import * as XLSX from 'xlsx';
import {
  STUDENT_ROSTER_TEMPLATE_EXAMPLE,
  STUDENT_ROSTER_TEMPLATE_HEADERS,
  buildStudentRosterTemplateBook,
  formatEpidemicDate,
  formatEpidemicGender,
  matrixToRosterRecords,
  mergeRoster,
  parseStudentRosterRows,
  pickBestRosterParse,
  splitTaiwanAddress,
} from '../src/utils/epidemicRoster';
import {
  emptyEpidemicReportDraft,
  emptyEpidemicState,
  type EpidemicReport,
  type EpidemicState,
  type EpidemicStudent,
} from '../src/utils/epidemicStore';
import { mergeRemoteSubmissions, toPublicClasses } from '../src/utils/epidemicPublicSync';

assert.equal(epidemicCsvHeaders().length, 50);
assert.equal(
  EPIDEMIC_CSV_HEADER.split(',').length,
  50,
  '表頭應與通報匯入範本同一欄數'
);
assert.ok(EPIDEMIC_CSV_HEADER.startsWith('通報單位名稱(註1)必填,'));
assert.ok(EPIDEMIC_CSV_HEADER.endsWith(',備註'));

assert.equal(formatEpidemicDate('2010-08-05'), '2010/8/5');
assert.equal(formatEpidemicDate('2010/8/5'), '2010/8/5');
assert.equal(formatEpidemicDate('99年8月5日'), '2010/8/5');
assert.equal(formatEpidemicDate('2010年8月5日'), '2010/8/5');
assert.equal(formatEpidemicGender('男生'), '男');
assert.equal(formatEpidemicGender('女生'), '女');
assert.equal(excelPhoneFormula('0905705008'), '="0905705008"');
assert.equal(excelPhoneFormula(''), '');

const address = splitTaiwanAddress('高雄市小港區廈莊里11鄰廈莊五街47號');
assert.equal(address.city, '高雄市');
assert.equal(address.district, '小港區');
assert.equal(address.detail, '廈莊里11鄰廈莊五街47號');

const parsed = parseStudentRosterRows([
  {
    班級: '二年十一班',
    座號: '17',
    姓名: '賴尚均',
    性別: '男',
    身分證字號: 'e125523081',
    出生日期: '2010/8/5',
    通訊地址: '高雄市小港區廈莊里11鄰廈莊五街47號',
    聯絡人: '賴育群',
    手機: '="0905705008"',
  },
  {
    班級名稱: '二年十一班',
    座號: '18',
    學生姓名: '缺欄',
  },
]);
assert.equal(parsed.students.length, 1, parsed.errors.join('；'));
assert.equal(parsed.students[0].idNumber, 'E125523081');
assert.equal(parsed.students[0].contactMobile, '0905705008');
assert.equal(parsed.students[0].addressCity, '高雄市');
assert.ok(parsed.errors.some((e) => e.includes('姓名')));

const again = parseStudentRosterRows([
  {
    班級: '二年十一班',
    座號: '17',
    姓名: '賴尚均',
    性別: '男',
  },
]);
const merged = mergeRoster(parsed.students, again.students);
assert.equal(merged.added, 0);
assert.equal(merged.updated, 1);
assert.equal(merged.students.length, 1);
assert.equal(merged.students[0].id, parsed.students[0].id);

const moved = mergeRoster(merged.students, [
  { ...merged.students[0], id: 'new-id', seatNo: '18', name: '賴尚均' },
]);
assert.equal(moved.updated, 1);
assert.equal(moved.added, 0);
assert.equal(moved.students.length, 1);
assert.equal(moved.students[0].id, parsed.students[0].id);
assert.equal(moved.students[0].seatNo, '18');

const titled = matrixToRosterRecords([
  ['小港高中學生名冊'],
  ['班級', '座號', '姓名', '地址', '性別'],
  ['二年十一班', '１７', '賴尚均', '高雄市小港區廈莊里11鄰廈莊五街47號', '男生'],
]);
assert.ok(titled);
const fromTitle = parseStudentRosterRows(titled || []);
assert.equal(fromTitle.students.length, 1);
assert.equal(fromTitle.students[0].seatNo, '17');
assert.equal(fromTitle.students[0].gender, '男');
assert.equal(fromTitle.students[0].addressCity, '高雄市');
assert.equal(fromTitle.students[0].addressDistrict, '小港區');

const schoolFile = parseStudentRosterRows([
  {
    班級: '二年十一班',
    座號: '1',
    學號: '11000001',
    身份證: 'a123456789',
    姓名: '王小明',
    性別: '男',
    血型: 'A',
    出生年月日: '2010年8月5日',
    學生行動電話: '912000000',
    家長姓名: '王大明',
    通訊地址: '高雄市小港區平和路1號',
    戶籍電話: '07-8012345',
  },
]);
assert.equal(schoolFile.errors.length, 0, schoolFile.errors.join('；'));
assert.equal(schoolFile.students.length, 1);
assert.equal(schoolFile.students[0].idNumber, 'A123456789');
assert.equal(schoolFile.students[0].birthDate, '2010/8/5');
assert.equal(schoolFile.students[0].contactMobile, '0912000000');
assert.equal(schoolFile.students[0].contactName, '王大明');
assert.equal(schoolFile.students[0].contactHomePhone, '07-8012345');
assert.equal(schoolFile.students[0].addressCity, '高雄市');
assert.notEqual(schoolFile.students[0].idNumber, '11000001');

const student: EpidemicStudent = {
  ...parsed.students[0],
  id: 'stu-1',
  idType: '身分證',
  contactHomePhone: '',
  phone: '',
  afterSchool: '否',
  afterSchoolPlace: '',
  offCampusOrg: '',
};
const draft = emptyEpidemicReportDraft(student);
const report: EpidemicReport = {
  ...draft,
  id: 'rpt-1',
  studentId: student.id,
  onsetDate: '2026/10/13',
  notifiedDate: '2026/10/14',
  symptoms: ['發燒 (耳溫≧38℃)', '肌肉痠痛', '頭痛', '極度倦怠感', '咳嗽', '喉嚨痛'],
  soughtCare: '否',
  fluRapid: '陰性',
  covidRapid: '未篩檢',
  antiviral: '未使用',
  fluVaccineDate: '2026/10/14',
  familySymptomatic: '否',
  onLeave: '是',
  leaveStart: '2026/10/14',
  lastSchoolDate: '2026/10/13',
  submittedAt: 1,
  source: 'staff',
};
const state: EpidemicState = {
  ...emptyEpidemicState(),
  unitName: '小港高中',
  students: [student],
  reports: [report],
};
const headers = epidemicCsvHeaders();
const row = buildEpidemicCsvRow(state, student, report);
const cell = (name: string) => row[headers.indexOf(name)];

assert.equal(row.length, headers.length);
assert.equal(cell('通報單位名稱(註1)必填'), '小港高中');
assert.equal(cell('身分類別(註3)'), '學(幼)生');
assert.equal(cell('出生日期'), '2010/8/5');
assert.equal(cell('班級學(幼)生總人數'), '1');
assert.equal(cell('班級老師/教保員/托育人員/工作人員總人數(註6)'), '1');
assert.equal(cell('任教班級/單位(註7)'), '');
assert.equal(cell('是否就醫(註12)'), '否');
assert.equal(cell('就醫紀錄-就醫日期'), '無');
assert.equal(cell('就醫紀錄-就醫院所名稱'), '無');
assert.equal(cell('就醫紀錄-醫師診斷'), '無');
assert.equal(cell('就醫紀錄-是否住院(註12)'), '否');
assert.equal(cell('就醫紀錄-住院日期'), '');
assert.equal(cell('上呼吸道感染-流感快篩結果(註14)'), '陰性');
assert.equal(cell('上呼吸道感染-COVID-19快篩結果(註15)'), '未篩檢');
assert.equal(cell('上呼吸道感染-抗病毒藥劑使用(註16)'), '未使用');
assert.equal(cell('個案家人是否有疑似症狀？(註12)'), '否');
assert.equal(cell('個案家人症狀紀錄-與個案關係'), '');
assert.equal(cell('是否請假？(註12)'), '是');
assert.equal(cell('請假起始日'), '2026/10/14');
assert.equal(cell('請假結束日'), '');
assert.equal(cell('最後入校日'), '2026/10/13');
assert.equal(cell('校外機構名稱(註6)'), '');
assert.equal(cell('聯絡人手機號碼(註6)'), '="0905705008"');

const cared = buildEpidemicCsvRow(state, { ...student, offCampusOrg: '某某安親' }, {
  ...report,
  soughtCare: '是',
  careDate: '2026/10/14',
  careFacility: '',
  diagnosis: '',
  symptoms: ['咳嗽', '發燒 (耳溫≧38℃)'],
  afterSchool: '否',
});
const caredCell = (name: string) => cared[headers.indexOf(name)];
assert.equal(caredCell('是否就醫(註12)'), '是');
assert.equal(caredCell('就醫紀錄-就醫院所名稱'), '');
assert.equal(caredCell('就醫紀錄-醫師診斷'), '');
assert.equal(caredCell('發病症狀(註11)'), '發燒 (耳溫≧38℃),咳嗽');
assert.equal(caredCell('校外機構名稱(註6)'), '');
assert.equal(
  cell('發病症狀(註11)'),
  '發燒 (耳溫≧38℃),肌肉痠痛,頭痛,極度倦怠感,咳嗽,喉嚨痛'
);

const csv = buildEpidemicCsv(state, [report]);
assert.ok(csv.startsWith('\uFEFF'));
assert.ok(csv.includes(EPIDEMIC_CSV_HEADER));
assert.ok(csv.includes('"=""0905705008"""'));
assert.ok(csv.includes('"發燒 (耳溫≧38℃),肌肉痠痛,頭痛,極度倦怠感,咳嗽,喉嚨痛"'));
assert.equal(
  epidemicExportFileName(new Date(2026, 11, 9)),
  '通報匯入_上呼吸道感染_20261209.csv'
);

const published = toPublicClasses([student]);
assert.deepEqual(published, [
  {
    className: '二年十一班',
    seats: [{ studentId: 'stu-1', seatNo: '17', name: '賴尚均' }],
  },
]);
assert.equal(JSON.stringify(published).includes('E125523081'), false);
assert.equal(JSON.stringify(published).includes('0905705008'), false);

const rematched = mergeRemoteSubmissions(
  { ...state, students: [{ ...student, id: 'local-new' }], reports: [] },
  {
    sub1: {
      ...report,
      id: 'sub1',
      studentId: 'old-browser-id',
      className: '二年十一班',
      seatNo: '17',
      source: 'student',
    },
  }
);
assert.equal(rematched.length, 1);
assert.equal(rematched[0].studentId, 'local-new');

const templateBook = buildStudentRosterTemplateBook();
assert.deepEqual(templateBook.SheetNames, ['學生名冊', '填寫說明']);
const templateBuf = XLSX.write(templateBook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
const reread = XLSX.read(templateBuf, { type: 'buffer', cellDates: true });
const templateSheets = reread.SheetNames.map((name) => ({
  name,
  matrix: XLSX.utils.sheet_to_json<unknown[]>(reread.Sheets[name], {
    header: 1,
    defval: '',
    raw: false,
  }),
}));
const fromTemplateFile = pickBestRosterParse(templateSheets);
assert.ok(fromTemplateFile);
assert.equal(fromTemplateFile.students.length, 0);
assert.ok(fromTemplateFile.errors.length > 0);
assert.equal(
  matrixToRosterRecords(
    XLSX.utils.sheet_to_json<unknown[]>(reread.Sheets['填寫說明'], {
      header: 1,
      defval: '',
      raw: false,
    })
  ),
  null
);

const exampleRecord: Record<string, unknown> = {};
STUDENT_ROSTER_TEMPLATE_HEADERS.forEach((header, index) => {
  exampleRecord[header] = STUDENT_ROSTER_TEMPLATE_EXAMPLE[index];
});
const fromExample = parseStudentRosterRows([exampleRecord]);
assert.equal(fromExample.errors.length, 0, fromExample.errors.join('；'));
assert.equal(fromExample.students.length, 1);
assert.equal(fromExample.students[0].name, '王小明');
assert.equal(fromExample.students[0].className, '二年十一班');
assert.equal(fromExample.students[0].seatNo, '1');
assert.equal(fromExample.students[0].idNumber, 'A123456789');
assert.equal(fromExample.students[0].gender, '男');
assert.equal(fromExample.students[0].birthDate, '2010/8/5');
assert.equal(fromExample.students[0].contactMobile, '0912000000');
assert.equal(fromExample.students[0].contactName, '王大明');
assert.equal(fromExample.students[0].contactHomePhone, '07-8012345');
assert.equal(fromExample.students[0].addressCity, '高雄市');
assert.equal(fromExample.students[0].addressDistrict, '小港區');
assert.equal(fromExample.students[0].addressDetail, '平和路1號');

const preferred = pickBestRosterParse([
  {
    name: '其他',
    matrix: [
      ['班級', '座號', '姓名'],
      ['一年一班', '1', '甲'],
    ],
  },
  {
    name: '學生名冊',
    matrix: [
      ['班級', '座號', '姓名'],
      ['一年一班', '1', '乙'],
    ],
  },
]);
assert.equal(preferred?.students[0]?.name, '乙');

console.log('regression-epidemic-export: ok');
