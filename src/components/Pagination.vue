<script setup lang="ts">
defineProps<{ page: number; total: number; pageSize?: number; loading?: boolean; unit?: string }>();
defineEmits<{ change: [number] }>();
</script>

<template>
  <div class="pagination">
    <span class="muted">共 {{ total }} {{ unit || '筆' }} · 第 {{ page }} 頁</span>
    <div class="pagination-controls">
      <button type="button" class="btn-sm" :disabled="page <= 1 || loading" @click="$emit('change', page - 1)">
        上一頁
      </button>
      <button
        type="button"
        class="btn-sm"
        :disabled="page * (pageSize || 25) >= total || loading"
        @click="$emit('change', page + 1)"
      >
        下一頁
      </button>
    </div>
  </div>
</template>
