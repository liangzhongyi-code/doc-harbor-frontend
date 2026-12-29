<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount, onMounted } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { Bug, CalendarClock, ClipboardList, KeyRound, Paperclip, Plus, Rocket, RotateCcw, Search, Server, UserCheck } from '@lucide/vue';
import { api, ApiError, operationKey } from '../api/client';
import type { Entity, Project } from '../api/types';
import { LatestRequest, safeHttpUrl } from '../state/workspace';
import { fields, labels, stateLabels, statusTone, taipeiDate, payloadFor } from '../state/records';
import { useAppStore } from '../stores/app';
import CurrentContacts from './CurrentContacts.vue';
import Modal from './Modal.vue';
import ErrorBanner from './ErrorBanner.vue';
import Pagination from './Pagination.vue';

const props = defineProps<{ kind: string; projectId?: string; archived?: boolean }>();
const app = useAppStore();
const activeKind = ref(props.kind);
const modalKind = ref(props.kind);
const lockedEnvironment = ref<Entity | null>(null);
const items = ref<Entity[]>([]);
const environments = ref<Entity[]>([]);
const projects = ref<Project[]>([]);
const page = ref(1);
const total = ref(0);
const q = ref('');
const personFilter = ref('');
const environmentFilter = ref('');
const statusFilter = ref('');
const priorityFilter = ref('');
const latestRecord = ref<Entity | null>(null);
const dateFilter = ref('');
const loading = ref(true);
const error = ref('');
const open = ref(false);
const selected = ref<Entity | null>(null);
const form = ref<Record<string, any>>({});
const formError = ref('');
const busy = ref(false);
const dirty = ref(false);
const conflict = ref(false);
const secrets = ref<Record<string, { account: string; password: string }>>({});
const secretErrors = ref<Record<string, string>>({});

let alive = true;
let formSession = 0;
let revealRequestId = 0;
let historySession = 0;
let envLoadSession = 0;
let preserveEnvFilterOnSwitch = false;
let key = operationKey();

const requests = new LatestRequest();
const historyOpen = ref(false);
const history = ref<Entity[]>([]);
const historyLoading = ref(false);
const historyError = ref('');
const attachmentIds = ref<string[]>([]);
const attachmentBusy = ref(false);

const emptyIcon = computed(() => {
  switch (activeKind.value) {
    case 'reports':
      return ClipboardList;
    case 'environments':
      return Server;
    case 'credentials':
      return KeyRound;
    case 'releases':
      return Rocket;
    case 'duties':
      return CalendarClock;
    case 'delegations':
      return UserCheck;
    default:
      return Bug;
  }
});

const title = computed(() => labels[activeKind.value] || activeKind.value);
const modalTitle = computed(() => labels[modalKind.value] || modalKind.value);
const modalSchema = computed(() => fields[modalKind.value] || []);

const environmentName = (id?: string | null) => {
  if (!id) return '';
  return environments.value.find(env => env.id === id)?.name || id;
};

const personName = (id: string) => {
  const person = app.people.find(p => p.id === id);
  return person ? person.name + (person.active ? '' : '（已停用）') : id || '未指派';
};

const projectName = (id?: string | null) => {
  if (!id) return '本站';
  return projects.value.find(p => p.id === id)?.name || id;
};

function formatShortTime(value?: string | null) {
  if (!value) return '—';
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return String(value);
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(parsed));
}

function assignmentNotice(record: Entity) {
  const ids =
    activeKind.value === 'delegations'
      ? [record.personId, record.delegatePersonId]
      : activeKind.value === 'duties'
        ? [record.personId]
        : [];
  if (ids.some(id => id && app.people.some(person => person.id === id && !person.active))) return '需改派';
  return ids.some(id => !id) ? '待指派' : '';
}

const visibleItems = computed(() => {
  if (activeKind.value !== 'issues' || !priorityFilter.value) return items.value;
  return items.value.filter(item => item.priority === priorityFilter.value);
});

const issueStats = computed(() => {
  const openCount = items.value.filter(i => i.status === 'open').length;
  const activeCount = items.value.filter(i => i.status === 'in_progress' || i.status === 'verification').length;
  const highCount = items.value.filter(i => i.priority === 'high' || i.priority === 'urgent').length;
  return {
    total: total.value,
    openCount,
    activeCount,
    highCount,
  };
});

const hasFilters = computed(() => {
  const searchActive = activeKind.value === 'reports' ? Boolean(reportSearch.value.trim()) : Boolean(q.value.trim());
  if (activeKind.value === 'issues') return Boolean(searchActive || statusFilter.value || priorityFilter.value);
  if (activeKind.value === 'credentials') return Boolean(searchActive || environmentFilter.value);
  if (activeKind.value === 'releases') return Boolean(searchActive || statusFilter.value);
  if (activeKind.value === 'reports') return Boolean(searchActive || personFilter.value || dateFilter.value);
  if (activeKind.value === 'duties') return Boolean(searchActive || personFilter.value);
  if (activeKind.value === 'delegations') return Boolean(searchActive || personFilter.value || statusFilter.value);
  return searchActive;
});

function resetFilters() {
  q.value = '';
  reportSearch.value = '';
  statusFilter.value = '';
  priorityFilter.value = '';
  personFilter.value = '';
  dateFilter.value = '';
  environmentFilter.value = '';
  if (page.value !== 1) page.value = 1;
  else void load();
}

interface ReportDay {
  date: string;
  reportCount: number;
}
const reportDays = ref<ReportDay[]>([]);
const reportSearch = ref('');
const dayOpen = ref(false);
const selectedDay = ref('');
const dayItems = ref<Entity[]>([]);
const dayPage = ref(1);
const dayTotal = ref(0);
const dayLoading = ref(false);
const dayError = ref('');
const dayRequests = new LatestRequest();

function closeDay() {
  if (busy.value || open.value) return;
  dayOpen.value = false;
  dayRequests.cancel();
  dayItems.value = [];
  dayError.value = '';
}

function viewDay(day: string) {
  if (!safeLeave()) return;
  dayRequests.cancel();
  selectedDay.value = day;
  dayOpen.value = true;
  dayError.value = '';
  dayItems.value = [];
  dayTotal.value = 0;
  dayLoading.value = true;
  if (dayPage.value === 1) void loadDay();
  else dayPage.value = 1;
}

async function loadDay() {
  if (!dayOpen.value || activeKind.value !== 'reports') return;
  const ticket = dayRequests.begin(selectedDay.value);
  dayLoading.value = true;
  dayError.value = '';
  try {
    const result = await api.list(
      '/reports',
      {
        projectId: props.projectId,
        date: selectedDay.value,
        search: reportSearch.value,
        personId: personFilter.value,
        page: dayPage.value,
        pageSize: 25,
      },
      ticket.signal,
    );
    if (!alive || !dayOpen.value || !dayRequests.accept(ticket)) return;
    const last = Math.max(1, Math.ceil(result.total / 25));
    dayTotal.value = result.total;
    if (dayPage.value > last) {
      dayPage.value = last;
      return;
    }
    dayItems.value = result.items;
  } catch (e) {
    if (alive && dayRequests.accept(ticket)) dayError.value = (e as Error).message;
  } finally {
    if (alive && dayRequests.accept(ticket)) dayLoading.value = false;
  }
}

function submitSearch() {
  if (activeKind.value === 'reports') reportSearch.value = q.value;
  if (page.value !== 1) page.value = 1;
  else void load();
}

watch(dayPage, () => {
  if (dayOpen.value) void loadDay();
});

watch(activeKind, next => {
  dayOpen.value = false;
  dayRequests.cancel();
  dayItems.value = [];
  q.value = '';
  reportSearch.value = '';
  statusFilter.value = '';
  personFilter.value = '';
  dateFilter.value = '';
  priorityFilter.value = '';
  if (next !== 'credentials') {
    environmentFilter.value = '';
  } else if (!preserveEnvFilterOnSwitch) {
    environmentFilter.value = '';
  }
  preserveEnvFilterOnSwitch = false;
});

function changeProject() {
  if (modalSchema.value.some(item => item.key === 'environmentId')) {
    form.value.environmentId = '';
    void loadEnvironmentsForProject(form.value.projectId);
  }
  changed();
}

async function loadEnvironmentsForProject(targetProjectId?: string | null) {
  const session = ++envLoadSession;
  if (!targetProjectId) {
    environments.value = [];
    return;
  }
  try {
    const result = await api.list('/environments', { projectId: targetProjectId, pageSize: 100 });
    if (alive && session === envLoadSession) environments.value = result.items || [];
  } catch {}
}

const filterStates: Record<string, string[]> = {
  issues: ['open', 'in_progress', 'verification', 'closed'],
  delegations: ['pending', 'accepted', 'rejected'],
  releases: ['released', 'rolled_back'],
};

function safeLeave() {
  if (busy.value || attachmentBusy.value) return false;
  return !dirty.value || confirm('表單尚未儲存，確定捨棄並離開？');
}

function preventUnload(e: BeforeUnloadEvent) {
  if (dirty.value || busy.value || attachmentBusy.value) {
    e.preventDefault();
    e.returnValue = '';
  }
}

onMounted(() => window.addEventListener('beforeunload', preventUnload));
onBeforeRouteLeave(safeLeave);
onBeforeRouteUpdate(safeLeave);
onBeforeUnmount(() => {
  alive = false;
  formSession++;
  historySession++;
  envLoadSession++;
  requests.cancel();
  dayRequests.cancel();
  clearSecret();
  window.removeEventListener('beforeunload', preventUnload);
});

async function load() {
  const t = requests.begin((props.projectId || 'all') + activeKind.value);
  loading.value = true;
  error.value = '';
  clearSecret();
  try {
    const envPromise =
      activeKind.value === 'credentials'
        ? api.list('/environments', { projectId: props.projectId, pageSize: 100 }, t.signal).catch(() => ({ items: [] as Entity[] }))
        : Promise.resolve(null);
    const [r, p, envResult] = await Promise.all([
      api.list(
        activeKind.value === 'reports' ? '/reports/days' : '/' + activeKind.value,
        {
          projectId: props.projectId,
          environmentId: activeKind.value === 'credentials' ? environmentFilter.value : undefined,
          page: page.value,
          pageSize: 25,
          search: activeKind.value === 'reports' ? reportSearch.value : q.value,
          personId: personFilter.value,
          status: statusFilter.value,
          date: dateFilter.value,
        },
        t.signal,
      ),
      api.projects({ pageSize: 100 }, t.signal),
      envPromise,
    ]);
    if (requests.accept(t)) {
      total.value = r.total;
      projects.value = p.items;
      if (activeKind.value === 'environments') {
        environments.value = r.items;
      } else if (envResult) {
        environments.value = envResult.items || [];
      }
      if (activeKind.value === 'reports') {
        const last = Math.max(1, Math.ceil(r.total / 25));
        if (page.value > last) {
          page.value = last;
          return;
        }
        reportDays.value = r.items
          .filter(item => typeof item.date === 'string' && item.date)
          .map(item => ({ date: item.date, reportCount: item.reportCount }));
        items.value = [];
      } else {
        items.value = r.items;
        reportDays.value = [];
      }
      if (activeKind.value === 'credentials') void loadSecrets(r.items);
    }
  } catch (e) {
    if (requests.accept(t)) error.value = (e as Error).message;
  } finally {
    if (requests.accept(t)) loading.value = false;
  }
}

watch([activeKind, page], load, { immediate: true });
watch([personFilter, environmentFilter, statusFilter, dateFilter], () => {
  if (page.value !== 1) page.value = 1;
  else load();
});
watch(
  () => props.kind,
  k => {
    activeKind.value = k;
    page.value = 1;
  },
);
watch(
  () => props.projectId,
  () => {
    if (page.value !== 1) page.value = 1;
    else load();
  },
  { flush: 'sync' },
);

function changed() {
  dirty.value = true;
  key = operationKey();
}

function edit(record: Entity | null, targetKind = activeKind.value, targetEnvironment: Entity | null = null) {
  if (record?.leaveId && targetKind === 'delegations') {
    error.value = '這筆代理由假單連動，請至請假單修改。';
    return;
  }
  if (!safeLeave()) return;
  formSession++;
  modalKind.value = targetKind;
  lockedEnvironment.value = targetEnvironment;
  selected.value = record;
  const projectValue = props.projectId || targetEnvironment?.ownerProjectId || targetEnvironment?.projectId || record?.ownerProjectId || record?.projectId || '';
  form.value = {
    ...record,
    projectId: projectValue,
    environmentId: targetEnvironment?.id || record?.environmentId || '',
    role: record?.role || '',
    loginUrl: targetEnvironment?.url || record?.loginUrl || '',
    personId: record?.personId ?? (app.actorId || ''),
    delegatePersonId: record?.delegatePersonId ?? '',
    assigneeId: record?.assigneeId ?? '',
    operatorId: record ? record.operatorId ?? '' : app.actorId || '',
    date: record?.date || taipeiDate(),
    releasedAt: record?.releasedAt || taipeiDate(),
    priority: record?.priority || 'normal',
    status:
      record?.status ??
      (targetKind === 'reports'
        ? 'draft'
        : targetKind === 'delegations'
          ? 'accepted'
          : targetKind === 'releases'
            ? 'released'
            : targetKind === 'issues'
              ? 'open'
              : undefined),
  };
  if (targetEnvironment) {
    form.value.projectId = projectValue;
    form.value.environmentId = targetEnvironment.id;
    form.value.loginUrl = targetEnvironment.url || '';
  }
  for (const f of fields[targetKind] || []) {
    if (['projectIds', 'credentialIds'].includes(f.key)) {
      form.value[f.key] = Array.isArray(form.value[f.key]) ? [...form.value[f.key]] : [];
    } else if (Array.isArray(form.value[f.key])) {
      form.value[f.key] = form.value[f.key].join(', ');
    }
    if (f.type === 'datetime-local' && form.value[f.key]) {
      const d = new Date(form.value[f.key]);
      form.value[f.key] = Number.isFinite(d.getTime()) ? new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 16) : '';
    }
  }
  if (targetKind === 'credentials') {
    form.value.account = '';
    form.value.password = '';
    form.value.notes = '';
    if (!targetEnvironment && projectValue) void loadEnvironmentsForProject(projectValue);
  }
  attachmentIds.value = record?.attachmentIds || [];
  dirty.value = false;
  formError.value = '';
  conflict.value = false;
  latestRecord.value = null;
  open.value = true;
  key = operationKey();
}

function addCredentialForEnvironment(environment: Entity) {
  edit(null, 'credentials', environment);
}

function viewEnvironmentCredentials(environment: Entity) {
  preserveEnvFilterOnSwitch = true;
  environmentFilter.value = environment.id;
  q.value = '';
  activeKind.value = 'credentials';
  page.value = 1;
}

function close() {
  if (safeLeave()) {
    formSession++;
    open.value = false;
    lockedEnvironment.value = null;
    dirty.value = false;
    latestRecord.value = null;
    form.value = {};
  }
}

async function save() {
  if (busy.value || attachmentBusy.value) return;
  const session = formSession;
  const sentKey = key;
  const targetKind = modalKind.value;
  const addedEnvName = lockedEnvironment.value?.name || '';
  busy.value = true;
  formError.value = '';
  conflict.value = false;
  try {
    for (const field of fields[targetKind] || []) {
      if (field.required && (!field.type || field.type === 'text' || field.type === 'textarea')) {
        if (!String(form.value[field.key] ?? '').trim()) {
          throw new Error(`請填寫${field.label}。`);
        }
      }
    }
    if (targetKind === 'environments' && form.value.url && String(form.value.url).trim() && !safeHttpUrl(form.value.url)) {
      throw new Error('入口網址須為不含帳密的 http:// 或 https:// 網址。');
    }
    if (targetKind === 'credentials' && form.value.loginUrl && String(form.value.loginUrl).trim() && !safeHttpUrl(form.value.loginUrl)) {
      throw new Error('登入網址須為不含帳密的 http:// 或 https:// 網址。');
    }
    const payload = payloadFor(targetKind, form.value);
    if (targetKind === 'duties' || targetKind === 'delegations') {
      if (payload.startAt && payload.endAt && !(Date.parse(payload.endAt) > Date.parse(payload.startAt))) {
        throw new Error('結束時間必須晚於開始時間。');
      }
      if (targetKind === 'delegations' && payload.personId && payload.personId === payload.delegatePersonId) {
        throw new Error('代理人不得與請假人相同。');
      }
    }
    if (targetKind === 'issues') payload.attachmentIds = attachmentIds.value;
    if (targetKind === 'credentials' && selected.value) {
      if (!form.value.account) delete payload.account;
      if (!form.value.password) delete payload.password;
      if (!form.value.notes) delete payload.notes;
    }
    const saved = selected.value
      ? await api.patch('/' + targetKind + '/' + selected.value.id, { ...payload, revision: selected.value.revision })
      : await api.post('/' + targetKind, payload, sentKey);
    if (!alive || session !== formSession) return;
    selected.value = saved;
    dirty.value = key !== sentKey;
    if (!dirty.value) {
      open.value = false;
      lockedEnvironment.value = null;
      form.value = {};
    }
    if (targetKind === 'credentials' && activeKind.value === 'environments') {
      app.notify(`已新增可使用帳號至「${addedEnvName || '指定環境'}」，可於「可使用帳號」分頁查詢。`);
    } else {
      app.notify(modalTitle.value + '已儲存' + (targetKind === 'reports' ? '，已依回報日期歸類。' : ''));
    }
    await load();
    if (targetKind === 'reports' && dayOpen.value) await loadDay();
  } catch (e) {
    formError.value = (e as Error).message;
    conflict.value =
      Boolean(selected.value) &&
      e instanceof ApiError &&
      e.status === 409 &&
      (e.code === 'REVISION_CONFLICT' || !e.code);
  } finally {
    busy.value = false;
  }
}

async function viewHistory(record: Entity) {
  const session = ++historySession;
  historyOpen.value = true;
  historyLoading.value = true;
  historyError.value = '';
  history.value = [];
  try {
    const result = await api.get('/' + activeKind.value + '/' + record.id + '/history');
    if (alive && session === historySession) history.value = result.items || [];
  } catch (e) {
    if (alive && session === historySession) historyError.value = (e as Error).message;
  } finally {
    if (alive && session === historySession) historyLoading.value = false;
  }
}

async function uploadAttachment(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || busy.value || attachmentBusy.value) return;
  const project = props.projectId || form.value.projectId;
  let path: string;
  if (project) path = '/projects/' + project + '/attachments';
  else if (activeKind.value === 'issues' && selected.value) path = '/issues/' + selected.value.id + '/attachments';
  else {
    formError.value =
      activeKind.value === 'issues'
        ? '全站問題請先儲存，再編輯並上傳截圖。'
        : '請先選擇專案，圖片將歸屬該專案。';
    input.value = '';
    return;
  }
  if (file.size > (app.me?.config.maxAttachmentBytes || 10485760)) {
    formError.value = '圖片超過部署允許容量。';
    input.value = '';
    return;
  }
  const session = formSession;
  attachmentBusy.value = true;
  try {
    const body = new FormData();
    body.set('file', file);
    body.set('purpose', 'screenshot');
    const result = await api.post(path, body);
    if (!alive || session !== formSession) return;
    attachmentIds.value = [...attachmentIds.value, result.id];
    changed();
  } catch (e) {
    if (alive && session === formSession) formError.value = (e as Error).message;
  } finally {
    attachmentBusy.value = false;
    input.value = '';
  }
}

async function remove(record: Entity) {
  if (busy.value) return;
  if (record.leaveId && activeKind.value === 'delegations') {
    error.value = '這筆代理由假單連動，請至請假單取消或回收。';
    return;
  }
  if (!confirm('將這筆' + title.value + '移至回收桶？')) return;
  busy.value = true;
  error.value = '';
  if (activeKind.value === 'reports' && dayOpen.value) dayError.value = '';
  try {
    await api.remove('/' + activeKind.value + '/' + record.id, record.revision);
    await load();
    if (activeKind.value === 'reports' && dayOpen.value) await loadDay();
  } catch (e) {
    if (activeKind.value === 'reports' && dayOpen.value) dayError.value = (e as Error).message;
    else error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

function clearSecret() {
  revealRequestId++;
  secrets.value = {};
  secretErrors.value = {};
}

async function readSecret(record: Entity, requestId: number) {
  if (record.active === false || !alive || requestId !== revealRequestId || activeKind.value !== 'credentials') return;
  delete secretErrors.value[record.id];
  try {
    const result = await api.post('/credentials/' + record.id + '/reveal', {});
    if (alive && requestId === revealRequestId && activeKind.value === 'credentials') {
      secrets.value[record.id] = { account: result.account, password: result.password };
    }
  } catch (e) {
    if (alive && requestId === revealRequestId && activeKind.value === 'credentials') {
      secretErrors.value[record.id] = (e as Error).message;
    }
  }
}

async function loadSecrets(records: Entity[]) {
  const requestId = revealRequestId;
  const pending = records.filter(record => record.active !== false);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (alive && requestId === revealRequestId && activeKind.value === 'credentials' && next < pending.length) {
        await readSecret(pending[next++], requestId);
      }
    }),
  );
}

function retrySecret(record: Entity) {
  void readSecret(record, revealRequestId);
}

async function enable(record: Entity) {
  if (busy.value || !confirm('重新啟用這筆還原的帳密？請先核對帳號是否仍有效。')) return;
  busy.value = true;
  error.value = '';
  try {
    await api.post('/credentials/' + record.id + '/enable', { revision: record.revision, confirm: true });
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function inspectConflict() {
  if (!selected.value) return;
  const session = formSession;
  const id = selected.value.id;
  const targetKind = modalKind.value;
  try {
    const latest = await api.get('/' + targetKind + '/' + id);
    if (alive && session === formSession && open.value && selected.value?.id === id) latestRecord.value = latest;
  } catch (e) {
    if (alive && session === formSession) formError.value = (e as Error).message;
  }
}

function handlePersonFieldChange(fieldKey: string) {
  if (modalKind.value === 'delegations' && fieldKey === 'personId' && form.value.personId && form.value.personId === form.value.delegatePersonId) {
    form.value.delegatePersonId = '';
  }
  changed();
}

function useLatestRevision() {
  if (
    !latestRecord.value ||
    latestRecord.value.id !== selected.value?.id ||
    !confirm('已比對最新資料？保留您的輸入並採用最新 revision，下一次儲存會寫入目前表單內容。')
  ) {
    return;
  }
  selected.value = latestRecord.value;
  latestRecord.value = null;
  conflict.value = false;
  key = operationKey();
}
</script>

<template>
  <section>
    <CurrentContacts v-if="['duties', 'delegations'].includes(activeKind)" :key="activeKind" :project-id="projectId" />

    <div v-if="kind === 'environments'" class="tabs team-tabs">
      <button :class="{ active: activeKind === 'environments' }" @click="activeKind = 'environments'; page = 1">
        環境資訊
      </button>
      <button :class="{ active: activeKind === 'credentials' }" @click="activeKind = 'credentials'; page = 1">
        可使用帳號
      </button>
    </div>

    <!-- Section 1: Unified Enterprise Page Header -->
    <div class="page-heading">
      <div>
        <h2>{{ title }}</h2>
        <p class="muted">
          {{
            activeKind === 'credentials'
              ? '有效帳號會直接顯示；請由「環境資訊」針對特定環境新增帳號，並於此頁搜尋與篩選。'
              : activeKind === 'releases'
                ? '記錄本專案每次正式站更新的版本號、發版日期與更新內容。'
                : activeKind === 'delegations'
                  ? '記錄請假人、代理人與請假期間，不收集請假原因。'
                  : '共用資料即時取自伺服器，所有可連線者皆可維護。'
          }}
        </p>
      </div>
      <button
        v-if="kind === 'environments' && activeKind === 'credentials'"
        type="button"
        @click="activeKind = 'environments'; page = 1"
      >
        前往環境資訊新增帳號
      </button>
      <button v-else class="primary" :disabled="archived" @click="edit(null)">
        <Plus :size="16" aria-hidden="true" />新增{{ title }}
      </button>
    </div>

    <!-- Benchmark KPI Strip (Issues) -->
    <div v-if="activeKind === 'issues'" class="kpi-grid" aria-label="問題處理摘要指標">
      <div class="kpi-card">
        <div class="kpi-label"><span>全部問題</span><span class="kpi-dot" aria-hidden="true" /></div>
        <div class="kpi-value">{{ issueStats.total }}</div>
        <div class="kpi-sub">依目前篩選條件統計</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>待處理</span><span class="kpi-dot tone-warning" aria-hidden="true" /></div>
        <div class="kpi-value">{{ issueStats.openCount }}</div>
        <div class="kpi-sub">本頁尚未開始處理</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>處理中／待驗證</span><span class="kpi-dot tone-info" aria-hidden="true" /></div>
        <div class="kpi-value">{{ issueStats.activeCount }}</div>
        <div class="kpi-sub">本頁進行中項目</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>高／緊急優先</span><span class="kpi-dot tone-danger" aria-hidden="true" /></div>
        <div class="kpi-value">{{ issueStats.highCount }}</div>
        <div class="kpi-sub">本頁需優先處置</div>
      </div>
    </div>

    <!-- Section 2: Compact Filter Bar -->
    <div class="filter-bar records-toolbar">
      <form class="record-search" @submit.prevent="submitSearch">
        <label class="search">
          <Search :size="15" aria-hidden="true" />
          <input
            v-model="q"
            aria-label="搜尋紀錄"
            :placeholder="
              activeKind === 'reports'
                ? '搜尋回報內容'
                : activeKind === 'credentials'
                  ? '搜尋帳號名稱、身分權限或環境名稱'
                  : activeKind === 'releases'
                    ? '搜尋版本號、主旨或更新內容'
                    : '搜尋標題或內容'
            "
          />
        </label>
        <button>搜尋</button>
      </form>

      <select
        v-if="activeKind === 'credentials'"
        v-model="environmentFilter"
        class="filter-select"
        aria-label="依環境篩選"
      >
        <option value="">所有環境</option>
        <option v-for="env in environments" :key="env.id" :value="env.id">{{ env.name }}</option>
      </select>

      <select
        v-if="['reports', 'duties', 'delegations'].includes(activeKind)"
        v-model="personFilter"
        class="filter-select"
        aria-label="依人員篩選"
      >
        <option value="">所有人員</option>
        <option v-for="p in app.people" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>

      <select
        v-if="filterStates[activeKind]"
        v-model="statusFilter"
        class="filter-select"
        aria-label="依狀態篩選"
      >
        <option value="">所有狀態</option>
        <option v-for="status in filterStates[activeKind]" :key="status" :value="status">
          {{ stateLabels[status] || status }}
        </option>
      </select>

      <select
        v-if="activeKind === 'issues'"
        v-model="priorityFilter"
        class="filter-select"
        aria-label="依嚴重度篩選"
      >
        <option value="">全部嚴重度</option>
        <option value="urgent">緊急</option>
        <option value="high">高</option>
        <option value="normal">一般</option>
        <option value="low">低</option>
      </select>

      <input
        v-if="activeKind === 'reports'"
        v-model="dateFilter"
        type="date"
        class="filter-date"
        aria-label="回報日期"
      />

      <button v-if="hasFilters" type="button" class="quiet btn-sm" @click="resetFilters">
        <RotateCcw :size="14" aria-hidden="true" />重設
      </button>

      <span class="filter-count tabular-nums">
        {{ activeKind === 'issues' && priorityFilter ? `${visibleItems.length} / ${total}` : total }}
        {{ activeKind === 'reports' ? '天' : '筆' }}
      </span>
    </div>

    <ErrorBanner :message="error" />

    <!-- Section 3: Data Display (Skeleton / Empty / High-Density DataTable for Issues) -->
    <div v-if="loading" class="skeleton-table" role="status" :aria-label="'載入' + title + '中…'">
      <span class="sr-only">載入{{ title }}中…</span>
      <div v-for="n in 5" :key="n" class="skeleton-row">
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
      </div>
    </div>

    <div
      v-else-if="activeKind === 'reports' ? !reportDays.length : !visibleItems.length"
      class="empty"
    >
      <div class="empty-icon"><component :is="emptyIcon" :size="20" aria-hidden="true" /></div>
      <h2>{{ hasFilters ? '沒有符合條件的' + title : '尚無' + title }}</h2>
      <p>
        {{
          hasFilters
            ? '請調整搜尋關鍵字或篩選條件後重試。'
            : activeKind === 'credentials' && kind === 'environments'
              ? '請切換至「環境資訊」，在對應環境列點擊「新增帳號」建立可使用帳號。'
              : '建立第一筆資料，開始整理團隊工作。'
        }}
      </p>
      <button v-if="hasFilters" type="button" @click="resetFilters">清除篩選</button>
      <button
        v-else-if="kind === 'environments' && activeKind === 'credentials'"
        type="button"
        class="primary"
        @click="activeKind = 'environments'; page = 1"
      >
        前往環境資訊新增帳號
      </button>
      <button v-else-if="!archived" type="button" class="primary" @click="edit(null)">
        <Plus :size="15" aria-hidden="true" />新增{{ title }}
      </button>
    </div>

    <!-- Benchmark High-Density Enterprise DataTable: Issues -->
    <div v-else-if="activeKind === 'issues'" class="table-card">
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>問題主旨</th>
              <th>嚴重度</th>
              <th>狀態</th>
              <th>所屬專案</th>
              <th>承辦人</th>
              <th class="num-col">更新時間</th>
              <th class="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="record in visibleItems" :key="record.id" class="record-row">
              <td>
                <button
                  type="button"
                  class="table-title-btn"
                  :disabled="archived"
                  @click="edit(record)"
                >
                  {{ record.title || '未命名問題' }}
                </button>
                <p class="table-subline">{{ record.description || '尚未填寫說明' }}</p>
                <div
                  v-if="record.sourceInstanceId || record.attachmentIds?.length"
                  class="table-meta-tags"
                >
                  <span v-if="record.sourceInstanceId" class="badge tone-info">
                    SignalHarbor · {{ record.syncStatus || '同步狀態待確認' }}
                  </span>
                  <span v-if="record.attachmentIds?.length" class="badge">
                    <Paperclip :size="11" aria-hidden="true" />{{ record.attachmentIds.length }} 張附圖
                  </span>
                </div>
              </td>
              <td>
                <span class="badge" :class="statusTone(record.priority || 'normal')">
                  {{ stateLabels[record.priority || 'normal'] || record.priority || '一般' }}
                </span>
              </td>
              <td>
                <span class="badge" :class="statusTone(record.status || 'open')">
                  {{ stateLabels[record.status || 'open'] || record.status || '待處理' }}
                </span>
              </td>
              <td class="cell-nowrap">{{ projectName(record.ownerProjectId || record.projectId) }}</td>
              <td class="cell-nowrap">{{ personName(record.assigneeId) }}</td>
              <td class="num-col muted">{{ formatShortTime(record.updatedAt || record.createdAt) }}</td>
              <td class="col-actions">
                <div class="table-actions">
                  <button class="btn-sm" :disabled="archived" @click="edit(record)">編輯</button>
                  <button class="btn-sm quiet" @click="viewHistory(record)">歷程</button>
                  <button class="btn-sm quiet danger" :disabled="archived" @click="remove(record)">回收</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Reports Day List -->
    <div v-else-if="activeKind === 'reports'" class="panel report-days">
      <article v-for="day in reportDays" :key="day.date" class="record-row report-day-row"><h3>{{ day.date }}</h3><button class="btn-sm" :disabled="busy" :aria-label="'檢視 ' + day.date + ' 的日常回報'" @click="viewDay(day.date)">檢視</button></article>
    </div>

    <!-- High-Density Enterprise DataTable: Duties / Delegations / Environments / Credentials -->
    <div v-else class="table-card">
      <div class="table-scroll">
        <table :class="{ 'table-top': activeKind === 'releases' }">
          <thead>
            <tr v-if="activeKind === 'credentials'">
              <th>帳號名稱</th>
              <th>所屬環境</th>
              <th>身分權限</th>
              <th>登入帳密（即時顯示）</th>
              <th>狀態</th>
              <th class="col-actions">操作</th>
            </tr>
            <tr v-else-if="activeKind === 'environments'">
              <th>環境名稱</th>
              <th>入口網址</th>
              <th class="col-actions">操作</th>
            </tr>
            <tr v-else-if="activeKind === 'releases'">
              <th>版本號</th>
              <th>更新內容</th>
              <th>發版人員</th>
              <th class="num-col">更新日期</th>
              <th class="col-actions">操作</th>
            </tr>
            <tr v-else-if="activeKind === 'duties'">
              <th>值班範圍</th>
              <th>值班人員</th>
              <th>值班期間（台北時間）</th>
              <th>狀態</th>
              <th class="col-actions">操作</th>
            </tr>
            <tr v-else>
              <th>請假人 → 代理人</th>
              <th>請假期間（台北時間）</th>
              <th>狀態</th>
              <th class="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="record in items" :key="record.id" class="record-row">
              <!-- Credentials Columns -->
              <template v-if="activeKind === 'credentials'">
                <td>
                  <strong>{{ record.name }}</strong>
                  <p v-if="record.loginUrl" class="table-subline">
                    <a
                      v-if="safeHttpUrl(record.loginUrl)"
                      :href="safeHttpUrl(record.loginUrl)!"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="table-link"
                    >
                      {{ record.loginUrl }}
                    </a>
                    <span v-else class="muted">{{ record.loginUrl }}</span>
                  </p>
                </td>
                <td class="cell-nowrap">
                  <span v-if="record.environmentId" class="badge tone-neutral">
                    {{ environmentName(record.environmentId) }}
                  </span>
                  <span v-else class="muted">未指定</span>
                </td>
                <td class="cell-nowrap">
                  <span v-if="record.role" class="badge tone-info">{{ record.role }}</span>
                  <span v-else class="muted">未標註</span>
                </td>
                <td>
                  <div v-if="secrets[record.id]" class="secret secret-inline">
                    <div><small>帳號</small> <span class="credential-account">{{ secrets[record.id].account }}</span></div>
                    <div><small>密碼</small> <span class="credential-password">{{ secrets[record.id].password }}</span></div>
                  </div>
                  <span v-else-if="record.active === false" class="muted">帳密已停用。</span>
                  <div v-else-if="secretErrors[record.id]" role="alert" class="inline">
                    <span class="danger">{{ secretErrors[record.id] }}</span>
                    <button class="btn-sm" @click="retrySecret(record)">重試讀取帳密</button>
                  </div>
                  <span v-else class="muted" role="status">讀取帳密中…</span>
                </td>
                <td>
                  <span class="badge" :class="record.active === false ? 'tone-warning' : 'tone-success'">
                    {{ record.active === false ? '已停用' : '有效' }}
                  </span>
                </td>
              </template>

              <!-- Environments Columns -->
              <template v-else-if="activeKind === 'environments'">
                <td class="env-name-cell">
                  <strong>{{ record.name }}</strong>
                </td>
                <td class="env-url-cell">
                  <a
                    v-if="safeHttpUrl(record.url)"
                    :href="safeHttpUrl(record.url)!"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="table-link"
                  >
                    {{ record.url }}
                  </a>
                  <span v-else-if="record.url" class="muted">{{ record.url }}</span>
                  <span v-else class="muted">—</span>
                </td>
              </template>

              <!-- Releases Columns -->
              <template v-else-if="activeKind === 'releases'">
                <td class="cell-nowrap">
                  <div class="release-meta">
                    <span class="release-version tabular-nums">{{ record.version }}</span>
                    <span class="badge" :class="statusTone(record.status || 'released')">
                      {{ stateLabels[record.status || 'released'] || record.status || '已上線' }}
                    </span>
                  </div>
                </td>
                <td>
                  <strong v-if="record.title">{{ record.title }}</strong>
                  <p class="release-notes">{{ record.changes }}</p>
                </td>
                <td class="cell-nowrap">{{ record.operatorId ? personName(record.operatorId) : '—' }}</td>
                <td class="num-col tabular-nums muted">{{ record.releasedAt || '—' }}</td>
              </template>

              <!-- Duties Columns -->
              <template v-else-if="activeKind === 'duties'">
                <td><strong>{{ record.scope }}</strong></td>
                <td>{{ personName(record.personId) }}</td>
                <td class="tabular-nums muted">
                  {{ formatShortTime(record.startAt) }} ～ {{ formatShortTime(record.endAt) }}
                </td>
                <td>
                  <span v-if="assignmentNotice(record)" class="badge danger">{{ assignmentNotice(record) }}</span>
                  <span v-else class="badge tone-success">正常排班</span>
                </td>
              </template>

              <!-- Delegations Columns -->
              <template v-else>
                <td>
                  <div>
                    <span>{{ personName(record.personId) }}</span>
                    <span class="muted"> → </span>
                    <strong>{{ personName(record.delegatePersonId) }}</strong>
                  </div>
                  <p v-if="record.leaveId" class="table-subline">自填假單連動，未經本人確認</p>
                </td>
                <td class="tabular-nums muted">
                  {{ formatShortTime(record.startAt) }} ～ {{ formatShortTime(record.endAt) }}
                </td>
                <td>
                  <div class="inline record-badges">
                    <span v-if="record.status" class="badge" :class="statusTone(record.status)">
                      {{
                        record.leaveId
                          ? record.status === 'rejected'
                            ? '假單已取消'
                            : '假單連動'
                          : stateLabels[record.status] || record.status
                      }}
                    </span>
                    <span v-if="assignmentNotice(record)" class="badge danger">{{ assignmentNotice(record) }}</span>
                  </div>
                </td>
              </template>

              <!-- Shared Action Column -->
              <td class="col-actions">
                <div class="table-actions">
                  <template v-if="activeKind === 'environments'">
                    <button class="btn-sm primary" :disabled="archived" @click="addCredentialForEnvironment(record)">
                      <Plus :size="13" aria-hidden="true" />新增帳號
                    </button>
                    <button class="btn-sm" @click="viewEnvironmentCredentials(record)">查看帳號</button>
                  </template>
                  <button
                    v-if="activeKind === 'credentials' && record.active === false"
                    class="btn-sm"
                    :disabled="archived"
                    @click="enable(record)"
                  >
                    重新啟用
                  </button>
                  <button v-if="activeKind !== 'credentials'" class="btn-sm quiet" @click="viewHistory(record)">歷程</button>
                  <RouterLink
                    v-if="activeKind === 'delegations' && record.leaveId"
                    class="managed-leave-link"
                    :to="'/team/leaves?leave=' + encodeURIComponent(record.leaveId)"
                  >
                    查看假單
                  </RouterLink>
                  <template v-else>
                    <button class="btn-sm" :disabled="archived" @click="edit(record)">編輯</button>
                    <button class="btn-sm quiet danger" :disabled="archived" @click="remove(record)">回收</button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <Pagination
      :page="page"
      :total="total"
      :loading="loading"
      :unit="activeKind === 'reports' ? '天' : '筆'"
      @change="page = $event"
    />
  </section>

  <!-- Daily Reports Detail Drawer -->
  <Modal :open="dayOpen" :title="selectedDay + ' 日常回報'" variant="drawer" wide :busy="busy || open" @close="closeDay">
    <p class="muted">{{ personFilter || reportSearch ? '符合目前篩選的回報' : '當天所有回報' }} · 共 {{ dayTotal }} 筆</p>
    <ErrorBanner :message="dayError" />
    <p v-if="dayLoading" role="status">載入當日回報中…</p>
    <template v-else>
      <article v-for="record in dayItems" :key="record.id" class="report-day-entry">
        <div class="report-entry-heading">
          <h3>{{ personName(record.personId) }}</h3>
          <div class="inline">
            <button class="btn-sm" :disabled="archived || busy" @click="edit(record)">編輯</button>
            <button class="btn-sm quiet danger" :disabled="archived || busy" @click="remove(record)">回收</button>
          </div>
        </div>
        <div class="report-content">
          <div><small>今日完成</small><p>{{ record.completed || '尚未填寫' }}</p></div>
          <div><small>明日預計</small><p>{{ record.nextPlan || '尚未填寫' }}</p></div>
        </div>
      </article>
      <p v-if="!dayItems.length" class="muted">此日期目前沒有符合篩選的回報。</p>
    </template>
    <Pagination :page="dayPage" :total="dayTotal" :loading="dayLoading" @change="dayPage = $event" />
  </Modal>

  <!-- Create / Edit Modal -->
  <Modal
    :open="open"
    :title="(selected ? '編輯' : '新增') + modalTitle + (lockedEnvironment ? ' · ' + lockedEnvironment.name : '')"
    wide
    :busy="busy || attachmentBusy"
    @close="close"
  >
    <form v-if="open" id="record-form" @submit.prevent="save">
      <div class="detail-grid">
        <template v-for="f in modalSchema" :key="f.key">
          <label
            v-if="!(f.key === 'projectId' && (projectId || lockedEnvironment))"
            :class="{
              'check-label': f.type === 'checkbox',
              'grid-span-full': f.type === 'textarea' || f.key === 'projectIds',
            }"
          >
            {{ f.label }}
            <select v-if="f.key === 'projectIds'" v-model="form.projectIds" multiple aria-label="關聯專案" @change="changed">
              <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
            <input
              v-else-if="f.type === 'environment' && lockedEnvironment"
              :value="lockedEnvironment.name"
              readonly
              disabled
            />
            <select v-else-if="f.type === 'environment'" v-model="form[f.key]" @change="changed">
              <option value="">未指定環境</option>
              <option v-for="env in environments" :key="env.id" :value="env.id">{{ env.name }}</option>
            </select>
            <textarea
              v-else-if="f.type === 'textarea'"
              v-model="form[f.key]"
              :required="f.required"
              :placeholder="f.placeholder"
              rows="3"
              maxlength="20000"
              @input="changed"
            />
            <select v-else-if="f.type === 'person'" v-model="form[f.key]" :required="f.required" @change="handlePersonFieldChange(f.key)">
              <option value="">未選定</option>
              <option
                v-for="p in app.people"
                :key="p.id"
                :value="p.id"
                :disabled="!p.active || (modalKind === 'delegations' && f.key === 'delegatePersonId' && p.id === form.personId)"
              >
                {{ p.name }}{{ p.active ? '' : '（停用）' }}
              </option>
            </select>
            <select
              v-else-if="f.type === 'project'"
              v-model="form[f.key]"
              :required="f.required"
              :disabled="!!selected"
              @change="changeProject"
            >
              <option value="">全站／未選定</option>
              <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
            <select v-else-if="f.type === 'select'" v-model="form[f.key]" @change="changed">
              <option
                v-for="s in f.options"
                :key="s"
                :value="s"
                :disabled="modalKind === 'issues' && f.key === 'status' && s === 'closed' && (!selected || !['verification', 'closed'].includes(selected.status))"
              >
                {{ stateLabels[s] || s }}
              </option>
            </select>
            <input v-else-if="f.type === 'checkbox'" v-model="form[f.key]" type="checkbox" @change="changed" />
            <input
              v-else
              v-model="form[f.key]"
              :type="f.type || 'text'"
              :required="f.required"
              :placeholder="f.placeholder"
              :autocomplete="f.type === 'password' ? 'new-password' : 'off'"
              maxlength="4000"
              @input="changed"
            />
          </label>
        </template>
      </div>

      <div v-if="modalKind === 'issues'" class="form-attachments">
        <p v-if="!projectId && !form.projectId && !selected" class="muted">
          全站問題請先儲存，再編輯並上傳截圖。
        </p>
        <label>
          本地截圖附件
          <input type="file" accept="image/png,image/jpeg,image/webp" :disabled="attachmentBusy || busy" @change="uploadAttachment" />
        </label>
        <div class="inline record-gallery">
          <div v-for="id in attachmentIds" :key="id" class="stack">
            <img :src="'/api/attachments/'+id+'/content'" alt="附圖" class="record-thumb" />
            <button type="button" class="btn-sm" @click="attachmentIds = attachmentIds.filter(a => a !== id); changed()">
              移除引用
            </button>
          </div>
        </div>
      </div>

      <p v-if="modalKind === 'credentials' && selected" class="form-section-note">
        帳號、密碼與備註留白會保留原值；秘密不會預先填回表單。
      </p>
      <p class="form-section-note">
        操作人員為自選且未驗證。{{ dirty ? '內容尚未儲存。' : '' }}
      </p>

      <ErrorBanner :message="formError" />

      <div v-if="conflict" class="warning">
        <p>資料已被其他人修改。您的輸入仍保留，請另外檢視最新資料後再決定如何合併；不會自動覆蓋。</p>
        <button type="button" class="btn-sm" @click="inspectConflict">檢視最新資料</button>
      </div>

      <div v-if="latestRecord" class="warning">
        <pre>{{ JSON.stringify(latestRecord, null, 2) }}</pre>
        <button type="button" class="btn-sm" @click="useLatestRevision">比對完成，保留輸入並更新基準</button>
      </div>
    </form>

    <template #actions>
      <button :disabled="busy" @click="close">取消</button>
      <button form="record-form" class="primary" :disabled="busy || attachmentBusy || conflict">
        {{ busy ? '儲存中…' : '儲存' }}
      </button>
    </template>
  </Modal>

  <!-- Revision History Right Drawer -->
  <Modal :open="historyOpen" title="修訂歷程" variant="drawer" wide @close="historySession++; historyOpen = false">
    <p class="muted">操作者為自選、身分未驗證。</p>
    <ErrorBanner :message="historyError" />
    <p v-if="historyLoading" role="status">載入歷程中…</p>
    <template v-else>
      <article v-for="event in history" :key="event.id" class="comment">
        <small class="tabular-nums">{{ formatShortTime(event.createdAt) }} · {{ event.action }} · {{ personName(event.actorPersonId) }}</small>
        <div v-if="activeKind === 'reports'" class="report-content">
          <div><small>今日完成</small><p>{{ event.snapshot?.completed || '尚未填寫' }}</p></div>
          <div><small>明日預計</small><p>{{ event.snapshot?.nextPlan || '尚未填寫' }}</p></div>
        </div>
        <pre v-else>{{ JSON.stringify(event.snapshot, null, 2) }}</pre>
      </article>
      <p v-if="!historyError && !history.length" class="muted">尚無歷程。</p>
    </template>
  </Modal>
</template>
