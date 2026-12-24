<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { api } from '../api/client';
import { LatestRequest } from '../state/workspace';
import type { Project } from '../api/types';
import ErrorBanner from '../components/ErrorBanner.vue';
import DocumentWorkspace from '../components/DocumentWorkspace.vue';
import ApiWorkspace from '../components/ApiWorkspace.vue';
import RecordsWorkspace from '../components/RecordsWorkspace.vue';
import ProjectBackup from '../components/ProjectBackup.vue';

const route = useRoute();
const router = useRouter();
const project = ref<Project | null>(null);
const projects = ref<Project[]>([]);
const error = ref('');
const loading = ref(true);
const editName = ref('');
const editDescription = ref('');
const saving = ref(false);

const projectId = computed(() => String(route.params.projectId));
const section = computed(() => String(route.params.section || 'documents'));
const requests = new LatestRequest();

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
  if (!project.value) return;
  saving.value = true;
  try {
    project.value = await api.patch('/projects/' + projectId.value, {
      revision: project.value.revision,
      name: editName.value,
      description: editDescription.value,
    });
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    saving.value = false;
  }
}

async function archive() {
  if (!project.value || !confirm('變更專案歸檔狀態？歸檔後保留閱讀，停止編輯。')) return;
  try {
    project.value = await api.patch('/projects/' + projectId.value, {
      revision: project.value.revision,
      archived: !(project.value.archivedAt || project.value.state === 'archived'),
    });
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function remove() {
  if (!project.value || !confirm('將專案及所屬資料移至回收桶？')) return;
  try {
    await api.remove('/projects/' + projectId.value, project.value.revision);
    router.push('/projects');
  } catch (e) {
    error.value = (e as Error).message;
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
      <span v-if="project?.archivedAt" class="badge tone-warning">已歸檔 · 唯讀</span>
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
        :archived="!!project.archivedAt || project.state === 'archived'"
      />
      <div v-else class="settings-stack">
        <section class="panel">
          <h2>基本資訊</h2>
          <p class="muted">調整專案顯示名稱與簡介說明。</p>
          <form class="settings-form" @submit.prevent="saveProject">
            <label>專案名稱<input v-model="editName" required maxlength="150" /></label>
            <label>專案說明<textarea v-model="editDescription" rows="3" /></label>
            <div>
              <button class="primary" :disabled="saving || project.state === 'archived'">儲存專案設定</button>
            </div>
          </form>
        </section>

        <section class="panel">
          <h2>備份與專案狀態</h2>
          <p class="muted">匯出文件備份、歸檔專案為唯讀，或將專案移至回收桶。</p>
          <div class="inline project-actions">
            <ProjectBackup :key="projectId" mode="export" :project-id="projectId" :project-name="project.name" />
            <button @click="archive">{{ project.archivedAt || project.state === 'archived' ? '取消歸檔' : '歸檔專案' }}</button>
            <button class="danger" @click="remove">移至回收桶</button>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
