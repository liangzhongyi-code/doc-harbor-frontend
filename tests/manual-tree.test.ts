import {describe,it,expect} from 'vitest';
import {ancestors,filterManualNodes,moveManualNode,orderedChildren,validateManualTree,type ManualNode} from '../src/state/manuals';
const tree=():ManualNode[]=>[
 {id:'m1',type:'manual',title:'開發手冊',parentId:null,sortOrder:0},
 {id:'m2',type:'manual',title:'維運手冊',parentId:null,sortOrder:1},
 {id:'c1',type:'chapter',title:'開始',parentId:'m1',sortOrder:0},
 {id:'c2',type:'chapter',title:'部署',parentId:'c1',sortOrder:0},
 {id:'d1',type:'document',title:'安裝說明',documentId:'doc1',parentId:'c2',sortOrder:0},
 {id:'d2',type:'document',title:'API 規則',documentId:'doc2',parentId:'m1',sortOrder:1}
];
describe('手冊導航樹',()=>{
 it('搜尋保留文件祖先，不顯示無關手冊',()=>{const nodes=tree();expect(filterManualNodes(nodes,'安裝').map(x=>x.id)).toEqual(['m1','c1','c2','d1']);expect(ancestors(nodes,'d1')).toEqual(['c2','c1','m1'])});
 it('同層前後拖曳只重排兄弟並保持深層子樹',()=>{const nodes=tree(),next=moveManualNode(nodes,'d2','c1','before');expect(orderedChildren(next,'m1').map(x=>x.id)).toEqual(['d2','c1']);expect(next.find(x=>x.id==='d1')?.parentId).toBe('c2');expect(nodes.find(x=>x.id==='d2')?.sortOrder).toBe(1)});
 it('跨手冊移動章節時保留文件與後代',()=>{const next=moveManualNode(tree(),'c1','m2','inside');expect(next.find(x=>x.id==='c1')?.parentId).toBe('m2');expect(ancestors(next,'d1')).toEqual(['c2','c1','m2']);expect(validateManualTree(next)).toBe('')});
 it('拒絕循環、把手冊放進章節、文件作父層與文件放根節點',()=>{for(const args of [['c1','c2','inside'],['m1','c2','inside'],['c1','d1','inside'],['d1','m2','after']] as const)expect(()=>moveManualNode(tree(),args[0],args[1],args[2])).toThrow()});
 it('拒絕重複文件、遺失父層及超過16層',()=>{expect(validateManualTree([...tree(),{id:'d3',type:'document',title:'重複',parentId:'m2',sortOrder:0,documentId:'doc1'}])).toContain('重複');expect(validateManualTree(tree().map(x=>x.id==='c1'?{...x,parentId:'missing'}:x))).not.toBe('');const nodes:ManualNode[]=[{id:'root',type:'manual',title:'root',parentId:null,sortOrder:0}];for(let i=0;i<16;i++)nodes.push({id:'depth'+i,type:'chapter',title:'深層',parentId:i?'depth'+(i-1):'root',sortOrder:0});expect(validateManualTree(nodes)).toContain('16')});
 it('相同排序值以id穩定排序，搜尋章節也顯示其後代',()=>{expect(orderedChildren([{id:'b',type:'manual',title:'b',parentId:null,sortOrder:0},{id:'a',type:'manual',title:'a',parentId:null,sortOrder:0}],null).map(x=>x.id)).toEqual(['a','b']);expect(filterManualNodes(tree(),'開始').map(x=>x.id)).toEqual(['m1','c1','c2','d1'])});
});
