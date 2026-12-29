<script setup lang="ts">
import { computed, ref } from 'vue';
import { Plus, UserRound } from '@lucide/vue';
import { useAppStore } from '../stores/app';
import { api } from '../api/client';
import ErrorBanner from '../components/ErrorBanner.vue';

const app = useAppStore();
const name = ref('');
const error = ref('');
const busy = ref(false);

const activeCount = computed(() => app.people.filter(p => p.active).length);
const inactiveCount = computed(() => app.people.filter(p => !p.active).length);

async function create() {
  const trimmed = name.value.trim();
  if (!trimmed || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api.post('/people', { name: trimmed });
    name.value = '';
    await app.refreshPeople();
    app.notify('已新增人員');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function rename(id: string, revision: number, current: string) {
  if (busy.value) return;
  const next = prompt('人員姓名', current);
  if (next === null || !next.trim()) return;
  busy.value = true;
  error.value = '';
  try {
    await api.patch('/people/' + id, { revision, name: next.trim() });
    await app.refreshPeople();
    app.notify('人員姓名已更新');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function toggle(id: string, revision: number, active: boolean) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api.patch('/people/' + id, { revision, active: !active });
    await app.refreshPeople();
    app.notify(active ? '人員已停用' : '人員已重新啟用');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="overview">
    <div class="page-heading">
      <div>
        <h1>人員名冊</h1>
        <p class="muted">人員用於維護人標示與回報分類，不是登入帳號；自選人員不代表本人驗證。</p>
      </div>
    </div>

    <div class="kpi-grid kpi-grid-3" aria-label="人員名冊統計">
      <div class="kpi-card">
        <div class="kpi-label"><span>名冊總人數</span><span class="kpi-dot tone-info" aria-hidden="true" /></div>
        <div class="kpi-value">{{ app.people.length }}</div>
        <div class="kpi-sub">含停用歷史紀錄</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>有效人員</span><span class="kpi-dot tone-success" aria-hidden="true" /></div>
        <div class="kpi-value">{{ activeCount }}</div>
        <div class="kpi-sub">可供操作與指派</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>已停用</span><span class="kpi-dot tone-warning" aria-hidden="true" /></div>
        <div class="kpi-value">{{ inactiveCount }}</div>
        <div class="kpi-sub">停用不影響舊紀錄</div>
      </div>
    </div>

    <ErrorBanner :message="error" />

    <form class="filter-bar" @submit.prevent="create">
      <input
        v-model="name"
        class="people-name-input"
        aria-label="新增人員姓名"
        placeholder="輸入新人員姓名"
        required
        maxlength="100"
      />
      <button class="primary" :disabled="busy || !name.trim()">
        <Plus :size="15" aria-hidden="true" />新增人員
      </button>
      <span class="filter-count tabular-nums">共 {{ app.people.length }} 人</span>
    </form>

    <div v-if="!app.people.length" class="empty">
      <div class="empty-icon"><UserRound :size="20" aria-hidden="true" /></div>
      <h2>尚無名冊人員</h2>
      <p>於上方輸入姓名即可建立團隊名冊，用於問題承辦、回報與代理指派。</p>
    </div>

    <div v-else class="table-card">
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>人員姓名</th>
              <th>狀態</th>
              <th class="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in app.people" :key="p.id" class="record-row">
              <td><strong>{{ p.name }}</strong></td>
              <td>
                <span class="badge" :class="p.active ? 'tone-success' : 'tone-warning'">
                  {{ p.active ? '有效' : '已停用' }}
                </span>
              </td>
              <td class="col-actions">
                <div class="table-actions">
                  <button type="button" class="btn-sm" :disabled="busy" @click="rename(p.id, p.revision, p.name)">改名</button>
                  <button type="button" class="btn-sm quiet" :disabled="busy" @click="toggle(p.id, p.revision, p.active)">
                    {{ p.active ? '停用' : '重新啟用' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
