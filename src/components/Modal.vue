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
      if (!dialog.value?.open) {
        previous = document.activeElement as HTMLElement;
        dialog.value?.showModal();
      }
    } else if (dialog.value?.open) {
      dialog.value.close();
      previous?.focus();
    }
  },
  { immediate: true },
);

function handleNativeClose() {
  if (props.open) {
    if (props.busy) {
      dialog.value?.showModal();
    } else {
      emit('close');
      void nextTick(() => {
        if (props.open && dialog.value && !dialog.value.open) {
          dialog.value.showModal();
        }
      });
    }
  }
}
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
    @close="handleNativeClose"
  >
    <div class="dialog-heading">
      <h2 :id="headingId">{{ title }}</h2>
      <button type="button" class="quiet" :disabled="busy" aria-label="關閉對話框" @click="emit('close')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>
    <div class="dialog-body"><slot /></div>
    <div class="dialog-actions">
      <slot name="actions">
        <button type="button" :disabled="busy" @click="emit('close')">關閉</button>
      </slot>
    </div>
  </dialog>
</template>
