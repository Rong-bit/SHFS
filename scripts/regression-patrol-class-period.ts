/**
 * 校長當節課況：某日某節各班科目與任課老師。
 * 覆蓋正常上課、已核准代課、放假不列課、該節無課、同班分組兩列、暫時對調。
 * 執行：npx tsx scripts/regression-patrol-class-period.ts
 */
import assert from 'node:assert/strict';
import { CourseSession, SubstituteRequest } from '../src/types';
import { dateToDayOfWeek } from '../src/utils/leaveDates';
import {
  formatClassPeriodTeachers,
  groupClassPeriodLessonsByGrade,
  isHiddenClassPeriodLesson,
  listClassPeriodLessons,
} from '../src/utils/patrolSchedule';

const ISO = '2026-12-15';
assert.equal(dateToDayOfWeek(ISO), 2, '2026-12-15 應為週二');

function session(
  partial: Partial<CourseSession> &
    Pick<CourseSession, 'id' | 'className' | 'subjectName' | 'teacherId' | 'teacherName'>
): CourseSession {
  return {
    dayOfWeek: 2,
    period: 1,
    venueId: 'room',
    venueName: '冷一孝教室',
    isPractical: false,
    ...partial,
  };
}

function substitute(
  partial: Partial<SubstituteRequest> &
    Pick<
      SubstituteRequest,
      'id' | 'status' | 'originalSession' | 'applicantTeacherId' | 'substituteTeacherName' | 'leaveDateStart'
    >
): SubstituteRequest {
  return {
    requestNumber: partial.id,
    requestType: 'substitute',
    applicantTeacherName: '王小明',
    applicantDepartment: '電機科',
    reason: '請假',
    paymentType: 'public',
    clashStatus: { hasClash: false, severity: 'none', messages: [] },
    createdAt: ISO,
    ...partial,
  } as SubstituteRequest;
}

const guo = session({
  id: 'guo',
  className: '冷一孝',
  subjectName: '國文',
  teacherId: 't-wang',
  teacherName: '王小明',
  venueName: '冷一孝教室',
});
const otherPeriod = session({
  id: 'math-p2',
  className: '冷一忠',
  subjectName: '數學',
  teacherId: 't-li',
  teacherName: '李老師',
  period: 2,
  venueName: '冷一忠教室',
});

const normal = listClassPeriodLessons({
  sessions: [guo, otherPeriod],
  requests: [],
  config: {},
  isoDate: ISO,
  period: 1,
});
assert.equal(normal.closed, false);
const xiao = normal.lessons.find((l) => l.className === '冷一孝');
const zhong = normal.lessons.find((l) => l.className === '冷一忠');
assert.ok(xiao && !xiao.free);
assert.equal(xiao!.subjectName, '國文');
assert.deepEqual(xiao!.teacherNames, ['王小明']);
assert.deepEqual(xiao!.originalTeacherNames, ['王小明']);
assert.equal(xiao!.venueName, '冷一孝教室');
assert.equal(formatClassPeriodTeachers(xiao!), '王小明');
assert.ok(zhong && zhong.free, '該節沒課的班級應列為無課');

const covered = listClassPeriodLessons({
  sessions: [guo, otherPeriod],
  requests: [
    substitute({
      id: 'pending',
      status: 'pending',
      originalSession: guo,
      applicantTeacherId: 't-wang',
      substituteTeacherName: '不該出現',
      leaveDateStart: ISO,
    }),
    substitute({
      id: 'approved',
      status: 'approved',
      originalSession: guo,
      applicantTeacherId: 't-wang',
      substituteTeacherName: '陳代課',
      leaveDateStart: ISO,
    }),
  ],
  config: {},
  isoDate: ISO,
  period: 1,
});
const coveredXiao = covered.lessons.find((l) => l.className === '冷一孝');
assert.ok(coveredXiao);
assert.deepEqual(coveredXiao!.teacherNames, ['陳代課']);
assert.deepEqual(coveredXiao!.originalTeacherNames, ['王小明']);
assert.equal(formatClassPeriodTeachers(coveredXiao!), '陳代課（代 王小明）');

const holiday = listClassPeriodLessons({
  sessions: [guo, otherPeriod],
  requests: [],
  config: { nonTeachingDays: [{ date: ISO, label: '校慶' }] },
  isoDate: ISO,
  period: 1,
});
assert.equal(holiday.closed, true);
assert.equal(holiday.lessons.length, 0);
assert.match(holiday.reason || '', /放假：校慶/);

const stopped = listClassPeriodLessons({
  sessions: [guo],
  requests: [],
  config: {
    partialNonTeachingDays: [{ id: 'stop', date: ISO, periods: [1], label: '集會' }],
  },
  isoDate: ISO,
  period: 1,
});
assert.equal(stopped.closed, true);
assert.equal(stopped.lessons.length, 0);
assert.match(stopped.reason || '', /停課：集會/);

const chinese = session({
  id: 'split-ch',
  className: '冷一孝',
  subjectName: '國文',
  teacherId: 't-wang',
  teacherName: '王小明',
  isSplitGroup: true,
  venueName: '甲組教室',
});
const math = session({
  id: 'split-math',
  className: '冷一孝',
  subjectName: '數學',
  teacherId: 't-li',
  teacherName: '李老師',
  isSplitGroup: true,
  venueName: '乙組教室',
});
const split = listClassPeriodLessons({
  sessions: [chinese, math],
  requests: [],
  config: {},
  isoDate: ISO,
  period: 1,
});
const splitRows = split.lessons.filter((l) => l.className === '冷一孝' && !l.free);
assert.equal(splitRows.length, 2, '同班分組應各列一行');
assert.deepEqual(
  splitRows.map((l) => l.subjectName).sort(),
  ['國文', '數學']
);
assert.deepEqual(
  splitRows.find((l) => l.subjectName === '數學')!.teacherNames,
  ['李老師']
);

const partner = session({
  id: 'eng',
  className: '冷一孝',
  subjectName: '英語',
  teacherId: 't-lin',
  teacherName: '林老師',
  venueName: '英語教室',
});
const swapped = listClassPeriodLessons({
  sessions: [guo],
  requests: [
    {
      id: 'swap',
      requestNumber: 'swap',
      requestType: 'swap',
      swapMode: 'temporary',
      status: 'approved',
      effectiveDate: ISO,
      applicantTeacherId: 't-wang',
      applicantTeacherName: '王小明',
      applicantDepartment: '電機科',
      reason: '對調',
      paymentType: 'private',
      originalSession: guo,
      swapTargetSession: partner,
      clashStatus: { hasClash: false, severity: 'none', messages: [] },
      createdAt: ISO,
    },
  ],
  config: {},
  isoDate: ISO,
  period: 1,
});
const swappedXiao = swapped.lessons.find((l) => l.className === '冷一孝' && !l.free);
assert.ok(swappedXiao);
assert.equal(swappedXiao!.subjectName, '英語');
assert.deepEqual(swappedXiao!.teacherNames, ['林老師']);
assert.equal(swappedXiao!.venueName, '英語教室');

const coWang = session({
  id: 'co-wang',
  className: '冷一孝',
  subjectName: '國文',
  teacherId: 't-wang',
  teacherName: '王小明',
  notes: '協同：王小明、李老師',
});
const coLi = session({
  id: 'co-li',
  className: '冷一孝',
  subjectName: '國文',
  teacherId: 't-li',
  teacherName: '李老師',
  notes: '協同：王小明、李老師',
});
const coteach = listClassPeriodLessons({
  sessions: [coWang, coLi],
  requests: [
    substitute({
      id: 'co-sub',
      status: 'approved',
      originalSession: coWang,
      applicantTeacherId: 't-wang',
      substituteTeacherName: '陳代課',
      leaveDateStart: ISO,
    }),
  ],
  config: {},
  isoDate: ISO,
  period: 1,
});
const coRows = coteach.lessons.filter((l) => !l.free);
assert.equal(coRows.length, 1, '同一組協同應併成一列');
assert.deepEqual(coRows[0].teacherNames, ['陳代課', '李老師']);
assert.deepEqual(coRows[0].originalTeacherNames, ['王小明', '李老師']);
assert.equal(formatClassPeriodTeachers(coRows[0]), '陳代課（代 王小明）、李老師');

const group1 = session({
  id: 'g1',
  className: '冷一孝',
  subjectName: '實習',
  teacherId: 't-wang',
  teacherName: '王小明',
  venueName: '工場',
  notes: '分組實習第1組',
});
const group2 = session({
  id: 'g2',
  className: '冷一孝',
  subjectName: '實習',
  teacherId: 't-li',
  teacherName: '李老師',
  venueName: '工場',
  notes: '分組實習第2組',
});
const groups = listClassPeriodLessons({
  sessions: [group1, group2],
  requests: [],
  config: {},
  isoDate: ISO,
  period: 1,
});
const groupRows = groups.lessons.filter((l) => !l.free);
assert.equal(groupRows.length, 2, '同科同場地的分組不應併成一列');
assert.deepEqual(
  groupRows.map((l) => l.teacherNames[0]).sort(),
  ['李老師', '王小明']
);

const unassigned = session({
  id: 'none',
  className: '冷一孝',
  subjectName: '國文',
  teacherId: '未指派教師',
  teacherName: '未指派教師',
  notes: '協同：王小明、未指派教師',
});
const withReal = session({
  id: 'real',
  className: '冷一孝',
  subjectName: '國文',
  teacherId: 't-wang',
  teacherName: '王小明',
  notes: '協同：王小明、未指派教師',
});
const blankBoard = listClassPeriodLessons({
  sessions: [unassigned, withReal],
  requests: [],
  config: {},
  isoDate: ISO,
  period: 1,
});
const blankLesson = blankBoard.lessons.find((l) => l.className === '冷一孝' && !l.free);
assert.ok(blankLesson);
assert.equal(formatClassPeriodTeachers(blankLesson!), '王小明', '未指派教師不應出現在任課');
assert.equal(
  formatClassPeriodTeachers({
    teacherNames: ['未指派教師'],
    originalTeacherNames: ['未指派教師'],
  }),
  ''
);
assert.equal(
  formatClassPeriodTeachers({
    teacherNames: ['陳代課'],
    originalTeacherNames: ['未指派教師'],
  }),
  '陳代課'
);

const elective = session({
  id: 'elective',
  className: '三年級選修班',
  subjectName: '藝術與生活',
  teacherId: 't-art',
  teacherName: '藝術老師',
  venueName: '三年級選修班 原班普通教室',
});
const realArt = session({
  id: 'real-art',
  className: '冷一孝',
  subjectName: '藝術與生活',
  teacherId: 't-art',
  teacherName: '藝術老師',
  venueName: '冷一孝 原班普通教室',
});
const kept = session({
  id: 'kept',
  className: '冷一忠',
  subjectName: '國文',
  teacherId: 't-wang',
  teacherName: '王小明',
  venueName: '冷一忠 原班普通教室',
});
const visible = listClassPeriodLessons({
  sessions: [elective, realArt, kept],
  requests: [],
  config: {},
  isoDate: ISO,
  period: 1,
}).lessons.filter((lesson) => !lesson.free && !isHiddenClassPeriodLesson(lesson));
assert.deepEqual(
  visible.map((lesson) => `${lesson.className} ${lesson.subjectName}`).sort(),
  ['冷一孝 藝術與生活', '冷一忠 國文'].sort(),
  '選修班整筆不顯示；一般班的藝術與生活仍保留'
);
assert.equal(isHiddenClassPeriodLesson(elective), true);
assert.equal(isHiddenClassPeriodLesson(realArt), false);
assert.equal(isHiddenClassPeriodLesson(kept), false);

const gradeRows = groupClassPeriodLessonsByGrade([
  { className: '電機三乙' },
  { className: '資訊二甲' },
  { className: '冷一孝' },
  { className: '電機一甲' },
  { className: '社團' },
]);
assert.deepEqual(
  gradeRows.map((row) => row.label),
  ['一年級', '二年級', '三年級', '其他'],
  '每年級一列，認不出年級的放最後'
);
assert.deepEqual(
  gradeRows[0].lessons.map((lesson) => lesson.className),
  ['冷一孝', '電機一甲'],
  '不同班名的字幹仍依名稱排序'
);

const sectionRows = groupClassPeriodLessonsByGrade([
  { className: '資訊二乙' },
  { className: '資訊二丁' },
  { className: '資訊二甲' },
  { className: '資訊二丙' },
  { className: '冷一孝' },
  { className: '冷一仁' },
  { className: '冷一忠' },
]);
assert.deepEqual(
  sectionRows.find((row) => row.label === '二年級')!.lessons.map((lesson) => lesson.className),
  ['資訊二甲', '資訊二乙', '資訊二丙', '資訊二丁'],
  '同一年級的甲乙丙丁不要照字典序'
);
assert.deepEqual(
  sectionRows.find((row) => row.label === '一年級')!.lessons.map((lesson) => lesson.className),
  ['冷一忠', '冷一孝', '冷一仁'],
  '忠孝仁要照班序，不要照字典序'
);
const sameClass = groupClassPeriodLessonsByGrade([
  { className: '資訊二甲', subjectName: '數學' },
  { className: '資訊二乙', subjectName: '國文' },
  { className: '資訊二甲', subjectName: '英語' },
]);
assert.deepEqual(
  sameClass[0].lessons.map((lesson) => `${lesson.className} ${lesson.subjectName}`),
  ['資訊二甲 數學', '資訊二甲 英語', '資訊二乙 國文'],
  '同班多科排在一起，科序維持原樣'
);

const names = normal.lessons.map((l) => l.className);
assert.deepEqual(
  names,
  [...names].sort((a, b) => a.localeCompare(b, 'zh-Hant')),
  '應依班級名稱排序'
);

console.log('regression-patrol-class-period: ok');
