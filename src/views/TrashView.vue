<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { Trash2 } from '@lucide/vue';
import { api } from '../api/client';
import type { Entity } from '../api/types';
import { LatestRequest } from '../state/workspace';
import { leavePeriod } from '../state/leaves';
import { useAppStore } from '../stores/app';
import Modal from '../components/Modal.vue';
import ErrorBanner from '../components/ErrorBanner.vue';
import Pagination from '../components/Pagination.vue';

const items = ref<Entity[]>([]);
const page = ref(1);
const total = ref(0);
const loading = ref(true);
const error = ref('');
const selected = ref<Entity | null>(null);
const confirmation = ref('');
const purgeError = ref('');
const busy = ref(false);

const requests = new LatestRequest();
const app = useAppStore();

const kindLabels: Record<string, string> = {
  project: '專案',
  requirement: '需求',
  document: '文件',
  version: '文件版本',
  comment: '版本討論',
  'manual-node': '手冊項目',
  'api-workspace': 'API 工作台',
  environment: '專案環境',
  credential: '可使用帳號',
  release: '正式站更新',
  report: '日常回報',
  duty: '值班安排',
  delegation: '請假代理',
  leave: '請假單',
  issue: '問題處理',
};

function kindLabel(item: Entity | null) {
  const raw = String(item?.kind || item?.type || '');
  return kindLabels[raw] || raw || '項目';
}

function recordLabel(item: Entity | null) {
  if (!item) return '';
  const kind = item.kind || item.type;
  if (kind === 'release') {
    const version = typeof item.version === 'string' ? item.version.trim() : '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    return version ? (title ? `${version} · ${title}` : version) : title || item.id;
  }
  if (kind === 'report') {
    const person = app.people.find(p => p.id === item.personId)?.name || '';
    const date = typeof item.date === 'string' ? item.date.trim() : '';
    return [date, person ? person + '的日常回報' : '日常回報'].filter(Boolean).join(' · ') || item.id;
  }
  if (kind === 'duty') {
    return (typeof item.scope === 'string' && item.scope.trim()) || item.title || item.name || item.id;
  }
  if (kind === 'delegation') {
    const from = app.people.find(p => p.id === item.personId)?.name || '';
    const to = app.people.find(p => p.id === item.delegatePersonId)?.name || '';
    if (from || to) return `${from || '未指定'} → ${to || '未指定'}`;
    return (typeof item.scope === 'string' && item.scope.trim()) || item.id;
  }
  if (kind !== 'leave') return item.title || item.name || item.id;
  const storedName = typeof item.personName === 'string' ? item.personName.trim() : '';
  const name = storedName || app.people.find(person => person.id === item.personId)?.name || '';
  const validPeriod =
    typeof item.startAt === 'string' &&
    typeof item.endAt === 'string' &&
    Number.isFinite(Date.parse(item.startAt)) &&
    Number.isFinite(Date.parse(item.endAt));
  return name || validPeriod
    ? (name ? name + '的請假單' : item.title || item.name || item.id) + (validPeriod ? ' · ' + leavePeriod(item) : '')
    : item.title || item.name || item.id;
}

function formatDeletedAt(value?: string | null) {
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

async function load() {
  const t = requests.begin('trash');
  loading.value = true;
  error.value = '';
  try {
    const result = await api.list('/trash', { page: page.value, pageSize: 25 }, t.signal);
    if (requests.accept(t)) {
      const last = Math.max(1, Math.ceil(result.total / 25));
      total.value = result.total;
      if (page.value > last) {
        page.value = last;
        void load();
        return;
      }
      items.value = result.items;
    }
  } catch (e) {
    if (requests.accept(t)) error.value = (e as Error).message;
  } finally {
    if (requests.accept(t)) loading.value = false;
  }
}

onMounted(load);
onBeforeUnmount(() => requests.cancel());

async function restore(item: Entity) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api.post('/trash/' + item.id + '/restore', { revision: item.revision });
    app.notify('已還原「' + recordLabel(item) + '」');
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

function openPurge(item: Entity) {
  selected.value = item;
  confirmation.value = '';
  purgeError.value = '';
}

async function purge() {
  if (!selected.value || busy.value) return;
  const label = recordLabel(selected.value);
  busy.value = true;
  purgeError.value = '';
  try {
    await api.post('/trash/' + selected.value.id + '/purge', { revision: selected.value.revision, confirm: true });
    selected.value = null;
    confirmation.value = '';
    app.notify('已永久清除「' + label + '」');
    await load();
  } catch (e) {
    purgeError.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="overview">
    <div class="page-heading">
      <div>
        <h1>回收桶</h1>
        <p class="muted">
          刪除先移到這裡，不會自動過期清除。永久清除後無法由回收桶復原。帳密還原後維持停用，須另行啟用。
        </p>
      </div>
      <span class="badge tabular-nums">共 {{ total }} 筆</span>
    </div>

    <ErrorBanner :message="error" />

    <div v-if="loading" class="skeleton-table" role="status" aria-label="載入回收資料中…">
      <span class="sr-only">載入回收資料中…</span>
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
      <div class="empty-icon"><Trash2 :size="20" aria-hidden="true" /></div>
      <h2>回收桶是空的</h2>
      <p>目前沒有待復原或待清除的項目。</p>
    </div>

    <div v-else class="table-card">
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>項目名稱</th>
              <th>類型</th>
              <th class="num-col">刪除時間</th>
              <th class="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id" class="record-row">
              <td><strong>{{ recordLabel(item) }}</strong></td>
              <td><span class="badge">{{ kindLabel(item) }}</span></td>
              <td class="num-col muted">{{ formatDeletedAt(item.deletedAt) }}</td>
              <td class="col-actions">
                <div class="table-actions">
                  <button type="button" class="btn-sm" :disabled="busy" @click="restore(item)">還原</button>
                  <button type="button" class="btn-sm quiet danger" :disabled="busy" @click="openPurge(item)">永久清除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <Pagination :page="page" :total="total" :loading="loading" @change="page = $event; load()" />
  </section>

  <Modal :open="!!selected" title="永久清除" :busy="busy" @close="selected = null; purgeError = ''">
    <p>此操作會永久移除「{{ recordLabel(selected) }}」及適用的所屬資料。</p>
    <label>輸入「永久清除」確認<input v-model="confirmation" autocomplete="off" /></label>
    <ErrorBanner :message="purgeError" />
    <template #actions>
      <button type="button" :disabled="busy" @click="selected = null; purgeError = ''">取消</button>
      <button type="button" class="danger" :disabled="busy || confirmation !== '永久清除'" @click="purge">永久清除</button>
    </template>
  </Modal>
</template>
