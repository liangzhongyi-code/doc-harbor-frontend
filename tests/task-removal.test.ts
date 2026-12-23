import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import appRouter from '../src/router';
import App from '../src/App.vue';
import TeamView from '../src/views/TeamView.vue';

vi.mock('../src/api/client', () => ({
  api: {
    me: vi.fn(async () => ({ csrfToken: 'test-token', people: [] })),
    list: vi.fn(async () => ({ items: [], total: 0 })),
  },
}));

async function routerAt(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRouter.options.routes });
  await router.push(path);
  await router.isReady();
  return router;
}

describe('移除任務後的導航', () => {
  it.each(['/team/tasks', '/team/tasks/legacy-task'])('舊團隊任務網址 %s 轉至問題回報', async (path) => {
    const router = await routerAt(path);
    expect(router.currentRoute.value.path).toBe('/team/issues');
  });

  it.each(['/projects/p1/tasks', '/projects/p1/tasks/legacy-task'])('舊專案任務網址 %s 轉至一般文件', async (path) => {
    const router = await routerAt(path);
    expect(router.currentRoute.value.path).toBe('/projects/p1/documents');
  });

  it('團隊入口預設日常回報，不重複顯示頂部分頁列，側欄保留日報值班代理與問題回報', async () => {
    const router = await routerAt('/team');
    const viewWrapper = mount(TeamView, {
      global: {
        plugins: [router],
        stubs: { RecordsWorkspace: { props: ['kind'], template: '<div class="record-kind">{{kind}}</div>' } },
      },
    });
    expect(viewWrapper.get('.record-kind').text()).toBe('reports');
    expect(viewWrapper.find('.team-tabs').exists()).toBe(false);
    expect(viewWrapper.text()).not.toContain('任務');
    viewWrapper.unmount();

    const appWrapper = mount(App, {
      global: {
        plugins: [createPinia(), router],
        stubs: { RouterView: { template: '<div />' } },
      },
    });
    const teamLinks = appWrapper
      .findAll('.nav-rail-body a.rail-link')
      .filter((link) => link.attributes('href')?.includes('/team/'))
      .map((link) => link.text());
    expect(teamLinks).toEqual(['請假單', '日常回報', '值班安排', '請假代理', '問題處理']);
    expect(appWrapper.find('.nav-rail').text()).not.toContain('任務');
    appWrapper.unmount();
  });
});
