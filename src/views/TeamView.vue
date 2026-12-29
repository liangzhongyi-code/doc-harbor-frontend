<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import RecordsWorkspace from '../components/RecordsWorkspace.vue';
import LeaveWorkspace from '../components/LeaveWorkspace.vue';

const route = useRoute();
const router = useRouter();
const validSections = new Set(['leaves', 'reports', 'duties', 'delegations', 'issues']);
const rawSection = computed(() => String(route.params.section || 'reports'));
const section = computed(() => (validSections.has(rawSection.value) ? rawSection.value : 'reports'));

watch(
  rawSection,
  value => {
    if (!validSections.has(value)) {
      void router.replace('/team/reports');
    }
  },
  { immediate: true },
);
</script>

<template>
  <section class="overview team-overview">
    <LeaveWorkspace v-if="section === 'leaves'" />
    <RecordsWorkspace v-else :key="section" :kind="section" />
  </section>
</template>
