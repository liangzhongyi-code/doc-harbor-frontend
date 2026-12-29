<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue';
import { RefreshCw } from '@lucide/vue';
import { api, query } from '../api/client';
import { LatestRequest } from '../state/workspace';
import { useAppStore } from '../stores/app';
import ErrorBanner from './ErrorBanner.vue';

const props = defineProps<{ projectId?: string }>();
const app = useAppStore();
const rows = ref<any[]>([]);
const at = ref('');
const scope = ref('');
const loading = ref(false);
const error = ref('');
const requests = new LatestRequest();

const personName = (id: string | null) =>
  id ? app.people.find(p => p.id === id)?.name || id : '無有效聯絡人';

async function load() {
  const ticket = requests.begin(props.projectId || 'global');
  loading.value = true;
  error.value = '';
  try {
    const result = await api.get('/contacts' + query({ projectId: props.projectId, scope: scope.value }), ticket.signal);
    if (requests.accept(ticket)) {
      rows.value = result.items;
      at.value = result.at;
    }
  } catch (e) {
    if (requests.accept(ticket)) error.value = (e as Error).message;
  } finally {
    if (requests.accept(ticket)) loading.value = false;
  }
}

watch(() => props.projectId, load, { immediate: true });
onBeforeUnmount(() => requests.cancel());
</script>

<template>
  <section class="panel current-contacts">
    <div class="page-heading contact-heading">
      <div>
        <h2>目前聯絡人</h2>
        <small v-if="at" class="tabular-nums">
          查詢時間：{{ new Date(at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) }}（台北時間）
        </small>
      </div>
      <button class="btn-sm" :disabled="loading" @click="load">
        <RefreshCw :size="13" aria-hidden="true" />重新查詢聯絡人
      </button>
    </div>

    <form class="inline contact-query" @submit.prevent="load">
      <label>
        值班／代理範圍
        <input v-model="scope" placeholder="空白表示全部範圍" />
      </label>
      <button :disabled="loading">查詢</button>
    </form>

    <ErrorBanner :message="error" />
    <p v-if="loading" role="status" class="muted">查詢中…</p>
    <p v-else-if="!rows.length" class="muted">目前沒有生效的值班或已接受代理。</p>

    <div v-else class="table-scroll contact-table-wrap">
      <table>
        <thead>
          <tr>
            <th>範圍</th>
            <th>來源</th>
            <th>原負責人</th>
            <th>目前聯絡人</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.sourceKind + row.id" class="record-row">
            <td><strong>{{ row.scope }}</strong></td>
            <td>
              <span class="badge" :class="row.sourceKind === 'duty' ? 'tone-info' : 'tone-success'">
                {{ row.sourceKind === 'duty' ? '值班' : '代理' }}
              </span>
            </td>
            <td>{{ personName(row.personId) }}</td>
            <td>
              <div class="contact-current">
                <strong>{{ personName(row.contactPersonId) }}</strong>
                <span v-if="row.needsReassignment" class="badge danger">需改派</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="muted contact-footnote">
      依目前時間、範圍與已接受代理計算；安排失效或人員停用時標示需改派。
    </p>
  </section>
</template>
