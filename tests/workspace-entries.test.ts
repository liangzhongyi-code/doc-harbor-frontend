import {describe,it,expect} from 'vitest';
import {workspaceEntries,workspacePayload,preferredEntry} from '../src/state/api-workspace';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002';
const entry=(id=a,label='共用',url='https://apiflow.test/#/workbench?id=common',enabled=true)=>({id,label,url,enabled});
describe('ApiFlow 多入口設定',()=>{
 it('舊的單一入口保留同一筆ID且不改動原物件',()=>{const legacy={id:a,revision:2,url:'https://apiflow.test/#/workbench?id=old',label:'既有工作台'};expect(workspaceEntries(legacy)).toEqual([{...entry(a,'既有工作台',legacy.url)}]);expect(legacy).not.toHaveProperty('entries')});
 it('停用中的預設不會成為目前入口，已選項失效時回到可用項',()=>{const list=[entry(),entry(b,'後台',undefined,false)];expect(preferredEntry({id:a,revision:1,defaultEntryId:b},list,b)).toBe(a)});
 it('送出整組時保留停用入口並以預設入口投影舊欄位',()=>{const list=[entry(),entry(b,'後台',undefined,false)];const payload=workspacePayload(list,a,['https://apiflow.test'],8);expect(payload).toMatchObject({revision:8,defaultEntryId:a,url:list[0].url,label:'共用',entries:list});expect(list[0]).toEqual(entry())});
 it('大小寫識別碼及首尾空白名稱正規化',()=>{const item=entry('A0000000-0000-4000-8000-000000000001',' 共用 ');expect(workspacePayload([item],item.id,['https://apiflow.test']).entries[0]).toMatchObject({id:item.id.toLowerCase(),label:'共用'})});
 it('拒絕重複名稱、重複識別碼及無啟用預設',()=>{expect(()=>workspacePayload([entry(),entry(b,' 共用 ')],a,['https://apiflow.test'])).toThrow('不得重複');expect(()=>workspacePayload([entry(),entry(a,'後台')],a,['https://apiflow.test'])).toThrow('識別碼');expect(()=>workspacePayload([entry(a,'共用',undefined,false)],a,['https://apiflow.test'])).toThrow('啟用')});
 it('停用入口仍不得夾帶秘密或使用不信任來源',()=>{expect(()=>workspacePayload([entry(),entry(b,'後台','https://evil.test/',false)],a,['https://apiflow.test'])).toThrow('允許');expect(()=>workspacePayload([entry(a,'共用','https://apiflow.test/?token=secret')],a,['https://apiflow.test'])).toThrow('Token')});
});
