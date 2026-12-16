import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalShell } from '../Common/ModalShell';
import { downloadBlobFile } from '../../utils/downloadBlob';
import {
  EpidemicReport,
  EpidemicState,
  EpidemicStudent,
  classStudentCount,
  emptyEpidemicReportDraft,
  epidemicId,
  loadEpidemicState,
  newEpidemicFormToken,
  normalizeEpidemicState,
  rosterKey,
  saveEpidemicState,
  sortedClassNames,
  teacherCountForClass,
} from '../../utils/epidemicStore';
import {
  downloadStudentRosterTemplate,
  formatEpidemicDate,
  formatEpidemicGender,
  mergeRoster,
} from '../../utils/epidemicRoster';
import { buildEpidemicCsv, epidemicExportFileName } from '../../utils/epidemicExport';
import {
  buildEpidemicFormUrl,
  deleteEpidemicRemote,
  epidemicCloudReady,
  fetchEpidemicPublicDoc,
  isEpidemicFormToken,
  mergeRemoteSubmissions,
  publishEpidemicRoster,
} from '../../utils/epidemicPublicSync';
import { EpidemicCaseDraft, EpidemicCaseFields, epidemicCaseErrors } from './EpidemicCaseFields';
import { StudentImportModal } from './StudentImportModal';

type Tab = 'roster' | 'link' | 'cases';

export const EpidemicWorkbench: React.FC = () => {
  const { systemConfig } = useApp();
  const [state, setState] = useState<EpidemicState>(() => loadEpidemicState());
  const [tab, setTab] = useState<Tab>('roster');
  const [importOpen, setImportOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [editingStudent, setEditingStudent] = useState<EpidemicStudent | null>(null);
  const [caseStudentId, setCaseStudentId] = useState('');
  const [caseDraft, setCaseDraft] = useState<EpidemicCaseDraft | null>(null);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const cloud = epidemicCloudReady();

  const persist = (next: EpidemicState) => {
    const normalized = normalizeEpidemicState(next);
    setState(normalized);
    saveEpidemicState(normalized);
    return normalized;
  };

  useEffect(() => {
    if (state.unitName || !systemConfig.schoolName) return;
    persist({ ...state, unitName: systemConfig.schoolName });
    // 只在第一次帶入校名
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [systemConfig.schoolName]);

  const classes = useMemo(() => sortedClassNames(state.students), [state.students]);
  const studentById = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('已複製填寫連結。');
    } catch {
      setMessage(text);
    }
  };

  const publish = async (next: EpidemicState) => {
    const published = await publishEpidemicRoster(next);
    return persist({ ...next, remotePath: published.remotePath });
  };

  const formUrl = (() => {
    if (!isEpidemicFormToken(state.formToken)) return '';
    try {
      return buildEpidemicFormUrl(state.formToken, cloud.settings);
    } catch {
      return '';
    }
  })();

  const refreshPublishedRoster = async (next: EpidemicState, lead: string) => {
    if (!isEpidemicFormToken(next.formToken)) {
      setMessage(lead);
      return;
    }
    if (!epidemicCloudReady().ready) {
      setMessage(`${lead} 雲端同步未開啟，學生填寫頁上的名冊尚未更新。`);
      return;
    }
    try {
      const saved = await publish(next);
      setMessage(`${lead} 學生填寫頁名冊已更新。`);
      return saved;
    } catch (err) {
      setError(err instanceof Error ? err.message : '名冊已儲存，但填寫頁更新失敗。');
      setMessage(lead);
    }
  };

  const ensureLink = async () => {
    setError('');
    setMessage('');
    if (!cloud.ready) {
      setError('雲端同步未開啟。這台電腦仍可代填與匯出；學生手機連結要等雲端同步開啟後才收得到。');
      return;
    }
    if (state.students.length === 0) {
      setError('請先匯入學生名冊。');
      return;
    }
    setBusy(true);
    try {
      const token = isEpidemicFormToken(state.formToken) ? state.formToken : newEpidemicFormToken();
      const next = persist({ ...state, formToken: token });
      const saved = await publish(next);
      await copyText(buildEpidemicFormUrl(saved.formToken, cloud.settings));
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法產生連結。');
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    if (!window.confirm('重新產生後，舊的學生連結會失效。尚未收回的填答會先收回再換新連結。')) return;
    setBusy(true);
    setError('');
    try {
      let current = state;
      if (isEpidemicFormToken(state.formToken) && cloud.ready) {
        const { doc } = await fetchEpidemicPublicDoc(
          state.formToken,
          cloud.settings,
          state.remotePath
        );
        if (doc) {
          current = persist({
            ...state,
            reports: mergeRemoteSubmissions(state, doc.submissions),
          });
        }
        await deleteEpidemicRemote(current.formToken, current.remotePath);
      }
      const token = newEpidemicFormToken();
      const next = persist({ ...current, formToken: token, remotePath: '' });
      if (cloud.ready) {
        const saved = await publish(next);
        await copyText(buildEpidemicFormUrl(saved.formToken, cloud.settings));
      } else {
        setError('雲端同步未開啟，新連結尚未發布到學生手機。');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法重新產生連結。');
    } finally {
      setBusy(false);
    }
  };

  const pullCases = async () => {
    if (!state.formToken || !cloud.ready) {
      setError('雲端同步未開啟，目前只能使用這台電腦上的填答。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { doc, remotePath } = await fetchEpidemicPublicDoc(
        state.formToken,
        cloud.settings,
        state.remotePath
      );
      if (!doc) {
        setMessage('雲端還沒有這份填寫頁。請先發布連結。');
        return;
      }
      const reports = mergeRemoteSubmissions(state, doc.submissions);
      const added = reports.length - state.reports.length;
      persist({ ...state, reports, remotePath: remotePath || state.remotePath });
      setMessage(added > 0 ? `已收回 ${added} 筆學生填答。` : '沒有新的學生填答。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '收回填答失敗。');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!state.unitName.trim()) {
      setError('請先填通報單位名稱，否則通報檔會被退件。');
      return;
    }
    const reports = state.reports.filter((r) => selected.includes(r.id));
    if (reports.length === 0) {
      setError('請先勾選要匯出的疫調。');
      return;
    }
    const missing = reports.filter((report) => !studentById.has(report.studentId)).length;
    const csv = buildEpidemicCsv(state, reports);
    const written = csv.replace(/^\uFEFF/, '').split('\r\n').length - 1;
    if (written === 0) {
      setError('勾選的疫調在名冊裡找不到學生，沒有寫出任何一列。');
      return;
    }
    downloadBlobFile(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      epidemicExportFileName()
    );
    setError('');
    setMessage(
      missing > 0
        ? `已匯出 ${written} 筆。另有 ${missing} 筆名冊已無該生，未寫入。`
        : `已匯出 ${written} 筆。`
    );
  };

  const openNewCase = (studentId: string) => {
    const student = studentById.get(studentId);
    if (!student) return;
    setCaseStudentId(studentId);
    setEditingReportId(null);
    setCaseDraft(emptyEpidemicReportDraft(student));
  };

  const openEditCase = (report: EpidemicReport) => {
    setCaseStudentId(report.studentId);
    setEditingReportId(report.id);
    const { id: _id, studentId: _sid, submittedAt: _at, source: _src, ...draft } = report;
    setCaseDraft(draft);
  };

  const saveCase = () => {
    if (!caseDraft || !caseStudentId) return;
    const problems = epidemicCaseErrors(caseDraft);
    if (problems.length > 0) {
      setError(problems[0]);
      return;
    }
    const reports = editingReportId
      ? state.reports.map((r) =>
          r.id === editingReportId ? { ...r, ...caseDraft, studentId: caseStudentId } : r
        )
      : [
          {
            ...caseDraft,
            id: epidemicId('rpt'),
            studentId: caseStudentId,
            submittedAt: Date.now(),
            source: 'staff' as const,
          },
          ...state.reports,
        ];
    persist({ ...state, reports });
    setCaseDraft(null);
    setError('');
    setMessage(editingReportId ? '已更新這筆疫調。' : '已代填一筆疫調。');
    setTab('cases');
  };

  const saveStudent = () => {
    if (!editingStudent) return;
    if (!editingStudent.className || !editingStudent.seatNo || !editingStudent.name) {
      setError('班級、座號、姓名不可空白。');
      return;
    }
    const clash = state.students.some(
      (s) =>
        s.id !== editingStudent.id &&
        rosterKey(s.className, s.seatNo) === rosterKey(editingStudent.className, editingStudent.seatNo)
    );
    if (clash) {
      setError('這個班級座號已經有另一位學生。');
      return;
    }
    const student: EpidemicStudent = {
      ...editingStudent,
      className: editingStudent.className.trim(),
      seatNo: editingStudent.seatNo.trim(),
      name: editingStudent.name.trim(),
      gender: formatEpidemicGender(editingStudent.gender),
      idNumber: editingStudent.idNumber.replace(/\s+/g, '').toUpperCase(),
      birthDate: formatEpidemicDate(editingStudent.birthDate),
    };
    const next = persist({
      ...state,
      students: state.students.map((s) => (s.id === student.id ? student : s)),
    });
    setEditingStudent(null);
    setError('');
    void refreshPublishedRoster(next, '已更新學生資料。');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
        <h1 className="text-xl font-bold text-slate-900">衛生組・學生疫調</h1>
        <p className="text-sm text-slate-500 mt-1">
          上呼吸道感染。匯入全校名冊、請學生用連結填寫，再匯出通報 CSV。
        </p>
        <label className="block mt-4 max-w-md">
          <span className="text-xs font-semibold text-slate-600">通報單位名稱</span>
          <input
            className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            value={state.unitName}
            onChange={(e) => persist({ ...state, unitName: e.target.value })}
            placeholder="須與通報系統登記名稱相同"
          />
        </label>
      </div>

      {(message || error || !cloud.ready) && (
        <div className="space-y-2">
          {!cloud.ready && (
            <p className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-2">
              雲端同步未開啟。這台電腦可以代填與匯出；學生手機連結要等雲端同步開啟後才收得到。
            </p>
          )}
          {message && (
            <p className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 break-all">
              {message}
            </p>
          )}
          {error && (
            <p className="text-sm bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['roster', '學生名冊'],
            ['link', '填寫連結'],
            ['cases', '疫調清單'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-2 rounded-xl text-sm font-bold ${
              tab === id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'roster' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">目前 {state.students.length} 人</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={downloadStudentRosterTemplate}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-800"
              >
                下載範本
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
              >
                匯入 CSV / Excel
              </button>
            </div>
          </div>
          {classes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="py-2 pr-3">班級</th>
                    <th className="py-2 pr-3">學生人數</th>
                    <th className="py-2">班級教師人數</th>
                  </tr>
                </thead>
                <tbody>
                  {classes.map((className) => (
                    <tr key={className} className="border-t border-slate-100">
                      <td className="py-2 pr-3">{className}</td>
                      <td className="py-2 pr-3">{classStudentCount(state.students, className)}</td>
                      <td className="py-2">
                        <input
                          type="number"
                          min={0}
                          className="w-24 border border-slate-300 rounded-lg px-2 py-1"
                          value={teacherCountForClass(state, className)}
                          onChange={(e) => {
                            const teacherCount = Math.max(0, Number(e.target.value) || 0);
                            const classMeta = [
                              ...state.classMeta.filter((m) => m.className !== className),
                              { className, teacherCount },
                            ];
                            persist({ ...state, classMeta });
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="overflow-x-auto max-h-[28rem]">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-2 pr-2">班級</th>
                  <th className="py-2 pr-2">座號</th>
                  <th className="py-2 pr-2">姓名</th>
                  <th className="py-2 pr-2">性別</th>
                  <th className="py-2 pr-2">身分證</th>
                  <th className="py-2"> </th>
                </tr>
              </thead>
              <tbody>
                {state.students.map((student) => (
                  <tr key={student.id} className="border-t border-slate-100">
                    <td className="py-1.5 pr-2">{student.className}</td>
                    <td className="py-1.5 pr-2">{student.seatNo}</td>
                    <td className="py-1.5 pr-2">{student.name}</td>
                    <td className="py-1.5 pr-2">{student.gender}</td>
                    <td className="py-1.5 pr-2">{student.idNumber}</td>
                    <td className="py-1.5 text-right">
                      <button
                        type="button"
                        className="text-xs font-bold text-indigo-700"
                        onClick={() => setEditingStudent(student)}
                      >
                        修改
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'link' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <p className="text-sm text-slate-600">
            全校一條連結。學生選班級與座號、確認姓名後填寫。頁面不顯示身分證、地址與電話。
          </p>
          {formUrl && (
            <p className="text-xs break-all bg-slate-50 border border-slate-200 rounded-xl p-3">
              {formUrl}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void ensureLink()}
              className="px-3 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-40"
            >
              {state.formToken ? '複製並更新連結' : '產生學生填寫連結'}
            </button>
            {state.formToken && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void regenerate()}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                重新產生（舊連結失效）
              </button>
            )}
          </div>
        </section>
      )}

      {tab === 'cases' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select
              className="border border-slate-300 rounded-xl px-2 py-2 text-sm"
              value={caseStudentId}
              onChange={(e) => setCaseStudentId(e.target.value)}
            >
              <option value="">選擇學生以代填</option>
              {state.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.className} {s.seatNo} {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!caseStudentId}
              onClick={() => openNewCase(caseStudentId)}
              className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold disabled:opacity-40"
            >
              代填
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void pullCases()}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              收回學生填答
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="px-3 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold"
            >
              匯出勾選 CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-2 pr-2">
                    <input
                      type="checkbox"
                      checked={
                        state.reports.length > 0 && selected.length === state.reports.length
                      }
                      onChange={(e) =>
                        setSelected(e.target.checked ? state.reports.map((r) => r.id) : [])
                      }
                    />
                  </th>
                  <th className="py-2 pr-2">學生</th>
                  <th className="py-2 pr-2">發病日</th>
                  <th className="py-2 pr-2">來源</th>
                  <th className="py-2"> </th>
                </tr>
              </thead>
              <tbody>
                {state.reports.map((report) => {
                  const student = studentById.get(report.studentId);
                  return (
                    <tr key={report.id} className="border-t border-slate-100">
                      <td className="py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={selected.includes(report.id)}
                          onChange={(e) =>
                            setSelected((cur) =>
                              e.target.checked
                                ? [...cur, report.id]
                                : cur.filter((id) => id !== report.id)
                            )
                          }
                        />
                      </td>
                      <td className="py-2 pr-2">
                        {student
                          ? `${student.className} ${student.seatNo} ${student.name}`
                          : '（名冊已無此人）'}
                      </td>
                      <td className="py-2 pr-2">{report.onsetDate}</td>
                      <td className="py-2 pr-2">{report.source === 'student' ? '學生' : '衛生組'}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          className="text-xs font-bold text-indigo-700"
                          onClick={() => openEditCase(report)}
                        >
                          修改
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {state.reports.length === 0 && (
              <p className="text-sm text-slate-500 py-4">還沒有疫調。可代填，或等學生送出後按收回。</p>
            )}
          </div>
        </section>
      )}

      {importOpen && (
        <StudentImportModal
          onClose={() => setImportOpen(false)}
          onImport={(incoming) => {
            const merged = mergeRoster(state.students, incoming);
            const next = persist({ ...state, students: merged.students });
            setImportOpen(false);
            setError('');
            void refreshPublishedRoster(
              next,
              `名冊已更新：新增 ${merged.added} 人、更新 ${merged.updated} 人。`
            );
          }}
        />
      )}

      {editingStudent && (
        <ModalShell panelClassName="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg">
          <form
            className="p-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveStudent();
            }}
          >
            <h2 className="font-bold text-slate-900">修改學生資料</h2>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['className', '班級'],
                  ['seatNo', '座號'],
                  ['name', '姓名'],
                  ['gender', '性別'],
                  ['idNumber', '身分證／居留證'],
                  ['birthDate', '出生日期'],
                  ['contactName', '聯絡人'],
                  ['contactMobile', '手機'],
                  ['addressCity', '縣市'],
                  ['addressDistrict', '行政區'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="text-xs text-slate-600">
                  {label}
                  <input
                    className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-slate-900"
                    value={editingStudent[key]}
                    onChange={(e) =>
                      setEditingStudent({
                        ...editingStudent,
                        [key]: e.target.value,
                      } as EpidemicStudent)
                    }
                  />
                </label>
              ))}
            </div>
            <label className="text-xs text-slate-600 block">
              地址
              <input
                className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
                value={editingStudent.addressDetail}
                onChange={(e) =>
                  setEditingStudent({ ...editingStudent, addressDetail: e.target.value })
                }
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="px-3 py-2 text-sm" onClick={() => setEditingStudent(null)}>
                取消
              </button>
              <button type="submit" className="px-3 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold">
                儲存
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {caseDraft && (
        <ModalShell panelClassName="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl">
          <form
            className="p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveCase();
            }}
          >
            <h2 className="font-bold text-slate-900">
              {studentById.get(caseStudentId)
                ? `${studentById.get(caseStudentId)!.className} ${studentById.get(caseStudentId)!.seatNo} ${studentById.get(caseStudentId)!.name}`
                : '疫調'}
            </h2>
            <EpidemicCaseFields value={caseDraft} onChange={setCaseDraft} />
            <div className="flex justify-end gap-2">
              <button type="button" className="px-3 py-2 text-sm" onClick={() => setCaseDraft(null)}>
                取消
              </button>
              <button type="submit" className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">
                儲存
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
};
