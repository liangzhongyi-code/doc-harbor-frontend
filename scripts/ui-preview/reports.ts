type Row=Record<string,any>;
const live=(row:Row)=>!row.deleted&&!row.deletedAt&&!row.purged&&(!row.state||['active','archived'].includes(row.state));
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));

// Group the full filtered collection before applying day pagination. The detail
// endpoint uses the same visible content filter and keeps its own row pagination.
export async function handleReports(ctx:any):Promise<Response|undefined>{
 const {path,method,params,store,ok,fail,page}=ctx;
 if(method!=='GET'||!['/reports','/reports/days'].includes(path))return undefined;
 const project=params.get('projectId');
 if(project!==null&&!store.projects.some((row:Row)=>row.id===project&&live(row)))return fail('專案不存在或目前無法使用。',404);
 let rows:Row[]=store.records.filter((row:Row)=>row.kind==='reports'&&live(row));
 if(project!==null)rows=rows.filter(row=>(row.projectId||row.ownerProjectId||null)===project);
 const fields=path==='/reports/days'?['personId','date']:['personId','date','assigneeId','status'];
 for(const field of fields){const value=params.get(field);if(value?.trim())rows=rows.filter(row=>row[field]===value);}
 const search=params.get('search')||'';
 if(search.trim()){const query=search.toLocaleLowerCase();rows=rows.filter(row=>[row.completed,row.nextPlan].some(value=>String(value||'').toLocaleLowerCase().includes(query)));}
 if(path==='/reports/days'){
  const counts=new Map<string,number>();
  for(const row of rows)if(typeof row.date==='string'&&row.date.trim())counts.set(row.date,(counts.get(row.date)||0)+1);
  const days=[...counts].sort(([left],[right])=>right.localeCompare(left)).map(([date,reportCount])=>({date,reportCount}));
  return ok(page(days));
 }
 rows.sort((left,right)=>Date.parse(right.updatedAt||right.createdAt)-Date.parse(left.updatedAt||left.createdAt)||String(left.id).localeCompare(String(right.id)));
 return ok(page(rows.map(row=>{const result=copy(row);delete result.taskId;delete result.taskIds;delete result.mergedEventIds;return result;})));
}
