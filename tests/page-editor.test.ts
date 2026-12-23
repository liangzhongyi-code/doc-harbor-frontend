import {describe,it,expect,vi} from 'vitest';import {mount,flushPromises} from '@vue/test-utils';import {createPinia} from 'pinia';import {api} from '../src/api/client';import PageEditor from '../src/components/PageEditor.vue';
import {THEMES,useAppStore} from '../src/stores/app';
describe('正式 Tiptap 編輯器 schema',()=>{it('暫停編輯與恢復編輯不應發出內容異動',async()=>{const w=mount(PageEditor,{props:{projectId:'p1',modelValue:{type:'doc',content:[{type:'paragraph'}]}},global:{plugins:[createPinia()]}});await flushPromises();await w.setProps({disabled:true});await w.setProps({disabled:false});expect(w.emitted('change')).toBeUndefined();w.unmount()});it('圖片與顏色輸出不帶後端禁止的空屬性',async()=>{const w=mount(PageEditor,{props:{projectId:'p1',modelValue:{type:'doc',content:[{type:'paragraph'}]}},global:{plugins:[createPinia()]}});await flushPromises();const editor=(w.vm as any).editor;expect(editor).toBeTruthy();editor.commands.setContent({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'色彩',marks:[{type:'textStyle',attrs:{color:'#5c8df6'}}]}]},{type:'image',attrs:{src:'/api/attachments/a1/content',attachmentId:'a1',alt:'圖'}}]});const json=editor.getJSON();expect(Object.keys(json.content[1].attrs).sort()).toEqual(['alt','attachmentId','src','title']);expect(json.content[0].content[0].marks[0].attrs).toEqual({color:'#5c8df6'});w.unmount()});});

describe('圖片上傳工作階段',()=>{it('切換文件後丟棄舊圖片回應並揭露上傳中狀態',async()=>{let resolve!:(value:any)=>void;const post=vi.spyOn(api,'post').mockReturnValue(new Promise(r=>resolve=r));const w=mount(PageEditor,{props:{projectId:'p1',sessionKey:1,modelValue:{type:'doc',content:[{type:'paragraph'}]}},global:{plugins:[createPinia()]}});await flushPromises();const input=w.find('input[type=file]');Object.defineProperty(input.element,'files',{value:[new File(['image'],'a.png',{type:'image/png'})]});await input.trigger('change');expect(w.emitted('uploading')).toEqual([[true]]);await w.setProps({sessionKey:2});resolve({id:'old-image'});await flushPromises();expect(w.emitted('attachment')).toBeUndefined();expect((w.vm as any).editor.getJSON().content.some((n:any)=>n.type==='image')).toBe(false);expect(w.emitted('uploading')?.at(-1)).toEqual([false]);w.unmount();post.mockRestore()})});

describe('編輯工具列與色彩顯示',()=>{
 it('顯示採主題色彩變數，HTML往返與換主題不改寫原六色色碼',async()=>{
  const pinia=createPinia(),content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'保留藍色',marks:[{type:'textStyle',attrs:{color:'#5c8df6'}}]}]}]};
  const w=mount(PageEditor,{props:{projectId:'p1',modelValue:content},global:{plugins:[pinia]}});await flushPromises();
  const editor=(w.vm as any).editor,html=editor.getHTML();expect(html).toContain('data-harbor-color="#5c8df6"');expect(html).toContain('var(--rich-text-blue,#5c8df6)');
  for(const theme of THEMES){useAppStore(pinia).setTheme(theme);await flushPromises();expect(document.documentElement.dataset.theme).toBe(theme);expect(editor.getJSON().content[0].content[0].marks[0].attrs).toEqual({color:'#5c8df6'})}
  useAppStore(pinia).setTheme('invalid-theme');expect(useAppStore(pinia).theme).toBe(THEMES[THEMES.length-1]);
  expect(w.emitted('change')).toBeUndefined();editor.commands.setContent(html);expect(editor.getJSON().content[0].content[0].marks[0].attrs).toEqual({color:'#5c8df6'});w.unmount();
 });
 it('段落選單追蹤游標，重選相同標題不切回段落，格式鈕顯示套用狀態',async()=>{
  const w=mount(PageEditor,{props:{projectId:'p1',modelValue:{type:'doc',content:[{type:'heading',attrs:{level:2},content:[{type:'text',text:'標題'}]}]}},global:{plugins:[createPinia()]}});await flushPromises();
  const editor=(w.vm as any).editor;editor.commands.setTextSelection(1);await flushPromises();expect((w.find('select[aria-label="段落樣式"]').element as HTMLSelectElement).value).toBe('2');
  await w.find('select[aria-label="段落樣式"]').setValue('2');expect(editor.getJSON().content[0].type).toBe('heading');expect(editor.getJSON().content[0].attrs.level).toBe(2);
  editor.commands.selectAll();editor.commands.toggleItalic();expect(editor.isActive('italic')).toBe(true);await vi.waitFor(()=>expect(w.find('button[title="斜體"]').attributes('aria-pressed')).toBe('true'));
  await w.find('select[aria-label="段落樣式"]').setValue('p');expect(editor.getJSON().content[0].type).toBe('paragraph');w.unmount();
 });
 it('唯讀時所有格式與圖片控制均停用，自動文字可移除既有固定色彩',async()=>{
  const w=mount(PageEditor,{props:{projectId:'p1',modelValue:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'文字',marks:[{type:'textStyle',attrs:{color:'#e6eaf0'}}]}]}]}},global:{plugins:[createPinia()]}});await flushPromises();
  const editor=(w.vm as any).editor;editor.commands.selectAll();await w.find('button[title="自動文字色彩"]').trigger('click');expect(editor.getJSON().content[0].content[0].marks||[]).toEqual([]);
  await w.setProps({disabled:true});expect(w.findAll('.editor-toolbar button').every(button=>button.attributes('disabled')!==undefined)).toBe(true);expect(w.find('select').attributes('disabled')).toBeDefined();expect(w.find('input[type=file]').attributes('disabled')).toBeDefined();expect(w.find('.editor-colors summary').attributes('aria-disabled')).toBe('true');w.unmount();
 });
});
