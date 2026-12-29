<script setup lang="ts">
import {computed,ref} from 'vue';
import {BookOpen,ChevronDown,ChevronRight,FileText,Folder,GripVertical,MoreHorizontal} from '@lucide/vue';
import {orderedChildren,type ManualNode,type DropPosition} from '../state/manuals';
const props=defineProps<{node:ManualNode;nodes:ManualNode[];expanded:Set<string>;selectedId?:string|null;managing:boolean;disabled:boolean;searching:boolean;depth?:number}>();
const emit=defineEmits<{select:[id:string];toggle:[id:string];manage:[node:ManualNode];drag:[id:string];drop:[targetId:string,position:DropPosition,sourceId:string]}>();
const children=computed(()=>orderedChildren(props.nodes,props.node.id)),open=computed(()=>props.searching||props.expanded.has(props.node.id)),isSelected=computed(()=>props.node.type==='document'&&Boolean(props.selectedId)&&props.node.documentId===props.selectedId);
const dropPosition=ref<DropPosition|null>(null);
function dragging(event:DragEvent){if(!props.managing||props.disabled)return event.preventDefault();event.dataTransfer?.setData('application/x-docharbor-manual-node',props.node.id);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';emit('drag',props.node.id)}
function over(event:DragEvent){if(!props.managing||props.disabled||!event.dataTransfer?.types.includes('application/x-docharbor-manual-node')){dropPosition.value=null;return}event.preventDefault();const rect=(event.currentTarget as HTMLElement).getBoundingClientRect(),ratio=(event.clientY-rect.top)/rect.height;dropPosition.value=props.node.type==='document'?(ratio<.5?'before':'after'):(ratio<.25?'before':ratio>.75?'after':'inside');if(event.dataTransfer)event.dataTransfer.dropEffect='move'}
function drop(event:DragEvent){event.preventDefault();event.stopPropagation();const source=event.dataTransfer?.getData('application/x-docharbor-manual-node');if(props.managing&&!props.disabled&&source&&event.dataTransfer?.types.includes('application/x-docharbor-manual-node'))emit('drop',props.node.id,dropPosition.value||'inside',source);dropPosition.value=null}
</script>
<template>
 <li role="treeitem" :aria-level="(depth||0)+1" :aria-expanded="node.type==='document'?undefined:open" :aria-selected="isSelected" :data-node-id="node.id" class="manual-tree-item">
  <div class="manual-row" :class="{'selected':isSelected,'drop-before':dropPosition==='before','drop-after':dropPosition==='after','drop-inside':dropPosition==='inside'}" :draggable="managing&&!disabled" @dragstart.stop="dragging" @dragover.stop="over" @dragleave.self="dropPosition=null" @dragend="dropPosition=null;emit('drag','')" @drop="drop">
   <GripVertical v-if="managing" :size="13" class="manual-grip" aria-hidden="true"/>
   <button v-if="node.type!=='document'" class="manual-toggle" :aria-label="(open?'收合':'展開')+' '+node.title" @click="emit('toggle',node.id)"><ChevronDown v-if="open" :size="13"/><ChevronRight v-else :size="13"/></button>
   <span v-else class="manual-indent"/>
   <button class="manual-open" :disabled="node.type==='document'&&node.available===false" :aria-current="isSelected?'page':undefined" :title="node.available===false?node.title+'（文件不可用）':node.title" @click="node.type==='document'?emit('select',node.documentId!):emit('toggle',node.id)">
    <BookOpen v-if="node.type==='manual'" :size="15"/><Folder v-else-if="node.type==='chapter'" :size="14"/><FileText v-else :size="14"/><span>{{node.title}}<small v-if="node.available===false">文件不可用</small></span>
   </button>
   <button v-if="managing" class="manual-more" :disabled="disabled" :aria-label="'管理 '+node.title" @click="emit('manage',node)"><MoreHorizontal :size="15"/></button>
  </div>
  <ul v-if="node.type!=='document'&&open" role="group" class="manual-children" :style="(depth||0)>=4?{marginLeft:'0',paddingLeft:'0'}:undefined"><ManualTreeItem v-for="child in children" :key="child.id" :node="child" :nodes="nodes" :expanded="expanded" :selected-id="selectedId" :managing="managing" :disabled="disabled" :searching="searching" :depth="(depth||0)+1" @select="emit('select',$event)" @toggle="emit('toggle',$event)" @manage="emit('manage',$event)" @drag="emit('drag',$event)" @drop="(target,position,source)=>emit('drop',target,position,source)"/><li v-if="!children.length" class="manual-empty-branch">尚無章節或文件</li></ul>
 </li>
</template>
