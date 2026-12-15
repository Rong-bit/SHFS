import {
  CourseSession,
  DayOfWeek,
  PatrolRoom,
  PeriodDefinition,
  SubstituteRequest,
  SystemConfig,
} from '../types';
import { isNonTeachingDate } from './holidays';
import { dateToDayOfWeek, leaveRangeCoversDate } from './leaveDates';
import { gradeYearFromClassName, type GradeYear } from './schoolDepartments';
import { resolveOutdoorVenueKeywords } from './patrolConfig';
import { isTemporarySwap, resolveTemporarySwapOccurrenceDates } from './temporarySwap';
import { classifyVenueKind } from './venueKinds';

const toMinutes = (hhmm: string): number | null => {
  const m = /(\d{1,2}):(\d{2})/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** 依節次時間判斷現在第幾節；下課時間回傳下一節；放學後回傳 null */
export function currentPeriod(now: Date, periodDefs: PeriodDefinition[]): number | null {
  const mins = now.getHours() * 60 + now.getMinutes();
  for (const def of periodDefs) {
    const [startRaw, endRaw] = def.timeRange.split(/\s*-\s*/);
    const start = toMinutes(startRaw);
    const end = toMinutes(endRaw);
    if (start == null || end == null) continue;
    if (mins < start) return def.period;
    if (mins <= end) return def.period;
  }
  return null;
}

/** 該日該節實際依哪一天的週課表上課；null＝停課／放假／週末無補課 */
export function effectiveScheduleDay(
  isoDate: string,
  period: number,
  config: Pick<SystemConfig, 'nonTeachingDays' | 'temporaryScheduleMoves' | 'partialNonTeachingDays'>
): { dayOfWeek: DayOfWeek | null; reason?: string } {
  const move = (config.temporaryScheduleMoves || []).find(
    (m) => m.targetDate === isoDate && (!m.periods || m.periods.length === 0 || m.periods.includes(period))
  );
  if (move) {
    return { dayOfWeek: dateToDayOfWeek(move.sourceDate), reason: move.label || '暫時移課／補課' };
  }
  if (isNonTeachingDate(isoDate, config.nonTeachingDays)) {
    const label = (config.nonTeachingDays || []).find((d) => d.date === isoDate)?.label;
    return { dayOfWeek: null, reason: label ? `放假：${label}` : '放假日' };
  }
  const partial = (config.partialNonTeachingDays || []).find(
    (p) => p.date === isoDate && p.periods.includes(period)
  );
  if (partial) return { dayOfWeek: null, reason: `停課：${partial.label || '節次停課'}` };
  const dow = dateToDayOfWeek(isoDate);
  return { dayOfWeek: dow, reason: dow ? undefined : '週末' };
}

export interface PatrolSessionInfo {
  className: string;
  subjectName: string;
  /** 實際上課老師（已核准代課時為代課老師） */
  teacherNames: string[];
  /** 原任課老師（有代課時才不同） */
  originalTeacherNames: string[];
  venueName: string;
  isOutdoor: boolean;
}

export type PatrolRoomStatus =
  /** 原班或本教室有課 */
  | 'in_class'
  /** 原班外出上課（體育、實習工場等），教室空著 */
  | 'away'
  /** 本節無課 */
  | 'free'
  /** 放假／停課 */
  | 'closed';

export interface PatrolRoomOccupancy {
  room: PatrolRoom;
  status: PatrolRoomStatus;
  /** 在本教室上課的課程 */
  here: PatrolSessionInfo | null;
  /** 原班外出時的去向 */
  away: PatrolSessionInfo | null;
  reason?: string;
}

const isOutdoorVenue = (venueName: string, keywords: string[]) =>
  keywords.some((k) => k && (venueName || '').includes(k));

/** 一看就是專科教室／特別教室的場地名稱 */
const SPECIAL_ROOM_PATTERN =
  /電腦|專科|實驗|音樂|美術|體育|圖書|視聽|會議|多功能|分組|語言|禮堂|活動中心|工場|實習/;

/**
 * 該節課是否在原班教室上。
 * 課表場地若只是一般教室名稱（如「301 教室」）無法判斷，視為在原班；
 * 明確是工場、室外、專科教室或其他巡堂教室時才算外出。
 */
const isHomeroomVenueFor = (
  venueName: string,
  room: PatrolRoom,
  otherRoomNames: string[],
  keywords: string[]
) => {
  const v = (venueName || '').trim();
  if (!v) return true;
  if (room.name && v.includes(room.name)) return true;
  const kind = classifyVenueKind(v);
  if (room.homeroomClass && v.includes(room.homeroomClass)) return kind !== 'workshop';
  if (otherRoomNames.some((n) => v.includes(n))) return false;
  if (kind === 'homeroom') return true;
  if (kind === 'workshop' || isOutdoorVenue(v, keywords)) return false;
  return !SPECIAL_ROOM_PATTERN.test(v);
};

/** 已核准「暫時同班對調」在發生日改由對方老師上對方科目 */
function applyTemporarySwap(
  s: CourseSession,
  isoDate: string,
  requests: SubstituteRequest[]
): CourseSession {
  for (const r of requests) {
    if (r.status !== 'approved' || !isTemporarySwap(r) || !r.effectiveDate || !r.swapTargetSession) continue;
    const a = r.originalSession;
    const b = r.swapTargetSession;
    const matches = (x: CourseSession) =>
      x.id === s.id ||
      (sameSlot(x, s) && x.className === s.className && x.teacherId === s.teacherId);
    const { applicantDate, partnerDate } = resolveTemporarySwapOccurrenceDates(
      r.effectiveDate,
      a.dayOfWeek,
      b.dayOfWeek
    );
    if (matches(a) && isoDate === applicantDate) {
      return { ...s, teacherId: b.teacherId, teacherName: b.teacherName, subjectName: b.subjectName, venueName: b.venueName };
    }
    if (matches(b) && isoDate === partnerDate) {
      return { ...s, teacherId: a.teacherId, teacherName: a.teacherName, subjectName: a.subjectName, venueName: a.venueName };
    }
  }
  return s;
}

const sameSlot = (a: Pick<CourseSession, 'dayOfWeek' | 'period'>, b: Pick<CourseSession, 'dayOfWeek' | 'period'>) =>
  a.dayOfWeek === b.dayOfWeek && a.period === b.period;

/**
 * 已核准請假派代在該日的代課老師。
 * 須有請假起日，且申請人、課堂 id（或同班同節）相符；沒有則 undefined。
 */
function approvedCoverTeacherName(
  s: CourseSession,
  isoDate: string,
  requests: SubstituteRequest[]
): string | undefined {
  const cover = requests.find(
    (r) =>
      r.status === 'approved' &&
      r.requestType === 'substitute' &&
      r.originalSession &&
      r.applicantTeacherId === s.teacherId &&
      (r.originalSession.id === s.id ||
        (sameSlot(r.originalSession, s) &&
          (!r.originalSession.className || r.originalSession.className === s.className))) &&
      Boolean(r.leaveDateStart) &&
      leaveRangeCoversDate(r.leaveDateStart, r.leaveDateEnd, isoDate)
  );
  const name = cover?.substituteTeacherName?.trim();
  return name || undefined;
}

/** 合併同班同節多位老師（協同教學），並套用已核准請假派代 */
function summarizeSessions(
  list: CourseSession[],
  isoDate: string,
  requests: SubstituteRequest[],
  keywords: string[]
): PatrolSessionInfo | null {
  if (list.length === 0) return null;
  const first = list[0];
  const originalTeacherNames: string[] = [];
  const teacherNames: string[] = [];
  for (const s of list) {
    originalTeacherNames.push(s.teacherName);
    teacherNames.push(approvedCoverTeacherName(s, isoDate, requests) || s.teacherName);
  }
  return {
    className: first.className,
    subjectName: first.subjectName,
    teacherNames: Array.from(new Set(teacherNames)),
    originalTeacherNames: Array.from(new Set(originalTeacherNames)),
    venueName: first.venueName,
    isOutdoor: isOutdoorVenue(first.venueName, keywords),
  };
}

/** 每間巡堂教室在指定日期、節次的使用狀況 */
export function computeRoomOccupancy(params: {
  rooms: PatrolRoom[];
  sessions: CourseSession[];
  requests: SubstituteRequest[];
  config: SystemConfig;
  isoDate: string;
  period: number;
}): PatrolRoomOccupancy[] {
  const { rooms, sessions, requests, config, isoDate, period } = params;
  const { dayOfWeek, reason } = effectiveScheduleDay(isoDate, period, config);
  if (!dayOfWeek) {
    return rooms.map((room) => ({ room, status: 'closed', here: null, away: null, reason }));
  }
  const keywords = resolveOutdoorVenueKeywords(config);
  const slot = sessions
    .filter((s) => s.dayOfWeek === dayOfWeek && s.period === period)
    .map((s) => applyTemporarySwap(s, isoDate, requests));
  const allRoomNames = rooms.map((r) => r.name.trim()).filter((n) => n.length >= 2);

  return rooms.map((room) => {
    const otherRoomNames = allRoomNames.filter(
      (n) => n !== room.name && !(room.name && room.name.includes(n))
    );
    const atHome = (s: CourseSession) => isHomeroomVenueFor(s.venueName, room, otherRoomNames, keywords);
    const classSessions = room.homeroomClass
      ? slot.filter((s) => s.className === room.homeroomClass)
      : [];
    const homeroomHere = classSessions.filter(atHome);
    const otherClassHere = slot.filter(
      (s) =>
        s.className !== room.homeroomClass &&
        Boolean(room.name) &&
        (s.venueName || '').includes(room.name)
    );
    const hereList = homeroomHere.length > 0 ? homeroomHere : otherClassHere;
    const here = summarizeSessions(hereList, isoDate, requests, keywords);
    if (here) return { room, status: 'in_class', here, away: null, reason };

    const awayList = classSessions.filter((s) => !atHome(s));
    const away = summarizeSessions(awayList, isoDate, requests, keywords);
    if (away) return { room, status: 'away', here: null, away, reason };
    return { room, status: 'free', here: null, away: null, reason };
  });
}

/** 室外課巡查目標：原班外出或本節無課的原班教室 */
export function emptyHomerooms(occupancy: PatrolRoomOccupancy[]): PatrolRoomOccupancy[] {
  return occupancy.filter(
    (o) => Boolean(o.room.homeroomClass) && (o.status === 'away' || o.status === 'free')
  );
}

/** 課表裡實際存在的班級（供教室配置對照） */
export function scheduleClassNames(sessions: CourseSession[]): string[] {
  return Array.from(new Set(sessions.map((s) => s.className.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'zh-Hant')
  );
}

export type ClassPeriodScheduleConfig = Pick<
  SystemConfig,
  'nonTeachingDays' | 'temporaryScheduleMoves' | 'partialNonTeachingDays'
>;

/** 某班在指定日期、節次的一堂課；同班分組或多科各一列 */
export interface ClassPeriodLesson {
  className: string;
  /** 課表有此班，但該節沒有課 */
  free: boolean;
  subjectName: string;
  /** 實際上課老師（已核准代課時為代課老師） */
  teacherNames: string[];
  /** 原任課老師；沒有代課時與 teacherNames 相同 */
  originalTeacherNames: string[];
  venueName: string;
}

export interface ClassPeriodBoard {
  /** 放假、該節停課或週末：不列各班 */
  closed: boolean;
  reason?: string;
  lessons: ClassPeriodLesson[];
}

/** 匯入時「王 / 李」會拆成多筆，並在備註寫「協同：王、李」。同一組才併成一列。 */
function coTeachingMark(notes?: string): string | null {
  const m = /協同：[^\s｜|]*/.exec(notes || '');
  return m ? m[0] : null;
}

const compareLessons = (a: ClassPeriodLesson, b: ClassPeriodLesson) => {
  const byClass = a.className.localeCompare(b.className, 'zh-Hant');
  if (byClass !== 0) return byClass;
  if (a.free !== b.free) return a.free ? 1 : -1;
  const bySubject = a.subjectName.localeCompare(b.subjectName, 'zh-Hant');
  if (bySubject !== 0) return bySubject;
  return a.venueName.localeCompare(b.venueName, 'zh-Hant');
};

/**
 * 各班在指定日期、節次上什麼、誰在上。
 * 沿用巡堂的放假／停課／暫時移課、暫時同班對調與已核准代課。
 * 備註同為一組「協同：…」且同班同科同場地才併成一列；分組、多科各一列。
 * 課表有班、該節沒課則列為 free。放假或該節停課不列班，只回傳原因。
 */
export function listClassPeriodLessons(params: {
  sessions: CourseSession[];
  requests: SubstituteRequest[];
  config: ClassPeriodScheduleConfig;
  isoDate: string;
  period: number;
}): ClassPeriodBoard {
  const { sessions, requests, config, isoDate, period } = params;
  const { dayOfWeek, reason } = effectiveScheduleDay(isoDate, period, config);
  if (!dayOfWeek) {
    return { closed: true, reason, lessons: [] };
  }

  const slot = sessions
    .filter((s) => s.dayOfWeek === dayOfWeek && s.period === period)
    .map((s) => applyTemporarySwap(s, isoDate, requests));

  const buckets = new Map<
    string,
    {
      className: string;
      subjectName: string;
      venueName: string;
      teacherNames: string[];
      originalTeacherNames: string[];
      pairKeys: Set<string>;
    }
  >();

  for (const s of slot) {
    const className = (s.className || '').trim();
    if (!className) continue;
    const subjectName = s.subjectName || '';
    const venueName = s.venueName || '';
    const coMark = s.isSplitGroup ? null : coTeachingMark(s.notes);
    // 分組常與協同一樣是同班同科同場地的多筆；只有同一「協同：」標記才併老師。
    const key = coMark
      ? `co\0${className}\0${subjectName}\0${venueName}\0${coMark}`
      : `one\0${s.id}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        className,
        subjectName,
        venueName,
        teacherNames: [],
        originalTeacherNames: [],
        pairKeys: new Set<string>(),
      };
      buckets.set(key, bucket);
    }
    const original = (s.teacherName || '').trim();
    const teaching = approvedCoverTeacherName(s, isoDate, requests) || original;
    // 同一組協同要對得上「誰代了誰」，不能各自去重把兩串名字錯開。
    const pairKey = `${original}\0${teaching}`;
    if (bucket.pairKeys.has(pairKey)) continue;
    bucket.pairKeys.add(pairKey);
    bucket.originalTeacherNames.push(original);
    bucket.teacherNames.push(teaching);
  }

  const taught = new Set(Array.from(buckets.values(), (b) => b.className));
  const lessons: ClassPeriodLesson[] = Array.from(buckets.values(), (b) => ({
    className: b.className,
    free: false,
    subjectName: b.subjectName,
    teacherNames: b.teacherNames,
    originalTeacherNames: b.originalTeacherNames,
    venueName: b.venueName,
  }));

  for (const className of scheduleClassNames(sessions)) {
    if (taught.has(className)) continue;
    lessons.push({
      className,
      free: true,
      subjectName: '',
      teacherNames: [],
      originalTeacherNames: [],
      venueName: '',
    });
  }

  lessons.sort(compareLessons);
  return { closed: false, reason, lessons };
}

const UNASSIGNED_TEACHER_NAME = '未指派教師';

/**
 * 校長當節課況不列出的占位課堂。
 * 「三年級選修班」這類選修班不是原班，整筆不顯示（含藝術與生活、原班普通教室）。
 * 本節無課由畫面另略過。
 */
export function isHiddenClassPeriodLesson(
  lesson: Pick<ClassPeriodLesson, 'className' | 'subjectName'>
): boolean {
  return lesson.className.trim().includes('選修班');
}

const GRADE_ROW_LABELS: Record<GradeYear, string> = {
  1: '一年級',
  2: '二年級',
  3: '三年級',
  4: '四年級',
  5: '五年級',
  6: '六年級',
};

export interface ClassPeriodGradeRow<T> {
  grade: GradeYear | null;
  label: string;
  lessons: T[];
}

/** 班序：甲乙丙丁、忠孝仁愛。字典序會把「乙」排到「甲」前面。 */
const CLASS_SECTION_ORDER = '甲乙丙丁戊己庚辛壬癸忠孝仁愛信義和平';

function compareClassNamesForRow(a: string, b: string): number {
  const left = a.replace(/\s+/g, '');
  const right = b.replace(/\s+/g, '');
  const leftTail = CLASS_SECTION_ORDER.indexOf(left.slice(-1));
  const rightTail = CLASS_SECTION_ORDER.indexOf(right.slice(-1));
  const leftStem = leftTail === -1 ? left : left.slice(0, -1);
  const rightStem = rightTail === -1 ? right : right.slice(0, -1);
  const byStem = leftStem.localeCompare(rightStem, 'zh-Hant');
  if (byStem !== 0) return byStem;
  const leftRank = leftTail === -1 ? CLASS_SECTION_ORDER.length : leftTail;
  const rightRank = rightTail === -1 ? CLASS_SECTION_ORDER.length : rightTail;
  if (leftRank !== rightRank) return leftRank - rightRank;
  return left.localeCompare(right, 'zh-Hant');
}

/** 當節課況依年級各成一列；認不出年級的班放在最後的「其他」。列內依班序，不依字典序。 */
export function groupClassPeriodLessonsByGrade<T extends { className: string }>(
  lessons: T[]
): ClassPeriodGradeRow<T>[] {
  const ordered = [...lessons].sort((a, b) => compareClassNamesForRow(a.className, b.className));
  const buckets = new Map<GradeYear | 'other', T[]>();
  for (const lesson of ordered) {
    const grade = gradeYearFromClassName(lesson.className);
    const key = grade ?? 'other';
    const list = buckets.get(key);
    if (list) list.push(lesson);
    else buckets.set(key, [lesson]);
  }
  const rows: ClassPeriodGradeRow<T>[] = [];
  for (const grade of [1, 2, 3, 4, 5, 6] as GradeYear[]) {
    const list = buckets.get(grade);
    if (list?.length) rows.push({ grade, label: GRADE_ROW_LABELS[grade], lessons: list });
  }
  const other = buckets.get('other');
  if (other?.length) rows.push({ grade: null, label: '其他', lessons: other });
  return rows;
}

/** 課表占位「未指派教師」不是任課老師，顯示時略過 */
export function assignedTeacherNames(names: string[]): string[] {
  return names.map((name) => name.trim()).filter((name) => name && name !== UNASSIGNED_TEACHER_NAME);
}

/**
 * 代課只標在被代的那位老師：「陳代課（代 王小明）、李老師」。
 * 未指派教師不顯示。兩串名字依同一堂課的順序對應。
 */
export function formatClassPeriodTeachers(
  lesson: Pick<ClassPeriodLesson, 'teacherNames' | 'originalTeacherNames'>
): string {
  const teachings = lesson.teacherNames;
  const originals = lesson.originalTeacherNames;
  const count = Math.max(teachings.length, originals.length);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const teaching = (teachings[i] || '').trim();
    const original = (originals[i] || '').trim();
    if (!teaching || teaching === UNASSIGNED_TEACHER_NAME) continue;
    if (original && original !== UNASSIGNED_TEACHER_NAME && original !== teaching) {
      parts.push(`${teaching}（代 ${original}）`);
    } else {
      parts.push(teaching);
    }
  }
  return parts.join('、');
}
