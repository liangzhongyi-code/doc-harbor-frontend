export interface RequestTicket{scope:string;sequence:number;signal:AbortSignal}
export class LatestRequest{
 private sequence=0;private controller:AbortController|null=null;
 begin(scope:string):RequestTicket{this.cancel();this.controller=new AbortController();return{scope,sequence:this.sequence,signal:this.controller.signal}}
 accept(token:RequestTicket){return token.sequence===this.sequence&&!token.signal.aborted}
 cancel(){this.controller?.abort();this.sequence++}
}
export const scopeKey=(project:string,requirement?:string|null)=>JSON.stringify([project,requirement||null]);
export function parseLegacyLocation(query:string){const p=new URLSearchParams(query);return{projectId:p.get('p'),requirementId:p.get('r'),documentId:p.get('d'),versionId:p.get('v'),commentId:p.get('c')}}
export interface EditorState{content:any;baseLatestVersionId:string|null;dirty:boolean;saving:boolean;versionId:string|null}
export const editableState=(content:unknown,base:string|null):EditorState=>({content,baseLatestVersionId:base,dirty:false,saving:false,versionId:null});
export const canPublish=(state:EditorState)=>Boolean(state.versionId)&&!state.dirty&&!state.saving;
export function safeUrl(value:string,kind:'link'|'image'='link'):string|null{
 if(kind==='image'){
  if(/^\/api\/attachments\/[a-zA-Z0-9_-]+\/content$/.test(value))return value;
  if(/^data:image\/(png|jpeg|gif|webp);base64,[a-zA-Z0-9+/=\s]+$/i.test(value))return value;
  return null;
 }
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null}catch{return null}
}
export function safeHttpUrl(value?:string|null):string|null{
 if(!value||typeof value!=='string')return null;
 const trimmed=value.trim();
 if(!trimmed||/[\u0000-\u0020]/.test(trimmed))return null;
 try{const url=new URL(trimmed);return (url.protocol==='http:'||url.protocol==='https:')&&!url.username&&!url.password?url.href:null}catch{return null}
}
export const palette=['#e6eaf0','#96a0b0','#5c8df6','#e06c75','#d6b86a','#75b798'];
const colorTokens:Record<string,string>={'#e6eaf0':'text','#96a0b0':'muted','#5c8df6':'blue','#e06c75':'red','#d6b86a':'yellow','#75b798':'green'};
export function editorColorDisplay(color:string):string{return colorTokens[color]?`var(--rich-text-${colorTokens[color]},${color})`:'inherit'}
export function parseEditorColor(value:string|null):string|null{
 if(!value)return null;
 const normalized=value.trim().toLowerCase();
 if(palette.includes(normalized))return normalized;
 const rgb=normalized.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
 if(rgb){const parts=rgb.slice(1).map(Number);if(parts.every(part=>part<=255)){const hex='#'+parts.map(part=>part.toString(16).padStart(2,'0')).join('');if(palette.includes(hex))return hex}}
 const compact=normalized.replace(/\s*,\s*/g,',');
 return palette.find(color=>editorColorDisplay(color)===compact)||null;
}
export function allowedWorkspace(value:string,origins:string[]):string|null{try{if(/[\u0000-\u0020]/.test(value))return null;const url=new URL(value);const sensitive=[...url.searchParams.keys()].some(k=>/token|password|secret|authorization|api.?key/i.test(k));return url.protocol==='https:'&&!url.username&&!url.password&&!sensitive&&!/token|password|secret|authorization/i.test(url.hash)&&origins.includes(url.origin)?url.href:null}catch{return null}}
