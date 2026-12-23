import {beforeEach,describe,it,expect,vi} from 'vitest';
import {mount,flushPromises} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {useAppStore} from '../src/stores/app';
import {api} from '../src/api/client';
import CurrentContacts from '../src/components/CurrentContacts.vue';
vi.mock('../src/api/client',()=>({operationKey:()=>crypto.randomUUID(),query:(p:any)=>p.projectId?'?projectId='+p.projectId:'',api:{get:vi.fn(),list:vi.fn(),post:vi.fn(),patch:vi.fn(),remove:vi.fn()}}));
describe('團隊詳情',()=>{
 beforeEach(()=>{vi.clearAllMocks();setActivePinia(createPinia());useAppStore().people=[{id:'one',name:'原值班員',revision:1,active:true},{id:'two',name:'目前代理員',revision:1,active:true}]});
 it('目前聯絡人使用後端投影，停用鏈不猜測人員',async()=>{vi.mocked(api.get).mockResolvedValue({at:'2026-12-01T00:00:00Z',items:[{id:'d1',scope:'API',personId:'one',contactPersonId:'two',sourceKind:'duty',needsReassignment:false},{id:'d2',scope:'維運',personId:'one',contactPersonId:null,sourceKind:'delegation',needsReassignment:true}]} as any);const w=mount(CurrentContacts,{props:{projectId:'p1'}});await flushPromises();expect(api.get).toHaveBeenCalledWith('/contacts?projectId=p1',expect.any(AbortSignal));expect(w.text()).toContain('API');expect(w.text()).toContain('目前代理員');expect(w.text()).toContain('需改派');expect(w.text()).toContain('無有效聯絡人');w.unmount()});
});
