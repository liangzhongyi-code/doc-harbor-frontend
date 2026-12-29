<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  BookOpen,
  Bug,
  CalendarClock,
  CalendarOff,
  ClipboardList,
  Folder,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Trash2,
  UserCheck,
  UserRound,
  X,
} from '@lucide/vue';
import { useAppStore } from './stores/app';

const app = useAppStore();
const route = useRoute();
const collapsed = ref(false);
const mobileOpen = ref(false);

try {
  collapsed.value = localStorage.getItem('doc-harbor-sidebar-collapsed') === '1';
} catch {}

function toggleCollapse() {
  collapsed.value = !collapsed.value;
  try {
    localStorage.setItem('doc-harbor-sidebar-collapsed', collapsed.value ? '1' : '0');
  } catch {}
}

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false;
  },
);

const teamLabels: Record<string, string> = {
  issues: '問題處理',
  reports: '日常回報',
  leaves: '請假單',
  duties: '值班安排',
  delegations: '請假代理',
};

const projectSectionLabels: Record<string, string> = {
  documents: '一般文件',
  requirements: '需求文件',
  api: 'API 測試',
  environments: '環境與帳密',
  releases: '正式站更新',
  settings: '專案設定',
};

const breadcrumb = computed<{ group: string; current: string }>(() => {
  const path = route.path;
  if (path.startsWith('/team')) {
    const section = String(route.params.section || 'reports');
    return { group: '團隊協作', current: teamLabels[section] || '團隊協作' };
  }
  if (path.startsWith('/projects/')) {
    const section = String(route.params.section || 'documents');
    return { group: '專案工作區', current: projectSectionLabels[section] || '一般文件' };
  }
  if (path.startsWith('/people')) {
    return { group: '系統管理', current: '人員名冊' };
  }
  if (path.startsWith('/trash')) {
    return { group: '系統管理', current: '回收桶' };
  }
  return { group: '工作區', current: '所有專案' };
});

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && mobileOpen.value) {
    mobileOpen.value = false;
  }
}

onMounted(() => {
  void app.initialize();
  window.addEventListener('keydown', handleGlobalKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown);
});
</script>

<template>
  <div class="app-shell" :class="{ 'is-collapsed': collapsed, 'mobile-open': mobileOpen }">
    <div v-if="mobileOpen" class="mobile-rail-backdrop" aria-hidden="true" @click="mobileOpen = false" />

    <aside class="nav-rail" aria-label="全站導覽">
      <div class="nav-rail-header">
        <RouterLink class="rail-brand" to="/projects" title="DocHarbor">
          <span class="rail-brand-mark"><BookOpen :size="17" aria-hidden="true" /></span>
          <span class="rail-brand-text">DocHarbor</span>
        </RouterLink>
        <button
          v-if="mobileOpen"
          type="button"
          class="drawer-close-btn"
          aria-label="關閉導覽選單"
          @click="mobileOpen = false"
        >
          <X :size="18" aria-hidden="true" />
        </button>
      </div>

      <nav class="nav-rail-body" aria-label="主要功能選單">
        <div class="rail-group">
          <span class="rail-group-label">工作區</span>
          <RouterLink class="rail-link" to="/projects" title="所有專案">
            <Folder :size="17" aria-hidden="true" />
            <span class="rail-link-text">所有專案</span>
          </RouterLink>
        </div>

        <div class="rail-group">
          <span class="rail-group-label">團隊協作</span>
          <RouterLink class="rail-link" to="/team/leaves" title="請假單">
            <CalendarOff :size="17" aria-hidden="true" />
            <span class="rail-link-text">請假單</span>
          </RouterLink>
          <RouterLink class="rail-link" to="/team/reports" title="日常回報">
            <ClipboardList :size="17" aria-hidden="true" />
            <span class="rail-link-text">日常回報</span>
          </RouterLink>
          <RouterLink class="rail-link" to="/team/duties" title="值班安排">
            <CalendarClock :size="17" aria-hidden="true" />
            <span class="rail-link-text">值班安排</span>
          </RouterLink>
          <RouterLink class="rail-link" to="/team/delegations" title="請假代理">
            <UserCheck :size="17" aria-hidden="true" />
            <span class="rail-link-text">請假代理</span>
          </RouterLink>
          <RouterLink class="rail-link" to="/team/issues" title="問題處理">
            <Bug :size="17" aria-hidden="true" />
            <span class="rail-link-text">問題處理</span>
          </RouterLink>
        </div>

        <div class="rail-group">
          <span class="rail-group-label">系統管理</span>
          <RouterLink class="rail-link" to="/people" title="人員名冊">
            <UserRound :size="17" aria-hidden="true" />
            <span class="rail-link-text">人員名冊</span>
          </RouterLink>
          <RouterLink class="rail-link" to="/trash" title="回收桶">
            <Trash2 :size="17" aria-hidden="true" />
            <span class="rail-link-text">回收桶</span>
          </RouterLink>
        </div>
      </nav>

      <div class="nav-rail-footer">
        <button
          type="button"
          class="rail-collapse-btn"
          :aria-label="collapsed ? '展開側邊欄' : '收合側邊欄'"
          @click="toggleCollapse"
        >
          <PanelLeftOpen v-if="collapsed" :size="16" aria-hidden="true" />
          <PanelLeftClose v-else :size="16" aria-hidden="true" />
          <span class="rail-collapse-text">收合側邊欄</span>
        </button>
      </div>
    </aside>

    <div class="app-workspace">
      <header class="topbar">
        <div class="topbar-left">
          <button
            type="button"
            class="topbar-menu-btn"
            aria-label="開啟導覽選單"
            @click="mobileOpen = true"
          >
            <Menu :size="18" aria-hidden="true" />
          </button>
          <div class="topbar-breadcrumb" aria-label="目前位置">
            <span>{{ breadcrumb.group }}</span>
            <span aria-hidden="true">/</span>
            <strong>{{ breadcrumb.current }}</strong>
          </div>
        </div>

        <div class="topbar-actions">
          <span class="env-pill" title="公司內網免登入模式，操作人員為自選未驗證">
            <span class="env-pill-dot" aria-hidden="true" />
            內網 · 免登入
          </span>

          <label class="actor-control">
            <span>操作人員</span>
            <select
              :value="app.actorId || ''"
              aria-label="自選操作人員（身分未驗證）"
              @change="app.setActor(($event.target as HTMLSelectElement).value || null)"
            >
              <option value="">未選定</option>
              <option v-for="p in app.people.filter(p => p.active)" :key="p.id" :value="p.id">
                {{ p.name }}
              </option>
            </select>
          </label>

          <select
            class="theme-picker"
            aria-label="介面配色"
            :value="app.theme"
            @change="app.setTheme(($event.target as HTMLSelectElement).value)"
          >
            <option value="dark">深色夜晚</option>
            <option value="midnight">午夜琥珀</option>
            <option value="omnipay">翡翠商務</option>
            <option value="terracotta">暖炭陶橘</option>
            <option value="plum">深墨薰紫</option>
            <option value="forest">深林松石</option>
          </select>
        </div>
      </header>

      <main class="app-main">
        <div v-if="app.error" class="overview">
          <div class="empty">
            <h1>暫時無法連線</h1>
            <p role="alert">{{ app.error }}</p>
            <button class="primary" @click="app.initialize">重試連線</button>
          </div>
        </div>
        <div v-else-if="!app.ready" class="overview">
          <div class="empty" role="status">正在連線到 DocHarbor…</div>
        </div>
        <RouterView v-else />
      </main>

      <footer class="site-footer">公司內網共用工作區 · 免登入 · 操作人員為自選、未經身分驗證</footer>
    </div>

    <div v-if="app.notice" class="toast" role="status">{{ app.notice }}</div>
  </div>
</template>
