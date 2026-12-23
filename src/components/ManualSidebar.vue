<script setup lang="ts">
import {computed,onBeforeUnmount,ref,watch} from 'vue';
import {BookPlus,FolderPlus,FilePlus2,Settings2,RefreshCw,ArrowUp,ArrowDown,Trash2} from '@lucide/vue';
import {api,ApiError} from '../api/client';
import {LatestRequest} from '../state/workspace';
import {ancestors,descendantIds,filterManualNodes,moveManualNode,orderedChildren,validateManualTree,type DropPosition,type ManualLibrary,type ManualNode,type ManualNodeType} from '../state/manuals';
import ManualTreeItem from './ManualTreeItem.vue';
import Modal from './Modal.vue';
const props=defineProps<{projectId:string;selectedId?:string|null;readonly?:boolean;refreshKey?:number;typeFilter?:string}>();
const emit=defineEmits<{select:[id:string];changed:[]}>();
const library=ref<ManualLibrary>({revision:0,nodes:[],documents:[]}),loading=ref(false),saving=ref(false),error=ref(''),notice=ref(''),query=ref(''),managing=ref(false),expanded=ref(new Set<string>()),dragged=ref(''),conflicted=ref(false),failedDraft=ref<ManualNode[]|null>(null),reviewOpen=ref(false);
const editor=ref<'create'|'manage'|null>(null),editType=ref<ManualNodeType>('manual'),targetId=ref(''),name=ref(''),parent=ref(''),documentId=ref(''),modalError=ref('');
const reads=new LatestRequest();let alive=true,scope=0;
const endpoint=computed(()=>'/projects/'+props.projectId+'/manuals'),disabled=computed(()=>!!props.readonly||saving.value||loading.value||conflicted.value),nodes=computed(()=>library.value.nodes);
const applicableNodes=computed(()=>{const type=props.typeFilter?.trim();if(!type)return nodes.value;const documents=new Set(library.value.documents.filter(document=>document.type===type).map(document=>document.id)),keep=new Set<string>();for(const node of nodes.value)if(node.type==='document'&&documents.has(node.documentId||'')){keep.add(node.id);ancestors(nodes.value,node.id).forEach(id=>keep.add(id))}return nodes.value.filter(node=>keep.has(node.id))});
const filtered=computed(()=>filterManualNodes(applicableNodes.value,query.value)),roots=computed(()=>orderedChildren(filtered.value,null));
const filed=computed(()=>new Set(nodes.value.filter(node=>node.type==='document').map(node=>node.documentId))),unfiled=computed(()=>library.value.documents.filter(doc=>!filed.value.has(doc.id)&&(!props.typeFilter?.trim()||doc.type===props.typeFilter.trim())&&(!query.value.trim()||doc.title.toLocaleLowerCase().includes(query.value.trim().toLocaleLowerCase()))));
const availableDocuments=computed(()=>library.value.documents.filter(doc=>!filed.value.has(doc.id))),target=computed(()=>nodes.value.find(node=>node.id===targetId.value));
const parents=computed(()=>{const invalid=targetId.value?descendantIds(nodes.value,targetId.value):new Set<string>();return nodes.value.filter(node=>node.type!=='document'&&!invalid.has(node.id)).map(node=>({id:node.id,label:[...ancestors(nodes.value,node.id).reverse().map(id=>nodes.value.find(item=>item.id===id)?.title||''),node.title].join(' / ')}))});
const siblings=computed(()=>target.value?orderedChildren(nodes.value,target.value.parentId):[]),siblingIndex=computed(()=>siblings.value.findIndex(node=>node.id===targetId.value));
function expandSelected(){const selected=nodes.value.find(node=>node.documentId===props.selectedId);if(selected){const next=new Set(expanded.value);ancestors(nodes.value,selected.id).forEach(id=>next.add(id));expanded.value=next}}
function receive(value:ManualLibrary){library.value={revision:value.revision,nodes:value.nodes||[],documents:value.documents||[]};expandSelected()}
async function load(){const project=props.projectId,ticket=reads.begin(project);loading.value=true;error.value='';try{const value=await api.get(endpoint.value,ticket.signal) as unknown as ManualLibrary;if(!alive||project!==props.projectId||!reads.accept(ticket))return;receive(value);conflicted.value=false}catch(e){if(reads.accept(ticket))error.value=(e as Error).message}finally{if(reads.accept(ticket))loading.value=false}}
watch(()=>props.projectId,()=>{scope++;reads.cancel();dragged.value='';library.value={revision:0,nodes:[],documents:[]};expanded.value=new Set();editor.value=null;failedDraft.value=null;query.value='';error.value='';notice.value='';conflicted.value=false;saving.value=false;managing.value=false;void load()},{immediate:true});
watch(()=>props.refreshKey,()=>{if(!saving.value)void load()});watch(()=>props.selectedId,expandSelected);watch(managing,()=>{dragged.value=''});
onBeforeUnmount(()=>{alive=false;scope++;reads.cancel()});
function select(id:string){if(!saving.value)emit('select',id)}
function toggle(id:string){const next=new Set(expanded.value);next.has(id)?next.delete(id):next.add(id);expanded.value=next}
function treeKeydown(event:KeyboardEvent){
 const input=event.target as HTMLElement;if(!input.classList.contains('manual-open'))return;
 const tree=event.currentTarget as HTMLElement,buttons=Array.from(tree.querySelectorAll<HTMLButtonElement>('.manual-open:not(:disabled)')),index=buttons.indexOf(input as HTMLButtonElement),row=input.closest<HTMLElement>('[data-node-id]'),node=nodes.value.find(item=>item.id===row?.dataset.nodeId);if(!node)return;
 const focusNode=(id:string)=>Array.from(tree.querySelectorAll<HTMLElement>('[data-node-id]')).find(item=>item.dataset.nodeId===id)?.querySelector<HTMLButtonElement>('.manual-open')?.focus();
 if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();buttons[Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.focus()}
 else if(event.key==='Home'||event.key==='End'){event.preventDefault();buttons[event.key==='Home'?0:buttons.length-1]?.focus()}
 else if(event.key==='ArrowLeft'){event.preventDefault();if(node.type!=='document'&&expanded.value.has(node.id)&&!query.value.trim())toggle(node.id);else if(node.parentId)focusNode(node.parentId)}
 else if(event.key==='ArrowRight'&&node.type!=='document'){event.preventDefault();if(!expanded.value.has(node.id)&&!query.value.trim())toggle(node.id);else{const child=orderedChildren(filtered.value,node.id)[0];if(child)focusNode(child.id)}}
}
function wireNodes(value:ManualNode[]){return value.map(node=>({id:node.id,type:node.type,title:node.title,parentId:node.parentId,sortOrder:node.sortOrder,...(node.type==='document'?{documentId:node.documentId}:{})}))}
async function commit(next:ManualNode[],message:string):Promise<boolean>{
 if(disabled.value)return false;const invalid=validateManualTree(next);if(invalid){error.value=invalid;modalError.value=invalid;return false}
 const project=props.projectId,epoch=scope,path=endpoint.value,revision=library.value.revision;saving.value=true;error.value='';modalError.value='';notice.value='';
 try{const result=await api.post(path,{revision,nodes:wireNodes(next)}) as ManualLibrary;if(!alive||scope!==epoch||props.projectId!==project)return false;receive(result);failedDraft.value=null;notice.value=message;emit('changed');return true}
 catch(e){if(alive&&scope===epoch){failedDraft.value=next.map(node=>({...node}));conflicted.value=e instanceof ApiError&&e.status===409||(e as {status?:number}).status===409;error.value=conflicted.value?'手冊已由其他人更新。您的變更已保留，請重新讀取後核對。':(e as Error).message;modalError.value=error.value}return false}
 finally{if(alive&&scope===epoch)saving.value=false}
}
function create(type:ManualNodeType,parentId=''){if(disabled.value)return;editType.value=type;targetId.value='';name.value='';parent.value=parentId;documentId.value=availableDocuments.value[0]?.id||'';modalError.value='';editor.value='create'}
function manage(node:ManualNode){if(disabled.value)return;targetId.value=node.id;editType.value=node.type;name.value=node.title;parent.value=node.parentId||'';modalError.value='';editor.value='manage'}
async function saveEditor(){
 if(disabled.value)return;const next=nodes.value.map(node=>({...node}));
 if(editor.value==='create'){
  const document=library.value.documents.find(doc=>doc.id===documentId.value);if(editType.value==='document'&&!document){modalError.value='請選擇尚未放入手冊的文件。';return}
  const parentId=editType.value==='manual'?null:parent.value||null;
  next.push({id:crypto.randomUUID(),type:editType.value,title:editType.value==='document'?document!.title:name.value.trim(),parentId,sortOrder:orderedChildren(next,parentId).length,...(editType.value==='document'?{documentId:documentId.value}:{})});
 }else{const node=next.find(item=>item.id===targetId.value);if(!node)return;if(node.type!=='document')node.title=name.value.trim();const parentId=node.type==='manual'?null:parent.value||null;if(node.parentId!==parentId){node.parentId=parentId;node.sortOrder=orderedChildren(next,parentId).filter(item=>item.id!==node.id).length}}
 if(await commit(next,'手冊總覽已儲存')){if(parent.value)expanded.value=new Set([...expanded.value,parent.value]);editor.value=null}
}
async function move(id:string,target:string,position:DropPosition){if(disabled.value)return;try{const next=moveManualNode(nodes.value,id,target,position);if(await commit(next,'順序已儲存')){const node=next.find(item=>item.id===id);if(node?.parentId)expanded.value=new Set([...expanded.value,...ancestors(next,id)])}}catch(e){error.value=(e as Error).message;modalError.value=error.value}}
function dropped(target:string,position:DropPosition,payload:string){const source=dragged.value;dragged.value='';if(source&&source===payload&&nodes.value.some(node=>node.id===source))void move(source,target,position)}
async function step(direction:-1|1){const item=siblings.value[siblingIndex.value+direction];if(!item||!target.value)return;await move(target.value.id,item.id,direction<0?'before':'after')}
async function remove(){
 if(disabled.value||!target.value)return;const item=target.value;if(!confirm(item.type==='document'?'將這個文件入口移至回收桶？原文件與版本會保留。':'將「'+item.title+'」及其章節／文件入口移至回收桶？原文件與版本會保留。'))return;
 const project=props.projectId,epoch=scope,path=endpoint.value;saving.value=true;modalError.value='';error.value='';
 try{const result=await api.remove(path+'/'+item.id,library.value.revision) as ManualLibrary;if(!alive||scope!==epoch||project!==props.projectId)return;receive(result);editor.value=null;failedDraft.value=null;notice.value='已移至回收桶；原文件仍可從未分類清單閱讀。';emit('changed')}catch(e){if(alive&&scope===epoch){conflicted.value=(e as {status?:number}).status===409;modalError.value=(e as Error).message;error.value=modalError.value}}finally{if(alive&&scope===epoch)saving.value=false}
}
async function reload(){if(saving.value)return;editor.value=null;await load()}
</script>
<template>
 <section class="manual-sidebar" aria-label="手冊總覽">
  <header class="manual-heading"><h3>手冊總覽</h3><button class="manual-icon" aria-label="管理手冊" :disabled="readonly||loading||saving" :aria-pressed="managing" @click="managing=!managing"><Settings2 :size="16"/></button><button class="manual-icon" aria-label="重新整理手冊" :disabled="saving" @click="reload"><RefreshCw :size="14"/></button></header>
  <input v-model="query" aria-label="搜尋手冊與文件" placeholder="搜尋手冊與文件" class="manual-search"/>
  <div v-if="managing" class="manual-management"><button :disabled="disabled" @click="create('manual')"><BookPlus :size="15"/>新增手冊</button><p>拖曳可放在項目前、後或章節內；也可從「管理」調整位置。</p></div>
  <p v-if="loading" class="manual-status" role="status">載入手冊中…</p>
  <div v-if="error" class="manual-error" role="alert">{{error}}<button :disabled="saving" @click="reload">重新讀取最新</button></div><button v-if="failedDraft" class="manual-review" @click="reviewOpen=true">檢視保留的變更</button>
  <p v-if="notice" class="manual-status" role="status">{{notice}}</p>
  <ul role="tree" aria-label="手冊與章節" class="manual-tree" @keydown="treeKeydown"><ManualTreeItem v-for="node in roots" :key="node.id" :node="node" :nodes="filtered" :expanded="expanded" :selected-id="selectedId" :managing="managing" :disabled="disabled" :searching="!!query.trim()" @select="select" @toggle="toggle" @manage="manage" @drag="dragged=$event" @drop="dropped"/></ul>
  <p v-if="!loading&&!roots.length" class="manual-status">{{query||typeFilter?.trim()?'沒有符合的手冊或章節。':'尚無手冊，可開啟管理建立。'}}</p>
  <section v-if="unfiled.length" class="manual-unfiled" aria-label="未分類文件"><h4>未分類文件 <span>{{unfiled.length}}</span></h4><button v-for="document in unfiled" :key="document.id" :data-unfiled-id="document.id" class="doc-item" :class="{active:document.id===selectedId}" :disabled="saving" :aria-current="document.id===selectedId?'page':undefined" @click="select(document.id)"><span>{{document.title}}</span><small>{{document.type}} · {{document.latestVersionId?'已發布':'草稿'}}</small></button></section>
 </section>
 <Modal :open="!!editor" :title="editor==='create'?(editType==='manual'?'新增手冊':editType==='chapter'?'新增章節':'加入文件'):'管理 '+(target?.title||'項目')" :busy="saving" @close="editor=null">
  <p v-if="editor==='manage'&&target?.type==='document'" class="muted">此處管理手冊中的文件入口。原文件、版本及閱讀網址會保留。</p>
  <template v-if="editor==='create'||target">
   <label v-if="editType!=='document'">{{editType==='manual'?'手冊名稱':'章節名稱'}}<input v-model="name" maxlength="200" :disabled="saving"/></label>
   <label v-if="editType==='document'&&editor==='create'">選擇文件<select v-model="documentId" :disabled="saving"><option value="">選擇尚未分類的文件</option><option v-for="document in availableDocuments" :key="document.id" :value="document.id">{{document.title}}</option></select></label>
   <label v-if="editType!=='manual'">移動至<select v-model="parent" :disabled="saving"><option value="">選擇手冊或章節</option><option v-for="item in parents" :key="item.id" :value="item.id">{{item.label}}</option></select></label>
   <template v-if="editor==='manage'&&target">
    <div class="manual-editor-actions"><button :disabled="disabled||siblingIndex<=0" @click="step(-1)"><ArrowUp :size="15"/>上移</button><button :disabled="disabled||siblingIndex<0||siblingIndex>=siblings.length-1" @click="step(1)"><ArrowDown :size="15"/>下移</button></div>
    <div v-if="target.type!=='document'" class="manual-editor-actions"><button :disabled="disabled" @click="create('chapter',targetId)"><FolderPlus :size="15"/>新增子章節</button><button :disabled="disabled||!availableDocuments.length" @click="create('document',targetId)"><FilePlus2 :size="15"/>加入文件</button></div>
    <button class="danger" :disabled="disabled" @click="remove"><Trash2 :size="15"/>{{target.type==='document'?'回收文件入口':'回收此項與子項'}}</button>
   </template>
  </template>
  <p v-if="modalError" class="manual-error" role="alert">{{modalError}}</p><p v-if="conflicted" class="muted">關閉此視窗後可重新讀取最新配置；保留的變更可供核對。</p>
  <template #actions><button :disabled="saving" @click="editor=null">取消</button><button class="primary" :disabled="disabled" @click="saveEditor">儲存手冊配置</button></template>
 </Modal>
 <Modal :open="reviewOpen" title="保留的手冊變更" @close="reviewOpen=false"><p>以下為未成功儲存的配置，重新讀取不會自動套用或覆蓋他人的更新。</p><ul class="manual-retained"><li v-for="node in failedDraft||[]" :key="node.id">{{[...ancestors(failedDraft||[],node.id).reverse().map(id=>failedDraft?.find(item=>item.id===id)?.title),node.title].join(' / ')}}</li></ul></Modal>
</template>
