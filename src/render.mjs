// items из инбокса → самодостаточный HTML ленты.
import { escapeHtml } from './lib.mjs';

const CAT = {
  model: ['Модель', '#7c5cff'], paper: ['Статья', '#2e9e6b'],
  tool: ['Инструмент', '#c77d2e'], agent: ['Агент', '#c74b6b'],
  release: ['Релиз', '#2e7dc7'], other: ['Прочее', '#6b7280'],
};

function card(it) {
  const [catLabel, catColor] = CAT[it.category] || CAT.other;
  const src = [it.author, it.source].filter(Boolean).join(' · ');
  const tr = it.translation
    ? `<div class="tr" data-tr><div class="tr-h">Проф-перевод</div>${escapeHtml(it.translation).replace(/\n/g, '<br>')}</div>`
    : '';
  return `
  <article class="card ${it.read ? 'read' : ''}" data-id="${escapeHtml(it.id)}">
    <div class="meta">
      <span class="chip" style="--c:${catColor}">${catLabel}</span>
      ${src ? `<span class="src">${escapeHtml(src)}</span>` : ''}
      ${it.read ? '<span class="badge-read">прочитано</span>' : ''}
    </div>
    <h2><a href="${escapeHtml(it.url)}" target="_blank" rel="noopener">${escapeHtml(it.title_ru)}</a></h2>
    <p class="sum">${escapeHtml(it.summary_ru)}</p>
    ${tr}
    <div class="actions">
      <a class="btn" href="${escapeHtml(it.url)}" target="_blank" rel="noopener">↗ Источник</a>
      <button class="btn" data-act="translate">🌐 Проф-перевод</button>
      <button class="btn" data-act="read">${it.read ? '↺ В непрочитанное' : '✓ Прочитано'}</button>
    </div>
  </article>`;
}

export function renderFeed(inbox, settings) {
  const items = inbox.items || [];
  const unread = items.filter(i => !i.read).length;
  const cadence = settings.cadence_hours ?? 4;
  const lastRun = inbox.last_run ? escapeHtml(inbox.last_run) : '—';
  const cadenceOpts = [1, 2, 4, 6, 8, 12, 24]
    .map(h => `<option value="${h}" ${h === cadence ? 'selected' : ''}>${h} ч</option>`).join('');

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>X News Feed${unread ? ` (${unread})` : ''}</title>
<style>
:root{--bg:#f5f6f8;--card:#fff;--fg:#15181d;--muted:#5b6472;--line:#e4e7ec;--accent:#2e7dc7;--tr-bg:#eef4fb}
@media (prefers-color-scheme:dark){:root{--bg:#0e1116;--card:#171b22;--fg:#e6e9ef;--muted:#9aa4b2;--line:#262c36;--accent:#4b9be6;--tr-bg:#12202f}}
*{box-sizing:border-box}
body{margin:0;font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg)}
header{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line);padding:14px 20px}
.bar{max-width:820px;margin:0 auto;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.bar h1{font-size:18px;margin:0;font-weight:700}
.count{background:var(--accent);color:#fff;border-radius:999px;padding:1px 9px;font-size:13px;font-weight:600}
.bar .sp{flex:1}
.bar label{font-size:13px;color:var(--muted);display:flex;gap:6px;align-items:center}
select,.tbtn{font:inherit;font-size:13px;background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:5px 9px;cursor:pointer}
.tbtn:hover{border-color:var(--accent)}
.sub{max-width:820px;margin:4px auto 0;font-size:12px;color:var(--muted)}
main{max-width:820px;margin:0 auto;padding:18px 20px 60px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:0 0 14px}
.card.read{opacity:.55}
.meta{display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap}
.chip{font-size:11px;font-weight:700;color:#fff;background:var(--c);border-radius:6px;padding:2px 7px;text-transform:uppercase;letter-spacing:.3px}
.src{font-size:12px;color:var(--muted)}
.badge-read{font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:1px 6px}
.card h2{font-size:17px;margin:2px 0 6px;line-height:1.35}
.card h2 a{color:var(--fg);text-decoration:none}
.card h2 a:hover{color:var(--accent);text-decoration:underline}
.sum{margin:0 0 10px;color:var(--fg)}
.tr{background:var(--tr-bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:0 0 10px;font-size:15px}
.tr-h{font-size:11px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px}
.actions{display:flex;gap:8px;flex-wrap:wrap}
.btn{font:inherit;font-size:13px;background:transparent;color:var(--muted);border:1px solid var(--line);border-radius:8px;padding:5px 10px;cursor:pointer;text-decoration:none}
.btn:hover{border-color:var(--accent);color:var(--accent)}
.btn[disabled]{opacity:.5;cursor:default}
.empty{text-align:center;color:var(--muted);padding:60px 20px}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 16px;font-size:14px;box-shadow:0 6px 24px rgba(0,0,0,.2);opacity:0;transition:.2s;pointer-events:none}
.toast.on{opacity:1}
</style>
</head>
<body>
<header>
  <div class="bar">
    <h1>X News Feed ${unread ? `<span class="count" id="cnt">${unread}</span>` : '<span class="count" id="cnt" style="display:none">0</span>'}</h1>
    <span class="sp"></span>
    <label>каждые
      <select id="cadence">${cadenceOpts}</select>
    </label>
    <button class="tbtn" id="filter" data-mode="unread">Показать все</button>
    <button class="tbtn" id="readall">Прочитать всё</button>
    <button class="tbtn" id="refresh">⟳ Обновить</button>
  </div>
  <div class="sub" id="sub">Последний прогон: ${lastRun}</div>
</header>
<main id="list">
  ${items.length ? items.map(card).join('') : '<div class="empty">Пока пусто. Нажми «⟳ Обновить» или дождись прогона.</div>'}
</main>
<div class="toast" id="toast"></div>
<script>
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),2600);}
async function api(path,body){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||('HTTP '+r.status));return j;}

// пометить прочитанным / вернуть
$$('.card').forEach(cardEl=>{
  const id=cardEl.dataset.id;
  cardEl.querySelector('[data-act=read]').onclick=async e=>{
    const b=e.target;b.disabled=true;
    try{const j=await api('/api/read',{id});cardEl.classList.toggle('read',j.read);b.textContent=j.read?'↺ В непрочитанное':'✓ Прочитано';updateCount(j.unread);applyFilter();}
    catch(err){toast('Ошибка: '+err.message);}finally{b.disabled=false;}
  };
  cardEl.querySelector('[data-act=translate]').onclick=async e=>{
    const b=e.target;
    let box=cardEl.querySelector('[data-tr]');
    if(box){box.style.display=box.style.display==='none'?'':'none';return;}
    b.disabled=true;const old=b.textContent;b.textContent='Перевожу…';
    try{const j=await api('/api/translate',{id});
      box=document.createElement('div');box.className='tr';box.dataset.tr='';
      box.innerHTML='<div class="tr-h">Проф-перевод</div>'+j.translation.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\\n/g,'<br>');
      cardEl.querySelector('.sum').after(box);b.textContent='🌐 Скрыть перевод';
    }catch(err){toast('Перевод не удался: '+err.message);b.textContent=old;}
    finally{b.disabled=false;}
  };
});
function updateCount(n){const c=$('#cnt');c.textContent=n;c.style.display=n>0?'':'none';document.title='X News Feed'+(n>0?' ('+n+')':'');}
// фильтр непрочитанное/все
let mode='unread';
function applyFilter(){$$('.card').forEach(c=>{c.style.display=(mode==='unread'&&c.classList.contains('read'))?'none':'';});}
$('#filter').onclick=e=>{mode=mode==='unread'?'all':'unread';e.target.textContent=mode==='unread'?'Показать все':'Только непрочитанное';applyFilter();};
applyFilter();
// прочитать всё
$('#readall').onclick=async e=>{e.target.disabled=true;try{const j=await api('/api/read-all');$$('.card').forEach(c=>{c.classList.add('read');const b=c.querySelector('[data-act=read]');if(b)b.textContent='↺ В непрочитанное';});updateCount(j.unread);applyFilter();}catch(err){toast('Ошибка: '+err.message);}finally{e.target.disabled=false;}};
// частота
$('#cadence').onchange=async e=>{try{await api('/api/cadence',{hours:Number(e.target.value)});toast('Частота: каждые '+e.target.value+' ч');}catch(err){toast('Ошибка: '+err.message);}};
// обновить сейчас
$('#refresh').onclick=async e=>{e.target.disabled=true;e.target.textContent='Обновляю…';try{const j=await api('/api/run');toast('Готово: +'+j.added+' новых');setTimeout(()=>location.reload(),700);}catch(err){toast('Ошибка: '+err.message);e.target.disabled=false;e.target.textContent='⟳ Обновить';}};
</script>
</body>
</html>`;
}
