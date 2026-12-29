import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, selectActor } from '../api/client';
import type { Me, Person } from '../api/types';

export const THEMES = ['dark', 'midnight', 'omnipay', 'terracotta', 'plum', 'forest'] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = 'dark';

function isTheme(value: string | null): value is Theme {
  return value !== null && (THEMES as readonly string[]).includes(value);
}

export const useAppStore = defineStore('app', () => {
  const me = ref<Me | null>(null);
  const people = ref<Person[]>([]);
  const actorId = ref<string | null>(null);
  const error = ref('');
  const ready = ref(false);
  const notice = ref('');
  let timer: ReturnType<typeof setTimeout>;

  let savedTheme: string | null = null;
  try {
    savedTheme = localStorage.getItem('doc-harbor-theme');
  } catch {}
  const theme = ref<Theme>(isTheme(savedTheme) ? savedTheme : DEFAULT_THEME);
  document.documentElement.dataset.theme = theme.value;

  async function initialize() {
    ready.value = false;
    error.value = '';
    try {
      me.value = await api.me();
      await refreshPeople();
      ready.value = true;
    } catch (e) {
      error.value = (e as Error).message;
    }
  }

  async function refreshPeople() {
    const first = await api.people({ page: 1, pageSize: 100 });
    const collected = [...(first.items || [])];
    const total = Number(first.total || collected.length);
    const pageSize = Math.max(1, Number(first.pageSize || 100));
    const totalPages = Math.min(20, Math.ceil(total / pageSize));
    for (let current = 2; current <= totalPages && collected.length < total; current++) {
      const next = await api.people({ page: current, pageSize });
      if (!next.items?.length) break;
      collected.push(...next.items);
    }
    people.value = collected;
    if (actorId.value && !people.value.some(p => p.id === actorId.value && p.active)) {
      setActor(null);
    }
  }

  function setActor(id: string | null) {
    actorId.value = id;
    selectActor(id);
  }

  function notify(message: string) {
    notice.value = message;
    clearTimeout(timer);
    timer = setTimeout(() => {
      notice.value = '';
    }, 4500);
  }

  function setTheme(value: string) {
    if (!isTheme(value)) return;
    theme.value = value;
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem('doc-harbor-theme', value);
    } catch {}
  }

  return { me, people, actorId, error, ready, notice, theme, initialize, refreshPeople, setActor, notify, setTheme };
});
