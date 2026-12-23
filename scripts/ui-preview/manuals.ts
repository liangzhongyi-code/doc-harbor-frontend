type ManualNode={id:string;type:'manual'|'chapter'|'document';title:string;parentId:string|null;documentId?:string;sortOrder:number;projectId:string;ownerProjectId:string;revision:number;state:string;createdAt:string;updatedAt:string;deleted?:boolean;purged?:boolean};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const live=(row:any)=>!row.deleted&&!row.purged;
const activeDocument=(store:any,project:string,documentId:string)=>store.documents.find((row:any)=>row.id===documentId&&row.projectId===project&&!row.requirementId&&live(row)&&!row.archivedAt&&row.state!=='archived');
const activeNodes=(store:any,project:string):ManualNode[]=>store.manualNodes.filter((node:ManualNode)=>node.projectId===project&&live(node));
const sortNodes=(nodes:ManualNode[])=>[...nodes].sort((a,b)=>a.sortOrder-b.sortOrder||a.id.localeCompare(b.id));
function library(store:any,project:string){return store.manualLibraries[project]||{revision:0}}
function changed(store:any,project:string){store.manualLibraries[project]={revision:library(store,project).revision+1}}
function view(store:any,project:string){
 return{revision:library(store,project).revision,nodes:sortNodes(activeNodes(store,project)).map(node=>({id:node.id,type:node.type,title:node.type==='document'?(activeDocument(store,project,node.documentId!)?.title||node.title):node.title,parentId:node.parentId,sortOrder:node.sortOrder,...(node.type==='document'?{documentId:node.documentId,available:!!activeDocument(store,project,node.documentId!)}:{})})),documents:store.documents.filter((doc:any)=>doc.projectId===project&&!doc.requirementId&&live(doc)&&!doc.archivedAt&&doc.state!=='archived')};
}

export function seedManuals({store,id,now}:any){
 store.manualNodes=[];store.manualLibraries={};
 for(const project of store.projects){
  const documents=store.documents.filter((doc:any)=>doc.projectId===project.id&&!doc.requirementId&&live(doc));
  const stamp=now();
  const make=(type:ManualNode['type'],title:string,parentId:string|null,sortOrder:number,documentId?:string)=>{
   const node:ManualNode={id:id(),type,title,parentId,sortOrder,projectId:project.id,ownerProjectId:project.id,revision:1,state:'active',createdAt:stamp,updatedAt:stamp,...(documentId?{documentId}:{})};store.manualNodes.push(node);return node;
  };
  const first=make('manual','開發手冊',null,0);
  const chapter=make('chapter','開發與協作',first.id,0);
  const nested=make('chapter','開始之前',chapter.id,0);
  if(documents[0])make('document',documents[0].title,nested.id,0,documents[0].id);
  if(documents[1])make('document',documents[1].title,chapter.id,1,documents[1].id);
  const second=make('manual','操作與驗收手冊',null,1);
  const secondChapter=make('chapter','操作說明',second.id,0);
  if(documents[2])make('document',documents[2].title,secondChapter.id,0,documents[2].id);
  store.manualLibraries[project.id]={revision:1};
 }
}

function validateTree(nodes:any[],fail:any){
 if(nodes.length>5000)fail('每個專案最多保存 5000 個手冊節點。');
 const indexed=new Map<string,any>(),documents=new Set<string>();
 for(const node of nodes){
  if(!node||typeof node.id!=='string'||!uuid.test(node.id)||indexed.has(node.id))fail('手冊節點識別碼無效或重複。');
  if(!['manual','chapter','document'].includes(node.type))fail('手冊節點種類無效。');
  if(typeof node.title!=='string'||!node.title.trim()||node.title.trim().length>200)fail('節點名稱須為 1 至 200 字。');
  if(!Number.isSafeInteger(node.sortOrder)||node.sortOrder<0||node.sortOrder>2147483647)fail('手冊節點順序必須是有效的非負整數。');
  if(node.type==='manual'){if(node.parentId!==null)fail('手冊只能放在最上層。')}
  else if(typeof node.parentId!=='string'||!uuid.test(node.parentId))fail('章節及文件必須放在手冊或章節內。');
  if(node.type==='document'){
   if(typeof node.documentId!=='string'||!uuid.test(node.documentId))fail('文件識別碼無效。');
   if(documents.has(node.documentId))fail('同一份文件只能放在一個有效手冊位置。');
   documents.add(node.documentId);
  }else if(node.documentId!=null)fail('只有文件節點可設定文件識別碼。');
  indexed.set(node.id,node);
 }
 for(const node of nodes){
  let current=node;const seen=new Set<string>();let depth=0;
  while(current){
   if(seen.has(current.id))fail('手冊章節不能移至自己或子章節中。');
   seen.add(current.id);if(++depth>16)fail('手冊最多支援 16 層（包含手冊本身）。');
   if(current.parentId===null)break;
   const parent=indexed.get(current.parentId);if(!parent||parent.type==='document')fail('手冊父節點不存在或不支援子節點。');
   current=parent;
  }
 }
}

export function manualDescendants(store:any,item:any,type:string):any[]{
 if(type==='project')return activeNodes(store,item.id);
 if(type!=='manual-node')return[];
 const descendants:ManualNode[]=[];const pending=[item.id];const seen=new Set<string>();
 while(pending.length){const parent=pending.shift()!;if(seen.has(parent))continue;seen.add(parent);for(const node of store.manualNodes as ManualNode[])if(live(node)&&node.parentId===parent){descendants.push(node);pending.push(node.id)}}
 return descendants;
}

export function manualPurgeMembers(store:any,entry:any):any[]{
 if(entry.kind==='project')return store.manualNodes.filter((node:ManualNode)=>node.projectId===entry.id&&node.deleted&&!node.purged);
 if(entry.kind!=='manual-node')return[];
 const selected:ManualNode[]=[];const pending=[entry.id];const seen=new Set<string>();
 while(pending.length){const parent=pending.shift()!;if(seen.has(parent))continue;seen.add(parent);for(const node of store.manualNodes as ManualNode[])if(node.parentId===parent){pending.push(node.id);if(node.deleted&&!node.purged)selected.push(node)}}
 return selected;
}

export function manualTrashChanged(store:any,entry:any,action:'trash'|'restore'|'purge',fail:any){
 const manualNodes:ManualNode[]=(entry.members||[]).filter((row:any)=>row.kind==='manual-node'||store.manualNodes.includes(row));
 const projects=[...new Set(manualNodes.map(node=>node.projectId))];
 if(action==='restore')for(const project of projects){
  const projectRow=store.projects.find((row:any)=>row.id===project);
  if(!projectRow||projectRow.archivedAt||projectRow.state==='archived'||!live(projectRow)&&!entry.members.includes(projectRow))fail('請先還原手冊所屬專案。',409,'MANUAL_RESTORE_CONFLICT');
  const restored=manualNodes.filter(node=>node.projectId===project);
  const combined=[...activeNodes(store,project),...restored];
  // Restoring navigation never restores, unarchives, or rewrites a document.
  // A missing document is represented as an unavailable link by GET.
  validateTree(combined,()=>fail('手冊位置已被使用或父層不可用，請先調整目前手冊。',409,'MANUAL_RESTORE_CONFLICT'));
 }
 for(const project of projects)changed(store,project);
}

export function handleManuals(ctx:any):Response|null{
 const {path,method,body,store,now,ok,fail,trash}=ctx;
 const match=/^\/projects\/([^/]+)\/manuals(?:\/([^/]+))?$/.exec(path);if(!match)return null;
 const project=store.projects.find((row:any)=>row.id===match[1]&&live(row));if(!project)fail('專案不存在或已移至回收桶。',404);
 if(project.archivedAt||project.state==='archived')fail('此專案已封存。',404);
 if(method==='GET'&&!match[2])return ok(view(store,project.id));
 if(!Number.isSafeInteger(body.revision)||body.revision<0)fail('請提供手冊的有效版本號。');
 if(body.revision!==library(store,project.id).revision)fail('手冊已被修改，請先重新讀取再比對。',409,'REVISION_CONFLICT');
 if(method==='DELETE'&&match[2]){
  const node=activeNodes(store,project.id).find(row=>row.id===match[2]);if(!node)fail('手冊節點不存在或已回收。',404);
  trash(node,'manual-node',project.id);return ok(view(store,project.id));
 }
 if(method!=='POST'||match[2])return fail('不支援此手冊操作。',404);
 if(!Array.isArray(body.nodes))fail('請提供完整的手冊節點清單。');
 const nodes=body.nodes.map((node:any)=>node&&({...node,title:typeof node.title==='string'?node.title.trim():node.title}));
 validateTree(nodes,fail);
 const current=activeNodes(store,project.id);const ids=new Set(nodes.map((node:any)=>node.id));
 if(current.some(node=>!ids.has(node.id)))fail('不可省略既有手冊節點；請使用回收操作。');
 const allRecords=[...store.projects,...store.requirements,...store.documents,...store.versions,...store.records,...store.comments,...store.attachments,...store.ai,...store.people,...store.manualNodes];
 for(const node of nodes){
  const existing=store.manualNodes.find((row:ManualNode)=>row.id===node.id);
  if(existing&&(existing.projectId!==project.id||!live(existing)))fail('節點識別碼已被使用或已移至回收桶。');
  if(!existing&&allRecords.some(row=>row.id===node.id))fail('節點識別碼已被使用。');
  if(existing&&existing.type!==node.type)fail('既有節點不可變更種類。');
  if(existing&&existing.type==='document'&&existing.documentId!==node.documentId)fail('既有文件節點不可更換文件；請先回收舊連結再新增。');
  if(node.type==='document'&&!activeDocument(store,project.id,node.documentId)&&(!existing||existing.documentId!==node.documentId))fail('只能掛入同專案有效的一般文件。');
 }
 for(const node of nodes){
  let existing=store.manualNodes.find((row:ManualNode)=>row.id===node.id);
  const data={id:node.id,kind:'manual-node',type:node.type,title:node.title,parentId:node.parentId,sortOrder:node.sortOrder,projectId:project.id,ownerProjectId:project.id,...(node.type==='document'?{documentId:node.documentId}:{})};
  if(existing)Object.assign(existing,data,{revision:existing.revision+1,updatedAt:now()});
  else store.manualNodes.push({...data,revision:1,state:'active',createdAt:now(),updatedAt:now()});
 }
 changed(store,project.id);return ok(view(store,project.id));
}
