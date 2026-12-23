import {describe,it,expect,vi} from 'vitest';
import {mount,flushPromises} from '@vue/test-utils';
import {defineComponent} from 'vue';
import {createRouter,createMemoryHistory} from 'vue-router';
import ProjectView from '../src/views/ProjectView.vue';
vi.mock('../src/api/client',()=>({api:{project:vi.fn(async(id:string)=>({id,name:id,description:'',revision:1})),projects:vi.fn(async()=>({items:[{id:'a',name:'a'},{id:'b',name:'b'}],total:2,page:1,pageSize:25}))}}));
describe('專案切換',()=>{it('離開保護拒絕切換時恢復原專案選項',async()=>{const router=createRouter({history:createMemoryHistory(),routes:[{path:'/projects/:projectId/:section',component:ProjectView}]});await router.push('/projects/a/documents');await router.isReady();const w=mount(defineComponent({template:'<router-view/>'}),{global:{plugins:[router],stubs:{DocumentWorkspace:true,ApiWorkspace:true,RecordsWorkspace:true}}});await flushPromises();expect(w.findAll('a').some(link=>link.text()==='專案任務')).toBe(false);expect(w.findAll('a').some(link=>link.text()==='環境與帳密')).toBe(true);router.beforeEach(()=>false);await w.find('select[aria-label="切換專案"]').setValue('b');await flushPromises();expect(router.currentRoute.value.params.projectId).toBe('a');expect((w.find('select[aria-label="切換專案"]').element as HTMLSelectElement).value).toBe('a');w.unmount()})});
