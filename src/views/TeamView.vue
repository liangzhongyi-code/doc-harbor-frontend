<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import RecordsWorkspace from '../components/RecordsWorkspace.vue';
import LeaveWorkspace from '../components/LeaveWorkspace.vue';

const route = useRoute();
const section = computed(() => String(route.params.section || 'reports'));
</script>

<template>
  <section class="overview team-overview">
    <LeaveWorkspace v-if="section === 'leaves'" />
    <RecordsWorkspace v-else :key="section" :kind="section" />
  </section>
</template>
