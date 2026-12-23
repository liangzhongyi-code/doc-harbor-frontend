export type DemoItem={id:string;title:string;status:string};
export type DemoRequest={id:string;name:string;method:string;url:string;headers:string;params:string;body:string;folderId:string};
export type DemoHistory={id:string;name:string;method:string;url:string;resolvedUrl:string;status:number;at:string;environmentId:string;request:DemoRequest;response:string};
export type DemoFolder={id:string;name:string;collapsed:boolean};
export type DemoEnvironment={id:string;label:string;baseUrl:string;variables:string;items:DemoItem[]};
export type DemoSession={selected:string;folders:DemoFolder[];activeFolderId:string;requests:DemoRequest[];environments:DemoEnvironment[];environmentId:string;history:DemoHistory[];response:string;status:number|null;elapsed:string};
export type DemoEntry={id:string;label:string;url:string;enabled:boolean};
export type DemoProject={selectedEntryId:string;entries:DemoEntry[]};
const projects=new Map<string,DemoProject>();
const sessions=new Map<string,DemoSession>();

export function getProject(projectId:string):DemoProject {
  const existing=projects.get(projectId);if(existing)return existing;
  const entries=[{id:'workspace',label:'ApiFlow 工作台',url:'https://apiflow.example.invalid/#/workbench?id='+projectId,enabled:true}];
  const value={selectedEntryId:entries[0].id,entries};projects.set(projectId,value);return value;
}

export function getSession(projectId:string,entryId:string):DemoSession {
  const key=projectId+':'+entryId;const existing=sessions.get(key);if(existing)return existing;
  const entryName=getProject(projectId).entries.find(item=>item.id===entryId)?.label||'示範';
  const headers=JSON.stringify({'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer {{token}}'},null,2);
  const request=(id:string,name:string,method:string,route:string,folderId:string,body='{}'):DemoRequest=>({id,name,method,url:'{{baseUrl}}'+route,headers,params:'{}',body,folderId});
  const value:DemoSession={selected:'projects',activeFolderId:'common',folders:[{id:'common',name:'共用',collapsed:false},{id:'accounts',name:'後台／帳號管理',collapsed:false},{id:'orders',name:'商店／訂單管理',collapsed:false},{id:'front',name:'前台',collapsed:true}],requests:[request('projects','取得專案列表','GET','/projects','common'),request('accounts','取得帳號列表','GET','/accounts','accounts'),request('login','模擬帳號登入','POST','/auth/login','accounts',JSON.stringify({account:'demo_tester',password:'demo-only'},null,2)),request('orders','取得訂單列表','GET','/orders','orders'),request('create','建立訂單','POST','/orders','orders',JSON.stringify({title:'示範商品訂單',status:'open'},null,2)),request('update','更新訂單','PATCH','/orders/demo-001','orders',JSON.stringify({status:'in_progress'},null,2)),request('remove','刪除訂單','DELETE','/orders/demo-002','orders')],environments:['DEV','QA','PROD'].map(id=>({id,label:id,baseUrl:'https://'+id.toLowerCase()+'-api.example.invalid',variables:JSON.stringify({token:'demo-'+id.toLowerCase()+'-token'},null,2),items:[{id:'demo-001',title:entryName+' · 示範商品 A',status:'open'},{id:'demo-002',title:entryName+' · 示範商品 B',status:'in_progress'}]})),environmentId:'DEV',history:[],response:'選擇請求並按「模擬發送」，查看離線回應。',status:null,elapsed:''};
  sessions.set(key,value);return value;
}

export function jsonObject(text:string,label:string):Record<string,any> {
  let data:unknown;try{data=JSON.parse(text||'{}')}catch{throw Error(label+' 必須是有效 JSON。')}
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error(label+' 必須是 JSON 物件。');return data as Record<string,any>;
}

export function environmentVariables(environment:DemoEnvironment):Record<string,string> {
  const custom=jsonObject(environment.variables,'環境變數');const values:Record<string,string>={};
  for(const [key,value] of Object.entries(custom)){
    if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||!['string','number','boolean'].includes(typeof value))throw Error('環境變數名稱只能包含英文字母、數字及底線；值須為文字、數字或布林值。');
    values[key]=String(value);
  }
  values.baseUrl=environment.baseUrl.replace(/\/+$/,'');return values;
}

export function interpolate(text:string,values:Record<string,string>):string {
  return text.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g,(_,name)=>{
    if(!Object.prototype.hasOwnProperty.call(values,name))throw Error('環境未設定變數：'+name);return values[name];
  });
}

export function validateHttps(value:string,label:string,allowHash=false):string {
  let url:URL;try{url=new URL(value)}catch{throw Error(label+' 必須是有效的 HTTPS 網址。')}
  if(url.protocol!=='https:'||url.username||url.password||(!allowHash&&url.hash))throw Error(label+' 必須是 HTTPS 網址，且不得包含帳密'+(allowHash?'。':'或片段。'));
  let decoded:string;try{decoded=decodeURIComponent(url.href)}catch{throw Error(label+' 含有無效的網址編碼。')}
  if(/(?:[?&#;]|^)(?:access[_-]?token|token|api[_-]?key|password|secret|authorization)=/i.test(decoded))throw Error(label+' 不得包含帳密或 Token。');
  return url.href;
}
