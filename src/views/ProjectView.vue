<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { api } from '../api/client';
import { LatestRequest } from '../state/workspace';
import { getActivePinia } from 'pinia';
import { useAppStore } from '../stores/app';
import type { Project } from '../api/types';
import ErrorBanner from '../components/ErrorBanner.vue';
import DocumentWorkspace from '../components/DocumentWorkspace.vue';
import ApiWorkspace from '../components/ApiWorkspace.vue';
import RecordsWorkspace from '../components/RecordsWorkspace.vue';
import ProjectBackup from '../components/ProjectBackup.vue';

const route = useRoute();
const router = useRouter();
const app = getActivePinia() ? useAppStore() : null;
const project = ref<Project | null>(null);
const projects = ref<Project[]>([]);
const error = ref('');
const loading = ref(true);
const editName = ref('');
const editDescription = ref('');
const saving = ref(false);
let skipDirtyGuard = false;

const validSections = new Set(['documents', 'requirements', 'api', 'environments', 'releases', 'settings']);
const projectId = computed(() => String(route.params.projectId));
const rawSection = computed(() => String(route.params.section || 'documents'));
const section = computed(() => (validSections.has(rawSection.value) ? rawSection.value : 'documents'));
const isArchived = computed(() => !!project.value?.archivedAt || project.value?.state === 'archived');
const requests = new LatestRequest();

watch(
  rawSection,
  value => {
    if (!validSections.has(value)) {
      void router.replace(`/projects/${encodeURIComponent(projectId.value)}/documents`);
      return;
    }
    if (value === 'settings' && project.value) {
      editName.value = project.value.name;
      editDescription.value = project.value.description;
    }
  },
  { immediate: true },
);

watch(
  projectId,
  async id => {
    const t = requests.begin(id);
    project.value = null;
    loading.value = true;
    error.value = '';
    try {
      const [one, list] = await Promise.all([api.project(id, t.signal), api.projects({ pageSize: 25 }, t.signal)]);
      if (requests.accept(t)) {
        project.value = one;
        editName.value = one.name;
        editDescription.value = one.description;
        projects.value = list.items.some(p => p.id === one.id) ? list.items : [one, ...list.items];
      }
    } catch (e) {
      if (requests.accept(t)) error.value = (e as Error).message;
    } finally {
      if (requests.accept(t)) loading.value = false;
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => requests.cancel());

function protectSettings() {
  if (skipDirtyGuard) return true;
  return (
    section.value !== 'settings' ||
    !project.value ||
    (editName.value === project.value.name && editDescription.value === project.value.description) ||
    confirm('專案設定尚未儲存，確定離開並捨棄？')
  );
}
onBeforeRouteLeave(protectSettings);
onBeforeRouteUpdate(protectSettings);

const tabs = [
  ['documents', '一般文件'],
  ['requirements', '需求文件'],
  ['api', 'API 測試'],
  ['environments', '環境與帳密'],
  ['releases', '正式站更新'],
  ['settings', '專案設定'],
];

async function chooseProject(event: Event) {
  const input = event.target as HTMLSelectElement;
  try {
    await router.push('/projects/' + input.value + '/documents');
  } finally {
    input.value = projectId.value;
  }
}

async function saveProject() {
  if (!project.value || saving.value) return;
  const trimmedName = editName.value.trim();
  if (!trimmedName) {
    error.value = '請輸入專案名稱。';
    return;
  }
  saving.value = true;
  error.value = '';
  try {
    const updated = await api.patch('/projects/' + projectId.value, {
      revision: project.value.revision,
      name: trimmedName,
      description: editDescription.value,
    });
    project.value = updated;
    editName.value = updated.name;
    editDescription.value = updated.description;
    projects.value = projects.value.map(item => (item.id === updated.id ? { ...item, name: updated.name, description: updated.description } : item));
    app?.notify('專案設定已儲存');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    saving.value = false;
  }
}

async function archive() {
  if (!project.value || saving.value || !confirm('變更專案歸檔狀態？歸檔後保留閱讀，停止編輯。')) return;
  saving.value = true;
  error.value = '';
  try {
    const nextArchived = !isArchived.value;
    project.value = await api.patch('/projects/' + projectId.value, {
      revision: project.value.revision,
      archived: nextArchived,
    });
    app?.notify(nextArchived ? '專案已歸檔為唯讀' : '已取消專案歸檔');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!project.value || saving.value || !confirm('將專案及所屬資料移至回收桶？')) return;
  saving.value = true;
  error.value = '';
  try {
    await api.remove('/projects/' + projectId.value, project.value.revision);
    skipDirtyGuard = true;
    app?.notify('專案已移至回收桶');
    await router.push('/projects');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    saving.value = false;
    skipDirtyGuard = false;
  }
}
</script>

<template>
  <div class="project-head">
    <div class="breadcrumb">
      <RouterLink to="/projects">所有專案</RouterLink>
      <span>/</span>
      <span>{{ project?.name || '載入中' }}</span>
    </div>
    <div class="project-title">
      <h1>{{ project?.name || '專案工作區' }}</h1>
      <select :value="projectId" aria-label="切換專案" @change="chooseProject">
        <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
      <span v-if="isArchived" class="badge tone-warning">已歸檔 · 唯讀</span>
    </div>
    <nav class="tabs" aria-label="專案導覽">
      <RouterLink v-for="tab in tabs" :key="tab[0]" :to="`/projects/${projectId}/${tab[0]}`">{{ tab[1] }}</RouterLink>
    </nav>
    <p class="mobile-only muted tabs-hint">可左右滑動切換分頁</p>
  </div>

  <div class="work-area">
    <ErrorBanner :message="error" />
    <div v-if="loading" class="empty" role="status">載入專案中…</div>
    <template v-else-if="project">
      <DocumentWorkspace
        v-if="section === 'documents' || section === 'requirements'"
        :key="projectId + section"
        :project="project"
        :requirement-mode="section === 'requirements'"
      />
      <ApiWorkspace v-else-if="section === 'api'" :key="projectId" :project="project" />
      <RecordsWorkspace
        v-else-if="section === 'environments' || section === 'releases'"
        :key="projectId + section"
        :kind="section"
        :project-id="projectId"
        :archived="isArchived"
      />
      <div v-else class="settings-stack">
        <section class="panel">
          <h2>基本資訊</h2>
          <p class="muted">調整專案顯示名稱與簡介說明。</p>
          <form class="settings-form" @submit.prevent="saveProject">
            <label>專案名稱<input v-model="editName" required maxlength="150" :disabled="saving || isArchived" /></label>
            <label>專案說明<textarea v-model="editDescription" rows="3" maxlength="5000" :disabled="saving || isArchived" /></label>
            <div>
              <button class="primary" :disabled="saving || isArchived || !editName.trim()">儲存專案設定</button>
            </div>
          </form>
        </section>

        <section class="panel">
          <h2>備份與專案狀態</h2>
          <p class="muted">匯出文件備份、歸檔專案為唯讀，或將專案移至回收桶。</p>
          <div class="inline project-actions">
            <ProjectBackup :key="projectId" mode="export" :project-id="projectId" :project-name="project.name" />
            <button type="button" :disabled="saving" @click="archive">{{ isArchived ? '取消歸檔' : '歸檔專案' }}</button>
            <button type="button" class="danger" :disabled="saving" @click="remove">移至回收桶</button>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
