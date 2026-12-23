type Row=Record<string,any>;
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
const live=(row:Row)=>!row.deleted&&!row.deletedAt&&row.state!=='trashed'&&!row.purged;
export async function handleLeaves(ctx:any):Promise<Response|undefined>{
 const {path,method,body,params,store,id,now,ok,fail,page,headers}=ctx;const rows:Row[]=store.records,history:Row[]=store.history||=[];
 const activePerson=(key:string)=>store.people.some((person:Row)=>person.id===key&&person.active!==false);
 function validate(row:Row){
  if(!activePerson(row.personId)||!activePerson(row.delegatePersonId)||row.personId===row.delegatePersonId)fail('請選擇不同且有效的請假人員與代理人。');
  if(typeof row.allDay!=='boolean'||typeof row.startAt!=='string'||typeof row.endAt!=='string')fail('請假日期與全天設定無效。');
  const start=new Date(row.startAt),end=new Date(row.endAt);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||start>=end)fail('請假結束時間必須晚於開始時間。');
  if(row.allDay&&[start,end].some(date=>new Date(date.getTime()+8*3600000).toISOString().slice(11)!=='00:00:00.000Z'))fail('全天假必須使用台灣午夜與包含結束日的翌日午夜。');
  const overlap=(other:Row)=>new Date(other.startAt).getTime()<end.getTime()&&new Date(other.endAt).getTime()>start.getTime();
  if(rows.some(other=>other.kind==='leaves'&&live(other)&&other.status==='submitted'&&other.id!==row.id&&other.personId===row.personId&&overlap(other)))fail('此人員已有重疊的有效假單。',409);
  const edges=rows.filter(other=>other.kind==='delegations'&&live(other)&&other.status==='accepted'&&other.leaveId!==row.id&&other.scope==='請假代理');
  if(edges.some(other=>other.personId===row.personId&&overlap(other)))fail('相同人員已有重疊的請假代理。',409);
  function cycle(current:string,from:number,to:number,seen:Set<string>){if(current===row.personId||seen.has(current)||seen.size>32)fail('請假代理不可形成循環。');const next=new Set(seen);next.add(current);for(const edge of edges.filter(edge=>edge.personId===current)){const a=Math.max(from,new Date(edge.startAt).getTime()),b=Math.min(to,new Date(edge.endAt).getTime());if(a<b)cycle(edge.delegatePersonId,a,b,next)}}
  if(row.status!=='cancelled')cycle(row.delegatePersonId,start.getTime(),end.getTime(),new Set());
  row.startAt=start.toISOString();row.endAt=end.toISOString();
 }
 function names(row:Row){row.personName=store.people.find((person:Row)=>person.id===row.personId)?.name;row.delegateName=store.people.find((person:Row)=>person.id===row.delegatePersonId)?.name}
 function event(row:Row,action:string){history.push({id:id(),recordId:row.id,kind:row.kind,action,actorPersonId:headers.get('X-Actor-Person-Id')||null,createdAt:now(),snapshot:copy(row)})}
 function sync(row:Row){let delegation=rows.find(value=>value.id===row.delegationId);const values={personId:row.personId,delegatePersonId:row.delegatePersonId,startAt:row.startAt,endAt:row.endAt,scope:'請假代理',status:row.status==='cancelled'?'rejected':'accepted',leaveId:row.id,source:'leave',parentId:row.id,projectId:null,ownerProjectId:null};if(!delegation){delegation={id:row.delegationId,kind:'delegations',revision:1,state:'active',createdAt:now(),updatedAt:now(),...values};rows.unshift(delegation)}else Object.assign(delegation,values,{revision:delegation.revision+1,updatedAt:now()});event(delegation,'假單連動')}
 const trashMatch=path.match(/^\/trash\/([^/]+)\/restore$/);
 if(trashMatch&&method==='POST'){const entry=store.trash.find((entry:Row)=>entry.id===trashMatch[1]);if(entry?.kind==='leave'){const root=entry.members.find((row:Row)=>row.kind==='leaves');if(!root)return fail('假單已不存在。',404);if(body.revision!==undefined&&body.revision!==entry.revision)return fail('回收資料已變更。',409);if(root.status!=='cancelled')validate(root);entry.members.forEach((member:Row)=>{member.deleted=false;delete member.deletedAt;member.state='active';member.revision++;member.updatedAt=now()});root.notifyStatus='waiting_config';sync(root);event(root,'restore');store.trash=store.trash.filter((value:Row)=>value!==entry);return ok(copy(root))}}
 const match=path.match(/^\/leaves(?:\/([^/]+))?(?:\/([^/]+))?$/);if(!match)return undefined;const [,key,action]=match;
 if(!key&&method==='GET'){let items=rows.filter(row=>row.kind==='leaves'&&live(row));for(const field of ['personId','status'])if(params.get(field))items=items.filter(row=>row[field]===params.get(field));return ok(page(items.map(copy)))}
 if(['POST','PATCH'].includes(method)&&!action){const allowed=new Set(['personId','delegatePersonId','allDay','startAt','endAt',...(method==='PATCH'?['revision']:[])]);if(Object.keys(body||{}).some(key=>!allowed.has(key)))return fail('假單包含不支援的欄位。')}
 if(!key&&method==='POST'){const row={id:id(),kind:'leaves',revision:1,state:'active',createdAt:now(),updatedAt:now(),...copy(body),status:'submitted',delegationId:id(),notifyStatus:'waiting_config',projectId:null,ownerProjectId:null};validate(row);names(row);rows.unshift(row);sync(row);event(row,'create');return ok(copy(row),201)}
 const row=rows.find(row=>row.kind==='leaves'&&row.id===key&&live(row));if(!row)return fail('假單不存在或已回收。',404);
 if(action==='history'&&method==='GET')return ok(page(history.filter(event=>event.recordId===row.id).slice().reverse().map(copy)));
 if(!action&&method==='GET')return ok(copy(row));
 if(['PATCH','DELETE'].includes(method)||(action==='cancel'&&method==='POST')){if(body.revision!==row.revision)return fail('假單已被修改，請重新載入並比對。',409)}
 if(!action&&method==='PATCH'){if(row.status==='cancelled')return fail('已取消的假單不能編輯。',409);const candidate={...copy(row),...copy(body)};validate(candidate);names(candidate);Object.assign(row,candidate,{revision:row.revision+1,notifyStatus:'waiting_config',updatedAt:now()});sync(row);event(row,'edit');return ok(copy(row))}
 if(action==='cancel'&&method==='POST'){if(row.status==='cancelled')return ok(copy(row));row.status='cancelled';row.notifyStatus='waiting_config';row.revision++;row.updatedAt=now();sync(row);event(row,'cancel');return ok(copy(row))}
 if(!action&&method==='DELETE'){row.notifyStatus='waiting_config';ctx.trash(row,'leave');for(const member of store.trash.find((entry:Row)=>entry.id===row.id).members){member.state='trashed';member.updatedAt=now()}event(row,'trash');return ok(null,204)}
 return fail('此請假操作不支援。',405);
}
