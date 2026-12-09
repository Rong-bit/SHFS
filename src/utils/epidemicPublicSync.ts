import {
  DEFAULT_DATABASE_URL,
  isCloudSyncReady,
  loadCloudSyncSettings,
  normalizeDatabaseUrl,
  resolveFirebaseWebConfig,
  type CloudSyncSettings,
} from './cloudSync';
import { DEFAULT_FIREBASE_WEB_CONFIG, rtdbFetch } from './firebaseRtdbClient';
import {
  EpidemicRemotePath,
  EpidemicReport,
  EpidemicState,
  EpidemicStudent,
  epidemicId,
  sortedClassNames,
} from './epidemicStore';

/** 學生頁看得到的名冊：只有班級、座號、姓名與內部編號。 */
export interface EpidemicPublicSeat {
  studentId: string;
  seatNo: string;
  name: string;
}

export interface EpidemicPublicClass {
  className: string;
  seats: EpidemicPublicSeat[];
}

export type EpidemicPublicSubmission = Omit<EpidemicReport, 'source'> & {
  source: 'student';
  /** 換電腦重匯名冊後，用班級座號把填答對回學生，不靠本機亂數編號 */
  className?: string;
  seatNo?: string;
};

export interface EpidemicPublicDoc {
  unitName: string;
  updatedAt: number;
  classes: EpidemicPublicClass[];
  submissions?: Record<string, EpidemicPublicSubmission> | null;
}

const TOKEN_RE = /^[a-zA-Z0-9]{8,128}$/;

export function isEpidemicFormToken(token: string): boolean {
  return TOKEN_RE.test(String(token || '').trim());
}

export function assertEpidemicToken(token: string): string {
  const clean = String(token || '').trim();
  if (!TOKEN_RE.test(clean)) throw new Error('填寫連結無效。');
  return clean;
}

export function epidemicCloudReady(): { ready: boolean; settings: CloudSyncSettings } {
  const settings = loadCloudSyncSettings();
  return { ready: isCloudSyncReady(settings), settings };
}

function rtdbConfig(settings: CloudSyncSettings) {
  return {
    databaseUrl: normalizeDatabaseUrl(settings.databaseUrl || DEFAULT_DATABASE_URL),
    ...resolveFirebaseWebConfig(settings),
  };
}

export function publicDocPaths(databaseUrl: string, token: string): Record<EpidemicRemotePath, string> {
  const base = normalizeDatabaseUrl(databaseUrl || DEFAULT_DATABASE_URL);
  const id = assertEpidemicToken(token);
  return {
    shfs_epidemic: `${base}/shfs_epidemic/${id}.json`,
    shfs_patrol_epidemic: `${base}/shfs_patrol/_epidemic/${id}.json`,
  };
}

function pathOrder(preferred: EpidemicRemotePath | ''): EpidemicRemotePath[] {
  if (preferred === 'shfs_patrol_epidemic') return ['shfs_patrol_epidemic', 'shfs_epidemic'];
  return ['shfs_epidemic', 'shfs_patrol_epidemic'];
}

async function readJson(url: string, settings: CloudSyncSettings): Promise<{ ok: boolean; status: number; json: unknown }> {
  const res = await rtdbFetch(url, undefined, rtdbConfig(settings));
  if (res.status === 401 || res.status === 403) return { ok: false, status: res.status, json: null };
  if (!res.ok) {
    throw new Error(`疫調雲端讀取失敗（HTTP ${res.status}）。`);
  }
  return { ok: true, status: res.status, json: await res.json() };
}

export function toPublicClasses(students: EpidemicStudent[]): EpidemicPublicClass[] {
  return sortedClassNames(students).map((className) => ({
    className,
    seats: students
      .filter((s) => s.className === className)
      .map((s) => ({ studentId: s.id, seatNo: s.seatNo, name: s.name }))
      .sort((a, b) => a.seatNo.localeCompare(b.seatNo, 'zh-Hant', { numeric: true })),
  }));
}

/** 發布班級座號姓名。雲端規則若尚未開放 shfs_epidemic，改寫到既有巡堂路徑下。 */
export async function publishEpidemicRoster(
  state: EpidemicState
): Promise<{ remotePath: EpidemicRemotePath }> {
  const { ready, settings } = epidemicCloudReady();
  if (!ready) {
    throw new Error('雲端同步未開啟。學生手機連結要等雲端同步開啟後才收得到。');
  }
  if (state.students.length === 0) throw new Error('請先匯入學生名冊。');
  const token = assertEpidemicToken(state.formToken);
  const paths = publicDocPaths(settings.databaseUrl, token);
  const body = JSON.stringify({
    unitName: state.unitName.trim(),
    updatedAt: Date.now(),
    classes: toPublicClasses(state.students),
  });
  let lastStatus = 0;
  for (const key of pathOrder(state.remotePath)) {
    const res = await rtdbFetch(
      paths[key],
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      },
      rtdbConfig(settings)
    );
    if (res.ok) return { remotePath: key };
    lastStatus = res.status;
    if (res.status !== 401 && res.status !== 403) {
      throw new Error(`發布填寫連結失敗（HTTP ${res.status}）。`);
    }
  }
  throw new Error(
    `發布填寫連結失敗（HTTP ${lastStatus}）。請確認 Firebase 規則允許已登入者讀寫 shfs_epidemic。`
  );
}

export async function deleteEpidemicRemote(token: string, remotePath: EpidemicRemotePath | ''): Promise<void> {
  const { ready, settings } = epidemicCloudReady();
  if (!ready || !token) return;
  let paths: Record<EpidemicRemotePath, string>;
  try {
    paths = publicDocPaths(settings.databaseUrl, token);
  } catch {
    return;
  }
  for (const key of pathOrder(remotePath)) {
    await rtdbFetch(paths[key], { method: 'DELETE' }, rtdbConfig(settings)).catch(() => undefined);
  }
}

export function buildEpidemicFormUrl(token: string, settings?: CloudSyncSettings): string {
  const clean = assertEpidemicToken(token);
  const origin = typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
  const url = new URL(origin);
  url.search = '';
  url.hash = '';
  url.searchParams.set('epidemicForm', clean);
  const db = normalizeDatabaseUrl(settings?.databaseUrl || '');
  const fallback = normalizeDatabaseUrl(DEFAULT_DATABASE_URL);
  if (db && db !== fallback) url.searchParams.set('db', db);
  const apiKey = (settings?.apiKey || '').trim();
  if (apiKey && apiKey !== DEFAULT_FIREBASE_WEB_CONFIG.apiKey) {
    url.searchParams.set('apiKey', apiKey);
  }
  return url.toString();
}

export function publicSettingsFromLocation(search: string): CloudSyncSettings {
  const params = new URLSearchParams(search);
  const db = params.get('db') || DEFAULT_DATABASE_URL;
  const defaults = resolveFirebaseWebConfig({
    enabled: false,
    databaseUrl: db,
    schoolKey: '',
    apiKey: params.get('apiKey') || undefined,
  });
  return {
    enabled: true,
    databaseUrl: normalizeDatabaseUrl(db),
    schoolKey: 'public',
    apiKey: defaults.apiKey,
    appId: defaults.appId,
    appCheckSiteKey: defaults.appCheckSiteKey,
  };
}

export async function fetchEpidemicPublicDoc(
  token: string,
  settings: CloudSyncSettings,
  preferred: EpidemicRemotePath | '' = ''
): Promise<{ doc: EpidemicPublicDoc | null; remotePath: EpidemicRemotePath | '' }> {
  const paths = publicDocPaths(settings.databaseUrl, token);
  for (const key of pathOrder(preferred)) {
    const result = await readJson(paths[key], settings);
    if (!result.ok) continue;
    if (!result.json || typeof result.json !== 'object') continue;
    const doc = result.json as EpidemicPublicDoc;
    if (!Array.isArray(doc.classes)) continue;
    return { doc, remotePath: key };
  }
  return { doc: null, remotePath: '' };
}

export async function submitEpidemicPublic(
  token: string,
  settings: CloudSyncSettings,
  remotePath: EpidemicRemotePath | '',
  submission: EpidemicPublicSubmission
): Promise<void> {
  const paths = publicDocPaths(settings.databaseUrl, token);
  const id = submission.id || epidemicId('sub');
  const body = JSON.stringify({ ...submission, id, source: 'student' });
  let lastStatus = 0;
  for (const key of pathOrder(remotePath)) {
    const base = paths[key].replace(/\.json$/, '');
    const res = await rtdbFetch(
      `${base}/submissions/${encodeURIComponent(id)}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body,
      },
      rtdbConfig(settings)
    );
    if (res.ok) return;
    lastStatus = res.status;
    if (res.status !== 401 && res.status !== 403) {
      throw new Error(`送出失敗（HTTP ${res.status}）。請稍後再試。`);
    }
  }
  throw new Error(`送出失敗（HTTP ${lastStatus}）。請稍後再試，或改聯絡衛生組。`);
}

export function mergeRemoteSubmissions(
  state: EpidemicState,
  submissions: Record<string, EpidemicPublicSubmission> | null | undefined
): EpidemicReport[] {
  if (!submissions) return state.reports;
  const known = new Set(state.reports.map((r) => r.id));
  const studentIds = new Set(state.students.map((s) => s.id));
  const extra: EpidemicReport[] = [];
  for (const [key, raw] of Object.entries(submissions)) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || key);
    if (known.has(id)) continue;
    let studentId = String(raw.studentId || '');
    if (!studentIds.has(studentId)) {
      const className = String(raw.className || '').trim();
      const seatNo = String(raw.seatNo || '').trim();
      const matched = state.students.find(
        (student) => student.className === className && student.seatNo === seatNo
      );
      if (!matched) continue;
      studentId = matched.id;
    }
    const { className: _className, seatNo: _seatNo, ...report } = raw;
    extra.push({
      ...report,
      id,
      studentId,
      source: 'student',
      symptoms: Array.isArray(raw.symptoms) ? raw.symptoms.map((s) => String(s)) : [],
      submittedAt: Number(raw.submittedAt) || Date.now(),
    });
  }
  if (extra.length === 0) return state.reports;
  return [...state.reports, ...extra].sort((a, b) => b.submittedAt - a.submittedAt);
}
