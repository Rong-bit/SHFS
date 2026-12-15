import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { dateToIsoLocal } from '../../utils/holidays';
import { buildPeriodDefinitions } from '../../utils/periodConfig';
import {
  type ClassPeriodLesson,
  currentPeriod,
  formatClassPeriodTeachers,
  groupClassPeriodLessonsByGrade,
  isHiddenClassPeriodLesson,
  listClassPeriodLessons,
} from '../../utils/patrolSchedule';

/** 校長巡堂：某日某節各班科目、任課老師與上課地點（只查詢） */
export const PatrolClassPeriodBoard: React.FC = () => {
  const { systemConfig, sessions, requests } = useApp();
  const periodDefs = useMemo(() => buildPeriodDefinitions(systemConfig), [systemConfig]);
  const [date, setDate] = useState(() => dateToIsoLocal(new Date()));
  const [period, setPeriod] = useState<number>(() => currentPeriod(new Date(), periodDefs) ?? 1);

  useEffect(() => {
    if (periodDefs.length > 0 && !periodDefs.some((p) => p.period === period)) setPeriod(1);
  }, [periodDefs, period]);

  const board = useMemo(
    () =>
      listClassPeriodLessons({
        sessions,
        requests,
        config: systemConfig,
        isoDate: date,
        period,
      }),
    [sessions, requests, systemConfig, date, period]
  );

  const teaching = board.lessons.filter(
    (lesson) => !lesson.free && !isHiddenClassPeriodLesson(lesson)
  );
  const gradeRows = groupClassPeriodLessonsByGrade<ClassPeriodLesson>(teaching);
  const teachingClassCount = new Set(teaching.map((lesson) => lesson.className)).size;
  const periodLabel = periodDefs.find((p) => p.period === period)?.label || `第${period}節`;

  return (
    <div className="space-y-4 max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3 bg-white border border-slate-200 rounded-2xl p-3 min-w-0">
        <label className="text-[11px] font-semibold text-slate-600 min-w-0 w-full sm:w-44 sm:shrink-0">
          日期
          <input
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
            className="mt-1 block w-full min-w-0 max-w-full min-h-11 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-base sm:text-sm"
          />
        </label>
        <label className="text-[11px] font-semibold text-slate-600 min-w-0 w-full sm:w-64 sm:shrink-0">
          節次
          <select
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value))}
            className="mt-1 block w-full min-w-0 max-w-full min-h-11 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-base sm:text-sm"
          >
            {periodDefs.map((p) => (
              <option key={p.period} value={p.period}>
                {p.label}（{p.timeRange}）
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            const now = new Date();
            setDate(dateToIsoLocal(now));
            setPeriod(currentPeriod(now, periodDefs) ?? period);
          }}
          className="w-full sm:w-auto shrink-0 min-h-11 px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 touch-manipulation"
        >
          回到現在
        </button>
        {!board.closed && (
          <p className="w-full sm:w-auto sm:ml-auto text-sm text-slate-600 sm:text-right">
            {periodLabel}有課 <strong className="text-slate-900">{teachingClassCount}</strong> 班
            {teaching.length > teachingClassCount ? `（${teaching.length} 堂）` : ''}
          </p>
        )}
      </div>

      <p className="text-xs text-slate-500">
        依課表顯示各班這一節的科目與任課老師。已核准的代課會改顯示代課老師；此頁只供查詢，不會登錄巡堂。
      </p>

      {board.closed ? (
        <p className="text-sm font-semibold text-amber-950 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-6 text-center">
          {board.reason || '這一天這一節不上課'}
        </p>
      ) : (
        <>
          {board.reason && (
            <p className="text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2">
              {board.reason}
            </p>
          )}
          {teaching.length === 0 ? (
            <p className="text-sm text-slate-500 bg-white border border-slate-200 rounded-2xl px-4 py-8 text-center">
              這一節沒有班級上課。
            </p>
          ) : (
            <div className="space-y-2">
              {gradeRows.map((row) => (
                <section
                  key={row.label}
                  className="flex items-stretch bg-white border border-slate-200 rounded-2xl overflow-hidden min-w-0"
                >
                  <h3 className="shrink-0 w-16 sm:w-20 flex items-center justify-center bg-slate-800 text-white text-xs sm:text-sm font-extrabold px-1.5 text-center leading-tight">
                    {row.label}
                  </h3>
                  <div className="flex gap-2 overflow-x-auto p-2 min-w-0">
                    {row.lessons.map((lesson, index) => {
                      const teachers = formatClassPeriodTeachers(lesson);
                      return (
                        <article
                          key={`${lesson.className}-${lesson.subjectName}-${lesson.venueName}-${index}`}
                          className="shrink-0 w-44 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                        >
                          <h4 className="text-sm font-extrabold text-slate-900 break-words">
                            {lesson.className}
                          </h4>
                          <p className="text-sm font-bold text-slate-800 mt-0.5 break-words">
                            {lesson.subjectName || '（未填科目）'}
                          </p>
                          {teachers && (
                            <p className="text-xs text-slate-700 mt-0.5 break-words">任課：{teachers}</p>
                          )}
                          {lesson.venueName && (
                            <p className="text-[11px] text-slate-500 mt-1 break-words">{lesson.venueName}</p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
