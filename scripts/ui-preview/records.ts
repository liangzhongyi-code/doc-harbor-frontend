type Row = Record<string, any>;
const kinds = ['reports', 'environments', 'credentials', 'releases', 'duties', 'delegations', 'issues'];
const singular: Record<string, string> = {reports:'report', environments:'environment', credentials:'credential', releases:'release', duties:'duty', delegations:'delegation', issues:'issue'};
const active = (row: Row) => !row.deleted && !row.deletedAt;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function seedRecords(ctx: any): Row[] {
  const [first, second] = ctx.projects;
  const [kiritani, kazuto] = ctx.people;
  const stamp = ctx.now();
  const day = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(stamp));
  const daysAgo = (n: number) => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(new Date(stamp).getTime() - n * 86400000));
  const start = new Date(new Date(stamp).getTime()-3600000).toISOString();
  const end = new Date(new Date(stamp).getTime()+7*86400000).toISOString();
  const row = (kind: string, projectId: string|null, fields: Row) => ({id:ctx.id(), revision:1, kind, projectId, ownerProjectId:projectId, createdAt:stamp, updatedAt:stamp, state:'active', ...fields});
  const environment = row('environments', first.id, {name:'DEV 開發環境', url:'https://dev.example.invalid'});
  const qa = row('environments', first.id, {name:'QA 測試環境', url:'https://qa.example.invalid'});
  const orderEnvironment = row('environments', second.id, {name:'訂單 QA 環境', url:'https://orders.example.invalid'});
  const devAdmin = row('credentials', first.id, {name:'DEV 管理員帳號', role:'系統管理員', environmentId:environment.id, account:'dev_admin', password:'dev-admin-demo', notes:'示範帳密', active:true, loginUrl:'https://dev.example.invalid'});
  const qaAdmin = row('credentials', first.id, {name:'QA 管理員帳號', role:'系統管理員', environmentId:qa.id, account:'qa_admin', password:'qa-admin-123', notes:'示範帳密', active:true, loginUrl:'https://qa.example.invalid'});
  const qaReviewer = row('credentials', first.id, {name:'QA 審核測試帳號', role:'審核人員', environmentId:qa.id, account:'qa_reviewer', password:'qa-review-456', notes:'示範帳密', active:true, loginUrl:'https://qa.example.invalid'});
  const orderAdmin = row('credentials', second.id, {name:'訂單後台管理員', role:'系統管理員', environmentId:orderEnvironment.id, account:'orders_admin', password:'orders-admin-demo', notes:'示範帳密', active:true, loginUrl:'https://orders.example.invalid'});
  const orderOperator = row('credentials', second.id, {name:'訂單一般測試員', role:'一般操作員', environmentId:orderEnvironment.id, account:'orders_staff', password:'orders-staff-demo', notes:'示範帳密', active:true, loginUrl:'https://orders.example.invalid'});
  return [
    environment, qa, orderEnvironment, devAdmin, qaAdmin, qaReviewer, orderAdmin, orderOperator,
    row('releases', first.id, {version:'v2.4.0', releasedAt:day, title:'企業後台介面重構與手冊導航優化', changes:'- 全面統一深色夜晚主題與 6 組企業色票\n- 調整環境資訊直接新增多組可使用帳號與身分權限\n- 移除重複頂部分頁列，所有新增編輯表單改為置中彈窗', operatorId:kiritani.id, status:'released'}),
    row('releases', first.id, {version:'v2.3.1', releasedAt:daysAgo(11), title:'修正文件附圖與回收桶還原檢查', changes:'- 修正窄螢幕文件表格橫向捲動裁切問題\n- 補齊假單取消時同步更新代理狀態與通知佇列', operatorId:kazuto.id, status:'released'}),
    row('releases', second.id, {version:'v1.8.0', releasedAt:day, title:'金流回調冪等鍵去重與發票重試', changes:'- 新增 Webhook callback 依 idempotency-key 去重機制\n- 修正電子發票列印逾時未自動重試問題\n- 補齊訂單列表金額欄位等寬對齊顯示', operatorId:kazuto.id, status:'released'}),
    row('releases', second.id, {version:'v1.7.4', releasedAt:daysAgo(17), title:'退款狀態對帳修正（已回滾）', changes:'- 調整部分退款手續費計算順序\n- 因外部金流對帳格式差異暫時回滾，改於 v1.8.0 重新上線', operatorId:kiritani.id, status:'rolled_back'}),
    row('reports', null, {personId:kiritani.id, date:day, completed:'確認一般文件與需求分區，整理環境資訊。', nextPlan:'補齊 API 驗收資料，確認手機版操作。'}),
    row('reports', null, {personId:kazuto.id, date:day, completed:'整理 API 成功及失敗回應，核對付款狀態。', nextPlan:'與團隊確認驗收條件。'}),
    row('duties', null, {personId:kazuto.id, startAt:start, endAt:end, scope:'內網服務與測試環境'}),
    row('duties', second.id, {personId:kiritani.id, startAt:start, endAt:end, scope:'訂單服務'}),
    row('delegations', null, {personId:kazuto.id, delegatePersonId:kiritani.id, startAt:start, endAt:end, scope:'請假代理', status:'accepted'}),
    row('issues', first.id, {title:'文件表格在窄螢幕顯示不完整', description:'測試文件含多欄表格時，需確認手機可橫向捲動閱讀。', steps:'開啟一般文件，切換手機尺寸。', expected:'表格可在內容區域捲動。', actual:'部分欄位不容易看見。', status:'in_progress', priority:'normal', assigneeId:kiritani.id, attachmentIds:[]}),
    row('issues', null, {title:'測試服務健康檢查逾時（模擬）', description:'SignalHarbor 告警摘要示意，未連線監控服務，也不會發送 Element 通知。', status:'open', priority:'urgent', assigneeId:null, sourceInstanceId:ctx.id(), syncStatus:'示範資料', attachmentIds:[]}),
    row('issues', second.id, {title:'金流回調重試未記錄冪等鍵', description:'Webhook 重送時應依 idempotency-key 去重，避免重複入帳通知。', steps:'於測試環境重送相同 callback payload。', expected:'回傳 200 且僅寫入一筆帳務事件。', actual:'出現兩筆重複通知紀錄。', status:'verification', priority:'high', assigneeId:kazuto.id, attachmentIds:[]}),
    row('issues', first.id, {title:'舊版備份匯入時附圖檔名編碼異常', description:'含中文檔名的附圖在匯入後應維持原始 UTF-8 名稱顯示。', status:'closed', priority:'low', assigneeId:kiritani.id, attachmentIds:[]}),
  ];
}

export async function handleRecords(ctx: any): Promise<Response|undefined> {
  const {path, method, body, params, headers, store, id, now, ok, fail, page} = ctx;
  const records: Row[] = store.records;
  const history: Row[] = store.history ||= [];
  if (/^\/(?:tasks|task-comments)(?:\/|$)/.test(path)||path==='/reports/preview'||/^\/reports\/[^/]+\/merge$/.test(path)) return fail('此功能已移除。',404);
  if (['POST','PATCH'].includes(method)&&((path.startsWith('/reports')&&['taskIds','mergedEventIds'].some(key=>Object.prototype.hasOwnProperty.call(body||{},key)))||(path.startsWith('/issues')&&Object.prototype.hasOwnProperty.call(body||{},'taskId')))) return fail('不支援已移除的任務關聯欄位。',422);
  const actor = () => headers.get('X-Actor-Person-Id') || null;
  const person = (value: string) => store.people.find((p: Row) => p.id === value && p.active !== false);
  const projectId = (row: Row) => row.projectId || row.ownerProjectId || null;
  const requireRow = (kind: string, value: string) => {
    const row = records.find(r=>r.kind===kind && r.id===value && active(r));
    if (!row) fail('這筆示範資料已回收或不存在。',404);
    return row;
  };
  const writable = (row: Row, checkRevision = true) => {
    const project = store.projects.find((p: Row)=>p.id===projectId(row));
    if (project && (project.archivedAt || project.state==='archived')) fail('專案已歸檔，請先取消歸檔。',409);
    if (checkRevision && body?.revision !== undefined && body.revision !== row.revision) fail('資料已被修改，請重新載入後再操作。',409,'REVISION_CONFLICT');
  };
  const publicRow = (row: Row) => {
    const output = copy(row);
    if (row.kind==='credentials') {delete output.account;delete output.password;delete output.notes;}
    delete output.taskId;delete output.taskIds;delete output.mergedEventIds;
    return output;
  };
  const event = (row: Row, action: string) => {
    history.push({id:id(),recordId:row.id,kind:row.kind,action,actorPersonId:actor(),createdAt:now(),snapshot:publicRow(row)});
  };
  const changed = (row: Row, action: string) => {row.revision++;row.updatedAt=now();event(row,action);return publicRow(row);};
  const validHttpUrl = (value: any) => {
    if (!value || !String(value).trim()) return true;
    try { const parsed = new URL(String(value).trim()); return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password; } catch { return false; }
  };
  const validate = (kind: string, row: Row, previous?: Row) => {
    if (['environments','credentials','releases'].includes(kind) && !store.projects.some((p: Row)=>p.id===projectId(row)&&active(p))) fail('請選擇有效的所屬專案。');
    if (kind==='issues' && (!String(row.title||'').trim()||!String(row.description||'').trim())) fail('請填寫問題標題與問題說明。');
    if (['environments','credentials'].includes(kind) && !String(row.name||'').trim()) fail('請填寫名稱。');
    if (kind==='environments' && !validHttpUrl(row.url)) fail('網址只接受不含帳密的 HTTP 或 HTTPS。');
    if (kind==='credentials' && !String(row.role||'').trim()) fail('請填寫身分權限。');
    if (kind==='credentials' && !validHttpUrl(row.loginUrl)) fail('登入網址只接受不含帳密的 HTTP 或 HTTPS。');
    if (kind==='releases' && (!String(row.version||'').trim()||!row.releasedAt||!String(row.changes||'').trim())) fail('請填寫版本號、更新日期與更新內容。');
    if (kind==='reports' && (!person(row.personId)||!row.date)) fail('請選擇有效回報人員與日期。');
    if (kind==='reports' && records.some(r=>r.kind==='reports'&&active(r)&&r.id!==row.id&&r.personId===row.personId&&r.date===row.date)) fail('此人員當天已有日報，請編輯原有紀錄。',409);
    if (['duties','delegations'].includes(kind)) {
      if (kind==='delegations' && !String(row.scope||'').trim()) row.scope='請假代理';
      if (!person(row.personId)||!row.startAt||!row.endAt||(kind==='duties'&&!String(row.scope||'').trim())) fail('請填寫人員與有效期間。');
      if (!(new Date(row.endAt).getTime()>new Date(row.startAt).getTime())) fail('結束時間必須晚於開始時間。');
      if (kind==='delegations' && (!person(row.delegatePersonId)||row.personId===row.delegatePersonId)) fail('請選擇與請假人不同的有效代理人。');
    }
  };
  if (path==='/contacts' && method==='GET') {
    const instant = new Date(now()).getTime();
    const requestedProject=params.get('projectId'), scope=params.get('scope')||'';
    const rows=records.filter(r=>active(r)&&['duties','delegations'].includes(r.kind)&&(!requestedProject||!projectId(r)||projectId(r)===requestedProject)&&(!scope||r.scope.includes(scope))&&new Date(r.startAt).getTime()<=instant&&new Date(r.endAt).getTime()>instant&&(r.kind!=='delegations'||r.status==='accepted'));
    return ok({at:now(),items:rows.map(r=>{const delegation=records.find(d=>active(d)&&d.kind==='delegations'&&d.status==='accepted'&&d.personId===r.personId&&d.scope===r.scope&&(!projectId(d)||projectId(d)===projectId(r))&&new Date(d.startAt).getTime()<=instant&&new Date(d.endAt).getTime()>instant);const contact=r.kind==='delegations'?r.delegatePersonId:delegation?.delegatePersonId||r.personId;return {...publicRow(r),sourceKind:r.kind==='duties'?'duty':'delegation',contactPersonId:person(contact)?contact:null,needsReassignment:!person(contact)};})});
  }
  const match=path.match(/^\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/);
  if (!match || !kinds.includes(match[1])) return undefined;
  const [,kind,key,action]=match;
  if (!key) {
    if (method==='GET') {
      let rows=records.filter(r=>r.kind===kind&&active(r));
      for (const field of ['projectId','environmentId','status','personId','assigneeId','date']) {const value=params.get(field);if(value)rows=rows.filter(r=>(field==='projectId'?projectId(r):r[field])===value);}
      const query=(params.get('search')||params.get('q')||'').trim().toLocaleLowerCase();
      if(query)rows=rows.filter(r=>{
        const envName=r.environmentId?(records.find(e=>e.kind==='environments'&&active(e)&&e.id===r.environmentId)?.name||''):'';
        return [r.title,r.name,r.version,r.changes,r.role,r.loginUrl,r.url,envName,r.description,r.purpose,r.completed,r.scope].some(v=>String(v||'').toLocaleLowerCase().includes(query));
      });
      if(kind==='releases')rows=rows.slice().sort((a,b)=>String(b.releasedAt||'').localeCompare(String(a.releasedAt||'')));
      return ok(page(rows.map(publicRow)));
    }
    if (method==='POST') {
      const stamp=now();const row: Row={id:id(),revision:1,createdAt:stamp,updatedAt:stamp,state:'active',...copy(body),kind,ownerProjectId:body.projectId||null,projectId:body.projectId||null};
      if(kind==='reports')row.status=body.status||'draft';
      if(kind==='credentials')row.active=true;
      if(kind==='releases')row.status=body.status||'released';
      if(kind==='delegations'){row.status=body.status||'accepted';if(!String(row.scope||'').trim())row.scope='請假代理';}
      if(kind==='issues')row.status=body.status||'open';
      validate(kind,row);writable(row);records.unshift(row);event(row,'建立');return ok(publicRow(row),201);
    }
    return fail('此示範操作不支援。',405);
  }
  const row=requireRow(kind,key);
  if(kind==='delegations'&&row.leaveId&&['PATCH','DELETE'].includes(method))return fail('這筆代理由假單連動，請至請假單修改或取消。',409);
  if(action==='history'&&method==='GET')return ok(page(history.filter(h=>h.recordId===key).slice().reverse()));
  if(kind==='credentials'&&action==='reveal'&&method==='POST') {
    if(row.active===false)return fail('帳密目前停用，請先核對並啟用。',409);
    return ok({account:row.account||'demo_tester',password:row.password||'demo-only-123',notes:row.notes||'',demo:true,expiresIn:60});
  }
  if(kind==='credentials'&&action==='enable'&&method==='POST') {writable(row);if(!body.confirm)return fail('請先確認重新啟用。');row.active=true;return ok(changed(row,'重新啟用'));}
  if(action)return fail('此示範操作不支援。',405);
  if(method==='GET')return ok(publicRow(row));
  if(method==='PATCH') {
    writable(row);const candidate={...copy(row),...copy(body),id:row.id,kind:row.kind,projectId:row.projectId,ownerProjectId:row.ownerProjectId,revision:row.revision};validate(kind,candidate,row);Object.assign(row,candidate);return ok(changed(row,'編輯'));
  }
  if(method==='DELETE') {writable(row);ctx.trash(row,singular[kind],projectId(row));row.deleted=true;event(row,'移至回收桶');return ok(null,204);}
  return fail('此示範操作不支援。',405);
}
