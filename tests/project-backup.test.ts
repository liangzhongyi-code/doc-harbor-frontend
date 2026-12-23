import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {flushPromises,mount} from '@vue/test-utils';
import ProjectBackup from '../src/components/ProjectBackup.vue';
import {api} from '../src/api/client';

vi.mock('../src/api/client',()=>({operationKey:()=>crypto.randomUUID(),api:{get:vi.fn(),post:vi.fn()}}));
const mounted:any[]=[];
const config={maxBytes:1024,maxOriginalBytes:512,maxEntries:100,excludedKinds:['task','credential','api-workspace']};
const modal={props:['open'],template:'<div v-if="open" class="backup-modal"><slot/><slot name="actions"/></div>'};
async function setup(mode:'import'|'export'='import'){
 const w=mount(ProjectBackup,{props:{mode,projectId:mode==='export'?'p1':undefined,projectName:'測試專案'},global:{stubs:{Modal:modal}}});mounted.push(w);return w;
}
async function open(w:any){await w.find('button').trigger('click');await flushPromises()}
async function choose(w:any,name:string,text:string){
 const selected=new File([text],name,{type:'application/json'});Object.defineProperty(selected,'text',{value:async()=>text});
 const input=w.find('input[type="file"]');Object.defineProperty(input.element,'files',{value:[selected],configurable:true});await input.trigger('change');await flushPromises();return selected;
}
describe('專案文件備份',()=>{
 beforeEach(()=>{vi.clearAllMocks();vi.mocked(api.get).mockResolvedValue(config as any);vi.stubGlobal('confirm',vi.fn(()=>true));vi.stubGlobal('URL',class extends URL{static createObjectURL=vi.fn(()=>'blob:backup');static revokeObjectURL=vi.fn()});});
 afterEach(()=>{mounted.splice(0).forEach(w=>w.unmount());vi.unstubAllGlobals()});
 it('舊v1檔案需明確確認，匯入失敗保留選檔並以原鍵重試',async()=>{
  const w=await setup();await open(w);expect(w.text()).toContain('不是整站備份');expect(w.text()).toContain('帳密');
  const manifest={schemaVersion:1,project:{name:'舊專案'}};await choose(w,'legacy.json',JSON.stringify(manifest));
  const submit=w.find('button[data-action="import-backup"]');expect(submit.attributes('disabled')).toBeDefined();
  await w.find('input[type="checkbox"]').setValue(true);vi.mocked(api.post).mockRejectedValueOnce(new Error('連線中斷')).mockResolvedValueOnce({projectId:'new-project'});
  await submit.trigger('click');await flushPromises();expect(w.text()).toContain('連線中斷');expect(w.text()).toContain('legacy.json');
  const key=vi.mocked(api.post).mock.calls[0][2];await submit.trigger('click');await flushPromises();
  expect(api.post).toHaveBeenNthCalledWith(1,'/import-backup',{manifest},key);expect(api.post).toHaveBeenNthCalledWith(2,'/import-backup',{manifest},key);expect(w.emitted('imported')).toEqual([['new-project']]);
 });
 it('選不同檔案換冪等鍵且重新確認，不把上一檔回應當新檔',async()=>{
  const w=await setup();await open(w);vi.mocked(api.post).mockRejectedValue(new Error('重試'));
  await choose(w,'one.json','{"schemaVersion":1}');await w.find('input[type="checkbox"]').setValue(true);await w.find('button[data-action="import-backup"]').trigger('click');await flushPromises();const key=vi.mocked(api.post).mock.calls[0][2];
  await choose(w,'two.json','{"schemaVersion":2}');expect((w.find('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false);await w.find('input[type="checkbox"]').setValue(true);await w.find('button[data-action="import-backup"]').trigger('click');await flushPromises();expect(vi.mocked(api.post).mock.calls[1][2]).not.toBe(key);
 });
 it('超限檔案與無效JSON不發送，仍保留檔名供更換',async()=>{
  const w=await setup();await open(w);await choose(w,'large.json','x'.repeat(1025));expect(w.text()).toContain('超過');expect(w.text()).toContain('large.json');expect(api.post).not.toHaveBeenCalled();
  await choose(w,'broken.json','{broken');expect(w.text()).toContain('有效的 JSON');expect(w.find('button[data-action="import-backup"]').attributes('disabled')).toBeDefined();
 });
 it('配置讀取失敗可重試，沒有配置時不啟用匯入',async()=>{
  vi.mocked(api.get).mockRejectedValueOnce(new Error('讀取上限失敗')).mockResolvedValueOnce(config as any);const w=await setup();await open(w);expect(w.text()).toContain('讀取上限失敗');expect(w.find('input[type="file"]').attributes('disabled')).toBeDefined();await w.find('button[data-action="reload-config"]').trigger('click');await flushPromises();expect(w.find('input[type="file"]').attributes('disabled')).toBeUndefined();
 });
 it('讀取中改選超限檔案會結束等待，舊讀取結果不能覆蓋新選檔',async()=>{
  const w=await setup();await open(w);let resolve!:(text:string)=>void;
  const selected=new File(['{}'],'slow.json');Object.defineProperty(selected,'text',{value:()=>new Promise<string>(r=>resolve=r)});
  const input=w.find('input[type="file"]');Object.defineProperty(input.element,'files',{value:[selected],configurable:true});await input.trigger('change');
  expect(w.text()).toContain('檢查檔案中');await choose(w,'large.json','x'.repeat(1025));expect(w.text()).not.toContain('檢查檔案中');
  resolve('{"schemaVersion":1}');await flushPromises();expect(w.text()).toContain('large.json');expect(w.text()).toContain('超過');expect(w.find('input[type="checkbox"]').attributes('disabled')).toBeDefined();
 });
 it('匯出先明示排除範圍，錯誤不假下載，成功產生JSON並釋放Blob網址',async()=>{
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});const w=await setup('export');await open(w);expect(w.text()).toContain('回收桶');expect(w.text()).toContain('API 工作台');
  vi.mocked(api.get).mockRejectedValueOnce(new Error('匯出未完成')).mockResolvedValueOnce({schemaVersion:2,project:{name:'測試專案'},excludedKinds:config.excludedKinds} as any);
  const button=w.find('button[data-action="export-backup"]');await button.trigger('click');await flushPromises();expect(w.text()).toContain('匯出未完成');expect(click).not.toHaveBeenCalled();await button.trigger('click');await flushPromises();expect(api.get).toHaveBeenLastCalledWith('/projects/p1/export',expect.any(AbortSignal));expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));expect(click).toHaveBeenCalledTimes(1);expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:backup');click.mockRestore();
 });
 it('元件卸載後的匯出回應不觸發下載',async()=>{
  let resolve!:(v:any)=>void;const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});const w=await setup('export');await open(w);vi.mocked(api.get).mockReturnValue(new Promise(r=>resolve=r));await w.find('button[data-action="export-backup"]').trigger('click');w.unmount();mounted.splice(mounted.indexOf(w),1);resolve({schemaVersion:2});await flushPromises();expect(click).not.toHaveBeenCalled();click.mockRestore();
 });
});
