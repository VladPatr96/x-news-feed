// items из инбокса → самодостаточный HTML ленты в газетном стиле (референс @omarsar0).
import { escapeHtml } from './lib.mjs';

// Категории как у Elvis: ключ → [подпись, цвет]
const CAT = {
  'coding-agents': ['Coding Agents', '#1a6b4a'],
  'frameworks': ['Frameworks', '#1a6b4a'],
  'agent-research': ['Agent Research', '#1a6b4a'],
  'papers': ['Papers', '#1a6b4a'],
  'models': ['Models', '#1a6b4a'],
  'meta': ['Meta', '#1a6b4a'],
  'other': ['Other', '#1a6b4a'],
};
const TAB_ORDER = ['coding-agents', 'frameworks', 'agent-research', 'papers', 'models', 'meta'];

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['ВОСКРЕСЕНЬЕ', 'ПОНЕДЕЛЬНИК', 'ВТОРНИК', 'СРЕДА', 'ЧЕТВЕРГ', 'ПЯТНИЦА', 'СУББОТА'];

function dayKey(it) {
  const d = it.published || it.added_stamp || '';
  const m = String(d).match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : 'unknown';
}
function fmtDate(key, todayKey) {
  if (key === 'unknown') return { big: 'Без даты', sub: '' };
  const [y, mo, da] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, da));
  const big = `${da} ${MONTHS[mo - 1]} ${y}`;
  const wd = WD[dt.getUTCDay()];
  const today = key === todayKey;
  return { big, sub: today ? `${wd} · СЕГОДНЯ` : wd, today };
}

function tweetUrlOf(it) {
  return /(?:twitter\.com|x\.com)\/[^/]+\/status\/\d+/i.test(it.url || '') ? it.url : '';
}

function story(it) {
  const [catLabel, catColor] = CAT[it.category] || CAT.other;
  const handle = it.handle || (it.source && it.source.startsWith('@') ? it.source : '');
  const tw = tweetUrlOf(it);
  const trBlock = it.translation
    ? `<div class="tr" data-tr><div class="kicker">Проф-перевод</div>${escapeHtml(it.translation).replace(/\n/g, '<br>')}</div>`
    : '';
  return `
  <article class="story ${it.read ? 'read' : ''}" data-id="${escapeHtml(it.id)}" data-cat="${escapeHtml(it.category || 'other')}"
    data-tweet="${escapeHtml(tw)}" data-src="${escapeHtml(it.source_text || '')}">
    <div class="s-top">
      <span class="cat" style="--c:${catColor}">${catLabel}</span>
      ${handle ? `<span class="dot">•</span><span class="handle">${escapeHtml(handle)}</span>` : ''}
      <a class="openx" href="${escapeHtml(it.url)}" target="_blank" rel="noopener">OPEN ON X ↗</a>
    </div>
    <h2 class="s-title"><a href="${escapeHtml(it.url)}" target="_blank" rel="noopener">${escapeHtml(it.title_ru)}</a></h2>
    <p class="s-why"><b>Почему важно:</b> ${escapeHtml(it.summary_ru)}</p>
    ${trBlock}
    <div class="s-media" data-media hidden></div>
    <div class="s-actions">
      ${(tw || it.source_text) ? '<button class="link-btn" data-act="tweet">SHOW TWEET &amp; MEDIA</button>' : ''}
      <button class="link-btn" data-act="translate">🌐 Проф-перевод</button>
      <button class="link-btn" data-act="read">${it.read ? '↺ В непрочитанное' : '✓ Прочитано'}</button>
    </div>
  </article>`;
}

function dayGroup(key, items, todayKey) {
  const { big, sub } = fmtDate(key, todayKey);
  const n = items.length;
  const word = n % 10 === 1 && n % 100 !== 11 ? 'новость' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'новости' : 'новостей');
  return `
  <section class="day">
    <div class="day-col">
      <div class="day-big">${big}</div>
      ${sub ? `<div class="day-sub">${sub}</div>` : ''}
      <div class="day-n">${n} ${word}</div>
    </div>
    <div class="day-items">${items.map(story).join('')}</div>
  </section>`;
}

export function renderFeed(inbox, settings) {
  const items = inbox.items || [];
  const unread = items.filter(i => !i.read).length;
  const cadence = settings.cadence_hours ?? 4;
  const curator = settings.curator || '@you';
  const todayKey = new Date().toISOString().slice(0, 10);

  // группировка по дню, дни по убыванию
  const groups = new Map();
  for (const it of items) {
    const k = dayKey(it);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  const dayKeys = [...groups.keys()].sort().reverse();
  const updated = dayKeys.length && dayKeys[0] !== 'unknown'
    ? fmtDate(dayKeys[0], todayKey).big : '—';

  const tabs = ['<button class="tab active" data-cat="all">Все</button>']
    .concat(TAB_ORDER.map(c => `<button class="tab" data-cat="${c}">${CAT[c][0]}</button>`)).join('');
  const cadenceOpts = [1, 2, 4, 6, 8, 12, 24]
    .map(h => `<option value="${h}" ${h === cadence ? 'selected' : ''}>${h} ч</option>`).join('');

  const body = items.length
    ? dayKeys.map(k => dayGroup(k, groups.get(k), todayKey)).join('')
    : '<div class="empty">Пока пусто. Нажми «SCAN» или дождись прогона.</div>';

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI News${unread ? ` (${unread})` : ''}</title>
<style>
:root{--bg:#f7f4ec;--panel:#fbf9f3;--fg:#1c1a17;--muted:#6f6a60;--line:#ddd6c6;--green:#1a6b4a;--red:#b5432e;--serif:Georgia,'Times New Roman',serif;--sans:-apple-system,Segoe UI,Roboto,sans-serif}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--sans);font-size:16px;line-height:1.5}
.wrap{max-width:1040px;margin:0 auto;padding:22px 26px 80px}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
.tagline{font-size:15px;color:var(--fg)}
.stats{display:flex;gap:22px;font-size:12px;letter-spacing:.12em;color:var(--muted);font-weight:600}
.stats b{color:var(--fg)}
.updated{margin:14px 0 0;font-size:14px;color:var(--muted)}
.updated b{color:var(--fg)}
hr{border:0;border-top:1.5px solid var(--fg);margin:14px 0 18px}
.tabsbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}
.tab{font:inherit;font-size:14px;font-weight:600;color:var(--muted);background:none;border:none;border-radius:999px;padding:8px 14px;cursor:pointer}
.tab:hover{color:var(--fg)}
.tab.active{background:#1c1a17;color:#fff}
.tabsbar .sp{flex:1}
.search{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:7px 14px;background:var(--panel);min-width:170px}
.search input{border:none;background:none;outline:none;font:inherit;font-size:14px;color:var(--fg);width:100%}
.ctrl{font:inherit;font-size:13px;color:var(--muted);background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:7px 12px;cursor:pointer}
.ctrl:hover{border-color:var(--fg);color:var(--fg)}
select.ctrl{padding:7px 8px}
.meta-row{display:flex;justify-content:space-between;font-size:13px;color:var(--muted);margin:12px 0 6px}
.meta-row b{color:var(--fg)}
.day{display:grid;grid-template-columns:170px 1fr;gap:10px;border-top:1px solid var(--line);padding:26px 0 6px}
.day-col{padding-right:14px}
.day-big{font-family:var(--serif);font-size:22px;line-height:1.15;font-weight:700}
.day-sub{color:var(--red);font-size:12px;font-weight:700;letter-spacing:.08em;margin-top:6px}
.day-n{color:var(--muted);font-size:13px;margin-top:10px}
.day-items{min-width:0}
.story{padding:0 0 30px;max-width:660px}
.story+.story{border-top:1px solid var(--line);padding-top:26px}
.story.read{opacity:.5}
.s-top{display:flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.1em;font-weight:700;margin-bottom:10px}
.cat{color:var(--c);text-transform:uppercase}
.dot{color:var(--line)}
.handle{color:var(--fg);letter-spacing:0;font-weight:600}
.openx{margin-left:auto;color:var(--muted);text-decoration:none;letter-spacing:.06em}
.openx:hover{color:var(--fg)}
.s-title{font-family:var(--serif);font-weight:700;font-size:29px;line-height:1.15;margin:0 0 12px}
.s-title a{color:var(--fg);text-decoration:none}
.s-title a:hover{text-decoration:underline}
.s-why{font-family:var(--serif);font-size:19px;line-height:1.5;margin:0 0 14px}
.s-why b{font-weight:700}
.kicker{font-size:11px;font-weight:700;color:var(--green);text-transform:uppercase;letter-spacing:.1em;margin-bottom:5px}
.tr{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:11px 13px;margin:0 0 14px;font-size:16px}
.s-media{margin:0 0 14px}
.quote{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.quote-h{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.avatar{width:34px;height:34px;border-radius:50%;background:#d9d2c2;display:flex;align-items:center;justify-content:center;font-weight:700;color:#7a7264}
.quote-h .n{font-weight:700}
.quote-h .x{margin-left:auto;font-weight:700;font-size:18px}
.quote p{margin:0;white-space:pre-wrap;font-size:16px;line-height:1.5}
.link-btn{font:inherit;font-size:12px;font-weight:700;letter-spacing:.06em;color:var(--green);background:none;border:none;border-bottom:1.5px solid var(--green);padding:0 0 2px;margin-right:20px;cursor:pointer}
.link-btn:hover{color:var(--fg);border-color:var(--fg)}
.s-actions{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.empty{padding:60px 0;color:var(--muted);text-align:center}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:var(--fg);color:#fff;border-radius:8px;padding:10px 16px;font-size:14px;opacity:0;transition:.2s;pointer-events:none}
.toast.on{opacity:1}
@media(max-width:680px){.day{grid-template-columns:1fr}.s-title{font-size:24px}}
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div class="tagline">Пассивный мониторинг high-signal AI-новостей из X.</div>
    <div class="stats"><span><b>${items.length}</b> STORIES</span><span><b>${dayKeys.filter(k=>k!=='unknown').length}</b> DAYS</span><button class="ctrl" id="scan" style="letter-spacing:.12em">SCAN</button></div>
  </div>
  <div class="updated">Обновлено <b>${updated}</b> · Куратор ${escapeHtml(curator)}${unread ? ` · <b>${unread}</b> непрочитано` : ''}</div>
  <hr>
  <div class="tabsbar">
    ${tabs}
    <span class="sp"></span>
    <span class="search"><span>🔎</span><input id="q" placeholder="Поиск новостей" autocomplete="off"></span>
    <label class="ctrl">каждые&nbsp;<select class="ctrl" id="cadence" style="border:none;background:none;padding:0">${cadenceOpts}</select></label>
    <button class="ctrl" id="unreadf" data-on="0">Непрочитанные</button>
    <button class="ctrl" id="readall">Прочитать всё</button>
  </div>
  <div class="meta-row"><span>Показано <b id="shown">${items.length}</b> из ${items.length}</span><span>Сначала новые · RU-саммари, проф-перевод по клику</span></div>
  <div id="feed">${body}</div>
</div>
<div class="toast" id="toast"></div>
<script>
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),2600);}
async function api(p,b){const r=await fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||('HTTP '+r.status));return j;}
function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;');}
let twLoading=null;
function loadTwitter(){if(window.twttr&&window.twttr.widgets)return Promise.resolve();if(twLoading)return twLoading;twLoading=new Promise(res=>{const s=document.createElement('script');s.src='https://platform.twitter.com/widgets.js';s.charset='utf-8';s.onload=()=>res();document.head.appendChild(s);});return twLoading;}

$$('.story').forEach(st=>{
  const id=st.dataset.id;
  const rb=st.querySelector('[data-act=read]');
  if(rb)rb.onclick=async e=>{const b=e.target;b.disabled=true;try{const j=await api('/api/read',{id});st.classList.toggle('read',j.read);b.textContent=j.read?'↺ В непрочитанное':'✓ Прочитано';setUnread(j.unread);applyFilter();}catch(err){toast('Ошибка: '+err.message);}finally{b.disabled=false;}};
  const tb=st.querySelector('[data-act=tweet]');
  if(tb)tb.onclick=async()=>{
    const box=st.querySelector('[data-media]');
    if(!box.hidden){box.hidden=true;tb.innerHTML='SHOW TWEET &amp; MEDIA';return;}
    box.hidden=false;tb.innerHTML='HIDE TWEET &amp; MEDIA';
    if(box.dataset.done)return;box.dataset.done='1';
    const tw=st.dataset.tweet;
    if(tw){box.innerHTML='<blockquote class="twitter-tweet"><a href="'+tw+'"></a></blockquote>';await loadTwitter();try{window.twttr.widgets.load(box);}catch(e){}}
    else{const src=st.dataset.src||'';const h=(st.querySelector('.handle')||{}).textContent||'';box.innerHTML='<div class="quote"><div class="quote-h"><span class="avatar">'+(h.replace('@','')[0]||'X').toUpperCase()+'</span><span class="n">'+esc(h||'источник')+'</span><span class="x">𝕏</span></div><p>'+esc(src).replace(/\\n/g,'<br>')+'</p></div>';}
  };
  const trb=st.querySelector('[data-act=translate]');
  if(trb)trb.onclick=async e=>{const b=e.target;let box=st.querySelector('[data-tr]');if(box){box.style.display=box.style.display==='none'?'':'none';return;}b.disabled=true;const old=b.textContent;b.textContent='Перевожу…';try{const j=await api('/api/translate',{id});box=document.createElement('div');box.className='tr';box.dataset.tr='';box.innerHTML='<div class="kicker">Проф-перевод</div>'+esc(j.translation).replace(/\\n/g,'<br>');st.querySelector('.s-why').after(box);b.textContent='🌐 Скрыть перевод';}catch(err){toast('Перевод не удался: '+err.message);b.textContent=old;}finally{b.disabled=false;}};
});

let cat='all',unreadOnly=false,q='';
function applyFilter(){
  let shown=0;
  $$('.story').forEach(st=>{
    const okCat=cat==='all'||st.dataset.cat===cat;
    const okUnread=!unreadOnly||!st.classList.contains('read');
    const okQ=!q||st.textContent.toLowerCase().includes(q);
    const vis=okCat&&okUnread&&okQ;st.style.display=vis?'':'none';if(vis)shown++;
  });
  $$('.day').forEach(d=>{d.style.display=[...d.querySelectorAll('.story')].some(s=>s.style.display!=='none')?'':'none';});
  const el=$('#shown');if(el)el.textContent=shown;
}
$$('.tab').forEach(t=>t.onclick=()=>{$$('.tab').forEach(x=>x.classList.remove('active'));t.classList.add('active');cat=t.dataset.cat;applyFilter();});
$('#q').oninput=e=>{q=e.target.value.toLowerCase().trim();applyFilter();};
$('#unreadf').onclick=e=>{unreadOnly=!unreadOnly;e.target.classList.toggle('on');e.target.style.borderColor=unreadOnly?'var(--fg)':'';e.target.style.color=unreadOnly?'var(--fg)':'';applyFilter();};
function setUnread(n){const b=$('#updb');}
$('#readall').onclick=async e=>{e.target.disabled=true;try{await api('/api/read-all');$$('.story').forEach(s=>{s.classList.add('read');const b=s.querySelector('[data-act=read]');if(b)b.textContent='↺ В непрочитанное';});applyFilter();toast('Всё прочитано');}catch(err){toast('Ошибка: '+err.message);}finally{e.target.disabled=false;}};
$('#cadence').onchange=async e=>{try{await api('/api/cadence',{hours:Number(e.target.value)});toast('Частота: каждые '+e.target.value+' ч');}catch(err){toast('Ошибка: '+err.message);}};
$('#scan').onclick=async e=>{e.target.disabled=true;e.target.textContent='SCAN…';try{const j=await api('/api/run');toast('Готово: +'+j.added+' новых');setTimeout(()=>location.reload(),700);}catch(err){toast('Ошибка: '+err.message);e.target.disabled=false;e.target.textContent='SCAN';}};
</script>
</body>
</html>`;
}
