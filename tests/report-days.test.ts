import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {flushPromises,mount} from '@vue/test-utils';
import {createPinia} from 'pinia';
import RecordsWorkspace from '../src/components/RecordsWorkspace.vue';
import {useAppStore} from '../src/stores/app';
import {api,ApiError} from '../src/api/client';

vi.mock('../src/api/client',()=>({operationKey:()=>crypto.randomUUID(),query:()=>'',ApiError:class extends Error{constructor(public status:number,public code:string,message:string){super(message)}},api:{get:vi.fn(),list:vi.fn(),projects:vi.fn(),post:vi.fn(),patch:vi.fn(),remove:vi.fn()}}));
const mounted:ReturnType<typeof mount>[]=[];
const response=(items:any[],total=items.length,page=1)=>({items,total,page,pageSize:25});
const record=(id:string,personId:string,date:string,completed:string)=>({id,personId,date,completed,nextPlan:'明日'+completed,revision:1});
const first=()=>record('report-a','a','2026-12-03','桐谷今日工作');
const second=()=>record('report-b','b','2026-12-03','和人今日工作');
const button=(scope:any,text:string)=>scope.findAll('button').find((b:any)=>b.text()===text)!;
const dayModal=(w:any)=>w.find('.modal[data-title$=" 日常回報"]');
async function view(w:any,date='2026-12-03'){await w.findAll('.report-day-row').find((row:any)=>row.text().includes(date))!.find('button').trigger('click');await flushPromises();return dayModal(w)}
async function setup(){
 const pinia=createPinia();useAppStore(pinia).people=[{id:'a',name:'桐谷',active:true,revision:1},{id:'b',name:'和人',active:true,revision:1}];
 const w=mount(RecordsWorkspace,{props:{kind:'reports'},global:{plugins:[pinia],stubs:{Modal:{props:['open','title','busy'],template:'<section v-if="open" class="modal" :data-title="title"><h2>{{title}}</h2><slot/><button class="close-modal" :disabled="busy" @click="$emit(\'close\')">關閉</button><slot name="actions"/></section>'}}}});
 mounted.push(w);await flushPromises();return w;
}

describe('依回報日期檢視日報',()=>{
 beforeEach(()=>{vi.clearAllMocks();vi.mocked(api.projects).mockResolvedValue(response([]));vi.mocked(api.list).mockImplementation(async path=>path==='/reports/days'?response([{date:'2026-12-03',reportCount:2}]):response([first(),second()]));});
 afterEach(()=>{mounted.splice(0).forEach(w=>w.unmount());vi.restoreAllMocks()});

 it('日期清單只顯示一天與檢視，同日各人的內容及編輯只在檢視內',async()=>{
  const w=await setup();expect(vi.mocked(api.list).mock.calls.map(([path])=>path)).toEqual(['/reports/days']);expect(w.findAll('.report-day-row')).toHaveLength(1);
  const outside=w.find('.report-days');expect(outside.text()).toBe('2026-12-03檢視');expect(outside.findAll('button').map(b=>b.text())).toEqual(['檢視']);expect(outside.text()).not.toContain('今日工作');expect(outside.text()).not.toContain('桐谷');expect(w.findAll('button').some(b=>b.text()==='歷程')).toBe(false);
  const day=await view(w);expect(day.findAll('.report-day-entry')).toHaveLength(2);expect(day.text()).toContain('桐谷今日工作');expect(day.text()).toContain('和人今日工作');expect(day.text()).toContain('明日桐谷今日工作');expect(day.findAll('.report-entry-heading h3').map((h:any)=>h.text())).toEqual(['桐谷','和人']);
  expect(day.findAll('.report-day-entry').every((entry:any)=>!!button(entry,'編輯'))).toBe(true);expect(api.get).not.toHaveBeenCalled();expect(api.list).toHaveBeenLastCalledWith('/reports',expect.objectContaining({date:'2026-12-03',page:1,pageSize:25}),expect.any(AbortSignal));
 });

 it('日期分頁與當日回報分頁分開計數，換日後明細從第一頁開始',async()=>{
  vi.mocked(api.list).mockImplementation(async(path,params)=>{
   if(path==='/reports/days')return response([{date:params?.page===2?'2026-11-01':'2026-12-03',reportCount:26}],26,Number(params?.page||1));
   if(params?.date==='2026-11-01')return response([record('november','a','2026-11-01','十一月回報')]);
   return response([params?.page===2?second():first()],26,Number(params?.page||1));
  });
  const w=await setup();const outside=w.findAll('.pagination').find(p=>p.text().includes('26 天'))!;expect(outside.text()).toContain('第 1 頁');
  let day=await view(w);expect(day.find('.pagination').text()).toContain('共 26 筆');await button(day.find('.pagination'),'下一頁').trigger('click');await flushPromises();expect(api.list).toHaveBeenLastCalledWith('/reports',expect.objectContaining({date:'2026-12-03',page:2}),expect.any(AbortSignal));expect(day.find('.pagination').text()).toContain('第 2 頁');expect(outside.text()).toContain('第 1 頁');
  await day.find('.close-modal').trigger('click');await button(outside,'下一頁').trigger('click');await flushPromises();expect(api.list).toHaveBeenLastCalledWith('/reports/days',expect.objectContaining({page:2}),expect.any(AbortSignal));expect(w.find('.report-day-row').text()).toBe('2026-11-01檢視');
  day=await view(w,'2026-11-01');expect(api.list).toHaveBeenLastCalledWith('/reports',expect.objectContaining({date:'2026-11-01',page:1}),expect.any(AbortSignal));expect(day.text()).toContain('十一月回報');expect(day.find('.pagination').text()).toContain('第 1 頁');
 });

 it('搜尋內容與人員條件同時傳給日期清單及日期檢視',async()=>{
  const w=await setup();await w.find('[aria-label="搜尋紀錄"]').setValue('明日部署');await w.find('[aria-label="依人員篩選"]').setValue('a');await flushPromises();await w.find('.record-search').trigger('submit');await flushPromises();
  expect(api.list).toHaveBeenLastCalledWith('/reports/days',expect.objectContaining({search:'明日部署',personId:'a',page:1}),expect.any(AbortSignal));const day=await view(w);expect(api.list).toHaveBeenLastCalledWith('/reports',expect.objectContaining({date:'2026-12-03',search:'明日部署',personId:'a'}),expect.any(AbortSignal));expect(day.text()).toContain('符合目前篩選的回報');
 });

 it('新增依填寫的回報日期送出，儲存後重新取得日期分組',async()=>{
  let created=false;vi.mocked(api.list).mockImplementation(async path=>path==='/reports/days'?response(created?[{date:'2026-12-05',reportCount:1},{date:'2026-12-03',reportCount:2}]:[{date:'2026-12-03',reportCount:2}]):response([]));vi.mocked(api.post).mockImplementation(async()=>{created=true;return record('new-report','a','2026-12-05','新增內容')});
  const w=await setup();await button(w,'新增日常回報').trigger('click');const form=w.find('#record-form');await form.find('input[type=date]').setValue('2026-12-05');await form.find('select').setValue('a');await form.findAll('textarea')[0].setValue('新增內容');await form.trigger('submit');await flushPromises();
  expect(api.post).toHaveBeenCalledWith('/reports',expect.objectContaining({date:'2026-12-05',personId:'a',completed:'新增內容'}),expect.any(String));expect(w.findAll('.report-day-row').map(row=>row.find('h3').text())).toEqual(['2026-12-05','2026-12-03']);expect(vi.mocked(api.list).mock.calls.filter(([path])=>path==='/reports/days')).toHaveLength(2);expect(w.find('#record-form').exists()).toBe(false);
 });

 it('檢視內修改日期後，舊日移出該筆，新日分組及內容可重新檢視',async()=>{
  let moved=false;vi.mocked(api.list).mockImplementation(async(path,params)=>{
   if(path==='/reports/days')return response([{date:moved?'2026-12-04':'2026-12-03',reportCount:1}]);
   return response((params?.date==='2026-12-04'&&moved)?[{...first(),date:'2026-12-04',revision:2}]:(moved?[]:[first()]));
  });vi.mocked(api.patch).mockImplementation(async()=>{moved=true;return{...first(),date:'2026-12-04',revision:2}});
  const w=await setup();let day=await view(w);await button(day,'編輯').trigger('click');expect(day.find('.close-modal').attributes('disabled')).toBeDefined();const form=w.find('#record-form');await form.find('input[type=date]').setValue('2026-12-04');await form.trigger('submit');await flushPromises();
  expect(api.patch).toHaveBeenCalledWith('/reports/report-a',expect.objectContaining({date:'2026-12-04',revision:1}));expect(w.find('.report-day-row').text()).toBe('2026-12-04檢視');day=dayModal(w);expect(day.findAll('.report-day-entry')).toHaveLength(0);expect(day.text()).toContain('此日期目前沒有符合篩選的回報');await day.find('.close-modal').trigger('click');day=await view(w,'2026-12-04');expect(day.text()).toContain('桐谷今日工作');
 });

 it('關閉舊日期再開另一日，遲到的舊明細不能覆蓋目前檢視',async()=>{
  let resolve!:(value:any)=>void;const old=new Promise<any>(r=>resolve=r);vi.mocked(api.list).mockImplementation(async(path,params)=>path==='/reports/days'?response([{date:'2026-12-03',reportCount:1},{date:'2026-12-02',reportCount:1}]):params?.date==='2026-12-03'?old:response([record('new-day','b','2026-12-02','目前日期內容')]));
  const w=await setup();let day=await view(w);expect(day.text()).toContain('載入當日回報中');await day.find('.close-modal').trigger('click');day=await view(w,'2026-12-02');expect(day.text()).toContain('目前日期內容');resolve(response([record('old-day','a','2026-12-03','遲到舊日內容')]));await flushPromises();expect(day.text()).toContain('目前日期內容');expect(day.text()).not.toContain('遲到舊日內容');expect(day.attributes('data-title')).toBe('2026-12-02 日常回報');
 });
 it('尚未按搜尋的輸入不會改變日期檢視，提交後兩層才採用相同搜尋',async()=>{
  const w=await setup();await w.find('[aria-label="搜尋紀錄"]').setValue('尚未提交');let day=await view(w);expect(api.list).toHaveBeenLastCalledWith('/reports',expect.objectContaining({search:''}),expect.any(AbortSignal));await day.find('.close-modal').trigger('click');await w.find('.record-search').trigger('submit');await flushPromises();expect(api.list).toHaveBeenLastCalledWith('/reports/days',expect.objectContaining({search:'尚未提交'}),expect.any(AbortSignal));await view(w);expect(api.list).toHaveBeenLastCalledWith('/reports',expect.objectContaining({search:'尚未提交'}),expect.any(AbortSignal));
 });
 it.each([['CONSTRAINT_CONFLICT',false],['REVISION_CONFLICT',true]])('409 %s 正確區分日期重複與版本衝突',async(code,locked)=>{
  const w=await setup(),day=await view(w);await button(day,'編輯').trigger('click');vi.mocked(api.patch).mockRejectedValueOnce(new ApiError(409,code,'衝突測試'));await w.find('#record-form').trigger('submit');await flushPromises();expect(w.find('#record-form').exists()).toBe(true);const save=w.find('button[form="record-form"]');expect(save.attributes('disabled')!==undefined).toBe(locked);if(!locked){await w.find('#record-form input[type=date]').setValue('2026-12-05');vi.mocked(api.patch).mockResolvedValue({...first(),date:'2026-12-05',revision:2});await w.find('#record-form').trigger('submit');await flushPromises();expect(api.patch).toHaveBeenCalledTimes(2);expect(w.find('#record-form').exists()).toBe(false)}
 });
});
