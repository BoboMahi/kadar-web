import { posterSvg } from '../shared/poster.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const poster = (s) => `data:image/svg+xml;utf8,${encodeURIComponent(posterSvg(s))}`;
const date = (d) => `${d.split('-').reverse().map(Number).join('. ')}.`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const app = $('#app'), dialog = $('#dialog');
const brand = await fetch('../shared/brand.json').then((r) => r.json());
document.title = `${brand.name} admin`;
const supa = await fetch('../shared/supabase.json').then((r) => r.json());
let session = JSON.parse(sessionStorage.getItem('admin-session') || 'null'), toastTimer;

function say(text) { clearTimeout(toastTimer); $('#toast').textContent = text; toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 3500); }
async function send(path, body, bearer) {
  let res;
  try { res = await fetch(supa.url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: supa.publishableKey, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) }, body: JSON.stringify(body) }); } catch { throw new Error('Nema veze sa Supabaseom. Provjeri internet.'); }
  return { res, data: await res.json().catch(() => ({})) };
}
let refreshing;
async function fresh() {
  if (session && session.expires < Date.now()) {
    refreshing ??= send('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }).then(({ res, data }) => keep(res.ok ? data : null)).finally(() => { refreshing = null; });
    await refreshing;
  }
  if (!session) { logout(); throw new Error('Prijavi se ponovno.'); }
}
async function api(fn, args = {}) {
  await fresh();
  const { res, data } = await send(`/rest/v1/rpc/${fn}`, args, session.access_token);
  if (res.status === 401) logout();
  if (!res.ok) throw new Error(data?.code?.startsWith('PT') ? data.message : 'Nešto nije uspjelo. Pokušaj ponovno.');
  return data;
}
const VIDEO_URL = `${supa.url}/storage/v1/object/public/video/`;
function videoLength(src) {
  return new Promise((ok, no) => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => (Number.isFinite(v.duration) && v.duration >= 1 ? ok(Math.floor(v.duration * 10) / 10) : no(new Error('Trajanje videa nije poznato.'))); v.onerror = () => no(new Error('Preglednik ne može otvoriti ovaj video. Treba MP4 (H.264).')); v.src = src; });
}
/** Salje MP4 na Supabase i vraca adresu i trajanje. */
async function upload(file, progress) {
  if (!/\.mp4$/i.test(file.name)) throw new Error('Datoteka mora biti MP4.');
  if (file.size > supa.maxUploadMb * 1024 * 1024) throw new Error(`Datoteka ima ${Math.ceil(file.size / 1048576)} MB, a najviše smije ${supa.maxUploadMb} MB.`);
  const local = URL.createObjectURL(file); let duration;
  try { duration = await videoLength(local); } finally { URL.revokeObjectURL(local); }
  await fresh();
  const name = `${crypto.randomUUID()}.mp4`;
  await new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${supa.url}/storage/v1/object/video/${name}`);
    for (const [k, v] of Object.entries({ apikey: supa.publishableKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'video/mp4', 'Cache-Control': 'max-age=31536000' })) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => progress(Math.round(e.loaded / e.total * 100));
    x.onload = () => { if (x.status < 300) return ok(); let code; try { code = JSON.parse(x.responseText).statusCode; } catch {} no(new Error(x.status === 413 || code === '413' ? 'Datoteka je prevelika za tvoj Supabase plan.' : 'Slanje nije uspjelo. Provjeri imaš li još prostora na Supabaseu.')); };
    x.onerror = () => no(new Error('Veza je prekinuta. Pokušaj ponovno.'));
    x.send(file);
  });
  return { url: VIDEO_URL + name, duration };
}
/** Brise poslane datoteke koje vise ne koristi nijedna epizoda. */
async function cleanVideos(urls) {
  const own = [...new Set(urls)].filter((u) => u?.startsWith(VIDEO_URL)); if (!own.length) return;
  const used = new Set((await api('admin_shorts_list')).episodes.map((e) => e.video_url));
  for (const u of own.filter((x) => !used.has(x))) await fetch(`${supa.url}/storage/v1/object/video/${u.slice(VIDEO_URL.length)}`, { method: 'DELETE', headers: { apikey: supa.publishableKey, Authorization: `Bearer ${session.access_token}` } }).then((r) => { if (!r.ok) throw new Error('Epizoda je obrisana, ali video datoteka nije.'); });
}
const attempt = (fn) => async (e) => { e?.preventDefault?.(); const b = e?.submitter ?? e?.currentTarget; if (b) b.disabled = true; try { await fn(e); } catch (err) { say(err.message); } finally { if (b) b.disabled = false; } };
function keep(s) { session = s && { access_token: s.access_token, refresh_token: s.refresh_token, expires: Date.now() + (s.expires_in - 60) * 1000 }; if (session) sessionStorage.setItem('admin-session', JSON.stringify(session)); else sessionStorage.removeItem('admin-session'); }
function logout() { keep(null); login(); }

function login() {
  app.innerHTML = `<form class="login"><h1>${esc(brand.name)} admin</h1><label>E-mail<input name="email" type="email" autocomplete="username" required></label><label>Lozinka<input name="password" type="password" autocomplete="current-password" required></label><p class="error" role="alert"></p><button class="main">Prijavi se</button><small>Koristi račun iz aplikacije koji ima admin prava.</small></form>`;
  $('form').onsubmit = async (e) => { e.preventDefault(); try { const { res, data } = await send('/auth/v1/token?grant_type=password', Object.fromEntries(new FormData(e.target))); if (!res.ok) throw new Error(data.error_code === 'invalid_credentials' ? 'E-mail ili lozinka nisu točni.' : data.error_code === 'email_not_confirmed' ? 'Prvo potvrdi račun poveznicom iz e-maila.' : 'Prijava nije uspjela. Pokušaj ponovno.'); keep(data); if (!(await api('me')).admin) { keep(null); throw new Error('Ovaj račun nema pristup admin panelu.'); } route(); } catch (err) { $('.error').textContent = err.message; } };
}

const PAGES = { pregled: ['Pregled', overview], serije: ['Serije', seriesList], shorts: ['Shorts', shortsList], nagrade: ['Nagrade', rewards], korisnici: ['Korisnici', users] };
async function route() {
  if (!session) return login();
  const [page, id] = (location.hash.slice(1) || 'pregled').split('/');
  app.innerHTML = `<div class="shell"><nav aria-label="Glavni izbornik"><strong>${esc(brand.name)}</strong>${Object.entries(PAGES).map(([k, [n]]) => `<button data-page="${k}" ${k === page ? 'aria-current="page"' : ''}>${n}</button>`).join('')}<button class="end" id="out">Odjavi se</button></nav><main><p class="muted">Učitavam...</p></main></div>`;
  app.querySelectorAll('[data-page]').forEach((b) => { b.onclick = () => { if (location.hash === `#${b.dataset.page}`) route(); else location.hash = b.dataset.page; }; });
  $('#out').onclick = async () => { await send('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => {}); logout(); };
  try { await (id ? seriesEdit(id) : (PAGES[page] ?? PAGES.pregled)[1]()); } catch (e) { const m = $('main'); if (m) m.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}

async function overview() {
  const o = await api('admin_overview'), max = Math.max(1, ...o.days.map((d) => d.minutes)), pct = (a, b) => (b ? `${Math.round(a / b * 100)} %` : 'Nema podataka');
  $('main').innerHTML = `<div class="head"><h1>Pregled</h1></div>
    <section class="stats">${[[o.users, 'korisnika'], [o.premium, 'Premium korisnika'], [o.minutes, 'odgledanih minuta'], [pct(o.finished, o.started), 'započetih epizoda je dovršeno'], [pct(o.returning, o.users), 'korisnika gledalo je više dana'], [pct(o.fromShorts, o.shortViews), 'pregleda isječaka vodi u epizodu']].map(([n, l]) => `<div><b>${n}</b><span class="muted">${l}</span></div>`).join('')}</section>
    <section><h2>Odgledane minute, zadnjih 14 dana</h2><div class="chart" role="img" aria-label="${esc(o.days.map((d) => `${date(d.day)} ${d.minutes} min`).join(', '))}">${o.days.map((d) => `<div>${d.minutes || ''}<i style="height:${d.minutes / max * 140}px"></i>${Number(d.day.slice(8))}. ${Number(d.day.slice(5, 7))}.</div>`).join('')}</div></section>
    <section><h2>Najgledanije serije</h2>${o.top.length ? `<table>${o.top.map((t) => `<tr><td>${esc(t.title)}</td><td class="end">${t.minutes < 1 ? 'manje od 1' : Math.round(t.minutes)} min</td></tr>`).join('')}</table>` : '<p class="muted">Pojavit će se nakon prvih gledanja.</p>'}</section>
    ${o.expiring.length ? `<section><h2>Licence koje su istekle ili istječu za 30 dana</h2><table>${o.expiring.map((s) => `<tr><td><a style="color:var(--accent)" href="#serije/${s.id}">${esc(s.title)}</a></td><td class="end">${date(s.license_until)}</td></tr>`).join('')}</table></section>` : ''}`;
}

async function seriesList() {
  const d = await api('admin_series_list');
  const status = (s) => (s.license_until < d.today ? ['bad', 'Licenca istekla'] : s.published ? ['good', 'Objavljeno'] : ['off', 'Skica']);
  $('main').innerHTML = `<div class="head"><h1>Serije</h1><button class="main" id="add">Nova serija</button></div><div class="scroll"><table><thead><tr><th></th><th>Naslov</th><th>Žanrovi</th><th>Epizode</th><th>Status</th><th>Licenca do</th><th></th></tr></thead><tbody>${d.items.map((s) => `<tr><td><img src="${esc(poster(s))}" alt=""></td><td><b>${esc(s.title)}</b>${s.featured ? '<br><small>Istaknuta na Početnoj</small>' : ''}</td><td>${esc(s.genres.join(', '))}</td><td>${s.episodes}</td><td><span class="tag ${status(s)[0]}">${status(s)[1]}</span></td><td>${date(s.license_until)}</td><td class="end"><button data-edit="${s.id}" aria-label="Uredi ${esc(s.title)}">Uredi</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#add').onclick = () => { location.hash = 'serije/nova'; };
  document.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => { location.hash = `serije/${b.dataset.edit}`; }; });
}

async function seriesEdit(id) {
  const isNew = id === 'nova', lists = await api('admin_series_list');
  const s = isNew ? { title: '', description: '', genres: [], moods: [], motif: 'tower', c1: '#14323a', c2: '#2f7f86', c3: '#ffd23f', age: 12, rights_owner: '', countries: 'HR', license_until: '', published: 0, featured: 0, episodes: [], shorts: [] } : await api('admin_series_get', { p_id: Number(id) });
  const names = { tower: 'Kula', sea: 'More', windows: 'Zgrada', road: 'Cesta', house: 'Kuća', door: 'Vrata', planet: 'Planet', eye: 'Oko', rays: 'Zmaj', cup: 'Šalica', rails: 'Tramvaj', forest: 'Šuma' };
  const checks = (name, all, on) => `<fieldset><legend>${name === 'genres' ? 'Žanrovi' : 'Raspoloženja za "Što da gledam?"'}</legend><div class="checks">${all.map((x) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(x)}" ${on.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div></fieldset>`;
  $('main').innerHTML = `<div class="head"><button id="back">Natrag</button><h1>${isNew ? 'Nova serija' : esc(s.title)}</h1>${isNew ? '' : '<button class="danger" id="del">Obriši seriju</button>'}</div>
  <section class="edit"><form id="sform"><label>Naslov<input name="title" value="${esc(s.title)}" maxlength="80" required></label><label>Opis<textarea name="description" maxlength="1000" required>${esc(s.description)}</textarea></label>${checks('genres', lists.genres, s.genres)}${checks('moods', lists.moods, s.moods)}
    <div class="grid"><label>Crtež na posteru<select name="motif">${Object.entries(names).map(([m, n]) => `<option value="${m}" ${m === s.motif ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Tamna boja<input type="color" name="c1" value="${esc(s.c1)}"></label><label>Glavna boja<input type="color" name="c2" value="${esc(s.c2)}"></label><label>Svijetla boja<input type="color" name="c3" value="${esc(s.c3)}"></label></div>
    <div class="grid"><label>Vlasnik prava<input name="rights_owner" value="${esc(s.rights_owner)}" required></label><label>Države<input name="countries" value="${esc(s.countries)}"></label><label>Licenca vrijedi do<input type="date" name="license_until" value="${esc(s.license_until)}" required></label><label>Dobna oznaka<input type="number" name="age" min="0" max="18" value="${s.age}" required></label></div>
    <div class="checks"><label class="check"><input type="checkbox" name="published" ${s.published ? 'checked' : ''}>Objavljeno</label><label class="check"><input type="checkbox" name="featured" ${s.featured ? 'checked' : ''}>Istakni na Početnoj</label></div><div><button class="main">Spremi seriju</button></div></form><img id="preview" alt="Pregled postera" src="${esc(poster(s))}"></section>
  ${isNew ? '<p class="muted">Spremi seriju, pa ćeš joj moći dodati epizode i video datoteke.</p>' : `<section><div class="row" style="justify-content:space-between"><h2>Epizode</h2><div class="row"><button class="main" id="addfiles">Dodaj video datoteke</button><button id="addep">Dodaj preko adrese</button></div></div><p class="muted">Možeš odabrati više MP4 datoteka odjednom, svaka do ${supa.maxUploadMb} MB. Svaka postaje jedna epizoda, redom po nazivu datoteke.</p><div class="scroll"><table>${s.episodes.map((e) => `<tr><td>${e.season}. sezona, ${e.number}. epizoda</td><td><b>${esc(e.title)}</b></td><td>${clock(e.duration)}</td><td class="end"><button data-short="${e.id}">Izreži isječak</button> <button data-ep="${e.id}">Uredi</button> <button class="danger" data-delep="${e.id}">Obriši</button></td></tr>`).join('') || '<tr><td class="muted">Još nema epizoda.</td></tr>'}</table></div></section>
  <section><h2>Shorts</h2><div class="scroll"><table>${s.shorts.map((h) => `<tr><td><b>${esc(h.caption)}</b><br><small>${esc(h.etitle)}, ${clock(h.start_s)} do ${clock(h.end_s)}</small></td><td>${h.spoiler ? '<span class="tag bad">Spoiler</span>' : ''}</td><td class="end"><button data-editshort="${h.id}">Uredi</button> <button class="danger" data-delshort="${h.id}">Obriši</button></td></tr>`).join('') || '<tr><td class="muted">Izreži prvi isječak iz epizode iznad.</td></tr>'}</table></div></section>`}`;
  const form = $('#sform'), read = () => { const f = new FormData(form); return { ...Object.fromEntries(f), genres: f.getAll('genres'), moods: f.getAll('moods'), published: f.has('published'), featured: f.has('featured') }; };
  form.oninput = () => { $('#preview').src = poster(read()); };
  form.onsubmit = attempt(async () => { const r = await api('admin_series_save', { p_id: isNew ? null : s.id, p_data: read() }); say('Serija je spremljena'); if (isNew) location.hash = `serije/${r.id}`; else $('main h1').textContent = read().title; });
  $('#back').onclick = () => { location.hash = 'serije'; };
  if (isNew) return;
  const byId = (x) => s.episodes.find((e) => e.id === Number(x)), refresh = () => seriesEdit(id);
  $('#del').onclick = () => confirmDelete(`seriju "${s.title}" sa svim epizodama i isječcima`, async () => { await api('admin_delete', { p_kind: 'series', p_id: s.id }); location.hash = 'serije'; await cleanVideos(s.episodes.map((e) => e.video_url)); });
  $('#addfiles').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.mp4,video/mp4'; i.multiple = true; i.onchange = () => { if (i.files.length) filesDialog(s, [...i.files], refresh); }; i.click(); };
  $('#addep').onclick = () => episodeDialog({ season: s.episodes.at(-1)?.season ?? 1, number: (s.episodes.at(-1)?.number ?? 0) + 1, title: '', video_url: '', duration: '', intro_end: 0, vtt: '', series_id: s.id }, refresh);
  document.querySelectorAll('[data-ep]').forEach((b) => { b.onclick = () => episodeDialog(byId(b.dataset.ep), refresh); });
  document.querySelectorAll('[data-short]').forEach((b) => { b.onclick = () => shortDialog(byId(b.dataset.short), refresh); });
  document.querySelectorAll('[data-editshort]').forEach((b) => { b.onclick = () => { const h = s.shorts.find((x) => x.id === Number(b.dataset.editshort)); shortDialog(byId(h.episode_id), refresh, h); }; });
  document.querySelectorAll('[data-delep]').forEach((b) => { b.onclick = () => confirmDelete(`epizodu "${byId(b.dataset.delep).title}" i njezine isječke`, async () => { await api('admin_delete', { p_kind: 'episode', p_id: Number(b.dataset.delep) }); await refresh(); await cleanVideos([byId(b.dataset.delep).video_url]); }); });
  document.querySelectorAll('[data-delshort]').forEach((b) => { b.onclick = () => confirmDelete('ovaj isječak', async () => { await api('admin_delete', { p_kind: 'short', p_id: Number(b.dataset.delshort) }); await refresh(); }); });
}

function open(html) { dialog.innerHTML = html; dialog.showModal(); dialog.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => dialog.close(); }); }
dialog.addEventListener('close', () => { dialog.innerHTML = ''; });
function confirmDelete(what, action) {
  open(`<form><h1>Trajno obrisati?</h1><p>Brišeš ${esc(what)}. To se ne može poništiti.</p><div class="row"><button class="danger">Trajno obriši</button><button type="button" data-close>Zadrži</button></div></form>`);
  $('form', dialog).onsubmit = attempt(async () => { await action(); dialog.close(); say('Obrisano'); });
}
function filesDialog(s, files, done) {
  files.sort((a, b) => a.name.localeCompare(b.name, 'hr', { numeric: true }));
  const last = s.episodes.at(-1), title = (n) => n.replace(/\.[^.]+$/, '').replace(/[_.]+/g, ' ').trim().slice(0, 120);
  open(`<form><h1>Dodaj epizode</h1><label style="max-width:160px">Sezona<input type="number" name="season" min="1" max="100" value="${last?.season ?? 1}" required></label>${files.map((f, i) => `<label>Naslov epizode<input name="t${i}" maxlength="120" value="${esc(title(f.name))}" required><small id="st${i}" aria-live="polite">${esc(f.name)}, ${Math.max(1, Math.round(f.size / 1048576))} MB</small></label>`).join('')}<p class="muted">Šalji samo video za koji imaš prava. Ostavi stranicu otvorenom dok slanje traje.</p><div class="row"><button class="main">Pošalji i spremi</button><button type="button" data-close>Zatvori</button></div></form>`);
  const f = $('form', dialog), sent = new Set(); let busy = false;
  dialog.oncancel = (e) => { if (busy) e.preventDefault(); };
  f.onsubmit = attempt(async () => {
    busy = true; $('[data-close]', f).disabled = true; let failed = 0;
    const season = Number(f.season.value); let number = Math.max(0, ...s.episodes.filter((e) => e.season === season).map((e) => e.number));
    try {
      for (const [i, file] of files.entries()) {
        if (sent.has(i)) continue;
        const st = $(`#st${i}`, f); st.className = ''; let video;
        try {
          video = await upload(file, (p) => { st.textContent = `Šaljem: ${p} %`; });
          const data = { series_id: s.id, season, number: number + 1, title: f[`t${i}`].value, video_url: video.url, duration: video.duration, intro_end: 0, vtt: '' }, r = await api('admin_episode_save', { p_id: null, p_data: data });
          s.episodes.push({ ...data, id: r.id }); number++; sent.add(i); st.textContent = 'Spremljeno'; f[`t${i}`].disabled = true;
        } catch (err) { failed++; st.className = 'error'; st.textContent = err.message; if (video) await cleanVideos([video.url]).catch(() => {}); }
      }
    } finally { busy = false; const c = $('[data-close]', f); if (c) c.disabled = false; }
    if (sent.size) await done();
    if (!failed) { dialog.close(); say(files.length === 1 ? 'Epizoda je dodana' : 'Epizode su dodane'); } else say('Neke datoteke nisu poslane. Razlog piše uz svaku.');
  });
}
function episodeDialog(e, done) {
  open(`<form><h1>${e.id ? 'Uredi epizodu' : 'Nova epizoda'}</h1><div class="grid"><label>Sezona<input type="number" name="season" min="1" value="${e.season}" required></label><label>Broj<input type="number" name="number" min="1" value="${e.number}" required></label></div><label>Naslov<input name="title" value="${esc(e.title)}" required></label><label>Adresa videa (MP4)<input type="url" name="video_url" value="${esc(e.video_url)}" required></label>
    <div class="grid"><label>Trajanje u sekundama<input type="number" name="duration" min="1" step="any" value="${e.duration}" required></label><label>Kraj uvoda u sekundama<input type="number" name="intro_end" min="0" step="any" value="${e.intro_end}"></label></div><small>Trajanje se popunjava samo kad upišeš adresu videa.</small><label>Titlovi (WebVTT)<textarea name="vtt" spellcheck="false">${esc(e.vtt)}</textarea></label><div class="row"><button class="main">Spremi epizodu</button><button type="button" data-close>Odustani</button></div></form>`);
  const f = $('form', dialog);
  f.video_url.onchange = () => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) f.duration.value = Math.floor(v.duration * 10) / 10; }; v.onerror = () => say('Video se ne može učitati s te adrese.'); v.src = f.video_url.value; };
  f.onsubmit = attempt(async () => { await api('admin_episode_save', { p_id: e.id ?? null, p_data: { ...Object.fromEntries(new FormData(f)), series_id: e.series_id } }); dialog.close(); say('Epizoda je spremljena'); await done(); });
}
function shortDialog(e, done, h) {
  open(`<form><h1>${h ? 'Uredi isječak' : 'Izreži isječak'}</h1><p class="muted">Pusti video do željene scene i označi početak i kraj. Isječak traje od 15 do 60 sekundi.</p><video src="${esc(e.video_url)}" controls></video><div class="grid"><div><label>Početak (sekunde)<input type="number" name="start_s" min="0" step="any" value="${h?.start_s ?? 0}" required></label><button type="button" id="ms" style="margin-top:8px">Označi početak ovdje</button></div><div><label>Kraj (sekunde)<input type="number" name="end_s" min="0" step="any" value="${h?.end_s ?? Math.min(30, e.duration)}" required></label><button type="button" id="me" style="margin-top:8px">Označi kraj ovdje</button></div></div><p id="len" aria-live="polite"></p>
    <label>Opis isječka<input name="caption" maxlength="200" value="${esc(h?.caption)}" required></label><label class="check"><input type="checkbox" name="spoiler" ${h?.spoiler ? 'checked' : ''}>Sadrži spoiler</label><div class="row"><button class="main">Spremi isječak</button><button type="button" id="play">Pregledaj isječak</button><button type="button" data-close>Odustani</button></div></form>`);
  const f = $('form', dialog), v = $('video', dialog); let stop = Infinity;
  const show = () => { const n = f.end_s.value - f.start_s.value, ok = n >= 15 && n <= 60; $('#len').textContent = `Trajanje: ${Math.round(n)} s${ok ? '' : '. Mora biti od 15 do 60 s.'}`; $('#len').className = ok ? '' : 'error'; };
  const mark = (input) => () => { input.value = Math.round(v.currentTime * 10) / 10; show(); };
  $('#ms').onclick = mark(f.start_s); $('#me').onclick = mark(f.end_s); f.oninput = show; show();
  $('#play').onclick = () => { stop = Number(f.end_s.value); v.currentTime = Number(f.start_s.value); v.play(); };
  if (h) v.onloadedmetadata = () => { v.currentTime = h.start_s; };
  v.onerror = () => say('Video se ne može učitati.');
  v.ontimeupdate = () => { if (v.currentTime >= stop) { v.pause(); stop = Infinity; } };
  f.onsubmit = attempt(async () => { await api('admin_short_save', { p_id: h?.id ?? null, p_data: { episode_id: e.id, start_s: f.start_s.value, end_s: f.end_s.value, caption: f.caption.value, spoiler: f.spoiler.checked } }); dialog.close(); say(h ? 'Isječak je spremljen' : 'Isječak je objavljen'); await done(); });
}

async function shortsList() {
  const d = await api('admin_shorts_list'), ep = (id) => d.episodes.find((e) => e.id === id);
  $('main').innerHTML = `<div class="head"><h1>Shorts</h1><button class="main" id="add" ${d.episodes.length ? '' : 'disabled'}>Novi isječak</button></div>${d.items.length ? `<div class="scroll"><table><thead><tr><th>Isječak</th><th>Scena</th><th>Pregledi</th><th>Lajkovi</th><th></th></tr></thead><tbody>${d.items.map((h) => `<tr><td><b>${esc(h.caption)}</b><br><small>${esc(h.stitle)}, ${esc(h.etitle)}</small>${h.spoiler ? ' <span class="tag bad">Spoiler</span>' : ''}</td><td>${clock(h.start_s)} do ${clock(h.end_s)}</td><td>${h.views}</td><td>${h.likes}</td><td class="end"><button data-editshort="${h.id}">Uredi</button> <button class="danger" data-delshort="${h.id}">Obriši</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Još nema isječaka. Dodaj prvi iz postojeće epizode.</p>'}`;
  $('#add').onclick = () => {
    open(`<form><h1>Iz koje epizode?</h1><label>Epizoda<select name="episode">${d.episodes.map((e) => `<option value="${e.id}">${esc(e.stitle)}: ${e.season}. sezona, ${e.number}. ${esc(e.title)}</option>`).join('')}</select></label><div class="row"><button class="main">Odaberi scenu</button><button type="button" data-close>Odustani</button></div></form>`);
    $('form', dialog).onsubmit = (ev) => { ev.preventDefault(); const e = ep(Number(ev.target.episode.value)); dialog.close(); setTimeout(() => shortDialog(e, shortsList)); };
  };
  document.querySelectorAll('[data-editshort]').forEach((b) => { b.onclick = () => { const h = d.items.find((x) => x.id === Number(b.dataset.editshort)); shortDialog(ep(h.episode_id), shortsList, h); }; });
  document.querySelectorAll('[data-delshort]').forEach((b) => { b.onclick = () => confirmDelete('ovaj isječak', async () => { await api('admin_delete', { p_kind: 'short', p_id: Number(b.dataset.delshort) }); await shortsList(); }); });
}

async function rewards() {
  const s = await api('admin_settings');
  const fields = { signupMin: 'Registracija (min)', referralMin: 'Poziv prijatelja, oboje (min)', dailyEarnCapMin: 'Najviše zarade dnevno (min)', adMin: 'Nagradni oglas (min)', adsPerDay: 'Oglasa dnevno', adSeconds: 'Trajanje oglasa (s)', taskShortsCount: 'Zadatak: broj isječaka', taskShortsMin: 'Zadatak: nagrada za isječke (min)', taskWatchGoalMin: 'Zadatak: cilj gledanja (min)', taskWatchMin: 'Zadatak: nagrada za gledanje (min)', taskGenreMin: 'Zadatak: novi žanr (min)' };
  $('main').innerHTML = `<div class="head"><h1>Nagrade</h1></div><form><div class="grid">${Object.entries(fields).map(([k, l]) => `<label>${l}<input type="number" min="0" name="${k}" value="${s[k]}" required></label>`).join('')}</div>
    <fieldset><legend>Dnevna prijava, minute po danu u nizu</legend><div class="row">${s.dailyMin.map((m, i) => `<label style="width:80px">${i + 1}. dan<input type="number" min="0" name="day" value="${m}" required></label>`).join('')}</div></fieldset>
    <h2 style="margin:12px 0 0">Društvene mreže</h2><div class="grid">${Object.entries(s.social).map(([n, u]) => `<label>${n}<input type="url" name="social-${n}" value="${esc(u)}" placeholder="https://"></label>`).join('')}</div><label class="check"><input type="checkbox" name="followRewardEnabled" ${s.followRewardEnabled ? 'checked' : ''}>Nagradi praćenje</label><label style="max-width:220px">Nagrada za praćenje (min)<input type="number" min="0" name="followMin" value="${s.followMin}" required></label><label class="check"><input type="checkbox" name="testMode" ${s.testMode ? 'checked' : ''}>Testni način: besplatni Premium i simulirani oglasi</label><p class="muted">Isključi testni način prije nego što aplikaciju otvoriš javnosti.</p><p class="muted">Prije nagrađivanja praćenja provjeri pravila svake mreže. Mnoge ne dopuštaju nagrade za praćenje, a aplikacija ne može potvrditi da je korisnik stvarno zapratio.</p><div><button class="main">Spremi nagrade</button></div></form>`;
  $('form').onsubmit = attempt(async (e) => { const f = new FormData(e.target); await api('admin_settings_save', { p_data: { ...Object.fromEntries(f), testMode: f.has('testMode'), dailyMin: f.getAll('day'), followRewardEnabled: f.has('followRewardEnabled'), social: Object.fromEntries(Object.keys(s.social).map((n) => [n, f.get(`social-${n}`)])) } }); say('Nagrade su spremljene'); });
}

async function users() {
  const list = await api('admin_users');
  $('main').innerHTML = `<div class="head"><h1>Korisnici</h1></div>${list.length ? `<div class="scroll"><table><thead><tr><th>Ime</th><th>Registriran</th><th>Stanje</th><th>Odgledano</th><th>Plan</th><th></th></tr></thead><tbody>${list.map((u) => `<tr><td><b>${esc(u.name)}</b>${u.admin ? ' (admin)' : ''}<br><small>${esc(u.email)}</small></td><td>${date(u.day)}</td><td>${Math.floor(Math.max(0, u.balance) / 60)} min</td><td>${Math.round(u.watched / 60)} min</td><td>${u.premium ? 'Premium' : 'Besplatni'}</td><td class="end"><button data-give="${u.id}">Dodaj minute</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Još nema registriranih korisnika.</p>'}`;
  document.querySelectorAll('[data-give]').forEach((b) => { b.onclick = () => { const u = list.find((x) => x.id === b.dataset.give); open(`<form><h1>Dodaj minute</h1><p>Korisnik: ${esc(u.name)}</p><label>Broj minuta<input type="number" name="minutes" min="1" max="1000" value="30" required></label><div class="row"><button class="main">Dodaj minute</button><button type="button" data-close>Odustani</button></div></form>`); $('form', dialog).onsubmit = attempt(async (e) => { await api('admin_grant', { p_user: u.id, p_minutes: Number(e.target.minutes.value) }); dialog.close(); say('Minute su dodane'); await users(); }); }; });
}

window.addEventListener('hashchange', route);
route();
