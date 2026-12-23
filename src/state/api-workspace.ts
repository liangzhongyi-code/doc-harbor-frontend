import type {ApiWorkspaceEntry,Entity} from '../api/types';
import {allowedWorkspace} from './workspace';

export function workspaceEntries(workspace:Entity|null):ApiWorkspaceEntry[]{
 if(!workspace||workspace.configured===false)return [];
 if(Array.isArray(workspace.entries))return workspace.entries.map(entry=>({...entry,enabled:entry.enabled!==false}));
 return workspace.url?[{id:workspace.id||'legacy',label:workspace.label||'ApiFlow',url:workspace.url,enabled:true}]:[];
}

export function preferredEntry(workspace:Entity|null,entries:ApiWorkspaceEntry[],selected=''):string{
 const active=entries.filter(entry=>entry.enabled);
 return active.find(entry=>entry.id===selected)?.id||active.find(entry=>entry.id===workspace?.defaultEntryId)?.id||active[0]?.id||'';
}

export function workspacePayload(entries:ApiWorkspaceEntry[],defaultEntryId:string,origins:string[],revision?:number){
 if(!entries.length||entries.length>32)throw Error('請設定 1 至 32 個 API 入口。');
 const ids=new Set<string>(),labels=new Set<string>();
 const normalized=entries.map(entry=>{
  const id=entry.id.toLowerCase(),label=entry.label.trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||ids.has(id))throw Error('入口識別碼無效或重複，請重新開啟設定。');
  if(!label||label.length>120||labels.has(label.toLowerCase()))throw Error('入口名稱須為 1 至 120 字，且不得重複。');
  if(typeof entry.enabled!=='boolean')throw Error('入口啟用狀態無效。');
  const url=allowedWorkspace(entry.url.trim(),origins);if(!url)throw Error('「'+label+'」請使用部署允許的 HTTPS 網址，且不得包含帳密或 Token。');
  ids.add(id);labels.add(label.toLowerCase());return{id,label,url,enabled:entry.enabled};
 });
 const selected=normalized.find(entry=>entry.id===defaultEntryId.toLowerCase()&&entry.enabled);
 if(!selected)throw Error('請保留至少一個啟用入口，並指定啟用中的預設入口。');
 return{entries:normalized,defaultEntryId:selected.id,url:selected.url,label:selected.label,...(revision===undefined?{}:{revision})};
}
