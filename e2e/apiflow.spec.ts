import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {test, expect, type Page, type BrowserContext} from '@playwright/test';

// 必須先由部署者啟動本機服務與建立專用帳號；此測試不啟動容器、不連公司服務。
test.use({ignoreHTTPSErrors:true, viewport:{width:1600,height:1100}});
test('ApiFlow 線上共用：同頁保存、重開、送出及第二帳號讀寫', async ({page,browser,baseURL}) => {
  test.skip(process.env.APIFLOW_E2E!=='1','需明確啟用本機 ApiFlow 整合驗證');
  test.setTimeout(120000);
  const accountPath=process.env.APIFLOW_ACCOUNT_FILE?resolve(process.env.APIFLOW_ACCOUNT_FILE):fileURLToPath(new URL('../deploy/secrets/apiflow-local-account.json',import.meta.url));
  const accounts=JSON.parse(readFileSync(accountPath,'utf8'));
  const base=baseURL||'http://localhost:5180';
  for(const url of [base,accounts.url])expect(['localhost','127.0.0.1']).toContain(new URL(url).hostname);
  async function restrict(context:BrowserContext){
    await context.route('**/*',route=>['localhost','127.0.0.1'].includes(new URL(route.request().url()).hostname)?route.continue():route.abort());
    await context.addInitScript(origin=>{if(location.origin===origin){localStorage.setItem('runtime/networkMode','online');localStorage.setItem('runtime/language','zh-tw')}},accounts.url);
  }
  async function login(target:Page,account:{loginName:string,password:string}){
    await target.goto(accounts.url+'/#/login');
    await target.getByPlaceholder('请输入用户名或邮箱...').fill(account.loginName);
    await target.getByPlaceholder('請輸入密碼...',{exact:true}).fill(account.password);
    await Promise.all([target.waitForURL('**/#/home'),target.getByRole('button',{name:'登入',exact:true}).click()]);
  }
  await restrict(page.context());
  await login(page,accounts.admin);
  const title='DocHarbor API '+Date.now();
  await page.getByRole('button',{name:'新建專案',exact:true}).click();
  await page.getByPlaceholder('請輸入項目名稱').fill(title);
  await page.getByPlaceholder('搜索成员名、组名称').fill(accounts.member.loginName);
  await page.getByText(accounts.member.loginName,{exact:true}).click();
  await expect(page.getByRole('row').filter({hasText:accounts.member.loginName})).toContainText('讀寫');
  await page.getByRole('button',{name:'確定',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.getByText(title,{exact:true}).first().dblclick();
  await page.waitForURL('**/#/workbench?**');
  const workspaceUrl=page.url();
  const me=await (await page.request.get(base+'/api/me')).json();
  const clientId=randomUUID();
  async function create(path:string,data:unknown){
    const response=await page.request.post(base+path,{headers:{Origin:base,'X-CSRF-Token':me.csrfToken,'X-Client-Id':clientId,'Idempotency-Key':randomUUID()},data});
    expect(response.ok()).toBeTruthy();return response.json();
  }
  const project=await create('/api/projects',{name:title});
  await create('/api/projects/'+project.id+'/api-workspace',{url:workspaceUrl,label:'本機 ApiFlow'});
  const integrationUrl=base+'/projects/'+project.id+'/api';
  await page.goto(integrationUrl);
  const frame=page.frameLocator('iframe.api-frame');
  await frame.getByRole('button',{name:'新增一个空白接口'}).click();
  const input=frame.locator('[contenteditable=true]').first();
  const echo='http://127.0.0.1:18081/integration-test/echo';
  await input.fill(echo);await input.press('Tab');
  await frame.getByRole('button',{name:'保存',exact:true}).click();
  const save=frame.getByRole('dialog',{name:'保存',exact:true});await expect(save).toHaveCount(1);
  await save.getByPlaceholder('请输入接口名称').fill(title+' Echo');
  const savedResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/project/save_doc');
  await save.getByRole('button',{name:'保存',exact:true}).click();
  const saved=await(await savedResponse).json();expect(saved.code).toBe(0);expect(typeof saved.data).toBe('string');
  await expect(save).toHaveCount(0);
  const readResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/project/doc_detail');
  await page.reload();const read=await(await readResponse).json();expect(read.data.item.url.path).toContain('/integration-test/echo');
  const sentResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/proxy/http');
  await frame.getByRole('button',{name:'發送請求',exact:true}).click();
  expect((await(await sentResponse).json()).data.data.statusCode).toBe(200);
  await expect(frame.locator('body')).toContainText('local-apiflow-test');
  const memberContext=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1600,height:1100}});
  try{
    await restrict(memberContext);const member=await memberContext.newPage();await login(member,accounts.member);
    await member.goto(integrationUrl);const shared=member.frameLocator('iframe.api-frame');
    await shared.getByRole('treeitem',{name:'GET '+title+' Echo',exact:true}).dblclick();
    await expect(shared.locator('[contenteditable=true]').first()).toContainText('/integration-test/echo');
    await shared.locator('[contenteditable=true]').first().fill(echo+'?member=1');
    await shared.locator('[contenteditable=true]').first().press('Tab');
    const changed=member.waitForResponse(r=>new URL(r.url()).pathname==='/api/project/fill_doc');
    await shared.getByRole('button',{name:'保存',exact:true}).click();expect((await(await changed).json()).code).toBe(0);
    const memberSent=member.waitForResponse(r=>new URL(r.url()).pathname==='/api/proxy/http');
    await shared.getByRole('button',{name:'發送請求',exact:true}).click();expect((await(await memberSent).json()).data.data.statusCode).toBe(200);
  }finally{await memberContext.close()}
});
