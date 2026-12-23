<script setup lang="ts">
import {ref,onMounted,onBeforeUnmount,computed} from 'vue';
import {onBeforeRouteLeave,onBeforeRouteUpdate} from 'vue-router';
import {Maximize2,Minimize2,ExternalLink,RefreshCw,Settings,Plus} from '@lucide/vue';
import {api} from '../api/client';
import {allowedWorkspace} from '../state/workspace';
import {workspaceEntries,preferredEntry,workspacePayload} from '../state/api-workspace';
import {useAppStore} from '../stores/app';
import type {Project,Entity,ApiWorkspaceEntry} from '../api/types';
import Modal from './Modal.vue';
import ErrorBanner from './ErrorBanner.vue';

const props=defineProps<{project:Project}>(),app=useAppStore();
const workspace=ref<Entity|null>(null),loading=ref(true),error=ref(''),settingsError=ref(''),open=ref(false),busy=ref(false),expanded=ref(false),frameKey=ref(0),attempted=ref(false),selected=ref('');
const entries=computed(()=>workspaceEntries(workspace.value)),activeEntries=computed(()=>entries.value.filter(entry=>entry.enabled)),entry=computed(()=>activeEntries.value.find(entry=>entry.id===selected.value));
const src=computed(()=>allowedWorkspace(entry.value?.url||'',app.me?.config.allowedApiOrigins||[])),archived=computed(()=>!!props.project.archivedAt||props.project.state==='archived');
const draftEntries=ref<ApiWorkspaceEntry[]>([]),draftDefault=ref('');let baseline='';const controller=new AbortController();
const dirty=computed(()=>open.value&&JSON.stringify([draftEntries.value,draftDefault.value])!==baseline);
function leave(){if(busy.value)return false;if(dirty.value&&!confirm('API 入口設定尚未儲存，確定捨棄並離開？'))return false;return !src.value||confirm('請先在 ApiFlow 儲存修改。切換入口、離開或重新載入會關閉目前工作台，確定繼續？')}
onBeforeRouteLeave(leave);onBeforeRouteUpdate((to,from)=>to.fullPath!==from.fullPath?leave():true);
function preventUnload(event:BeforeUnloadEvent){if(src.value||dirty.value){event.preventDefault();event.returnValue=''}}
onMounted(()=>window.addEventListener('beforeunload',preventUnload));onBeforeUnmount(()=>{controller.abort();window.removeEventListener('beforeunload',preventUnload)});
async function load(){loading.value=true;error.value='';try{const result=await api.get('/projects/'+props.project.id+'/api-workspace',controller.signal);workspace.value=result.configured===false?null:result;selected.value=preferredEntry(workspace.value,entries.value,selected.value)}catch(e:any){if(e.status===404)workspace.value=null;else if(e.name!=='AbortError')error.value=e.message}finally{loading.value=false}}
onMounted(load);
function choose(event:Event){const input=event.target as HTMLSelectElement,next=input.value;if(!activeEntries.value.some(item=>item.id===next)||!leave()){input.value=selected.value;return}selected.value=next;attempted.value=false;frameKey.value++}
function addEntry(label=''){const next={id:crypto.randomUUID(),label,url:'',enabled:true};draftEntries.value.push(next);if(!draftDefault.value)draftDefault.value=next.id}
function settings(){draftEntries.value=entries.value.map(item=>({...item}));draftDefault.value=preferredEntry(workspace.value,draftEntries.value);if(!draftEntries.value.length)addEntry('ApiFlow 工作台');settingsError.value='';baseline=JSON.stringify([draftEntries.value,draftDefault.value]);open.value=true}
function closeSettings(){if(!busy.value&&(!dirty.value||confirm('入口設定尚未儲存，確定捨棄？')))open.value=false}
function toggleEntry(){if(!draftEntries.value.some(item=>item.id===draftDefault.value&&item.enabled))draftDefault.value=draftEntries.value.find(item=>item.enabled)?.id||''}
function cancelNew(id:string){draftEntries.value=draftEntries.value.filter(item=>item.id!==id);toggleEntry()}
async function save(){if(busy.value)return;settingsError.value='';try{const body=workspacePayload(draftEntries.value,draftDefault.value,app.me?.config.allowedApiOrigins||[],workspace.value?.revision);if(src.value&&!confirm('請先在 ApiFlow 儲存修改。儲存入口設定後會重新載入工作台，確定繼續？'))return;busy.value=true;workspace.value=await api.post('/projects/'+props.project.id+'/api-workspace',body);selected.value=preferredEntry(workspace.value,entries.value,selected.value);open.value=false;attempted.value=false;frameKey.value++}catch(e){settingsError.value=(e as Error).message}finally{busy.value=false}}
async function remove(){if(!workspace.value||!leave()||!confirm('將本站的 ApiFlow 工作台連結移至回收桶？ApiFlow 內的專案及 API 資料會保留。'))return;busy.value=true;try{await api.remove('/projects/'+props.project.id+'/api-workspace',workspace.value.revision);workspace.value=null;selected.value='';open.value=false}catch(e){settingsError.value=(e as Error).message}finally{busy.value=false}}
function reload(){if(leave()){frameKey.value++;attempted.value=false}}
</script>

<template>
 <section class="native-api-workspace" :class="{'api-expanded':expanded}">
  <div class="page-heading"><div><div class="eyebrow">API WORKSPACE · {{project.name}}</div><h2>ApiFlow 工作台</h2></div><div class="inline"><button v-if="workspace" :disabled="archived" @click="settings"><Settings :size="16"/>設定入口</button><button v-if="src" @click="expanded=!expanded"><Minimize2 v-if="expanded" :size="16"/><Maximize2 v-else :size="16"/>{{expanded?'縮回頁面':'展開工作台'}}</button></div></div>
  <ErrorBanner :message="error"/>
  <div v-if="loading" class="empty" role="status">載入入口設定中…</div>
  <template v-else>
   <div v-if="activeEntries.length" class="toolbar workspace-toolbar"><label v-if="activeEntries.length>1">既有工作區<select :value="selected" aria-label="API 入口" @change="choose"><option v-for="item in activeEntries" :key="item.id" :value="item.id">{{item.label}}</option></select></label><span v-else class="workspace-project">{{project.name}} · ApiFlow</span><div v-if="src" class="workspace-controls"><span class="badge" :class="attempted?'tone-success':'tone-info'">{{attempted?'已嘗試載入 · 可用狀態需在工作台確認':'正在嘗試載入'}}</span><button @click="reload"><RefreshCw :size="14"/>重新載入</button><a :href="src" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" class="button-link">備援新分頁<ExternalLink :size="14"/></a></div></div>
   <p v-if="activeEntries.length" class="muted workspace-caption">直接使用 ApiFlow 原生介面；API 資料、資料夾及 DEV／QA 環境均由 ApiFlow 管理。</p>
   <template v-if="src">
    <iframe :key="project.id+'-'+selected+'-'+frameKey" class="api-frame api-native-frame" :src="src" :title="'ApiFlow API 測試工作台 · '+entry?.label" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-modals" @load="attempted=true"/>
   </template>
   <div v-else class="empty"><h2>{{workspace?'此入口尚未獲部署允許':'為專案設定 API 工作台'}}</h2><p>先在公司自架 ApiFlow 建立專案並匯入 API，再填入該專案的工作台 HTTPS 網址，即可在這裡操作原生介面。</p><button v-if="!workspace" :disabled="archived" @click="settings">設定入口</button></div>
   <details class="workspace-help"><summary>工作台連結、資料夾與環境說明</summary><div><p>每個 DocHarbor 專案通常連到一個 ApiFlow 工作區，在 ApiFlow 內以資料夾整理共用、後台、商店、前台及其他模組。DEV／QA 請由 ApiFlow 的環境選單切換。</p><p class="muted">API 資料保存在 ApiFlow，本站只保存工作台連結。ApiFlow 使用自己的登入；DocHarbor 的環境與帳密不會自動同步過去。若頁內無法開啟，可使用備援新分頁確認登入及連線。</p></div></details>
  </template>
 </section>
 <Modal :open="open" title="ApiFlow 工作台設定" :busy="busy" wide @close="closeSettings">
  <p>貼上這個專案的 ApiFlow 工作台 HTTPS 網址。儲存後，API 頁面會直接內嵌該工作台；API 匯入、資料夾及環境設定都在 ApiFlow 內操作。</p>
  <p class="muted">通常每個專案連結一個工作區即可。網址不得含帳密、Token 或 API Key。</p>
  <section v-for="(item,index) in draftEntries" :key="item.id" class="panel workspace-entry" :aria-label="'入口設定 '+(index+1)">
   <div class="detail-grid"><label>入口名稱<input v-model="item.label" maxlength="120" :disabled="busy" placeholder="例如：專案 API 工作台"/></label><label>HTTPS 網址<input v-model="item.url" type="url" :disabled="busy" placeholder="https://apiflow.company.example/#/workbench?id=…"/></label></div>
   <div class="toolbar entry-options"><label class="check-label"><input v-model="item.enabled" type="checkbox" :disabled="busy" @change="toggleEntry"/>啟用入口</label><label class="check-label"><input v-model="draftDefault" type="radio" name="workspace-default" :value="item.id" :disabled="busy||!item.enabled"/>預設入口</label><span v-if="!item.enabled" class="badge tone-warning">已停用 · 保留設定</span><button v-if="!entries.some(saved=>saved.id===item.id)" class="quiet danger" :disabled="busy" @click="cancelNew(item.id)">取消新增</button></div>
  </section>
  <details class="workspace-advanced"><summary>進階工作區設定</summary><p class="muted">既有多工作區及停用項目會保留；不需要為每個 API 資料夾另建入口。</p><button :disabled="busy||draftEntries.length>=32" @click="addEntry()"><Plus :size="16"/>新增其他工作區</button><p class="muted">{{draftEntries.length}} / 32 個工作區；須保留至少一個啟用項目及預設工作區。</p></details>
  <ErrorBanner :message="settingsError"/>
  <template #actions><button v-if="workspace" class="danger" :disabled="busy" @click="remove">回收工作台連結</button><button :disabled="busy" @click="closeSettings">取消</button><button class="primary" :disabled="busy||!draftEntries.length" @click="save">{{busy?'儲存中…':'儲存入口'}}</button></template>
 </Modal>
</template>
