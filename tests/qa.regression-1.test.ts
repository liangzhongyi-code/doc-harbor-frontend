// Regression: QA-2026-12-29 — 安全連結過濾、手冊未選中誤亮、跨分頁篩選殘留與 409 新增鎖死防護
// Found by /qa on 2026-12-29
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import ManualTreeItem from '../src/components/ManualTreeItem.vue';
import RecordsWorkspace from '../src/components/RecordsWorkspace.vue';
import { safeHttpUrl } from '../src/state/workspace';
import { payloadFor } from '../src/state/records';
import { api, ApiError } from '../src/api/client';

vi.mock('../src/api/client', () => ({
  operationKey: () => crypto.randomUUID(),
  query: () => '',
  ApiError: class extends Error {
    constructor(
      public status: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
  api: {
    get: vi.fn(async () => ({ at: '2026-12-29T00:00:00Z', items: [] })),
    list: vi.fn(),
    projects: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  },
}));

const mounted: any[] = [];
afterEach(() => mounted.splice(0).forEach(w => w.unmount()));

describe('QA 回歸測試', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.list).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25 });
    vi.mocked(api.projects).mockResolvedValue({
      items: [{ id: 'p1', name: '測試專案', description: '', revision: 1 }],
      total: 1,
      page: 1,
      pageSize: 100,
    });
  });

  it('safeHttpUrl 僅接受不含帳密的 http/https 網址並攔截 javascript: XSS', () => {
    expect(safeHttpUrl('https://qa.example.invalid/login')).toBe('https://qa.example.invalid/login');
    expect(safeHttpUrl('http://10.0.0.1:8080/admin')).toBe('http://10.0.0.1:8080/admin');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeHttpUrl('https://user:pass@example.invalid')).toBeNull();
    expect(safeHttpUrl('not-a-url')).toBeNull();
  });

  it('環境與帳密清單遇不安全 URL 協議不輸出可點擊連結', async () => {
    vi.mocked(api.list).mockResolvedValue({
      items: [{ id: 'e1', name: '惡意連結測試', url: 'javascript:alert(1)', revision: 1 }],
      total: 1,
      page: 1,
      pageSize: 25,
    });
    const w = mount(RecordsWorkspace, {
      props: { kind: 'environments', projectId: 'p1' },
      global: {
        plugins: [createPinia()],
        stubs: { Modal: { props: ['open'], template: '<div v-if="open" class="modal"><slot/><slot name="actions"/></div>' } },
      },
    });
    mounted.push(w);
    await flushPromises();
    expect(w.find('a[href^="javascript:"]').exists()).toBe(false);
    expect(w.text()).toContain('javascript:alert(1)');
  });

  it('無選定文件時，手冊與章節節點不得誤標為 selected 或 aria-current', () => {
    const nodes = [
      { id: 'm1', type: 'manual' as const, title: '開發手冊', parentId: null, sortOrder: 0 },
      { id: 'c1', type: 'chapter' as const, title: '入門章節', parentId: 'm1', sortOrder: 0 },
    ];
    const w = mount(ManualTreeItem, {
      props: {
        node: nodes[0],
        nodes,
        expanded: new Set(['m1']),
        selectedId: undefined,
        managing: false,
        disabled: false,
        searching: false,
      },
    });
    mounted.push(w);
    expect(w.findAll('.manual-row.selected')).toHaveLength(0);
    expect(w.findAll('[aria-current="page"]')).toHaveLength(0);
    expect(w.find('[role="treeitem"]').attributes('aria-selected')).toBe('false');
  });

  it('RecordsWorkspace 新增紀錄遇 409 衝突不得誤鎖儲存按鈕', async () => {
    vi.mocked(api.post).mockRejectedValue(new ApiError(409, 'SCHEDULE_OVERLAP', '同範圍的值班期間重疊。'));
    const w = mount(RecordsWorkspace, {
      props: { kind: 'releases', projectId: 'p1' },
      global: {
        plugins: [createPinia()],
        stubs: { Modal: { props: ['open'], template: '<div v-if="open" class="modal"><slot/><slot name="actions"/></div>' } },
      },
    });
    mounted.push(w);
    await flushPromises();
    await w.findAll('button').find(b => b.text().includes('新增正式站更新'))!.trigger('click');
    await flushPromises();
    await w.find('input[placeholder*="v2"]').setValue('v3.0.0');
    await w.find('textarea').setValue('測試內容');
    await w.find('#record-form').trigger('submit');
    await flushPromises();
    const saveBtn = w.find('button[form="record-form"]');
    expect(saveBtn.attributes('disabled')).toBeUndefined();
    expect(w.text()).not.toContain('檢視最新資料');
  });

  it('RecordsWorkspace 切換子分頁時清除殘留搜尋條件，且各模組顯示重設篩選鈕', async () => {
    const w = mount(RecordsWorkspace, {
      props: { kind: 'environments', projectId: 'p1' },
      global: {
        plugins: [createPinia()],
        stubs: { Modal: { props: ['open'], template: '<div v-if="open" class="modal"><slot/><slot name="actions"/></div>' } },
      },
    });
    mounted.push(w);
    await flushPromises();
    await w.find('input[aria-label="搜尋紀錄"]').setValue('DEV');
    await flushPromises();
    expect(w.findAll('button').some(b => b.text().includes('重設'))).toBe(true);
    await w.findAll('button').find(b => b.text() === '可使用帳號')!.trigger('click');
    await flushPromises();
    expect((w.find('input[aria-label="搜尋紀錄"]').element as HTMLInputElement).value).toBe('');
  });

  it('payloadFor 遇無效 datetime-local 拋出中文錯誤而非 RangeError', () => {
    expect(() => payloadFor('duties', { startAt: 'not-a-date', endAt: '2026-12-29T18:00', scope: '值班' })).toThrow('格式無效');
  });
});
