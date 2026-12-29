<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { CalendarOff, Plus } from '@lucide/vue';
import { api, ApiError, operationKey } from '../api/client';
import type { Entity } from '../api/types';
import { LatestRequest } from '../state/workspace';
import { leaveForm, leavePayload, leavePeriod, notificationLabel, type LeaveForm } from '../state/leaves';
import { useAppStore } from '../stores/app';
import Modal from './Modal.vue';
import ErrorBanner from './ErrorBanner.vue';
import Pagination from './Pagination.vue';

const app = useAppStore();
const route = useRoute();
const router = useRouter();
const items = ref<Entity[]>([]);
const page = ref(1);
const total = ref(0);
const personFilter = ref('');
const statusFilter = ref('');
const loading = ref(true);
const error = ref('');
const open = ref(false);
const selected = ref<Entity | null>(null);
const busy = ref(false);
const dirty = ref(false);
const formError = ref('');
const conflict = ref(false);
const historyOpen = ref(false);
const history = ref<Entity[]>([]);
const historyLoading = ref(false);
const historyError = ref('');
const latest = ref<Entity | null>(null);

const emptyForm = (): LeaveForm => {
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  return { personId: app.actorId || '', delegatePersonId: '', allDay: false, start: day + 'T09:00', end: day + 'T18:00' };
};

const form = ref<LeaveForm>(emptyForm());
const inputType = computed(() => (form.value.allDay ? 'date' : 'datetime-local'));
const requests = new LatestRequest();

let alive = true;
let key = operationKey();
let formSession = 0;
let historySession = 0;
let selectionSession = 0;

const personName = (id: string) => {
  const p = app.people.find(p => p.id === id);
  return p ? p.name + (p.active ? '' : '（已停用）') : id || '未選定';
};

const leaveStats = computed(() => ({
  total: total.value,
  submitted: items.value.filter(i => i.status !== 'cancelled').length,
  allDay: items.value.filter(i => i.allDay && i.status !== 'cancelled').length,
  cancelled: items.value.filter(i => i.status === 'cancelled').length,
}));

function safeLeave() {
  return !busy.value && (!dirty.value || confirm('請假單尚未儲存，確定捨棄並離開？'));
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value || busy.value) {
    event.preventDefault();
    event.returnValue = '';
  }
}

onBeforeRouteLeave(safeLeave);
onBeforeRouteUpdate(safeLeave);
onMounted(() => window.addEventListener('beforeunload', beforeUnload));
onBeforeUnmount(() => {
  alive = false;
  formSession++;
  historySession++;
  selectionSession++;
  requests.cancel();
  window.removeEventListener('beforeunload', beforeUnload);
});

async function load() {
  selectionSession++;
  const ticket = requests.begin('leaves');
  loading.value = true;
  error.value = '';
  try {
    const result = await api.list(
      '/leaves',
      { page: page.value, pageSize: 25, personId: personFilter.value, status: statusFilter.value },
      ticket.signal,
    );
    if (alive && requests.accept(ticket)) {
      items.value = result.items;
      total.value = result.total;
    }
  } catch (e) {
    if (alive && requests.accept(ticket)) error.value = (e as Error).message;
  } finally {
    if (alive && requests.accept(ticket)) loading.value = false;
  }
}

watch(page, load, { immediate: true });
watch([personFilter, statusFilter], () => {
  if (page.value !== 1) page.value = 1;
  else void load();
});

function changed() {
  dirty.value = true;
  key = operationKey();
}

function toggleAllDay() {
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const start = form.value.start ? form.value.start.slice(0, 10) : today;
  const end = form.value.end ? form.value.end.slice(0, 10) : start;
  form.value.start = start + (form.value.allDay ? '' : 'T09:00');
  form.value.end = end + (form.value.allDay ? '' : 'T18:00');
  changed();
}

function handlePersonChange() {
  if (form.value.personId && form.value.personId === form.value.delegatePersonId) {
    form.value.delegatePersonId = '';
  }
  changed();
}

function clearLeaveQuery() {
  if (route.query.leave !== undefined) {
    const nextQuery = { ...route.query };
    delete nextQuery.leave;
    void router.replace({ query: nextQuery });
  }
}

function edit(record: Entity | null) {
  if (!safeLeave()) return;
  if (record?.status === 'cancelled') {
    error.value = '已取消的假單不能編輯，請另填新假單。';
    return;
  }
  selectionSession++;
  formSession++;
  selected.value = record;
  form.value = record ? leaveForm(record) : emptyForm();
  dirty.value = false;
  formError.value = '';
  conflict.value = false;
  latest.value = null;
  open.value = true;
  key = operationKey();
}

function close() {
  if (safeLeave()) {
    selectionSession++;
    formSession++;
    open.value = false;
    dirty.value = false;
    form.value = emptyForm();
    selected.value = null;
    latest.value = null;
    clearLeaveQuery();
  }
}

async function save() {
  if (busy.value) return;
  const session = formSession;
  const sentKey = key;
  busy.value = true;
  formError.value = '';
  conflict.value = false;
  try {
    const payload = leavePayload(form.value);
    if ([payload.personId, payload.delegatePersonId].some(id => !app.people.some(p => p.id === id && p.active))) {
      throw new Error('請選擇有效的請假人員與代理人。');
    }
    const saved = selected.value
      ? await api.patch('/leaves/' + selected.value.id, { ...payload, revision: selected.value.revision }, sentKey)
      : await api.post('/leaves', payload, sentKey);
    if (!alive || session !== formSession) return;
    selected.value = saved;
    dirty.value = key !== sentKey;
    if (!dirty.value) {
      open.value = false;
      form.value = emptyForm();
    }
    app.notify('假單已儲存，請假代理同步更新；通知將交由機器人處理。');
    await load();
  } catch (e) {
    if (alive && session === formSession) {
      formError.value = (e as Error).message;
      conflict.value = !!selected.value && e instanceof ApiError && e.status === 409 && e.code === 'REVISION_CONFLICT';
    }
  } finally {
    if (alive) busy.value = false;
  }
}

async function inspectLatest() {
  if (!selected.value) return;
  const session = formSession;
  try {
    const value = await api.get('/leaves/' + selected.value.id);
    if (alive && session === formSession) latest.value = value;
  } catch (e) {
    if (alive && session === formSession) formError.value = (e as Error).message;
  }
}

function useLatest() {
  if (!latest.value || !confirm('已比對最新假單？保留目前輸入並使用最新 revision，下次儲存會寫入目前內容。')) return;
  if (latest.value.status === 'cancelled') {
    formError.value = '最新假單已取消，不能覆寫。';
    return;
  }
  selected.value = latest.value;
  latest.value = null;
  conflict.value = false;
  key = operationKey();
}

async function cancel(record: Entity) {
  if (busy.value || !confirm('取消這張假單？請假代理也會停止，並通知機器人。')) return;
  busy.value = true;
  error.value = '';
  try {
    await api.post('/leaves/' + record.id + '/cancel', { revision: record.revision }, operationKey());
    if (alive) {
      app.notify('假單已取消，代理已同步停止。');
      await load();
    }
  } catch (e) {
    if (alive) error.value = (e as Error).message;
  } finally {
    if (alive) busy.value = false;
  }
}

async function recycle(record: Entity) {
  if (busy.value || !confirm('將假單及連動代理移至回收桶？請假公告會同步取消。')) return;
  busy.value = true;
  error.value = '';
  try {
    await api.remove('/leaves/' + record.id, record.revision);
    if (alive) await load();
  } catch (e) {
    if (alive) error.value = (e as Error).message;
  } finally {
    if (alive) busy.value = false;
  }
}

async function viewHistory(record: Entity) {
  selectionSession++;
  const session = ++historySession;
  historyOpen.value = true;
  historyLoading.value = true;
  historyError.value = '';
  history.value = [];
  try {
    const result = await api.get('/leaves/' + record.id + '/history');
    if (alive && session === historySession) history.value = result.items || [];
  } catch (e) {
    if (alive && session === historySession) historyError.value = (e as Error).message;
  } finally {
    if (alive && session === historySession) historyLoading.value = false;
  }
}

watch(
  () => route.query.leave,
  async value => {
    const session = ++selectionSession;
    if (typeof value !== 'string' || !safeLeave()) return;
    try {
      const record = await api.get('/leaves/' + encodeURIComponent(value));
      if (alive && session === selectionSession) {
        if (record.status === 'cancelled') void viewHistory(record);
        else edit(record);
      }
    } catch (e) {
      if (alive && session === selectionSession) error.value = (e as Error).message;
    }
  },
  { immediate: true },
);
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <h2>請假單</h2>
        <p class="muted">
          送出即同步請假代理，並交由機器人通知指定群組。每天台灣時間上午 9 點另群彙整當日請假，無人請假不發送。人員為自選、未經身分驗證；不收集請假原因。
        </p>
      </div>
      <button class="primary" :disabled="busy" @click="edit(null)"><Plus :size="15" aria-hidden="true" />新增請假單</button>
    </div>

    <div class="kpi-grid" aria-label="請假單統計">
      <div class="kpi-card">
        <div class="kpi-label"><span>全部假單</span><span class="kpi-dot tone-info" aria-hidden="true" /></div>
        <div class="kpi-value">{{ leaveStats.total }}</div>
        <div class="kpi-sub">符合篩選條件</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>已送出</span><span class="kpi-dot tone-success" aria-hidden="true" /></div>
        <div class="kpi-value">{{ leaveStats.submitted }}</div>
        <div class="kpi-sub">本頁有效假單</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>全天假</span><span class="kpi-dot tone-warning" aria-hidden="true" /></div>
        <div class="kpi-value">{{ leaveStats.allDay }}</div>
        <div class="kpi-sub">本頁全天請假</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>已取消</span><span class="kpi-dot tone-danger" aria-hidden="true" /></div>
        <div class="kpi-value">{{ leaveStats.cancelled }}</div>
        <div class="kpi-sub">本頁取消紀錄</div>
      </div>
    </div>

    <div class="filter-bar">
      <select v-model="personFilter" class="filter-select" aria-label="依請假人員篩選">
        <option value="">所有人員</option>
        <option v-for="p in app.people" :key="p.id" :value="p.id">
          {{ p.name }}{{ p.active ? '' : '（已停用）' }}
        </option>
      </select>
      <select v-model="statusFilter" class="filter-select" aria-label="依假單狀態篩選">
        <option value="">所有狀態</option>
        <option value="submitted">已送出</option>
        <option value="cancelled">已取消</option>
      </select>
      <span class="filter-count tabular-nums">{{ total }} 筆</span>
    </div>

    <ErrorBanner :message="error" />

    <div v-if="loading" class="skeleton-table" role="status" aria-label="載入請假單中…">
      <span class="sr-only">載入請假單中…</span>
      <div v-for="n in 4" :key="n" class="skeleton-row">
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
        <div class="skeleton-bar" />
      </div>
    </div>

    <div v-else-if="!items.length" class="empty">
      <div class="empty-icon"><CalendarOff :size="20" aria-hidden="true" /></div>
      <h3>尚無請假單</h3>
      <p>新增計時或全天假單，指定期間與代理人。</p>
      <button type="button" class="primary" :disabled="busy" @click="edit(null)">新增請假單</button>
    </div>

    <div v-else class="table-card">
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>請假人員</th>
              <th>請假期間</th>
              <th>代理人</th>
              <th>類型</th>
              <th>狀態</th>
              <th>通知狀態</th>
              <th class="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="record in items" :key="record.id" class="record-row">
              <td><strong>{{ personName(record.personId) }}</strong></td>
              <td class="tabular-nums">{{ leavePeriod(record) }}</td>
              <td>{{ personName(record.delegatePersonId) }}</td>
              <td><span class="badge tone-info">{{ record.allDay ? '全天' : '計時' }}</span></td>
              <td>
                <span class="badge" :class="record.status === 'cancelled' ? 'tone-danger' : 'tone-success'">
                  {{ record.status === 'cancelled' ? '已取消' : '已送出' }}
                </span>
              </td>
              <td class="muted">{{ notificationLabel(record.notifyStatus) }}</td>
              <td class="col-actions">
                <div class="table-actions">
                  <button v-if="record.status !== 'cancelled'" class="btn-sm" :disabled="busy" @click="edit(record)">編輯</button>
                  <button v-if="record.status !== 'cancelled'" class="btn-sm quiet" :disabled="busy" @click="cancel(record)">取消假單</button>
                  <button class="btn-sm quiet" :disabled="busy" @click="viewHistory(record)">歷程</button>
                  <button class="btn-sm quiet danger" :disabled="busy" @click="recycle(record)">回收</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <Pagination :page="page" :total="total" :loading="loading" @change="page = $event" />
  </section>

  <Modal :open="open" :title="selected ? '編輯請假單' : '新增請假單'" wide :busy="busy" @close="close">
    <form v-if="open" id="leave-form" @submit.prevent="save">
      <div class="detail-grid">
        <label>
          請假人員
          <select v-model="form.personId" required @change="handlePersonChange">
            <option value="">請選擇</option>
            <option v-for="p in app.people" :key="p.id" :value="p.id" :disabled="!p.active">
              {{ p.name }}{{ p.active ? '' : '（已停用）' }}
            </option>
          </select>
        </label>
        <label>
          代理人
          <select v-model="form.delegatePersonId" required @change="changed">
            <option value="">請選擇</option>
            <option v-for="p in app.people" :key="p.id" :value="p.id" :disabled="!p.active || p.id === form.personId">
              {{ p.name }}{{ p.active ? '' : '（已停用）' }}
            </option>
          </select>
        </label>
        <label class="check-label grid-span-full">
          <input v-model="form.allDay" type="checkbox" @change="toggleAllDay" />全天請假
        </label>
        <label>
          {{ form.allDay ? '開始日期' : '開始時間（台灣時間）' }}
          <input v-model="form.start" :type="inputType" required @input="changed" />
        </label>
        <label>
          {{ form.allDay ? '結束日期（包含當日）' : '結束時間（台灣時間）' }}
          <input v-model="form.end" :type="inputType" :min="form.start" required @input="changed" />
        </label>
      </div>

      <p class="form-section-note">
        全天假包含結束當日。儲存後自動同步代理；變更與取消會另行通知。群組尚未設定時會保留待送，不會改投其他群。
      </p>

      <ErrorBanner :message="formError" />

      <div v-if="conflict" class="warning">
        <p>假單已由其他人修改，您的輸入仍保留。</p>
        <button type="button" class="btn-sm" @click="inspectLatest">檢視最新假單</button>
      </div>

      <div v-if="latest" class="warning">
        <p>
          最新期間：{{ leavePeriod(latest) }} · 代理人：{{ personName(latest.delegatePersonId) }} ·
          {{ latest.status === 'cancelled' ? '已取消' : '已送出' }}
        </p>
        <button type="button" class="btn-sm" @click="useLatest">已比對，保留輸入並更新基準</button>
      </div>

      <p class="form-section-note">{{ dirty ? '內容尚未儲存。' : '' }}操作人員為自選、未驗證。</p>
    </form>

    <template #actions>
      <button :disabled="busy" @click="close">取消</button>
      <button form="leave-form" class="primary" :disabled="busy || conflict">
        {{ busy ? '儲存中…' : selected ? '儲存變更' : '送出假單' }}
      </button>
    </template>
  </Modal>

  <Modal :open="historyOpen" title="請假單歷程" variant="drawer" wide @close="historySession++; historyOpen = false; clearLeaveQuery()">
    <ErrorBanner :message="historyError" />
    <p v-if="historyLoading" role="status">載入歷程中…</p>
    <article v-for="event in history" :key="event.id" class="comment">
      <small class="tabular-nums">{{ event.createdAt }} · {{ event.action }} · {{ personName(event.actorPersonId) }}</small>
      <template v-if="event.snapshot">
        <p>{{ event.snapshot.personName || personName(event.snapshot.personId) }} · {{ leavePeriod(event.snapshot) }}</p>
        <p>
          代理人：{{ event.snapshot.delegateName || personName(event.snapshot.delegatePersonId) }} ·
          {{ event.snapshot.status === 'cancelled' ? '已取消' : '已送出' }}
        </p>
      </template>
    </article>
    <p v-if="!historyLoading && !history.length" class="muted">尚無歷程。</p>
  </Modal>
</template>
