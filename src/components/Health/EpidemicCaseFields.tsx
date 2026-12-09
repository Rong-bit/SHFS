import React from 'react';
import {
  EPIDEMIC_SYMPTOMS,
  EpidemicRapid,
  EpidemicReport,
  EpidemicYesNo,
} from '../../utils/epidemicStore';
import { formatEpidemicDate } from '../../utils/epidemicRoster';

export type EpidemicCaseDraft = Omit<EpidemicReport, 'id' | 'studentId' | 'submittedAt' | 'source'>;

const labelClass = 'block text-xs font-semibold text-slate-600 mb-1';
const inputClass =
  'w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900';

function toInputDate(value: string): string {
  const matched = String(value || '').match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!matched) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  }
  return `${matched[1]}-${matched[2].padStart(2, '0')}-${matched[3].padStart(2, '0')}`;
}

export function epidemicCaseErrors(draft: EpidemicCaseDraft): string[] {
  const errors: string[] = [];
  if (!draft.onsetDate) errors.push('請填發病日期。');
  if (draft.symptoms.length === 0) errors.push('請至少選一項發病症狀。');
  if (draft.soughtCare === '是' && !draft.careDate) errors.push('已就醫時請填就醫日期。');
  if (draft.onLeave === '是' && !draft.leaveStart) errors.push('請假時請填請假起始日。');
  return errors;
}

type Props = {
  value: EpidemicCaseDraft;
  onChange: (next: EpidemicCaseDraft) => void;
};

export const EpidemicCaseFields: React.FC<Props> = ({ value, onChange }) => {
  const set = (patch: Partial<EpidemicCaseDraft>) => onChange({ ...value, ...patch });
  const setDate = (key: keyof EpidemicCaseDraft, raw: string) => {
    set({ [key]: raw ? formatEpidemicDate(raw) : '' } as Partial<EpidemicCaseDraft>);
  };
  const toggleSymptom = (symptom: string) => {
    const has = value.symptoms.includes(symptom);
    set({
      symptoms: has ? value.symptoms.filter((s) => s !== symptom) : [...value.symptoms, symptom],
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label>
          <span className={labelClass}>發病日期</span>
          <input
            type="date"
            className={inputClass}
            value={toInputDate(value.onsetDate)}
            onChange={(e) => setDate('onsetDate', e.target.value)}
            required
          />
        </label>
        <label>
          <span className={labelClass}>學校接獲家長通知日期</span>
          <input
            type="date"
            className={inputClass}
            value={toInputDate(value.notifiedDate)}
            onChange={(e) => setDate('notifiedDate', e.target.value)}
          />
        </label>
      </div>

      <fieldset>
        <legend className={labelClass}>發病症狀（可複選）</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {EPIDEMIC_SYMPTOMS.map((symptom) => (
            <label key={symptom} className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={value.symptoms.includes(symptom)}
                onChange={() => toggleSymptom(symptom)}
              />
              {symptom}
            </label>
          ))}
        </div>
      </fieldset>

      <YesNoField
        label="是否就醫"
        value={value.soughtCare}
        onChange={(soughtCare) => set({ soughtCare })}
      />
      {value.soughtCare === '是' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>
            <span className={labelClass}>就醫日期</span>
            <input
              type="date"
              className={inputClass}
              value={toInputDate(value.careDate)}
              onChange={(e) => setDate('careDate', e.target.value)}
            />
          </label>
          <label>
            <span className={labelClass}>就醫院所名稱</span>
            <input
              className={inputClass}
              value={value.careFacility}
              onChange={(e) => set({ careFacility: e.target.value })}
            />
          </label>
          <label className="sm:col-span-2">
            <span className={labelClass}>醫師診斷</span>
            <input
              className={inputClass}
              value={value.diagnosis}
              onChange={(e) => set({ diagnosis: e.target.value })}
            />
          </label>
          <YesNoField
            label="是否住院"
            value={value.hospitalized}
            onChange={(hospitalized) => set({ hospitalized })}
          />
          {value.hospitalized === '是' && (
            <>
              <label>
                <span className={labelClass}>住院日期</span>
                <input
                  type="date"
                  className={inputClass}
                  value={toInputDate(value.hospitalDate)}
                  onChange={(e) => setDate('hospitalDate', e.target.value)}
                />
              </label>
              <label className="sm:col-span-2">
                <span className={labelClass}>住院情形</span>
                <input
                  className={inputClass}
                  value={value.hospitalStatus}
                  onChange={(e) => set({ hospitalStatus: e.target.value })}
                />
              </label>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SelectField
          label="流感快篩"
          value={value.fluRapid}
          options={['陽性', '陰性', '未篩檢']}
          onChange={(fluRapid) => set({ fluRapid: fluRapid as EpidemicRapid })}
        />
        <SelectField
          label="COVID-19 快篩"
          value={value.covidRapid}
          options={['陽性', '陰性', '未篩檢']}
          onChange={(covidRapid) => set({ covidRapid: covidRapid as EpidemicRapid })}
        />
        <SelectField
          label="抗病毒藥劑"
          value={value.antiviral}
          options={['未使用', '使用']}
          onChange={(antiviral) => set({ antiviral })}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label>
          <span className={labelClass}>本季已接種流感疫苗日期</span>
          <input
            type="date"
            className={inputClass}
            value={toInputDate(value.fluVaccineDate)}
            onChange={(e) => setDate('fluVaccineDate', e.target.value)}
          />
        </label>
        <label>
          <span className={labelClass}>本季已接種 COVID-19 疫苗日期</span>
          <input
            type="date"
            className={inputClass}
            value={toInputDate(value.covidVaccineDate)}
            onChange={(e) => setDate('covidVaccineDate', e.target.value)}
          />
        </label>
      </div>

      <YesNoField
        label="個案家人是否有疑似症狀"
        value={value.familySymptomatic}
        onChange={(familySymptomatic) => set({ familySymptomatic })}
      />
      {value.familySymptomatic === '是' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>
            <span className={labelClass}>與個案關係</span>
            <input
              className={inputClass}
              value={value.familyRelation}
              onChange={(e) => set({ familyRelation: e.target.value })}
            />
          </label>
          <label>
            <span className={labelClass}>家人發病日</span>
            <input
              type="date"
              className={inputClass}
              value={toInputDate(value.familyOnset)}
              onChange={(e) => setDate('familyOnset', e.target.value)}
            />
          </label>
          <SelectField
            label="家人是否就醫"
            value={value.familySoughtCare}
            options={['', '是', '否']}
            optionLabels={['（未填）', '是', '否']}
            onChange={(familySoughtCare) =>
              set({ familySoughtCare: familySoughtCare as '' | EpidemicYesNo })
            }
          />
          <label>
            <span className={labelClass}>家人就醫地點</span>
            <input
              className={inputClass}
              value={value.familyFacility}
              onChange={(e) => set({ familyFacility: e.target.value })}
            />
          </label>
          <label className="sm:col-span-2">
            <span className={labelClass}>家人醫師診斷</span>
            <input
              className={inputClass}
              value={value.familyDiagnosis}
              onChange={(e) => set({ familyDiagnosis: e.target.value })}
            />
          </label>
        </div>
      )}

      <YesNoField label="是否請假" value={value.onLeave} onChange={(onLeave) => set({ onLeave })} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {value.onLeave === '是' && (
          <>
            <label>
              <span className={labelClass}>請假起始日</span>
              <input
                type="date"
                className={inputClass}
                value={toInputDate(value.leaveStart)}
                onChange={(e) => setDate('leaveStart', e.target.value)}
              />
            </label>
            <label>
              <span className={labelClass}>請假結束日</span>
              <input
                type="date"
                className={inputClass}
                value={toInputDate(value.leaveEnd)}
                onChange={(e) => setDate('leaveEnd', e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          <span className={labelClass}>最後入校日</span>
          <input
            type="date"
            className={inputClass}
            value={toInputDate(value.lastSchoolDate)}
            onChange={(e) => setDate('lastSchoolDate', e.target.value)}
          />
        </label>
      </div>

      <YesNoField
        label="是否就讀課後照顧班"
        value={value.afterSchool}
        onChange={(afterSchool) => set({ afterSchool })}
      />
      {value.afterSchool === '是' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>
            <span className={labelClass}>就讀地點</span>
            <input
              className={inputClass}
              value={value.afterSchoolPlace}
              onChange={(e) => set({ afterSchoolPlace: e.target.value })}
            />
          </label>
          <label>
            <span className={labelClass}>校外機構名稱</span>
            <input
              className={inputClass}
              value={value.offCampusOrg}
              onChange={(e) => set({ offCampusOrg: e.target.value })}
            />
          </label>
        </div>
      )}

      <label>
        <span className={labelClass}>備註</span>
        <textarea
          className={inputClass}
          rows={2}
          value={value.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </label>
    </div>
  );
};

function YesNoField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: EpidemicYesNo;
  onChange: (next: EpidemicYesNo) => void;
}) {
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="flex gap-4 text-sm">
        {(['否', '是'] as const).map((option) => (
          <label key={option} className="flex items-center gap-1.5">
            <input
              type="radio"
              name={label}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SelectField({
  label,
  value,
  options,
  optionLabels,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  optionLabels?: string[];
  onChange: (next: string) => void;
}) {
  return (
    <label>
      <span className={labelClass}>{label}</span>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option, index) => (
          <option key={option || 'blank'} value={option}>
            {optionLabels?.[index] || option}
          </option>
        ))}
      </select>
    </label>
  );
}
