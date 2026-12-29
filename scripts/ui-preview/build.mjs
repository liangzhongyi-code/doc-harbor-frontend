import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';

const directory=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(directory,'../..');
const frontend=root;
const app=path.join(frontend,'src');
const require=createRequire(path.join(frontend,'package.json'));
const load=async name=>import(pathToFileURL(require.resolve(name)).href);
const {build}=await load('vite');
const {default:vue}=await load('@vitejs/plugin-vue');
const {default:tailwind}=await load('@tailwindcss/vite');
const packageJson=JSON.parse(await fs.readFile(path.join(frontend,'package.json'),'utf8'));
const normalized=value=>value.replaceAll('\\','/').split('?')[0];

function replaceRequired(source, before, after, file) {
  if(!source.includes(before))throw Error('預覽轉換找不到預期內容：'+file+' / '+before);
  return source.replaceAll(before,after);
}

const previewPlugin={
  name:'docharbor-offline-preview',enforce:'pre',
  resolveId(source,importer){
    // Vite keys rendered modules by slash-normalized IDs. The Vue style
    // compiler uses this ID in cssScopeTo; native Windows separators would
    // make Vite discard this component's scoped CSS as an unused export.
    if(source.endsWith('/ApiWorkspace.vue') && importer && normalized(importer).startsWith(normalized(app)))return normalized(path.join(directory,'ApiWorkspace.vue'));
  },
  transform(source,id){
    // Vue compiles script/template submodules separately. Patch only the SFC
    // source; a second pass would search for template text in compiled script.
    if(id.includes('?'))return;
    const file=normalized(id);
    if(file===normalized(path.join(app,'router.ts'))){
      return replaceRequired(source,'createWebHistory','createWebHashHistory',file);
    }
    if(file===normalized(path.join(app,'stores/app.ts'))){
      source=replaceRequired(source,"localStorage.getItem('doc-harbor-theme')","localStorage.getItem('doc-harbor-preview-theme')||'dark'",file);
      return replaceRequired(source,"localStorage.setItem('doc-harbor-theme'","localStorage.setItem('doc-harbor-preview-theme'",file);
    }
    if(file===normalized(path.join(app,'components/DocumentWorkspace.vue'))){
      source=replaceRequired(source,":src=\"'/api/versions/'+version.id+'/preview'\"",':srcdoc="previewVersionHtml(version.id)"',file);
      return replaceRequired(source,'</script>',"function previewVersionHtml(id:string){return (globalThis as any).__previewVersionHtml(id)}\n</script>",file);
    }
    if(file===normalized(path.join(app,'components/PageEditor.vue'))){
      return replaceRequired(source,"src:'/api/attachments/'+a.id+'/content'","src:(globalThis as any).__previewAttachmentUrl(a.id)",file);
    }
    if(file===normalized(path.join(app,'state/editor.ts'))){
      return replaceRequired(source,"display?'/api/attachments/'+id+'/content'","display?(globalThis as any).__previewAttachmentUrl(id)",file);
    }
    if(file===normalized(path.join(app,'components/RecordsWorkspace.vue'))){
      source=replaceRequired(source,"'/api/attachments/'+id+'/content'",'previewAttachmentUrl(id)',file);
      source=source.replaceAll('共用資料即時取自伺服器，所有可連線者皆可維護。','離線示範資料，可直接新增、編輯與試用流程。');
      return replaceRequired(source,'</script>',"function previewAttachmentUrl(id:string){return (globalThis as any).__previewAttachmentUrl(id)}\n</script>",file);
    }
    if(file===normalized(path.join(app,'components/ProjectBackup.vue'))){
      return source.replaceAll('所有內容仍由伺服器驗證。','內容僅在此頁示範資料中處理。').replaceAll('可直接選擇舊版 v1 JSON 或新版文件備份，不需自行轉換格式。','此預覽可匯入由本頁匯出的示範備份 JSON。正式備份仍需於正式系統驗證。');
    }
  }
};

const result=await build({
  configFile:false,root:frontend,base:'./',
  plugins:[previewPlugin,vue(),tailwind()],
  resolve:{alias:{'@app':app},dedupe:Object.keys(packageJson.dependencies)},
  define:{'process.env.NODE_ENV':JSON.stringify('production')},
  build:{write:false,emptyOutDir:false,assetsInlineLimit:Number.MAX_SAFE_INTEGER,minify:true,cssCodeSplit:false,modulePreload:false,
    rollupOptions:{input:path.join(directory,'entry.ts'),output:{inlineDynamicImports:true,format:'es'}}}
});
const output=(Array.isArray(result)?result:[result]).flatMap(item=>item.output);
const chunks=output.filter(item=>item.type==='chunk');
if(chunks.length!==1)throw Error('預覽應只有一個內嵌 JavaScript 區塊，實際為 '+chunks.length);
const other=output.filter(item=>item.type==='asset'&&!item.fileName.endsWith('.css'));
if(other.length)throw Error('預覽仍有外部資產：'+other.map(item=>item.fileName).join(', '));
const css=output.filter(item=>item.type==='asset'&&item.fileName.endsWith('.css')).map(item=>item.source).join('\n');
for(const selector of ['.demo-workspace','.entry-description']){
  if(!css.includes(selector))throw Error('離線 API 工作區樣式未納入輸出：'+selector);
}
const code=chunks[0].code.replace(/<\/script/gi,'<\\/script');
const html=`<!doctype html>
<html lang="zh-Hant" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'self' blob: data:; base-uri 'none'; form-action 'none'"><title>DocHarbor · 企業級後台風格預覽</title><style>${css}
.preview-banner{width:100%;padding:8px var(--page-gutter);display:flex;gap:12px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);background:var(--surface-subtle);color:var(--muted);font-size:12px;text-align:left}.preview-banner strong{color:var(--fg);margin-right:8px}.preview-banner-actions{display:flex;align-items:center;gap:8px;flex:none}.preview-banner>div{min-width:0}.preview-banner span{display:inline-block}@media(max-width:760px){.preview-banner{padding:10px var(--page-gutter);gap:8px;align-items:flex-start;flex-wrap:wrap}.preview-banner strong{display:block}}
</style></head><body><aside class="preview-banner" aria-label="離線預覽說明"><div><strong>離線互動預覽</strong><span>預設「深色夜晚」，右上角可即時切換 6 組企業後台色票；所有內容為示範資料。</span></div><div class="preview-banner-actions"><button id="preview-reset" type="button" class="btn-sm">重設示範</button></div></aside><div id="app"></div><script type="module">${code}</script></body></html>`;
const file=path.join(root,'work','share-preview','DocHarbor前端畫面預覽.html');
await fs.mkdir(path.dirname(file),{recursive:true});
await fs.writeFile(file,html);
console.log('已產出單檔離線互動預覽：'+file+' ('+Buffer.byteLength(html)+' bytes)');
