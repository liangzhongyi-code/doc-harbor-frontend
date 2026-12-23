import './offline';
import '@app/main';

// The preview has one file and uses hash routes. A document heading must not
// replace the current application route.
document.addEventListener('click', event => {
  const anchor = (event.target as HTMLElement | null)?.closest('a');
  if (!anchor) return;
  const href = anchor.getAttribute('href') || '';
  if (href.startsWith('#') && !href.startsWith('#/')) {
    event.preventDefault();
    document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView({behavior:'smooth',block:'start'});
  } else if (/^https?:/i.test(href)) {
    event.preventDefault();
    alert('離線預覽不會開啟外部網站；此連結只用來展示操作位置。');
  }
}, true);

document.getElementById('preview-reset')?.addEventListener('click', () => {
  if (!confirm('重設所有示範操作並回到預設的兩個專案？')) return;
  location.hash = '/projects';
  location.reload();
});

document.addEventListener('change', event => {
  if ((event.target as HTMLElement | null)?.matches('.theme-picker')) {
    try { localStorage.setItem('doc-harbor-preview-theme', (event.target as HTMLSelectElement).value); } catch {}
  }
});
