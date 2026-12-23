<script lang="ts">
import {defineComponent,h,type PropType,type VNodeChild} from 'vue';
import type {ReadingNode} from '../api/types';
import {safeUrl,palette,editorColorDisplay} from '../state/workspace';
function svgAspect(svg:string):string{
 const values=svg.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1].trim().split(/[\s,]+/).map(Number);
 return values?.length===4&&values.every(Number.isFinite)&&values[2]>0&&values[3]>0&&values[2]<=10000000&&values[3]<=10000000?`${values[2]} / ${values[3]}`:'4 / 3';
}
function isolatedFigure(svg:string):string{
 return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><style>html,body{margin:0;width:100%;height:100%;overflow:auto;background:#fff;color:#17202d}body{display:grid;place-items:center}svg{display:block;max-width:100%;max-height:100vh;width:100%;height:auto}</style></head><body>${svg}</body></html>`;
}
function renderNode(n:ReadingNode,index:number):VNodeChild{
 const children=n.children?.map(renderNode)||[n.text||''];const attrs:any={key:index};if(n.id)attrs.id=n.id;if(['left','center','right','justify'].includes(n.textAlign||''))attrs.style={textAlign:n.textAlign};
 if(n.type==='text'){
  let value:VNodeChild=n.text||'';const m=n.marks||{};
  if(m.code)value=h('code',{},[value]);if(m.bold||n.emphasis==='strong')value=h('strong',{},[value]);if(m.italic||n.emphasis==='em')value=h('em',{},[value]);if(m.underline)value=h('u',{},[value]);if(m.strike)value=h('s',{},[value]);if(m.color&&palette.includes(m.color))value=h('span',{style:{color:editorColorDisplay(m.color)}},[value]);const href=m.href&&safeUrl(m.href,'link');if(href)value=h('a',{href,target:'_blank',rel:'noopener noreferrer',referrerpolicy:'no-referrer'},[value]);return value;
 }
 switch(n.type){
  case 'heading':return h('h'+Math.min(6,Math.max(1,n.level||2)),attrs,children);
  case 'paragraph':return h('p',attrs,children);
  case 'blockquote':return h('blockquote',attrs,children);
  case 'list':return h(n.ordered?'ol':'ul',{...attrs,start:n.start,reversed:n.reversed,type:n.listType},(n.children||[]).map((x,i)=>h('li',{key:i,value:x.value},[renderNode(x,i)])));
  case 'code':return h('pre',attrs,[h('code',{},n.text||'')]);
  case 'image':{const src=n.src&&safeUrl(n.src,'image');return src?h('img',{...attrs,src,alt:n.alt||'',loading:'lazy',referrerpolicy:'no-referrer'}):h('span',{class:'muted'},'[圖片無法顯示]')}
  case 'table':{const rows=n.cells||n.rows?.map(r=>r.map(text=>[{type:'text',text}]))||[];return h('div',{class:'table-scroll'},[h('table',attrs,[h('tbody',{},rows.map((row,i)=>h('tr',{key:i},row.map((cell,j)=>h(n.headers?.[i]?.[j]?'th':'td',{key:j,colspan:Math.max(1,Math.min(100,n.cellAttrs?.[i]?.[j]?.colspan||1)),rowspan:Math.max(1,Math.min(100,n.cellAttrs?.[i]?.[j]?.rowspan||1))},cell.map(renderNode))))))])])}
  case 'figure':return n.html?h('figure',attrs,[h('iframe',{title:n.text||'安全圖形預覽',sandbox:'',srcdoc:isolatedFigure(n.html),referrerpolicy:'no-referrer',loading:'lazy',style:{width:'100%',height:'auto',minHeight:'160px',maxHeight:'640px',aspectRatio:svgAspect(n.html),border:'1px solid var(--line)',borderRadius:'4px'}}),n.text?h('figcaption',{class:'muted'},n.text):null]):h('figure',attrs,[...children,h('small',{class:'muted'},'此圖形無法以標準格式顯示，可切換原貌預覽。')]);
  default:return h('span',attrs,children);
 }
}
export default defineComponent({name:'ReadingContent',props:{nodes:{type:Array as PropType<ReadingNode[]>,required:true}},setup(props){return()=>h('div',{class:'reading-content'},props.nodes.map(renderNode))}});
</script>
