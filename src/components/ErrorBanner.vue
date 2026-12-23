<script setup lang="ts">defineProps<{message:string}>();</script>
<template><div v-if="message" class="error error-banner" role="alert">{{message}}</div></template>
