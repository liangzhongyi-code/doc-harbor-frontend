<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import {onBeforeRouteLeave,onBeforeRouteUpdate} from 'vue-router';
import {api,operationKey} from '../api/client';
import Modal from './Modal.vue';
import ErrorBanner from './ErrorBanner.vue';

interface BackupConfig {maxBytes:number;maxOriginalBytes:number;maxEntries:number;excludedKinds:string[]}
const props=defineProps<{mode:'import'|'export';projectId?:string;projectName?:string}>();
const emit=defineEmits<{imported:[projectId:string]}>();
const open=ref(false),busy=ref(false),reading=ref(false),configLoading=ref(false),error=ref('');
const config=ref<BackupConfig|null>(null),file=ref<File|null>(null),manifest=ref<Record<string,unknown>|null>(null),confirmed=ref(false),fileInput=ref<HTMLInputElement>();
let alive=true,session=0,readSequence=0,key=operationKey(),controller:AbortController|null=null;
const title=computed(()=>props.mode==='import'?'匯入專案備份':'匯出文件備份');
const pending=computed(()=>busy.value||reading.value||configLoading.value);
const canImport=computed(()=>!!config.value&&!!manifest.value&&confirmed.value&&!pending.value);
const limitText=computed(()=>config.value?(config.value.maxBytes/1024/1024).toLocaleString('zh-TW',{maximumFractionDigits:2})+' MiB':'讀取中');

function clear(){session++;readSequence++;controller?.abort();controller=null;open.value=false;file.value=null;manifest.value=null;confirmed.value=false;busy.value=false;reading.value=false;configLoading.value=false;error.value='';key=operationKey();if(fileInput.value)fileInput.value.value=''}
function mayLeave(){return !pending.value&&(!manifest.value||confirm('備份尚未匯入，確定捨棄選檔並離開？'))}
function close(){if(mayLeave())clear()}
function preventUnload(event:BeforeUnloadEvent){if(pending.value||manifest.value){event.preventDefault();event.returnValue=''}}
onBeforeRouteLeave(mayLeave);onBeforeRouteUpdate(mayLeave);
onMounted(()=>window.addEventListener('beforeunload',preventUnload));
onBeforeUnmount(()=>{alive=false;clear();window.removeEventListener('beforeunload',preventUnload)});
watch(()=>[props.projectId,props.mode],clear);

async function loadConfig(){
 const current=++session;controller?.abort();controller=new AbortController();configLoading.value=true;config.value=null;error.value='';
 try{
  const result=await api.get('/backup-config',controller.signal) as unknown as BackupConfig;
  if(!alive||current!==session)return;
  if(!result||!Number.isSafeInteger(result.maxBytes)||result.maxBytes<=0||!Number.isSafeInteger(result.maxEntries)||result.maxEntries<=0)throw new Error('備份上限設定無效，請聯絡部署維護者。');
  config.value=result;
 }catch(e){if(alive&&current===session)error.value=(e as Error).message}
 finally{if(alive&&current===session)configLoading.value=false}
}
async function begin(){open.value=true;await loadConfig()}

async function choose(event:Event){
 if(busy.value||!config.value)return;
 const selected=(event.target as HTMLInputElement).files?.[0];if(!selected)return;
 const sequence=++readSequence,current=session;file.value=selected;manifest.value=null;confirmed.value=false;reading.value=false;error.value='';key=operationKey();
 if(selected.size>config.value.maxBytes){error.value='檔案超過部署允許的備份容量（'+limitText.value+'）。';return}
 reading.value=true;
 try{
  const text=await selected.text();if(!alive||sequence!==readSequence||current!==session)return;
  let value:unknown;try{value=JSON.parse(text)}catch{throw new Error('請選擇有效的 JSON 備份檔案。')}
  if(!value||Array.isArray(value)||typeof value!=='object')throw new Error('請選擇有效的 JSON 備份物件。');
  manifest.value=value as Record<string,unknown>;
 }catch(e){if(alive&&sequence===readSequence&&current===session)error.value=(e as Error).message}
 finally{if(alive&&sequence===readSequence&&current===session)reading.value=false}
}

async function importBackup(){
 if(!canImport.value)return;
 const current=session,sentManifest=manifest.value,sentKey=key;busy.value=true;error.value='';
 try{
  const result=await api.post('/import-backup',{manifest:sentManifest},sentKey);
  if(!alive||current!==session)return;
  if(typeof result?.projectId!=='string'||!result.projectId)throw new Error('匯入回應缺少新專案，請以原選檔重試確認。');
  const projectId=result.projectId;clear();emit('imported',projectId);
 }catch(e){if(alive&&current===session)error.value=(e as Error).message}
 finally{if(alive&&current===session)busy.value=false}
}

async function exportBackup(){
 if(pending.value||!config.value||!props.projectId)return;
 const current=session,projectId=props.projectId;busy.value=true;error.value='';controller?.abort();controller=new AbortController();
 try{
  const result=await api.get('/projects/'+encodeURIComponent(projectId)+'/export',controller.signal);
  if(!alive||current!==session||props.projectId!==projectId)return;
  if(!result||typeof result!=='object'||!result.schemaVersion)throw new Error('匯出回應不是有效備份，請重試。');
  const blob=new Blob([JSON.stringify(result)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
  try{
   link.href=url;link.download=(props.projectName||'專案').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+'-文件備份.json';document.body.append(link);link.click();
  }finally{link.remove();URL.revokeObjectURL(url)}
 }catch(e){if(alive&&current===session)error.value=(e as Error).message}
 finally{if(alive&&current===session)busy.value=false}
}
</script>
<template>
 <button type="button" @click="begin">{{title}}</button>
 <Modal :open="open" :title="title" :busy="pending" @close="close">
  <p>僅包含有效或封存專案的文件、需求、版本、文件留言、一般連結與引用圖片，<strong>不是整站備份</strong>。</p>
  <p class="warning">不包含日報、帳密、API 工作台、AI 結果、人員名冊、操作稽核與回收桶。</p>
  <p v-if="configLoading" role="status">讀取備份上限中…</p>
  <p v-else-if="config" class="muted">備份檔上限：{{limitText}}。所有內容仍由伺服器驗證。</p>
  <button v-if="!config&&!configLoading" type="button" data-action="reload-config" @click="loadConfig">重試讀取上限</button>
  <template v-if="mode==='import'">
   <label>備份 JSON 檔案<input ref="fileInput" type="file" accept=".json,application/json" :disabled="!config||busy||configLoading" @change="choose"/></label>
   <p v-if="file">已選擇：{{file.name}}</p>
   <p v-if="reading" role="status">檢查檔案中…</p>
   <p class="muted">可直接選擇舊版 v1 JSON 或新版文件備份，不需自行轉換格式。</p>
   <label class="check-label"><input v-model="confirmed" type="checkbox" :disabled="!manifest||pending"/>確認建立新專案，不覆寫既有專案；已了解上述備份範圍。</label>
  </template>
  <ErrorBanner :message="error"/>
  <template #actions>
   <button type="button" :disabled="pending" @click="close">取消</button>
   <button v-if="mode==='import'" type="button" class="primary" data-action="import-backup" :disabled="!canImport" @click="importBackup">{{busy?'匯入中…':'確認匯入並開啟新專案'}}</button>
   <button v-else type="button" class="primary" data-action="export-backup" :disabled="pending||!config" @click="exportBackup">{{busy?'匯出中…':'下載文件備份'}}</button>
  </template>
 </Modal>
</template>
