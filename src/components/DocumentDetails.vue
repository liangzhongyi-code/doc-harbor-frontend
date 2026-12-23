<script setup lang="ts">
import {computed,ref} from 'vue';
import type {Analysis,Entity,HarborDocument,Version} from '../api/types';
const props=defineProps<{
 document:HarborDocument|null;version:Version|null;analysis:Analysis|null;comments:Entity[];
 editing:boolean;busy:boolean;archived:boolean;projectArchived:boolean;requirementMode:boolean;
 original:boolean;baseLabel:string;draftVersion:Version|null;
}>();
const emit=defineEmits<{action:[action:'edit'|'upload'|'original'|'ai'|'archive'|'remove'|'restore'];version:[version:Version];jump:[id:string]}>();
const tab=ref<'contents'|'comments'>('contents');
const versions=computed(()=>{
 const items=props.document?.versions||[];
 return props.draftVersion&&!items.some(item=>item.id===props.draftVersion!.id)?[props.draftVersion,...items]:items;
});
const drafts=computed(()=>versions.value.filter(version=>version.status!=='published'));
const formats:Record<string,string>={html:'HTML',text:'TXT',markdown:'Markdown',richtext:'富文字'};
const format=computed(()=>props.version?formats[props.version.sourceFormat||'html']||'未知格式':'尚無版本');
const timestamp=computed(()=>{
 const raw=props.version?.updatedAt||props.document?.updatedAt;if(!raw)return '尚無紀錄';
 const date=new Date(raw);return Number.isFinite(date.getTime())?date.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'尚無紀錄';
});
</script>
<template><div class="document-details">
 <section class="document-metadata" aria-label="文件詳細資訊"><h3>詳細資訊</h3><dl><dt>分類</dt><dd>{{document?.type||'尚未選擇'}}</dd><dt>格式</dt><dd>{{format}}</dd><dt>版本</dt><dd>{{version?.number?'第 '+version.number+' 版':version?'草稿':'尚無版本'}}<span v-if="version" class="badge" :class="version.status==='published'?'tone-success':'tone-warning'">{{version.status==='published'?'已發布':'待發布'}}</span></dd><dt>更新時間</dt><dd>{{timestamp}}</dd></dl></section>
 <template v-if="editing"><section class="draft-snapshots" aria-label="草稿快照"><h3>草稿快照</h3><p class="editing-base">編輯基準：{{baseLabel}}</p><p class="muted">先儲存目前輸入，再結束編輯以檢視其他快照。</p><button v-for="snapshot in drafts" :key="snapshot.id" class="doc-item" :class="{active:snapshot.id===draftVersion?.id}" disabled><span>已儲存草稿</span><small>{{snapshot.summary||snapshot.originalFilename||'未填寫版本說明'}}</small></button><p v-if="!drafts.length" class="muted">尚無已儲存草稿快照。</p></section></template>
 <template v-else><section class="document-navigation"><nav class="detail-tabs" aria-label="文件資訊切換"><button :class="{active:tab==='contents'}" :aria-pressed="tab==='contents'" @click="tab='contents'">目錄</button><button :class="{active:tab==='comments'}" :aria-pressed="tab==='comments'" @click="tab='comments'">留言（{{comments.length}}）</button></nav><div v-if="tab==='contents'" class="toc"><a v-for="heading in analysis?.headings||[]" :key="heading.id" :href="'#'+heading.id" :style="{paddingLeft:(heading.level-1)*8+'px'}" @click.prevent="emit('jump',heading.id)">{{heading.text}}</a><p v-if="!analysis?.headings.length" class="muted">沒有標題目錄</p></div><div v-else class="detail-comments"><a v-for="comment in comments" :key="comment.id" :href="'#comment-'+comment.id" @click.prevent="emit('jump','comment-'+comment.id)">{{comment.body}}</a><p v-if="!comments.length" class="muted">尚無留言。</p><button v-if="document&&version" @click="emit('jump','document-discussion')">前往版本討論</button></div></section></template>
 <section v-if="document&&version&&!editing" class="detail-actions" aria-label="文件動作"><h3>動作</h3><button v-if="version.sourceFormat!=='html'" class="primary" :disabled="archived||busy" @click="emit('action','edit')">編輯頁面</button><button :disabled="archived||busy" @click="emit('action','upload')">匯入新版本</button><button v-if="!version.sourceFormat||version.sourceFormat==='html'" @click="emit('action','original')">{{original?'標準閱讀':'原貌預覽'}}</button><button :disabled="archived||busy" @click="emit('action','ai')">AI 初步檢查</button><div v-if="!requirementMode" class="detail-management"><button :disabled="projectArchived||busy" @click="emit('action','archive')">封存文件</button><button class="quiet danger" :disabled="archived||busy" @click="emit('action','remove')">回收</button></div></section>
 <section v-if="versions.length" class="document-versions"><h3>{{editing?'已發布版本':'版本紀錄'}}</h3><template v-for="item in versions" :key="item.id"><button v-if="!editing||item.status==='published'" class="doc-item" :class="{active:item.id===version?.id}" :disabled="editing||busy" @click="emit('version',item)"><span>{{item.number?'v'+item.number:'草稿'}} · {{item.status==='published'?'已發布':'待發布'}}</span><small>{{item.summary||item.originalFilename}}</small></button></template><button v-if="version?.status==='published'&&version.id!==document?.latestVersionId" :disabled="archived||editing||busy" @click="emit('action','restore')">以此版本還原</button></section>
</div></template>
