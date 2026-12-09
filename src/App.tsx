import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { TeacherPortalMain } from './components/TeacherPortal/TeacherPortalMain';
import { AcademicAffairsMain } from './components/AcademicAffairs/AcademicAffairsMain';
import { AccountingSettlement } from './components/Accounting/AccountingSettlement';
import { AdminSettings } from './components/Admin/AdminSettings';
import { PatrolAffairsMain } from './components/Patrol/PatrolAffairsMain';
import { PrintNoticeModal } from './components/TeacherPortal/PrintNoticeModal';
import { ScheduleImportModal } from './components/ScheduleImport/ScheduleImportModal';
import { LoginAuthModal } from './components/Common/LoginAuthModal';
import { isActingHomeroomOnlyRequest } from './utils/actingHomeroomPayrollRegister';
import {
  dismissPatrolReviewFocus,
  PATROL_REVIEW_FOCUS_CLEARED_EVENT,
  readPatrolReviewFocusId,
  suggestRoleForPatrolReviewFocus,
} from './utils/patrolDeepLink';
import { resolveStaffSubunit } from './utils/academicOfficeStaff';
import { EpidemicWorkbench } from './components/Health/EpidemicWorkbench';
import { EpidemicPublicForm } from './components/Health/EpidemicPublicForm';

const PATROL_FOCUS_ROLE_LABEL: Record<string, string> = {
  teacher: '教師',
  academic: '教學組',
  student_affairs: '生輔組',
  principal: '校長',
};

const AppContent: React.FC = () => {
  const { 
    currentRole,
    currentAcademicStaff,
    printModalRequest, 
    setPrintModalRequest, 
    isImportModalOpen, 
    setIsImportModalOpen,
    isLoginAuthOpen,
    setIsLoginAuthOpen,
    loginAuthTarget
  } = useApp();
  const [patrolFocusId, setPatrolFocusId] = useState(() => readPatrolReviewFocusId());
  const suggestedPatrolRole = suggestRoleForPatrolReviewFocus(patrolFocusId);
  const suggestedPatrolRoleLabel = suggestedPatrolRole
    ? PATROL_FOCUS_ROLE_LABEL[suggestedPatrolRole]
    : null;

  useEffect(() => {
    const clear = () => setPatrolFocusId(null);
    window.addEventListener(PATROL_REVIEW_FOCUS_CLEARED_EVENT, clear);
    return () => window.removeEventListener(PATROL_REVIEW_FOCUS_CLEARED_EVENT, clear);
  }, []);

  return (
    <div className="min-h-screen max-w-full overflow-x-clip bg-slate-100 text-slate-900 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0">
      
      {/* Universal Top Bar & Role Navigation */}
      <Header />

      {patrolFocusId && (
        <div className="print:hidden bg-amber-50 border-b border-amber-200 text-amber-950 text-sm px-4 py-2 text-center flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span>
            您正從會辦通知信開啟案件。請切換至
            {suggestedPatrolRoleLabel ? (
              <>「{suggestedPatrolRoleLabel}」</>
            ) : (
              <>對應身分（教師／教學組／生輔組／校長）</>
            )}
            並開啟「巡堂會辦」後核章。
          </span>
          <button
            type="button"
            onClick={() => dismissPatrolReviewFocus()}
            className="underline font-semibold hover:text-amber-800"
          >
            關閉提示
          </button>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 overflow-x-clip">
        {currentRole === 'teacher' && <TeacherPortalMain />}
        {currentRole === 'academic' && <AcademicAffairsMain />}
        {currentRole === 'accounting' && <AccountingSettlement />}
        {currentRole === 'student_affairs' &&
          resolveStaffSubunit(currentAcademicStaff, currentRole) === 'health_section' && (
            <EpidemicWorkbench />
          )}
        {(currentRole === 'principal' ||
          (currentRole === 'student_affairs' &&
            resolveStaffSubunit(currentAcademicStaff, currentRole) !== 'health_section')) && (
          <PatrolAffairsMain key={currentRole} />
        )}
        {currentRole === 'admin' && <AdminSettings />}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-slate-800 text-slate-400 text-xs py-4 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-3 items-center gap-2 text-center sm:text-left">
          <div className="sm:justify-self-start">教務系統</div>
          <div className="text-slate-500 sm:justify-self-center sm:text-center">
            Copyright © 2026 Huang Jun-rong
          </div>
          <div className="text-slate-500 text-[11px] sm:justify-self-end sm:text-right">
            教育部技術型高中部定授課標準
          </div>
        </div>
      </footer>

      {/* Timetable Excel / CSV Import Wizard Modal */}
      {isImportModalOpen && (
        <ScheduleImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
        />
      )}

      {/* 校內代課／調課通知單；僅代導師不列印通知單 */}
      {printModalRequest && !isActingHomeroomOnlyRequest(printModalRequest) && (
        <PrintNoticeModal
          request={printModalRequest}
          onClose={() => setPrintModalRequest(null)}
        />
      )}

      {/* Identity Login Password Authentication Modal */}
      <LoginAuthModal
        isOpen={isLoginAuthOpen}
        target={loginAuthTarget}
        onClose={() => setIsLoginAuthOpen(false)}
      />

    </div>
  );
};

function readEpidemicFormToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = new URLSearchParams(window.location.search).get('epidemicForm');
  return token && /^[a-zA-Z0-9]{8,128}$/.test(token) ? token : null;
}

export default function App() {
  const epidemicToken = readEpidemicFormToken();
  return (
    <AppProvider>
      {epidemicToken ? <EpidemicPublicForm token={epidemicToken} /> : <AppContent />}
    </AppProvider>
  );
}
