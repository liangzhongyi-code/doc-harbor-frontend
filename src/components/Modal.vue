<script setup lang="ts">
import { ref, watch, nextTick, useId } from 'vue';
import { X } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    busy?: boolean;
    wide?: boolean;
    compact?: boolean;
    variant?: 'dialog' | 'drawer';
  }>(),
  { compact: true, variant: 'dialog' },
);
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
let previous: HTMLElement | null = null;
const headingId = useId();

watch(
  () => props.open,
  async value => {
    await nextTick();
    if (value) {
      previous = document.activeElement as HTMLElement;
      dialog.value?.showModal();
    } else if (dialog.value?.open) {
      dialog.value.close();
      previous?.focus();
    }
  },
  { immediate: true },
);
</script>

<template>
  <dialog
    ref="dialog"
    :class="{
      wide,
      compact: variant !== 'drawer' && compact,
      drawer: variant === 'drawer',
    }"
    :aria-labelledby="headingId"
    @cancel.prevent="!busy && emit('close')"
  >
    <div class="dialog-heading">
      <h2 :id="headingId">{{ title }}</h2>
      <button class="quiet" :disabled="busy" aria-label="關閉對話框" @click="emit('close')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>
    <div class="dialog-body"><slot /></div>
    <div class="dialog-actions">
      <slot name="actions">
        <button :disabled="busy" @click="emit('close')">關閉</button>
      </slot>
    </div>
  </dialog>
</template>
