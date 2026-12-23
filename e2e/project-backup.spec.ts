import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {test,expect,type Page} from '@playwright/test';

// 只對主代理已啟動的本機服務執行；不啟動容器，也不使用真實帳密。
const screenshots=fileURLToPath(new URL('../work/e2e-review/',import.meta.url));
const suffix=()=>`${Date.now()}-${randomUUID().slice(0,6)}`;
const sha256=(bytes:string|Buffer)=>createHash('sha256').update(bytes).digest('hex');
function canonical(value:any):any{return Array.isArray(value)?value.map(canonical):value!==null&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value}
function sign(manifest:Record<string,any>):Record<string,any>{delete manifest.manifestHash;return{...manifest,manifestHash:sha256(JSON.stringify(canonical(manifest)))}}
function legacyBackup(label:string){
 const bytes=Buffer.from('<!doctype html><html><body><h1>舊版原件 '+label+'</h1><p>直接匯入 v1 JSON 的內容</p></body></html>');
 const hash=sha256(bytes);
 return sign({schemaVersion:1,exportedAt:'2026-11-30T00:00:00.000Z',project:{id:'old-p',name:'舊版備份 '+label,description:'原格式 JSON'},
  requirements:[{id:'old-r',projectId:'old-p',title:'既有需求'}],
  documents:[{id:'old-d',requirementId:'old-r',title:'舊 HTML '+label,type:'prototype',scope:'backend',latestVersionId:'old-v'}],
  versions:[{id:'old-v',documentId:'old-d',status:'published',number:1,originalFilename:'原件.html',summary:'既有原件',hash,originalSize:bytes.length,createdAt:'2026-11-30T00:00:00.000Z',publishedAt:'2026-11-30T00:00:00.000Z'}],
  comments:[{id:'old-c',versionId:'old-v',body:'舊留言',authorId:'old-author',authorName:'來源作者',quote:'',resolved:false,decision:false,replyTo:null}],
  links:[{id:'old-l',projectId:'old-p',requirementId:null,name:'參考',url:'https://example.invalid/spec',sort:0}],
  originals:[{versionId:'old-v',hash,base64:bytes.toString('base64')}]});
}
async function start(page:Page){
 await page.goto('/projects');expect(['localhost','127.0.0.1']).toContain(new URL(page.url()).hostname);
 await expect(page.getByRole('heading',{name:'所有專案',exact:true})).toBeVisible();
 const me=await(await page.request.get('/api/me')).json(),client=randomUUID();
 const postResponse=(path:string,data:unknown)=>page.request.post('/api'+path,{headers:{Origin:new URL(page.url()).origin,'X-CSRF-Token':me.csrfToken,'X-Client-Id':client,'Idempotency-Key':randomUUID()},data});
 const post=async(path:string,data:unknown)=>{const response=await postResponse(path,data);expect(response.ok(),`${path}: ${await response.text()}`).toBeTruthy();return response.json()};
 const get=async(path:string)=>{const response=await page.request.get('/api'+path);expect(response.ok(),`${path}: ${await response.text()}`).toBeTruthy();return response.json()};
 return{post,postResponse,get};
}
async function snapshot(page:Page,name:string){await mkdir(screenshots,{recursive:true});await page.screenshot({path:screenshots+'/'+name,fullPage:true})}
async function selectBackup(page:Page,name:string,manifest:Record<string,any>){
 await page.goto('/projects');await page.getByRole('button',{name:'匯入專案備份',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'匯入專案備份',exact:true});
 await expect(dialog.getByLabel('備份 JSON 檔案')).toBeEnabled();
 await dialog.getByLabel('備份 JSON 檔案').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(manifest))});
 await expect(dialog.getByRole('button',{name:'確認匯入並開啟新專案',exact:true})).toBeDisabled();
 await dialog.getByRole('checkbox').check();return dialog;
}
async function importSelected(page:Page){
 const dialog=page.getByRole('dialog',{name:'匯入專案備份',exact:true}),pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/import-backup'&&r.request().method()==='POST');
 await dialog.getByRole('button',{name:'確認匯入並開啟新專案',exact:true}).click();const response=await pending;
 expect(response.ok(),await response.text()).toBeTruthy();const result=await response.json();await expect(dialog).not.toBeVisible();await expect(page).toHaveURL(new RegExp(`/projects/${result.projectId}/documents`));return result;
}

test('文件備份 UI：匯出新版 JSON、排除帳密、匯入新專案且原專案不變',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:1440,height:1000});const {post,get}=await start(page),label=suffix();
 const project=await post('/projects',{name:'備份往返 '+label,description:'本機文件備份驗證'});
 const draft=await post(`/projects/${project.id}/pages`,{title:'備份富文字 '+label,type:'development',sourceSchemaVersion:1,baseLatestVersionId:null,content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'往返匯入後仍可閱讀 '+label}]}]}});
 await post(`/versions/${draft.version.id}/publish`,{expectedLatestVersionId:null,confirmWarnings:true});
 await post(`/versions/${draft.version.id}/comments`,{body:'一起保存的文件留言 '+label});
 await post(`/projects/${project.id}/links`,{name:'普通外部連結',url:'https://example.invalid/reference',sort:0});
 const secret='SYNTHETIC_SECRET_NOT_FOR_EXPORT_'+label,account='SYNTHETIC_ACCOUNT_'+label;
 await post('/credentials',{projectId:project.id,name:'備份排除用測試憑證',account,password:secret});
 const originalBefore=await get(`/documents/${draft.document.id}`);
 await page.goto(`/projects/${project.id}/settings`);await page.getByRole('button',{name:'匯出文件備份',exact:true}).click();
 const exportDialog=page.getByRole('dialog',{name:'匯出文件備份',exact:true});await expect(exportDialog).toContainText('不是整站備份');await expect(exportDialog).toContainText('帳密');
 await expect(exportDialog.getByRole('button',{name:'下載文件備份',exact:true})).toBeEnabled();
 const downloading=page.waitForEvent('download');await exportDialog.getByRole('button',{name:'下載文件備份',exact:true}).click();const download=await downloading;
 expect(download.suggestedFilename()).toContain('文件備份.json');expect(await download.failure()).toBeNull();const text=await readFile((await download.path())!,'utf8'),manifest=JSON.parse(text);
 expect(manifest.schemaVersion).toBe(2);expect(manifest.backupKind).toBe('docharbor-project-documents');expect(manifest.project.id).toBe(project.id);
 expect(manifest.documents).toHaveLength(1);expect(manifest.versions).toHaveLength(1);expect(manifest.comments).toHaveLength(1);expect(manifest.links).toHaveLength(1);expect(manifest.originals).toHaveLength(1);
 expect(manifest.excludedKinds).toEqual(expect.arrayContaining(['credential','task','report','api-workspace','trash']));
 for(const forbidden of [secret,account,'storageKey','analysisKey'])expect(text).not.toContain(forbidden);
 const {manifestHash,...unsigned}=manifest;expect(manifestHash).toBe(sha256(JSON.stringify(canonical(unsigned))));
 await snapshot(page,'backup-export-desktop.png');await exportDialog.getByRole('button',{name:'取消',exact:true}).click();
 await selectBackup(page,'project-documents-v2.json',manifest);const imported=await importSelected(page);
 expect(imported.projectId).not.toBe(project.id);expect(imported.idMap[draft.document.id]).not.toBe(draft.document.id);expect(imported.idMap[draft.version.id]).not.toBe(draft.version.id);
 expect(imported.counts.documents).toBe(1);expect(imported.counts.versions).toBe(1);expect(imported.counts.comments).toBe(1);
 await page.goto(`/projects/${imported.projectId}/documents?d=${imported.idMap[draft.document.id]}`);await expect(page.locator('.reading-content')).toContainText('往返匯入後仍可閱讀 '+label);
 const restoredComments=await get(`/versions/${imported.idMap[draft.version.id]}/comments`);expect(restoredComments.items[0].body).toBe('一起保存的文件留言 '+label);
 const restoredOriginal=await page.request.get(`/api/versions/${imported.idMap[draft.version.id]}/download`);expect(restoredOriginal.ok()).toBeTruthy();expect(sha256(await restoredOriginal.body())).toBe(manifest.originals[0].hash);
 expect(await get(`/documents/${draft.document.id}`)).toEqual(originalBefore);expect((await get(`/projects/${project.id}/documents`)).total).toBe(1);
 await snapshot(page,'backup-restored-document.png');
});

test('舊 v1 JSON 直接匯入；壞校驗碼保留選檔且不建立半專案',async({page})=>{
 test.setTimeout(120000);const {get}=await start(page),label=suffix(),manifest=legacyBackup(label);
 await selectBackup(page,'legacy-v1.json',manifest);const imported=await importSelected(page);expect(imported.projectId).not.toBe('old-p');expect(imported.counts.documents).toBe(1);
 await page.goto(`/projects/${imported.projectId}/requirements?r=${imported.idMap['old-r']}&d=${imported.idMap['old-d']}`);
 await expect(page.locator('.reading-content')).toContainText('直接匯入 v1 JSON 的內容');
 const original=await page.request.get(`/api/versions/${imported.idMap['old-v']}/download`);expect(original.ok()).toBeTruthy();expect(sha256(await original.body())).toBe(manifest.originals[0].hash);
 const comments=await get(`/versions/${imported.idMap['old-v']}/comments`);expect(comments.items[0].authorName).toBe('來源作者');
 const bad=legacyBackup('壞校驗碼 '+label);bad.project.name='禁止半成品 '+label;
 const before=(await get('/projects?pageSize=1')).total,dialog=await selectBackup(page,'invalid-checksum.json',bad);
 const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/import-backup'&&r.request().method()==='POST');await dialog.getByRole('button',{name:'確認匯入並開啟新專案',exact:true}).click();const response=await pending;
 expect(response.status()).toBe(422);await expect(dialog.locator('.error')).toContainText('校驗');await expect(dialog).toContainText('invalid-checksum.json');
 expect(await dialog.getByLabel('備份 JSON 檔案').evaluate(node=>(node as HTMLInputElement).files?.[0]?.name)).toBe('invalid-checksum.json');
 await expect(dialog.getByRole('button',{name:'確認匯入並開啟新專案',exact:true})).toBeEnabled();expect((await get('/projects?pageSize=1')).total).toBe(before);
 expect((await get('/projects?q='+encodeURIComponent(bad.project.name))).items).toHaveLength(0);await snapshot(page,'backup-invalid-checksum.png');
 page.once('dialog',prompt=>prompt.accept());await dialog.getByRole('button',{name:'取消',exact:true}).click();await expect(dialog).not.toBeVisible();
});

