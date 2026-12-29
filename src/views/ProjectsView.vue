<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { useRouter } from 'vue-router';
import { FolderOpen, Plus, ArrowUpRight, Search } from '@lucide/vue';
import ProjectBackup from '../components/ProjectBackup.vue';
import { api, operationKey } from '../api/client';
import type { Project } from '../api/types';
import { LatestRequest } from '../state/workspace';
import Modal from '../components/Modal.vue';
import ErrorBanner from '../components/ErrorBanner.vue';
import Pagination from '../components/Pagination.vue';

const router = useRouter();
const items = ref<Project[]>([]);
const total = ref(0);
const page = ref(1);
const q = ref('');
const state = ref('active');
const loading = ref(true);
const error = ref('');
const open = ref(false);
const busy = ref(false);
const name = ref('');
const description = ref('');
const formError = ref('');

let createKey = operationKey();
watch([name, description], () => (createKey = operationKey()));

const requests = new LatestRequest();
let timer: ReturnType<typeof setTimeout>;

const projectStats = computed(() => {
  const docCount = items.value.reduce((sum, p) => sum + (p.documentCount || 0), 0);
  const reqCount = items.value.reduce((sum, p) => sum + (p.requirementCount || 0), 0);
  const archivedCount = items.value.filter(p => p.archivedAt || p.state === 'archived').length;
  return { total: total.value, docCount, reqCount, archivedCount };
});

async function load() {
  const ticket = requests.begin('projects');
  loading.value = true;
  error.value = '';
  try {
    const result = await api.projects({ page: page.value, pageSize: 25, q: q.value, state: state.value }, ticket.signal);
    if (requests.accept(ticket)) {
      items.value = result.items;
      total.value = result.total;
    }
  } catch (e) {
    if (requests.accept(ticket)) error.value = (e as Error).message;
  } finally {
    if (requests.accept(ticket)) loading.value = false;
  }
}

watch(page, load);
watch(state, () => {
  if (page.value !== 1) page.value = 1;
  else void load();
});
watch(q, () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (page.value !== 1) page.value = 1;
    else load();
  }, 250);
});
onMounted(load);
onBeforeUnmount(() => {
  requests.cancel();
  clearTimeout(timer);
});

function closeCreate() {
  if (busy.value) return;
  open.value = false;
  name.value = '';
  description.value = '';
  formError.value = '';
}

async function create() {
  const trimmedName = name.value.trim();
  if (!trimmedName) {
    formError.value = '請輸入專案名稱。';
    return;
  }
  busy.value = true;
  formError.value = '';
  try {
    await api.post('/projects', { name: trimmedName, description: description.value }, createKey);
    open.value = false;
    name.value = '';
    description.value = '';
    await load();
  } catch (e) {
    formError.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="overview">
    <div class="page-heading">
      <div>
        <h1>所有專案</h1>
        <p class="muted">集中管理文件、需求、API 與團隊工作。</p>
      </div>
      <div class="inline project-actions">
        <ProjectBackup mode="import" @imported="id => router.push('/projects/' + id + '/documents')" />
        <button class="primary" @click="open = true"><Plus :size="16" aria-hidden="true" />建立專案</button>
      </div>
    </div>

    <div class="kpi-grid" aria-label="專案總覽指標">
      <div class="kpi-card">
        <div class="kpi-label"><span>專案總數</span><span class="kpi-dot tone-info" aria-hidden="true" /></div>
        <div class="kpi-value">{{ projectStats.total }}</div>
        <div class="kpi-sub">{{ state === 'archived' ? '已歸檔清單' : '進行中專案' }}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>本頁文件數</span><span class="kpi-dot tone-success" aria-hidden="true" /></div>
        <div class="kpi-value">{{ projectStats.docCount }}</div>
        <div class="kpi-sub">一般文件累計</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>本頁需求數</span><span class="kpi-dot tone-warning" aria-hidden="true" /></div>
        <div class="kpi-value">{{ projectStats.reqCount }}</div>
        <div class="kpi-sub">需求規格累計</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>唯讀歸檔</span><span class="kpi-dot" aria-hidden="true" /></div>
        <div class="kpi-value">{{ projectStats.archivedCount }}</div>
        <div class="kpi-sub">本頁封存專案數</div>
      </div>
    </div>

    <div class="filter-bar">
      <label class="search">
        <Search :size="15" aria-hidden="true" />
        <input v-model="q" placeholder="搜尋專案名稱或說明" aria-label="搜尋專案" />
      </label>
      <select v-model="state" class="filter-select" aria-label="專案狀態">
        <option value="active">進行中的專案</option>
        <option value="archived">已歸檔專案</option>
      </select>
      <span class="filter-count tabular-nums">{{ total }} 個專案</span>
    </div>

    <ErrorBanner :message="error" />

    <div v-if="loading" class="skeleton-table" role="status" aria-label="載入專案中…">
      <span class="sr-only">載入專案中…</span>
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
      <div class="empty-icon"><FolderOpen :size="22" aria-hidden="true" /></div>
      <h2>{{ q ? '找不到符合的專案' : state === 'archived' ? '尚無已歸檔專案' : '建立第一個專案' }}</h2>
      <p>
        {{
          state === 'archived'
            ? '歸檔的專案會保留在此清單供唯讀查閱，可隨時取消歸檔。'
            : '文件與需求可以分開整理，各專案保留自己的 API 工作台。'
        }}
      </p>
      <button v-if="!q && state !== 'archived'" class="primary" @click="open = true"><Plus :size="15" aria-hidden="true" />建立專案</button>
    </div>

    <div v-else class="project-grid">
      <RouterLink
        v-for="project in items"
        :key="project.id"
        :to="`/projects/${project.id}/documents`"
        class="project-card"
      >
        <div class="card-icon">
          <FolderOpen :size="20" aria-hidden="true" />
          <ArrowUpRight :size="16" aria-hidden="true" />
        </div>
        <h2>{{ project.name }}</h2>
        <p>{{ project.description || '尚未填寫專案說明' }}</p>
        <div class="card-meta">
          <span>{{ project.documentCount || 0 }} 份文件</span>
          <span>{{ project.requirementCount || 0 }} 項需求</span>
          <span v-if="project.archivedAt || project.state === 'archived'" class="badge tone-warning">已歸檔</span>
        </div>
      </RouterLink>
    </div>

    <Pagination :page="page" :total="total" :loading="loading" unit="個專案" @change="page = $event" />
  </section>

  <Modal :open="open" title="建立專案" :busy="busy" @close="closeCreate">
    <form id="project-create" @submit.prevent="create">
      <label>專案名稱<input v-model="name" required maxlength="150" autofocus /></label>
      <label>說明<textarea v-model="description" rows="4" maxlength="4000" /></label>
      <ErrorBanner :message="formError" />
    </form>
    <template #actions>
      <button type="button" :disabled="busy" @click="closeCreate">取消</button>
      <button form="project-create" class="primary" :disabled="busy || !name.trim()">
        {{ busy ? '建立中…' : '建立專案' }}
      </button>
    </template>
  </Modal>
</template>
