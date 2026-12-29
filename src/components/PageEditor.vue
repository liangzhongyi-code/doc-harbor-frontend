<script setup lang="ts">
import {api} from '../api/client';
import {useAppStore} from '../stores/app';
import {watch,onBeforeUnmount,computed,ref} from 'vue';
import {useEditor,EditorContent} from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import {TableKit} from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import {TextStyle,Color} from '@tiptap/extension-text-style';
import {Bold,Italic,Underline,Strikethrough,List,ListOrdered,Link,Code,Table,Undo,Redo,AlignLeft,AlignCenter,AlignRight,ImagePlus,Palette} from '@lucide/vue';
import {palette,safeUrl,editorColorDisplay,parseEditorColor} from '../state/workspace';
const props=defineProps<{modelValue:any;disabled?:boolean;projectId:string;sessionKey?:number}>();
const emit=defineEmits<{'update:modelValue':[any];change:[];attachment:[string];uploading:[boolean]}>();
const app=useAppStore(),uploadError=ref(''),uploading=ref(false),imageInput=ref<HTMLInputElement>(),colorMenu=ref<HTMLDetailsElement>();
const linkInput=ref(''),showLink=ref(false);
let applying=false,alive=true,uploadRequest=0;
function setUploading(value:boolean){uploading.value=value;emit('uploading',value)}
watch(()=>[props.projectId,props.sessionKey],()=>{uploadRequest++;setUploading(false);uploadError.value='';showLink.value=false;linkInput.value='';if(colorMenu.value)colorMenu.value.open=false});
const HarborImage=Image.extend({addAttributes(){return{src:{default:null},alt:{default:null},title:{default:null},attachmentId:{default:null}}}});
const HarborColor=Color.extend({addGlobalAttributes(){return[{types:this.options.types,attributes:{color:{
 default:null,
 parseHTML:(element:HTMLElement)=>parseEditorColor(element.getAttribute('data-harbor-color'))||parseEditorColor(element.style.color),
 renderHTML:(attributes:Record<string,any>)=>palette.includes(attributes.color)?{'data-harbor-color':attributes.color,style:'color: '+editorColorDisplay(attributes.color)}:{}
}}}]}});
const editor=useEditor({content:props.modelValue?.document||props.modelValue||{type:'doc',content:[{type:'paragraph'}]},extensions:[StarterKit.configure({link:{openOnClick:false,protocols:['https']}}),TableKit,HarborImage,TextAlign.configure({types:['heading','paragraph']}),TextStyle,HarborColor],editable:!props.disabled,onUpdate:({editor})=>{if(!applying){emit('update:modelValue',{schemaVersion:1,document:editor.getJSON()});emit('change')}}});
watch(()=>props.disabled,v=>{editor.value?.setEditable(!v,false);if(v){showLink.value=false;if(colorMenu.value)colorMenu.value.open=false}});
watch(()=>props.modelValue,value=>{if(!editor.value)return;const json=value?.document||value;if(JSON.stringify(json)!==JSON.stringify(editor.value.getJSON())){applying=true;editor.value.commands.setContent(json||{type:'doc',content:[{type:'paragraph'}]},{emitUpdate:false});applying=false}});
onBeforeUnmount(()=>{alive=false;uploadRequest++;editor.value?.destroy()});
async function uploadImage(event:Event){
 const input=event.target as HTMLInputElement,file=input.files?.[0];
 if(!file||uploading.value||props.disabled)return;
 uploadError.value='';
 if(file.size>(app.me?.config.maxAttachmentBytes||10485760)){uploadError.value='圖片超過部署允許容量。';input.value='';return}
 const request=++uploadRequest,session=props.sessionKey,project=props.projectId;setUploading(true);
 try{
  const form=new FormData();form.set('file',file);const a=await api.post('/projects/'+project+'/attachments',form);
  if(!alive||request!==uploadRequest||session!==props.sessionKey||project!==props.projectId)return;
  emit('attachment',a.id);editor.value?.chain().focus().insertContent({type:'image',attrs:{src:'/api/attachments/'+a.id+'/content',attachmentId:a.id,alt:file.name}}).run();
 }catch(e){if(alive&&request===uploadRequest)uploadError.value=(e as Error).message}
 finally{if(alive&&request===uploadRequest)setUploading(false);input.value=''}
}
function setLink(){if(props.disabled)return;const href=safeUrl(linkInput.value);if(href){editor.value?.chain().focus().setLink({href}).run();showLink.value=false}}
function removeLink(){if(props.disabled)return;editor.value?.chain().focus().unsetLink().run();showLink.value=false}
const canLink=computed(()=>!!safeUrl(linkInput.value));
const paragraphStyle=computed(()=>{for(const level of [1,2,3])if(editor.value?.isActive('heading',{level}))return String(level);return 'p'});
function setParagraphStyle(event:Event){if(props.disabled)return;const value=(event.target as HTMLSelectElement).value;const chain=editor.value?.chain().focus();if(value==='p')chain?.setParagraph().run();else if(['1','2','3'].includes(value))chain?.setHeading({level:Number(value) as 1|2|3}).run()}
const colorNames=['正文','次要文字','藍色','紅色','黃色','綠色'];
function setColor(color:string|null){if(props.disabled)return;if(color)editor.value?.chain().focus().setColor(color).run();else editor.value?.chain().focus().unsetColor().run();if(colorMenu.value)colorMenu.value.open=false}
</script>
<template>
 <div v-if="editor" class="page-editor">
  <div class="editor-shell">
   <div class="editor-toolbar" role="toolbar" aria-label="富文字格式">
    <button type="button" title="復原" aria-label="復原" :disabled="disabled||!editor.can().undo()" @click="editor.chain().focus().undo().run()"><Undo :size="16" aria-hidden="true"/></button>
    <button type="button" title="重做" aria-label="重做" :disabled="disabled||!editor.can().redo()" @click="editor.chain().focus().redo().run()"><Redo :size="16" aria-hidden="true"/></button>
    <select :value="paragraphStyle" aria-label="段落樣式" :disabled="disabled" @change="setParagraphStyle"><option value="p">段落</option><option value="1">標題 1</option><option value="2">標題 2</option><option value="3">標題 3</option></select>
    <button type="button" title="粗體" aria-label="粗體" :class="{'is-active':editor.isActive('bold')}" :aria-pressed="editor.isActive('bold')" :disabled="disabled" @click="editor.chain().focus().toggleBold().run()"><Bold :size="16" aria-hidden="true"/></button>
    <button type="button" title="斜體" aria-label="斜體" :class="{'is-active':editor.isActive('italic')}" :aria-pressed="editor.isActive('italic')" :disabled="disabled" @click="editor.chain().focus().toggleItalic().run()"><Italic :size="16" aria-hidden="true"/></button>
    <button type="button" title="底線" aria-label="底線" :class="{'is-active':editor.isActive('underline')}" :aria-pressed="editor.isActive('underline')" :disabled="disabled" @click="editor.chain().focus().toggleUnderline().run()"><Underline :size="16" aria-hidden="true"/></button>
    <button type="button" title="刪除線" aria-label="刪除線" :class="{'is-active':editor.isActive('strike')}" :aria-pressed="editor.isActive('strike')" :disabled="disabled" @click="editor.chain().focus().toggleStrike().run()"><Strikethrough :size="16" aria-hidden="true"/></button>
    <details ref="colorMenu" class="editor-colors" @toggle="disabled&&colorMenu&&(colorMenu.open=false)">
     <summary title="文字色彩" aria-label="文字色彩" :aria-disabled="disabled" @click="disabled&&$event.preventDefault()"><Palette :size="16" aria-hidden="true"/></summary>
     <div class="color-palette" role="group" aria-label="選擇文字色彩">
      <button type="button" class="automatic-color" title="自動文字色彩" :disabled="disabled" :aria-pressed="!editor.getAttributes('textStyle').color" @click="setColor(null)">自動文字</button>
      <button v-for="(color,index) in palette" :key="color" type="button" class="color-swatch" :class="{'is-active':editor.isActive('textStyle',{color})}" :title="colorNames[index]+' '+color" :aria-label="colorNames[index]+' '+color" :aria-pressed="editor.isActive('textStyle',{color})" :disabled="disabled" @click="setColor(color)"><span :style="{backgroundColor:editorColorDisplay(color)}" aria-hidden="true"/></button>
     </div>
    </details>
    <button type="button" title="靠左" aria-label="靠左對齊" :class="{'is-active':editor.isActive({textAlign:'left'})}" :aria-pressed="editor.isActive({textAlign:'left'})" :disabled="disabled" @click="editor.chain().focus().setTextAlign('left').run()"><AlignLeft :size="16" aria-hidden="true"/></button>
    <button type="button" title="置中" aria-label="置中對齊" :class="{'is-active':editor.isActive({textAlign:'center'})}" :aria-pressed="editor.isActive({textAlign:'center'})" :disabled="disabled" @click="editor.chain().focus().setTextAlign('center').run()"><AlignCenter :size="16" aria-hidden="true"/></button>
    <button type="button" title="靠右" aria-label="靠右對齊" :class="{'is-active':editor.isActive({textAlign:'right'})}" :aria-pressed="editor.isActive({textAlign:'right'})" :disabled="disabled" @click="editor.chain().focus().setTextAlign('right').run()"><AlignRight :size="16" aria-hidden="true"/></button>
    <button type="button" title="項目清單" aria-label="項目清單" :class="{'is-active':editor.isActive('bulletList')}" :aria-pressed="editor.isActive('bulletList')" :disabled="disabled" @click="editor.chain().focus().toggleBulletList().run()"><List :size="16" aria-hidden="true"/></button>
    <button type="button" title="編號清單" aria-label="編號清單" :class="{'is-active':editor.isActive('orderedList')}" :aria-pressed="editor.isActive('orderedList')" :disabled="disabled" @click="editor.chain().focus().toggleOrderedList().run()"><ListOrdered :size="16" aria-hidden="true"/></button>
    <button type="button" title="插入表格" aria-label="插入表格" :class="{'is-active':editor.isActive('table')}" :disabled="disabled" @click="editor.chain().focus().insertTable({rows:3,cols:3,withHeaderRow:true}).run()"><Table :size="16" aria-hidden="true"/></button>
    <button type="button" title="移除表格" :disabled="disabled||!editor.isActive('table')" @click="editor.chain().focus().deleteTable().run()">刪表</button>
    <button type="button" title="程式碼" aria-label="程式碼區塊" :class="{'is-active':editor.isActive('codeBlock')}" :aria-pressed="editor.isActive('codeBlock')" :disabled="disabled" @click="editor.chain().focus().toggleCodeBlock().run()"><Code :size="16" aria-hidden="true"/></button>
    <button type="button" title="設定連結" aria-label="設定連結" :class="{'is-active':showLink||editor.isActive('link')}" :aria-expanded="showLink" :disabled="disabled" @click="linkInput=editor.getAttributes('link').href||'';showLink=!showLink"><Link :size="16" aria-hidden="true"/></button>
    <button type="button" title="插入本地圖片" aria-label="插入本地圖片" :disabled="disabled||uploading" :aria-busy="uploading" @click="imageInput?.click()"><ImagePlus :size="16" aria-hidden="true"/></button>
   </div>
   <div v-if="showLink" class="editor-link">
    <input v-model="linkInput" placeholder="https://…" aria-label="連結網址" :disabled="disabled" @keydown.enter.prevent="setLink"/>
    <button type="button" :disabled="disabled||!canLink" @click="setLink">設定</button><button type="button" :disabled="disabled" @click="removeLink">移除連結</button>
    <small v-if="linkInput.trim()&&!canLink" class="danger">請輸入不含帳密的 https:// 網址</small>
   </div>
   <EditorContent :editor="editor"/>
  </div>
  <input ref="imageInput" class="editor-file-input" type="file" accept="image/png,image/jpeg,image/gif,image/webp" :disabled="disabled||uploading" aria-label="選擇本地圖片" @change="uploadImage"/>
  <p v-if="uploading" class="muted editor-status" role="status">圖片上傳中…</p>
  <p v-if="uploadError" class="error" role="alert">{{uploadError}}</p>
 </div>
</template>
