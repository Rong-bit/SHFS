import React, { useEffect, useState } from 'react';
import { BookOpen, ClipboardList, Stamp } from 'lucide-react';
import { MobileDock } from '../Common/MobileDock';
import { useApp } from '../../context/AppContext';
import { readPatrolReviewFocusId } from '../../utils/patrolDeepLink';
import { PatrolClassPeriodBoard } from './PatrolClassPeriodBoard';
import { PatrolPrincipalWeekly } from './PatrolPrincipalWeekly';
import { PatrolReviewInbox } from './PatrolReviewInbox';

type AffairsTab = 'lessons' | 'inbox' | 'weekly';

/** 生輔組／校長專用：巡堂會辦、（校長）當節課況與每周彙整 */
export const PatrolAffairsMain: React.FC = () => {
  const { currentRole } = useApp();
  const isPrincipal = currentRole === 'principal';
  // 勿 useMemo([])：核章／關閉提示後 session 已清，若鎖住舊 id 會讓已留存案殘留在「只看未留存」
  const focusCaseId = readPatrolReviewFocusId();
  const [tab, setTab] = useState<AffairsTab>(() =>
    focusCaseId || !isPrincipal ? 'inbox' : 'lessons'
  );

  // 角色切換時重設分頁，避免校長分頁殘留導致生輔組空白
  useEffect(() => {
    if (focusCaseId) setTab('inbox');
    else setTab(isPrincipal ? 'lessons' : 'inbox');
  }, [currentRole, isPrincipal, focusCaseId]);

  const mobileTitle =
    tab === 'lessons' ? '當節課況' : tab === 'weekly' ? '校長每周彙整核章' : '巡堂會辦';

  return (
    <div className="space-y-6 max-w-full min-w-0 overflow-x-clip">
      <h2 className="md:hidden text-lg font-extrabold text-slate-900">{mobileTitle}</h2>
      <div className="hidden md:flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {isPrincipal && (
          <button
            type="button"
            onClick={() => setTab('lessons')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-bold transition ${
              tab === 'lessons'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-300" />
            <span>當節課況</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('inbox')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-bold transition ${
            tab === 'inbox'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ClipboardList className="w-4 h-4 text-amber-300" />
          <span>巡堂會辦</span>
        </button>
        {isPrincipal && (
          <button
            type="button"
            onClick={() => setTab('weekly')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-bold transition ${
              tab === 'weekly'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Stamp className="w-4 h-4 text-indigo-300" />
            <span>校長每周彙整核章</span>
          </button>
        )}
      </div>

      {tab === 'lessons' && isPrincipal && <PatrolClassPeriodBoard />}
      {tab === 'inbox' && (
        <PatrolReviewInbox
          mode="staff"
          focusCaseId={focusCaseId}
          showPrincipalTools={isPrincipal}
        />
      )}
      {tab === 'weekly' && isPrincipal && <PatrolPrincipalWeekly />}

      {isPrincipal && (
        <MobileDock
          items={[
            {
              id: 'lessons',
              label: '當節課況',
              icon: <BookOpen className="w-4 h-4" />,
              active: tab === 'lessons',
              onClick: () => setTab('lessons'),
            },
            {
              id: 'inbox',
              label: '會辦',
              icon: <ClipboardList className="w-4 h-4" />,
              active: tab === 'inbox',
              onClick: () => setTab('inbox'),
            },
            {
              id: 'weekly',
              label: '週彙整',
              icon: <Stamp className="w-4 h-4" />,
              active: tab === 'weekly',
              onClick: () => setTab('weekly'),
            },
          ]}
        />
      )}
    </div>
  );
};
