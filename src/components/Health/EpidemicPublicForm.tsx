import React, { useEffect, useState } from 'react';
import {
  EpidemicPublicClass,
  EpidemicPublicSubmission,
  fetchEpidemicPublicDoc,
  publicSettingsFromLocation,
  submitEpidemicPublic,
} from '../../utils/epidemicPublicSync';
import {
  emptyEpidemicReportDraft,
  epidemicId,
  type EpidemicRemotePath,
} from '../../utils/epidemicStore';
import { EpidemicCaseDraft, EpidemicCaseFields, epidemicCaseErrors } from './EpidemicCaseFields';

type Props = { token: string };

export const EpidemicPublicForm: React.FC<Props> = ({ token }) => {
  const [classes, setClasses] = useState<EpidemicPublicClass[]>([]);
  const [unitName, setUnitName] = useState('');
  const [remotePath, setRemotePath] = useState<EpidemicRemotePath | ''>('');
  const [className, setClassName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [draft, setDraft] = useState<EpidemicCaseDraft>(emptyEpidemicReportDraft());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const settings = publicSettingsFromLocation(window.location.search);
    void fetchEpidemicPublicDoc(token, settings)
      .then((result) => {
        if (cancelled) return;
        if (!result.doc) {
          setError('這份填寫連結還沒準備好，或已經失效。請向衛生組索取新連結。');
          return;
        }
        setClasses(result.doc.classes || []);
        setUnitName(result.doc.unitName || '');
        setRemotePath(result.remotePath);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '無法開啟填寫頁。');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const seats = classes.find((c) => c.className === className)?.seats || [];
  const student = seats.find((s) => s.studentId === studentId);

  const submit = async () => {
    const problems = epidemicCaseErrors(draft);
    if (!student) {
      setError('請選擇班級與座號。');
      return;
    }
    if (problems.length > 0) {
      setError(problems[0]);
      return;
    }
    setSending(true);
    setError('');
    const submission: EpidemicPublicSubmission = {
      ...draft,
      id: epidemicId('sub'),
      studentId: student.studentId,
      className,
      seatNo: student.seatNo,
      submittedAt: Date.now(),
      source: 'student',
    };
    try {
      await submitEpidemicPublic(
        token,
        publicSettingsFromLocation(window.location.search),
        remotePath,
        submission
      );
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '送出失敗。');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-slate-900 text-white px-4 py-4">
        <p className="text-xs text-amber-300">衛生組</p>
        <h1 className="text-lg font-bold">{unitName || '學生疫調'}・上呼吸道感染</h1>
      </header>
      <main className="max-w-xl mx-auto p-4">
        {loading && <p className="text-sm text-slate-500">開啟中…</p>}
        {done && (
          <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-2">
            <h2 className="text-lg font-bold">已送出</h2>
            <p className="text-sm text-slate-600">謝謝。衛生組會收到這份填答。若症狀有變化，請再聯絡導師或衛生組。</p>
          </div>
        )}
        {!loading && !done && classes.length === 0 && error && (
          <p className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
        {!loading && !done && classes.length > 0 && (
          <form
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <p className="text-sm text-slate-600">請選自己的班級與座號，確認姓名後填寫。此頁不顯示身分證與聯絡資料。</p>
            <label className="block text-xs font-semibold text-slate-600">
              班級
              <select
                className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                value={className}
                onChange={(e) => {
                  setClassName(e.target.value);
                  setStudentId('');
                }}
              >
                <option value="">請選擇</option>
                {classes.map((item) => (
                  <option key={item.className} value={item.className}>
                    {item.className}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              座號
              <select
                className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                disabled={!className}
              >
                <option value="">請選擇</option>
                {seats.map((seat) => (
                  <option key={seat.studentId} value={seat.studentId}>
                    {seat.seatNo} {seat.name}
                  </option>
                ))}
              </select>
            </label>
            {student && (
              <p className="text-sm bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                請確認是你本人：{student.name}（{className} {student.seatNo} 號）
              </p>
            )}
            <EpidemicCaseFields value={draft} onChange={setDraft} />
            {error && (
              <p className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={sending || classes.length === 0}
              className="w-full py-3 rounded-xl bg-amber-500 text-slate-950 font-bold disabled:opacity-40"
            >
              {sending ? '送出中…' : '送出疫調'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
};
