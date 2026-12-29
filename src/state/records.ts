export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'person' | 'project' | 'environment' | 'date' | 'datetime-local' | 'select' | 'checkbox' | 'password';
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

export const labels: Record<string, string> = {
  reports: '日常回報',
  environments: '專案環境',
  credentials: '可使用帳號',
  releases: '正式站更新',
  duties: '值班安排',
  delegations: '請假代理',
  issues: '問題處理',
};

export const fields: Record<string, Field[]> = {
  reports: [
    { key: 'personId', label: '回報人員', type: 'person', required: true },
    { key: 'date', label: '日期（台北時間）', type: 'date', required: true },
    { key: 'completed', label: '今日完成', type: 'textarea' },
    { key: 'nextPlan', label: '明日預計', type: 'textarea' },
  ],
  environments: [
    { key: 'projectId', label: '所屬專案', type: 'project', required: true },
    { key: 'name', label: '環境名稱', required: true, placeholder: '例如：訂單 QA 環境、DEV 開發環境' },
    { key: 'url', label: '入口網址（不得含帳密）', placeholder: 'https://...' },
  ],
  credentials: [
    { key: 'projectId', label: '所屬專案', type: 'project', required: true },
    { key: 'environmentId', label: '所屬環境', type: 'environment' },
    { key: 'name', label: '帳號名稱', required: true, placeholder: '例如：訂單後台管理員' },
    { key: 'role', label: '身分權限', required: true, placeholder: '例如：系統管理員、門市店長、一般測試員' },
    { key: 'loginUrl', label: '登入網址', placeholder: 'https://...' },
    { key: 'account', label: '帳號', type: 'password' },
    { key: 'password', label: '密碼', type: 'password' },
    { key: 'notes', label: '備註', type: 'textarea' },
  ],
  releases: [
    { key: 'projectId', label: '所屬專案', type: 'project', required: true },
    { key: 'version', label: '版本號', required: true, placeholder: '例如：v2.4.0' },
    { key: 'releasedAt', label: '更新日期（台北時間）', type: 'date', required: true },
    { key: 'title', label: '更新主旨（選填）', placeholder: '例如：結帳發票重試與效能優化' },
    { key: 'status', label: '發版狀態', type: 'select', options: ['released', 'rolled_back'] },
    { key: 'operatorId', label: '發版人員（選填）', type: 'person' },
    { key: 'changes', label: '更新內容', type: 'textarea', required: true, placeholder: '條列本次正式站更新項目、修正問題或注意事項…' },
  ],
  duties: [
    { key: 'personId', label: '值班人員', type: 'person', required: true },
    { key: 'projectId', label: '專案（空白為全站）', type: 'project' },
    { key: 'startAt', label: '開始（台北時間）', type: 'datetime-local', required: true },
    { key: 'endAt', label: '結束（不包含）', type: 'datetime-local', required: true },
    { key: 'scope', label: '值班範圍', required: true },
  ],
  delegations: [
    { key: 'personId', label: '請假人', type: 'person', required: true },
    { key: 'delegatePersonId', label: '代理人', type: 'person', required: true },
    { key: 'startAt', label: '開始時間（台北時間）', type: 'datetime-local', required: true },
    { key: 'endAt', label: '結束時間（台北時間）', type: 'datetime-local', required: true },
  ],
  issues: [
    { key: 'projectId', label: '專案（空白為本站）', type: 'project' },
    { key: 'title', label: '問題標題', required: true },
    { key: 'description', label: '問題說明', type: 'textarea', required: true },
    { key: 'occurredAt', label: '發生時間（台北時間）', type: 'datetime-local' },
    { key: 'steps', label: '重現步驟', type: 'textarea' },
    { key: 'expected', label: '預期結果', type: 'textarea' },
    { key: 'actual', label: '實際結果', type: 'textarea' },
    { key: 'priority', label: '嚴重度', type: 'select', options: ['low', 'normal', 'high', 'urgent'] },
    { key: 'status', label: '處理狀態', type: 'select', options: ['open', 'in_progress', 'verification', 'closed'] },
    { key: 'assigneeId', label: '承辦人', type: 'person' },
  ],
};

export const stateLabels: Record<string, string> = {
  review: '待驗收',
  verification: '待驗證',
  draft: '草稿',
  submitted: '已提交',
  open: '待處理',
  available: '待領取',
  in_progress: '處理中',
  in_review: '待驗收',
  pending_review: '待驗收',
  completed: '已完成',
  done: '已完成',
  cancelled: '已取消',
  accepted: '已接受',
  rejected: '已拒絕',
  pending: '待確認',
  triaged: '已分流',
  pending_verification: '待驗證',
  closed: '已關閉',
  released: '已上線',
  rolled_back: '已回滾',
  low: '低',
  normal: '一般',
  high: '高',
  urgent: '緊急',
};

export function statusTone(value?: string | null): string {
  switch (value) {
    case 'published':
    case 'done':
    case 'completed':
    case 'accepted':
    case 'submitted':
    case 'closed':
    case 'released':
      return 'tone-success';
    case 'in_progress':
    case 'triaged':
    case 'normal':
      return 'tone-info';
    case 'verification':
    case 'review':
    case 'in_review':
    case 'pending_review':
    case 'pending_verification':
      return 'tone-review';
    case 'open':
    case 'draft':
    case 'pending':
    case 'available':
    case 'high':
      return 'tone-warning';
    case 'rejected':
    case 'cancelled':
    case 'urgent':
    case 'rolled_back':
      return 'tone-danger';
    case 'low':
      return 'tone-neutral';
    default:
      return '';
  }
}

export function taipeiDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function payloadFor(kind: string, form: Record<string, any>) {
  const result: Record<string, any> = {};
  for (const f of fields[kind] || []) {
    const value = form[f.key];
    if (['projectIds', 'credentialIds'].includes(f.key)) {
      result[f.key] = typeof value === 'string' ? value.split(',').map(s => s.trim()).filter(Boolean) : value || [];
    } else if (f.type === 'datetime-local') {
      if (!value) {
        result[f.key] = null;
      } else {
        const raw = String(value).trim();
        const isoSource = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)
          ? raw + ':00+08:00'
          : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw)
            ? raw + '+08:00'
            : raw;
        const parsed = new Date(isoSource);
        if (!Number.isFinite(parsed.getTime())) throw new Error(`${f.label}格式無效，請重新選擇時間。`);
        result[f.key] = parsed.toISOString();
      }
    } else if (f.type === 'checkbox') {
      result[f.key] = !!value;
    } else {
      result[f.key] = kind === 'credentials' && ['account', 'password', 'notes'].includes(f.key) ? value : value === '' ? null : value;
    }
  }
  if (kind === 'delegations') {
    result.scope = form.scope || '請假代理';
    result.status = form.status || 'accepted';
    result.projectId = form.projectId || null;
  }
  return result;
}
