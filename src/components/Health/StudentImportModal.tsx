import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { ModalShell } from '../Common/ModalShell';
import { EpidemicStudent } from '../../utils/epidemicStore';
import {
  downloadStudentRosterTemplate,
  matrixToRosterRecords,
  parseStudentRosterRows,
} from '../../utils/epidemicRoster';

type Props = {
  onClose: () => void;
  onImport: (students: EpidemicStudent[]) => void;
};

export const StudentImportModal: React.FC<Props> = ({ onClose, onImport }) => {
  const [students, setStudents] = useState<EpidemicStudent[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [reading, setReading] = useState(false);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setReading(true);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const book = XLSX.read(buf, { type: 'array', cellDates: true });
      let best: ReturnType<typeof parseStudentRosterRows> | null = null;
      for (const name of book.SheetNames) {
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], {
          header: 1,
          defval: '',
          raw: false,
        });
        const rows = matrixToRosterRecords(matrix);
        if (!rows) continue;
        const parsed = parseStudentRosterRows(rows);
        if (!best || parsed.students.length > best.students.length) best = parsed;
      }
      if (!best) {
        setStudents([]);
        setErrors(['找不到表頭。請確認檔案裡有班級、座號、姓名。']);
        return;
      }
      setStudents(best.students);
      setErrors(best.errors);
    } catch (err) {
      setStudents([]);
      setErrors([err instanceof Error ? err.message : '無法讀取這個檔案。']);
    } finally {
      setReading(false);
    }
  };

  return (
    <ModalShell panelClassName="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg">
      <div className="p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">匯入全校學生名冊</h2>
          <p className="text-xs text-slate-500 mt-1">
            接受 CSV 或 Excel。表頭需有班級、座號、姓名；若有身分證、性別、出生日期、地址、聯絡人與電話會一併帶入。同一班級與座號再匯入時會更新該生。
          </p>
        </div>
        <button
          type="button"
          onClick={downloadStudentRosterTemplate}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 font-bold text-slate-800"
        >
          下載範本
        </button>
        <input
          type="file"
          accept=".csv,.xlsx,.xls,text/csv"
          className="block w-full text-sm"
          onChange={(e) => void onFile(e.target.files?.[0] || null)}
        />
        {reading && <p className="text-sm text-slate-500">讀取中…</p>}
        {fileName && !reading && (
          <p className="text-sm text-slate-700">
            {fileName}：可匯入 {students.length} 人
          </p>
        )}
        {errors.length > 0 && (
          <ul className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1 max-h-32 overflow-y-auto">
            {errors.slice(0, 8).map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-sm rounded-xl border border-slate-300"
          >
            取消
          </button>
          <button
            type="button"
            disabled={students.length === 0}
            onClick={() => onImport(students)}
            className="px-3 py-2 text-sm rounded-xl bg-amber-500 text-slate-950 font-bold disabled:opacity-40"
          >
            匯入
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
