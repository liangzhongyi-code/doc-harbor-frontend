import type { Me, Person, Project, Page, Requirement, HarborDocument, Version, VersionContent, Draft, Entity } from './types';
export class ApiError extends Error{constructor(public status:number,public code:string,message:string,public details?:unknown){super(message)}}
let csrfToken='';let actorPersonId:string|null=null;
let clientId:string;
try{clientId=localStorage.getItem('doc-harbor-client-id')||crypto.randomUUID();localStorage.setItem('doc-harbor-client-id',clientId)}catch{clientId=crypto.randomUUID()}
export function selectActor(id:string|null){actorPersonId=id}
export function operationKey(){return crypto.randomUUID()}
export async function request<T>(path:string,options:{method?:string;body?:unknown;signal?:AbortSignal;key?:string}={}):Promise<T>{
 const method=options.method||'GET';const mutating=method!=='GET';const headers:Record<string,string>={'X-Client-Id':clientId};
 if(mutating){headers['X-CSRF-Token']=csrfToken;headers['Idempotency-Key']=options.key||operationKey();if(actorPersonId)headers['X-Actor-Person-Id']=actorPersonId}
 const body=options.body instanceof FormData?options.body:options.body===undefined?undefined:JSON.stringify(options.body);
 if(body&&!(body instanceof FormData))headers['Content-Type']='application/json';
 let response:Response;try{response=await fetch('/api'+path,{method,headers,body,signal:options.signal,credentials:'same-origin',cache:'no-store'})}catch(error){if((error as Error).name==='AbortError')throw error;throw new ApiError(0,'NETWORK_ERROR','無法連線，請確認服務狀態後重試。')}
 const data=response.status===204?null:await response.json().catch(()=>null);
 if(!response.ok){const error=data?.error||data;throw new ApiError(response.status,error?.code||'REQUEST_FAILED',error?.message||'操作未完成，請稍後再試。',error?.details)}return data as T;
}
export const query=(values:Record<string,unknown>)=>{const p=new URLSearchParams();Object.entries(values).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=='')p.set(k,String(v))});return p.size?'?'+p.toString():''};
export const api={
 async me(){const me=await request<Me>('/me');csrfToken=me.csrfToken;return me},
 people:(params?:Record<string,unknown>|AbortSignal,signal?:AbortSignal)=>params instanceof AbortSignal?request<Page<Person>>('/people',{signal:params}):request<Page<Person>>('/people'+query(params||{}),{signal}),
 projects:(params:Record<string,unknown>={},signal?:AbortSignal)=>request<Page<Project>>('/projects'+query(params),{signal}),
 project:(id:string,signal?:AbortSignal)=>request<Project>('/projects/'+encodeURIComponent(id),{signal}),
 requirements:(project:string,params:Record<string,unknown>={},signal?:AbortSignal)=>request<Page<Requirement>>('/projects/'+encodeURIComponent(project)+'/requirements'+query(params),{signal}),
 documents:(project:string,requirement:string|null,params:Record<string,unknown>={},signal?:AbortSignal)=>request<Page<HarborDocument>>('/'+(requirement?'requirements/'+encodeURIComponent(requirement):'projects/'+encodeURIComponent(project))+'/documents'+query(params),{signal}),
 document:(id:string,signal?:AbortSignal)=>request<HarborDocument>('/documents/'+encodeURIComponent(id),{signal}),
 content:(id:string,signal?:AbortSignal)=>request<VersionContent>('/versions/'+encodeURIComponent(id)+'/content',{signal}),
 editable:(id:string)=>request<{content:any;sourceSchemaVersion:1;warnings:any[];baseLatestVersionId:string|null;sourceAttachmentMap:Record<string,string>}>('/versions/'+encodeURIComponent(id)+'/editable'),
 savePage:(project:string,requirement:string|null,payload:unknown,key:string)=>request<Draft>('/'+(requirement?'requirements/'+encodeURIComponent(requirement):'projects/'+encodeURIComponent(project))+'/pages',{method:'POST',body:payload,key}),
 upload:(project:string,requirement:string|null,form:FormData,key:string)=>request<Draft>('/'+(requirement?'requirements/'+encodeURIComponent(requirement):'projects/'+encodeURIComponent(project))+'/documents',{method:'POST',body:form,key}),
 publish:(version:string,base:string|null,confirmWarnings:boolean,key:string)=>request<Version>('/versions/'+encodeURIComponent(version)+'/publish',{method:'POST',body:{expectedLatestVersionId:base,confirmWarnings},key}),
 list:(path:string,params:Record<string,unknown>={},signal?:AbortSignal)=>request<Page<Entity>>(path+query(params),{signal}),
 get:(path:string,signal?:AbortSignal)=>request<Entity>(path,{signal}),
 post:(path:string,body:unknown,key?:string)=>request<any>(path,{method:'POST',body,key}),
 patch:(path:string,body:unknown,key?:string)=>request<any>(path,{method:'PATCH',body,key}),
 remove:(path:string,revision:number)=>request<any>(path,{method:'DELETE',body:{revision}}),
};
