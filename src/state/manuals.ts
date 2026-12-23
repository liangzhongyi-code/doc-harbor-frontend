export type ManualNodeType='manual'|'chapter'|'document';
export interface ManualNode{id:string;type:ManualNodeType;title:string;parentId:string|null;sortOrder:number;documentId?:string;available?:boolean}
export interface ManualDocument{id:string;title:string;type:string;latestVersionId?:string|null}
export interface ManualLibrary{revision:number;nodes:ManualNode[];documents:ManualDocument[]}
export type DropPosition='before'|'inside'|'after';
export function orderedChildren(nodes:ManualNode[],parentId:string|null):ManualNode[]{return nodes.filter(node=>node.parentId===parentId).sort((a,b)=>a.sortOrder-b.sortOrder||a.id.localeCompare(b.id))}
export function ancestors(nodes:ManualNode[],id:string):string[]{const index=new Map(nodes.map(node=>[node.id,node])),result:string[]=[],seen=new Set([id]);let parent=index.get(id)?.parentId;while(parent&&!seen.has(parent)){result.push(parent);seen.add(parent);parent=index.get(parent)?.parentId}return result}
export function descendantIds(nodes:ManualNode[],id:string):Set<string>{const result=new Set<string>([id]);let changed=true;while(changed){changed=false;for(const node of nodes)if(node.parentId&&result.has(node.parentId)&&!result.has(node.id)){result.add(node.id);changed=true}}return result}
export function validateManualTree(nodes:ManualNode[]):string{
 if(nodes.length>5000)return '手冊總覽最多 5000 個節點。';
 const ids=new Set<string>(),documents=new Set<string>(),index=new Map(nodes.map(node=>[node.id,node]));
 for(const node of nodes){
  if(ids.has(node.id))return '節點識別碼重複。';ids.add(node.id);
  if(!node.title.trim()||node.title.length>200)return '名稱須為 1 至 200 字。';
  if(node.type==='manual'&&node.parentId!==null)return '手冊必須放在最上層。';
  if(node.type!=='manual'&&!node.parentId)return '章節及文件必須放在手冊或章節下。';
  if(node.parentId){const parent=index.get(node.parentId);if(!parent||parent.type==='document')return '父層必須是有效手冊或章節。'}
  if(node.type==='document'){if(!node.documentId)return '請選擇文件。';if(documents.has(node.documentId))return '同一文件不能重複放入手冊。';documents.add(node.documentId)}
  const seen=new Set<string>([node.id]);let parent=node.parentId,depth=1;while(parent){if(seen.has(parent))return '不能將章節移入自己或自己的子章節。';seen.add(parent);depth++;if(depth>16)return '手冊層級最多 16 層。';parent=index.get(parent)?.parentId||null}
 }
 return '';
}
export function filterManualNodes(nodes:ManualNode[],query:string):ManualNode[]{const q=query.trim().toLocaleLowerCase();if(!q)return nodes;const keep=new Set<string>();for(const node of nodes)if(node.title.toLocaleLowerCase().includes(q)){keep.add(node.id);ancestors(nodes,node.id).forEach(id=>keep.add(id));if(node.type!=='document')descendantIds(nodes,node.id).forEach(id=>keep.add(id))}return nodes.filter(node=>keep.has(node.id))}
export function moveManualNode(nodes:ManualNode[],id:string,targetId:string,position:DropPosition):ManualNode[]{
 const next=nodes.map(node=>({...node})),node=next.find(value=>value.id===id),target=next.find(value=>value.id===targetId);if(!node||!target)throw Error('找不到移動項目。');if(node.id===target.id)throw Error('請選擇其他位置。');
 if(position==='inside'&&target.type==='document')throw Error('文件不能作為父層。');
 const oldParent=node.parentId;node.parentId=position==='inside'?target.id:target.parentId;
 const siblings=orderedChildren(next,node.parentId).filter(value=>value.id!==node.id);const at=position==='inside'?siblings.length:siblings.findIndex(value=>value.id===target.id)+(position==='after'?1:0);siblings.splice(at,0,node);siblings.forEach((value,index)=>value.sortOrder=index);
 if(oldParent!==node.parentId)orderedChildren(next,oldParent).forEach((value,index)=>value.sortOrder=index);
 const error=validateManualTree(next);if(error)throw Error(error);return next;
}
