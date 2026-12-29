import {handleRecords,seedRecords} from './records';
import {handleLeaves} from './leaves';
import {handleReports} from './reports';
import {handleManuals,seedManuals,manualDescendants,manualPurgeMembers,manualTrashChanged} from './manuals';

// Draft rules: Use only memory data. Start with two projects. Do not contact a server.
// Refresh restores the sample. All exported content is marked as a preview file.
const id=()=>crypto.randomUUID();
// 64 字元只作版面示範，不代表計算過的內容雜湊。
const sampleHash=()=>(id()+id()).replace(/-/g,'');
const now=()=>new Date().toISOString();
const clone=(value:any)=>JSON.parse(JSON.stringify(value));
const entity=(value:any)=>({id:id(),revision:1,state:'active',createdAt:now(),updatedAt:now(),...value});
const projectA='10000000-0000-4000-8000-000000000001';
const projectB='10000000-0000-4000-8000-000000000002';
const personA='20000000-0000-4000-8000-000000000001';
const store:any={
 projects:[entity({id:projectA,name:'內部協作平台',description:'團隊文件、需求、日常回報與開發環境的共同入口。'}),entity({id:projectB,name:'訂單管理系統',description:'訂單流程、付款規格與 API 測試資料集中管理。'})],
 people:[entity({id:personA,name:'桐谷',active:true}),entity({id:'20000000-0000-4000-8000-000000000002',name:'和人',active:true})],
 documents:[],requirements:[],versions:[],records:[],comments:[],history:[],trash:[],attachments:[],ai:[],failures:[]
};
const escape=(value:any)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const para=(text:string)=>({type:'paragraph',content:[{type:'text',text}]});
const heading=(text:string)=>({type:'heading',attrs:{level:2},content:[{type:'text',text}]});
const rich=(...content:any[])=>({type:'doc',content});
function nodesFromEditor(input:any):any[]{
 const root=input?.document||input;
 function visit(node:any):any{
  const children=(node.content||[]).map(visit);
  switch(node.type){
   case 'text':{const marks:any={};for(const mark of node.marks||[]){if(['bold','italic','underline','strike','code'].includes(mark.type))marks[mark.type]=true;if(mark.type==='textStyle')marks.color=mark.attrs?.color;if(mark.type==='link')marks.href=mark.attrs?.href}return{type:'text',text:node.text||'',marks}}
   case 'heading':return{type:'heading',level:node.attrs?.level||2,id:'h-'+id(),children,text:children.map((c:any)=>c.text||'').join('')};
   case 'paragraph':return{type:'paragraph',children,textAlign:node.attrs?.textAlign};
   case 'bulletList':case 'orderedList':return{type:'list',ordered:node.type==='orderedList',start:node.attrs?.start||1,children};
   case 'listItem':return{type:'paragraph',children};
   case 'blockquote':return{type:'blockquote',children};
   case 'codeBlock':return{type:'code',text:children.map((c:any)=>c.text||'').join('')};
   case 'hardBreak':return{type:'text',text:'\n'};
   case 'image':return{type:'image',src:attachmentUrl(node.attrs?.attachmentId)||(/^(data:image\/(png|jpeg|gif|webp);base64,)/i.test(node.attrs?.src||'')?node.attrs.src:''),alt:node.attrs?.alt||'本地圖片'};
   case 'table':return{type:'table',cells:(node.content||[]).map((r:any)=>(r.content||[]).map((c:any)=>(c.content||[]).map(visit))),headers:(node.content||[]).map((r:any)=>(r.content||[]).map((c:any)=>c.type==='tableHeader'))};
   default:return{type:'paragraph',children};
  }
 }
 return(root?.content||[]).map(visit);
}
function nodesHtml(nodes:any[]):string{return nodes.map(n=>{
 const child=()=>nodesHtml(n.children||[]);
 switch(n.type){case 'text':return escape(n.text);case 'heading':return `<h${n.level||2}>${child()||escape(n.text)}</h${n.level||2}>`;case 'paragraph':return '<p>'+child()+'</p>';case 'code':return '<pre>'+escape(n.text)+'</pre>';case 'blockquote':return '<blockquote>'+child()+'</blockquote>';case 'list':{const tag=n.ordered?'ol':'ul';return `<${tag}>`+(n.children||[]).map((c:any)=>'<li>'+nodesHtml([c])+'</li>').join('')+`</${tag}>`}case 'table':return '<table>'+(n.cells||[]).map((r:any)=>'<tr>'+r.map((c:any)=>'<td>'+nodesHtml(c)+'</td>').join('')+'</tr>').join('')+'</table>';case 'image':return /^data:image\/(png|jpeg|gif|webp);base64,/i.test(n.src||'')?'<img src="'+escape(n.src)+'" alt="'+escape(n.alt)+'">':'';default:return child()}
 }).join('')}
function analysis(content:any){const nodes=nodesFromEditor(content);return{nodes,headings:nodes.filter(n=>n.type==='heading').map(n=>({id:n.id,text:n.text,level:n.level})),warnings:[],complete:true,sanitizedHtml:nodesHtml(nodes),text:nodesHtml(nodes).replace(/<[^>]*>/g,' ')}}
function makeDocument(projectId:string,requirementId:string|null,title:string,type:string,content:any,sourceFormat='richtext'){
 const document=entity({projectId,requirementId,title,type,latestVersionId:null});store.documents.push(document);
 const version=entity({documentId:document.id,number:1,status:'published',sourceFormat,summary:'示範發布版',baseLatestVersionId:null,originalFilename:title,hash:sampleHash(),publishedAt:now(),content,analysis:analysis(content)});store.versions.push(version);document.latestVersionId=version.id;return document;
}
for(const project of store.projects){
 const order=project.id===projectB;
 makeDocument(project.id,null,order?'訂單服務開發指南':'開發規範與協作流程','development',rich(para(order?'整理訂單建立、查詢與取消的共同約定。':'這份文件整理團隊共同遵守的開發與協作方式。'),heading('開始一項工作'),para('先閱讀關聯需求，確認需求內容與驗收條件。'),heading('文件與資料放在哪裡？'),para('開發規範放在一般文件；原型與驗收條件放在需求文件；環境與公用帳密獨立管理。'),heading('交付與驗收'),para('完成後附上驗證結果，再交由驗收人確認。這份預覽的操作只保存在目前分頁。')));
 makeDocument(project.id,null,order?'付款測試資料說明':'專案環境與相關連結','other',rich(heading('開發環境'),para('供日常整合與功能確認使用。所有網址與帳密皆為示範資料。'),heading('測試環境'),para('供需求驗收與異常重現使用。請從環境與帳密分頁查看維護人與測試帳號。')));
 makeDocument(project.id,null,order?'訂單驗收清單':'新成員快速上手','spec',rich(heading('操作順序'),para('切換專案 → 閱讀需求 → 更新文件與日報 → 完成驗收。'),heading('誤刪處理'),para('刪除的內容先移入回收桶，可還原；永久清除需要輸入確認文字。')));
 const req=entity({projectId:project.id,title:order?'訂單查詢與取消流程':'文件分類與閱讀工作區'});store.requirements.push(req);
 makeDocument(project.id,req.id,'需求與驗收條件','spec',rich(heading('需求目標'),para(order?'提供訂單查詢、日期篩選與取消前確認。':'將一般文件與需求文件分開整理，並提供一致的閱讀外框。'),heading('驗收條件'),para('文件儲存後先保留草稿，預覽確認後再發布。修改前已發布的版本應保留在版本紀錄中。'),heading('原型初步檢查'),para('AI 在本檔使用固定示範建議，不會連線至外部供應商。檢查結果由人員確認，作為修訂文件的參考。')));
 const req2=entity({projectId:project.id,title:order?'付款狀態顯示':'日常回報填寫流程'});store.requirements.push(req2);
 makeDocument(project.id,req2.id,'原型說明','prototype',rich(heading('畫面流程'),para('選擇專案、查看內容並確認狀態。按鈕與表單可在本檔直接試用。')));
}
seedManuals({store,id,now});
store.comments.push(entity({versionId:store.versions[0].id,body:'請將最新的環境入口集中放在環境與帳密分頁。',quote:'文件與資料放在哪裡？',resolved:false,actorPersonId:personA}));
store.records=seedRecords({projects:store.projects,people:store.people,id,now});
const recycled=entity({projectId:projectA,requirementId:null,title:'環境設定草稿',type:'other',latestVersionId:null});store.documents.push(recycled);

class PreviewError extends Error{status:number;code:string;constructor(message:string,status=422,code='PREVIEW_VALIDATION'){super(message);this.status=status;this.code=code}}
function fail(message:string,status=422,code='PREVIEW_VALIDATION'):never{throw new PreviewError(message,status,code)}
const ok=(data:any,status=200)=>new Response(status===204?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const find=(items:any[],key:string)=>items.find(x=>x.id===key&&!x.deleted)||fail('此示範項目已不存在或已移至回收桶。',404);
function revise(item:any,body:any){if(body.revision!=null&&body.revision!==item.revision)fail('內容已被修改，請關閉後重新開啟。',409);Object.assign(item,body,{id:item.id,revision:item.revision+1,updatedAt:now()});return item}
function descendants(item:any,type:string){
 const members=[item];
 members.push(...manualDescendants(store,item,type));
 if(type==='project'){members.push(...store.requirements.filter((x:any)=>x.projectId===item.id&&!x.deleted),...store.documents.filter((x:any)=>x.projectId===item.id&&!x.deleted),...store.records.filter((x:any)=>(x.projectId===item.id||x.ownerProjectId===item.id)&&!x.deleted))}
 if(type==='leave')members.push(...store.records.filter((x:any)=>x.leaveId===item.id&&!x.deleted));
 if(type==='requirement')members.push(...store.documents.filter((x:any)=>x.requirementId===item.id&&!x.deleted));
 return members;
}
function trash(item:any,type:string,projectId?:string){const members=descendants(item,type);manualTrashChanged(store,{members},'trash',fail);members.forEach(x=>{x.deleted=true;if(store.manualNodes.includes(x)){x.state='trashed';x.revision++;x.updatedAt=now()}});store.trash.push({id:item.id,revision:item.revision,title:item.title||item.name,kind:type,...(type==='release'?{version:item.version}:{}),...(type==='duty'?{scope:item.scope}:{}),...(type==='report'?{date:item.date,personId:item.personId}:{}),...(type==='delegation'?{personId:item.personId,delegatePersonId:item.delegatePersonId,scope:item.scope}:{}),...(type==='leave'?{personId:item.personId,personName:item.personName||store.people.find((p:any)=>p.id===item.personId)?.name,startAt:item.startAt,endAt:item.endAt,allDay:item.allDay}:{}),projectId:projectId||item.projectId,deletedAt:now(),members});}
trash(recycled,'document',projectA);
function attachmentUrl(key:string){return store.attachments.find((x:any)=>x.id===key)?.url||''}
(globalThis as any).__previewAttachmentUrl=attachmentUrl;
(globalThis as any).__previewVersionHtml=(key:string)=>{const v=store.versions.find((v:any)=>v.id===key);return '<!doctype html><html><head><meta charset="utf-8"><style>body{font:16px/1.8 system-ui;margin:32px;color:#242424;background:#fff}img{max-width:100%}table,td{border:1px solid #aaa;border-collapse:collapse;padding:10px}pre{white-space:pre-wrap}</style></head><body>'+(v?.analysis?.sanitizedHtml||'<p>尚無內容</p>')+'</body></html>'};

function editorFromText(text:string,format:string){
 if(format==='html'){
  const doc=new DOMParser().parseFromString(text,'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,form,link,meta,base,noscript,svg').forEach(x=>x.remove());
  const content:any[]=[];
  for(const el of doc.body.children){if(/^H[1-6]$/.test(el.tagName))content.push({type:'heading',attrs:{level:Number(el.tagName[1])},content:[{type:'text',text:el.textContent||'標題'}]});else if(el.textContent?.trim())content.push(para(el.textContent.trim()))}
  return rich(...(content.length?content:[para(doc.body.textContent?.trim()||'匯入的空白文件')]));
 }
 return rich(...text.split(/\r?\n/).filter(x=>x.trim()).map(line=>{const match=format==='markdown'&&/^(#{1,6})\s+(.*)/.exec(line);return match?{type:'heading',attrs:{level:match[1].length},content:[{type:'text',text:match[2]}]}:para(line)}));
}
async function createDraft(ownerId:string,requirementMode:boolean,body:any,form:boolean){
 const req=requirementMode?find(store.requirements,ownerId):null;
 const project=find(store.projects,req?req.projectId:ownerId);
 if(project.archivedAt||req?.archivedAt)fail('封存專案或需求目前為唯讀。');
 let data=body,format='richtext',content,filename='';
 if(form){const file=body.get('file');if(!(file instanceof File))fail('請選擇要匯入的文件。');if(file.size>10485760)fail('檔案超過 10 MiB。');filename=file.name;format=/\.html?$/i.test(filename)?'html':/\.(md|markdown)$/i.test(filename)?'markdown':'text';data=Object.fromEntries(body.entries());content=editorFromText(await file.text(),format)}else content=body.content?.document||body.content;
 if(!data.title?.trim())fail('請輸入文件標題。');
 let document=data.documentId?find(store.documents,data.documentId):null;
 if(document&&(document.projectId!==project.id||document.requirementId!==(req?.id||null)))fail('文件不屬於目前專案或需求。');
 if(document&&document.latestVersionId!==(data.baseLatestVersionId||null))fail('已有較新的發布版，請先比對。',409);
 if(!document){document=entity({projectId:project.id,requirementId:req?.id||null,title:data.title,type:data.type||'other',latestVersionId:null});store.documents.push(document)}
 document.title=data.title;document.type=data.type||'other';document.revision++;
 const version=entity({documentId:document.id,status:'draft',sourceFormat:format,baseLatestVersionId:data.baseLatestVersionId||null,summary:data.summary||'離線示範草稿',originalFilename:filename||data.title,hash:sampleHash(),content,analysis:analysis(content)});store.versions.unshift(version);
 return ok({document,version,analysis:version.analysis},201);
}

async function dispatch(ctx:any):Promise<Response>{
 const {path,method,body,params,headers,page}=ctx;const parts=path.split('/').filter(Boolean);
 const leaveResult=await handleLeaves(ctx);if(leaveResult)return leaveResult;
 const reportResult=await handleReports(ctx);if(reportResult)return reportResult;
 const manualResult=handleManuals(ctx);if(manualResult)return manualResult;
 if(path==='/me')return ok({csrfToken:'offline-preview',accessMode:'open',actorVerified:false,config:{maxDocumentBytes:10485760,maxAttachmentBytes:10485760,allowedApiOrigins:[],preview:true}});
 if(parts[0]==='people'){
  if(parts.length===1){if(method==='GET')return ok(page(store.people));if(!body.name?.trim())fail('請輸入姓名。');const person=entity({name:body.name.trim(),active:true});store.people.push(person);return ok(person,201)}
  return ok(revise(find(store.people,parts[1]),body));
 }
 if(parts[0]==='projects'){
  if(parts.length===1){
   if(method==='POST'){if(!body.name?.trim())fail('請輸入專案名稱。');const project=entity({name:body.name.trim(),description:body.description||''});store.projects.push(project);return ok(project,201)}
   const term=(params.get('q')||'').trim().toLocaleLowerCase();
   const list=store.projects.filter((x:any)=>!x.deleted&&(!params.get('state')||(params.get('state')==='archived'?!!x.archivedAt:!x.archivedAt))&&(!term||String(x.name||'').toLocaleLowerCase().includes(term)||String(x.description||'').toLocaleLowerCase().includes(term)));
   return ok(page(list.map((p:any)=>({...p,documentCount:store.documents.filter((d:any)=>d.projectId===p.id&&!d.deleted).length,requirementCount:store.requirements.filter((r:any)=>r.projectId===p.id&&!r.deleted).length}))));
  }
  const project=find(store.projects,parts[1]);
  if(parts.length===2){if(method==='GET')return ok(project);if(method==='DELETE'){trash(project,'project');return ok(null,204)}return ok(revise(project,{...body,...('archived'in body?{archivedAt:body.archived?now():null,state:body.archived?'archived':'active'}:{})}))}
  if(parts[2]==='requirements'){
   if(method==='GET')return ok(page(store.requirements.filter((r:any)=>r.projectId===project.id&&!r.deleted&&(params.get('state')==='archived'?!!r.archivedAt:!r.archivedAt))));
   if(!body.title?.trim())fail('請輸入需求名稱。');const req=entity({projectId:project.id,title:body.title.trim()});store.requirements.push(req);return ok(req,201);
  }
  if(parts[2]==='export')return ok({schemaVersion:1,previewOnly:true,format:'docharbor-offline-preview',excludedKinds:['manual-library','manual-node'],project:{name:project.name,description:project.description},requirements:store.requirements.filter((r:any)=>r.projectId===project.id&&!r.deleted),documents:store.documents.filter((d:any)=>d.projectId===project.id&&!d.deleted).map((d:any)=>({...d,versions:store.versions.filter((v:any)=>v.documentId===d.id)}))});
 }
 if((parts[0]==='projects'||parts[0]==='requirements')&&['pages','documents'].includes(parts[2])){
  const req=parts[0]==='requirements'?find(store.requirements,parts[1]):null;
  if(method==='POST')return createDraft(parts[1],!!req,body,parts[2]==='documents');
  return ok(page(store.documents.filter((d:any)=>!d.deleted&&(req?d.requirementId===req.id:d.projectId===parts[1]&&!d.requirementId)&&(params.get('state')==='archived'?!!d.archivedAt:!d.archivedAt)&&d.title.includes(params.get('q')||'')&&(!params.get('type')||d.type.includes(params.get('type'))))));
 }
 if(parts[0]==='requirements'&&parts.length===2){const req=find(store.requirements,parts[1]);if(method==='GET')return ok(req);if(method==='DELETE'){trash(req,'requirement');return ok(null,204)}return ok(revise(req,{...body,...('archived'in body?{archivedAt:body.archived?now():null}:{})}))}
 if(parts[0]==='documents'){
  const document=find(store.documents,parts[1]);
  if(parts[2]==='restore'){
   const old=find(store.versions,body.versionId),latest=find(store.versions,document.latestVersionId);
   const version={...clone(old),id:id(),number:latest.number+1,status:'published',summary:'以歷史版本還原',createdAt:now(),publishedAt:now()};store.versions.unshift(version);document.latestVersionId=version.id;document.revision++;return ok(version);
  }
  if(method==='GET')return ok({...document,versions:store.versions.filter((v:any)=>v.documentId===document.id)});
  if(method==='DELETE'){trash(document,'document');return ok(null,204)}return ok(revise(document,{...body,...('archived'in body?{archivedAt:body.archived?now():null}:{})}));
 }
 if(parts[0]==='versions'){
  const version=find(store.versions,parts[1]);
  if(parts[2]==='content')return ok(version.analysis);
  if(parts[2]==='editable')return ok({content:version.content,sourceSchemaVersion:1,baseLatestVersionId:find(store.documents,version.documentId).latestVersionId,sourceAttachmentMap:{}});
  if(parts[2]==='publish'){
   const document=find(store.documents,version.documentId);if(document.latestVersionId!==(body.expectedLatestVersionId||null))fail('已有較新的發布版，請先比對。',409);
   version.status='published';version.number=Math.max(0,...store.versions.filter((v:any)=>v.documentId===document.id).map((v:any)=>v.number||0))+1;version.publishedAt=now();document.latestVersionId=version.id;document.revision++;return ok(version);
  }
  if(parts[2]==='comments'){if(method==='GET')return ok(page(store.comments.filter((c:any)=>c.versionId===version.id&&!c.deleted)));if(!body.body?.trim())fail('請輸入討論內容。');const comment=entity({...body,versionId:version.id,actorPersonId:headers.get('X-Actor-Person-Id'),resolved:false});store.comments.push(comment);return ok(comment,201)}
  return ok(version);
 }
 if(parts[0]==='comments'){const comment=find(store.comments,parts[1]);if(method==='DELETE'){trash(comment,'comment');return ok(null,204)}return ok(revise(comment,body))}
 if(parts[0]==='trash'){
  if(parts.length===1)return ok(page(store.trash.map(({members,...entry}:any)=>entry)));
  const entry=store.trash.find((t:any)=>t.id===parts[1])||fail('回收項目已不存在。',404);
  if(entry.kind==='manual-node'&&body.revision!==entry.revision)fail('回收項目已被修改，請重新讀取。',409,'REVISION_CONFLICT');
  if(entry.kind==='delegation'&&entry.members.some((row:any)=>row.leaveId))return fail('這筆代理由假單連動，請從假單還原。',409);
  if(parts[2]==='restore'){if(entry.kind!=='project'&&entry.projectId){const parentProject=store.projects.find((p:any)=>p.id===entry.projectId);if(!parentProject||parentProject.deleted)fail('所屬專案仍在回收桶中，請先還原專案。',409);if(parentProject.archivedAt||parentProject.state==='archived')fail('所屬專案已歸檔，請先取消歸檔。',409)}manualTrashChanged(store,entry,'restore',fail);entry.members.forEach((x:any)=>{x.deleted=false;delete x.deletedAt;if(x.kind==='credentials')x.active=false;if(store.manualNodes.includes(x)){x.state='active';x.revision++;x.updatedAt=now()}});store.trash=store.trash.filter((t:any)=>t!==entry);return ok({restored:true})}
  if(parts[2]==='purge'){if(!body.confirm)fail('請先確認永久清除。');const members=[...new Set([...entry.members,...manualPurgeMembers(store,entry)])];manualTrashChanged(store,{...entry,members},'purge',fail);members.forEach((x:any)=>{x.deleted=true;x.purged=true;if(store.manualNodes.includes(x)){x.state='purged';x.revision++;x.updatedAt=now()}});store.trash=store.trash.filter((t:any)=>t!==entry&&!members.some((row:any)=>row.id===t.id));return ok({purged:true})}
 }
 if(parts[parts.length-1]==='attachments'&&method==='POST'){
  const file=body.get('file');if(!(file instanceof File)||!/^image\/(png|jpeg|gif|webp)$/.test(file.type))fail('請選擇 PNG、JPEG、GIF 或 WebP 圖片。');if(file.size>10485760)fail('圖片超過 10 MiB。');
  const url=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file)});const attachment=entity({projectId:parts[0]==='projects'?parts[1]:null,url,name:file.name,mimeType:file.type});store.attachments.push(attachment);return ok(attachment,201);
 }
 if(path==='/backup-config')return ok({maxBytes:10485760,maxOriginalBytes:10485760,maxEntries:1000,excludedKinds:['tasks','credentials','people','manual-library','manual-node']});
 if(path==='/import-backup'){
  const manifest=body.manifest;if(manifest?.format!=='docharbor-offline-preview'||manifest?.previewOnly!==true||!manifest.project?.name||!Array.isArray(manifest.documents))fail('這份互動預覽只接受由本檔匯出的示範 JSON，正式備份請在正式系統操作。');
  const project=entity({name:manifest.project.name+'（匯入）',description:manifest.project.description||''});store.projects.push(project);const reqMap:any={};for(const r of manifest.requirements||[]){const req=entity({projectId:project.id,title:String(r.title||'匯入需求')});reqMap[r.id]=req.id;store.requirements.push(req)}
  for(const d of manifest.documents){const v=(d.versions||[]).find((v:any)=>v.id===d.latestVersionId)||d.versions?.[0];makeDocument(project.id,reqMap[d.requirementId]||null,String(d.title||'匯入文件'),String(d.type||'other'),v?.content||rich(para('匯入的示範內容')),v?.sourceFormat||'richtext')}
  return ok({projectId:project.id},201);
 }
 if(parts[0]==='ai-reviews'){
  if(parts[1]==='preview'){const version=find(store.versions,body.versionId);return ok({sourceHash:version.hash,versionId:version.id,endpoint:'離線示範（不會對外傳送）',model:'固定範例建議',canSubmit:true,providerConfigured:true,redactedText:version.analysis.text,warnings:[{message:'這是固定示範結果，不代表實際 AI 分析或驗收。'}]})}
  if(parts.length===1){const version=find(store.versions,body.versionId);const review=entity({versionId:version.id,status:'completed',suggestions:[{title:'補充例外情境的驗收條件',description:'示範建議：請確認空白資料、版本衝突與誤刪還原的操作流程。'}]});store.ai.push(review);return ok(review,201)}
  const job=find(store.ai,parts[1]);if(parts[2]==='adopt')return fail('此功能已移除。',404);if(parts[2]==='cancel')job.status='cancelled';return ok(job);
 }
 const handled=await handleRecords(ctx);if(handled)return handled;
 store.failures.push(method+' '+path);return ok({error:{code:'PREVIEW_UNSUPPORTED',message:'此操作尚未提供離線示範。'}},422);
}

globalThis.fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{
 const request=input instanceof Request?input:null;const address=String(request?.url||input);
 const url=new URL(address,'https://preview.invalid');
 if(!url.pathname.startsWith('/api/')||(!address.startsWith('/')&&url.origin!=='https://preview.invalid'))return ok({error:{message:'離線預覽不會發送網路請求。'}},403);
 const method=(init?.method||request?.method||'GET').toUpperCase();const headers=new Headers(init?.headers||request?.headers);const params=url.searchParams,path=url.pathname.slice(4);
 if(init?.signal?.aborted)throw new DOMException('Aborted','AbortError');
 try{
  let body:any=init?.body||{};if(typeof body==='string')body=JSON.parse(body);
  const page=(items:any[])=>{const number=Math.max(1,Number(params.get('page'))||1),size=Math.max(1,Math.min(100,Number(params.get('pageSize'))||25));return{items:items.slice((number-1)*size,number*size),total:items.length,page:number,pageSize:size}};
  return await dispatch({path,method,body,params,headers,store,id,now,ok,fail,page,trash});
 }catch(error:any){return ok({error:{code:error.code||'PREVIEW_VALIDATION',message:error.message||'操作未完成。'}},error.status||422)}
};
(globalThis as any).__previewDebug={failures:store.failures};

