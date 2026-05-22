const load   = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const store  = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const getKey = ()     => localStorage.getItem('gemini_key') || '';
const setKey = (v)    => localStorage.setItem('gemini_key', v.trim());

let deck = load('srs_deck', []);
let queue = [], current = null, flipped = false, sessionDone = 0;
const saveDeck = () => store('srs_deck', deck);

function sm2(iv, ef, reps, q) {
  if (q < 3) return { iv: 1, ef: Math.max(1.3, ef - 0.2), reps: 0 };
  const nef = Math.max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  const ni  = reps === 0 ? 1 : reps === 1 ? 6 : Math.round(iv * nef);
  return { iv: ni, ef: nef, reps: reps + 1 };
}

const getDue = () => deck.filter(c => c.nextReview <= Date.now());
const el     = id => document.getElementById(id);
const setMsg = (id, txt, cls) => { const e = el(id); e.textContent = txt; e.className = 'msg' + (cls ? ' ' + cls : ''); };

function updateStats() {
  el('s-due').textContent      = getDue().length;
  el('s-total').textContent    = deck.length;
  el('s-mastered').textContent = deck.filter(c => c.interval >= 21).length;
}

function switchTab(t) {
  ['study', 'import', 'deck'].forEach(n => {
    el('tab-' + n).classList.toggle('active', n === t);
    el('sec-' + n).classList.toggle('active', n === t);
  });
  if (t === 'study')  initStudy();
  if (t === 'deck')   renderDeck();
  if (t === 'import') checkKeyNotice();
}

function initStudy() {
  updateStats();
  queue = [...getDue()].sort(() => Math.random() - 0.5);
  sessionDone = 0;
  if (!queue.length) {
    el('study-area').innerHTML = `
      <div class="done">
        <div class="done-icon">${deck.length ? '✓' : '📚'}</div>
        <h3>${deck.length ? '¡Todo al día!' : 'Mazo vacío'}</h3>
        <p>${deck.length
          ? 'No hay tarjetas para hoy.<br>Vuelve mañana o importa más historias.'
          : 'Ve a <strong>Importar</strong> y pega tu primera historia en inglés.'
        }</p>
      </div>`;
    return;
  }
  showCard();
}

function showCard() {
  if (!queue.length) {
    el('study-area').innerHTML = `
      <div class="done">
        <div class="done-icon">🎉</div>
        <h3>¡Sesión completada!</h3>
        <p>Repasaste ${sessionDone} tarjeta${sessionDone !== 1 ? 's' : ''} hoy.</p>
      </div>`;
    updateStats();
    return;
  }
  current = queue[0];
  flipped = false;
  const total = getDue().length + sessionDone;
  const pct   = total > 0 ? Math.round((sessionDone / total) * 100) : 100;

  el('study-area').innerHTML = `
    <div class="pw"><div class="pf" style="width:${pct}%"></div></div>
    <div class="counter">${sessionDone} / ${total}</div>
    <div class="scene" onclick="flipCard()" role="button">
      <div class="inner" id="ci">
        <div class="face">
          <div class="card-tag">${current.type === 'word' ? 'palabra' : 'frase'}</div>
          <div class="card-main">${current.en}</div>
          ${current.context ? `<div class="card-ctx">"${current.context}"</div>` : ''}
          <div class="card-hint">toca para ver traducción</div>
        </div>
        <div class="face back">
          <div class="card-tag">traducción</div>
          <div class="card-main">${current.es}</div>
          ${current.esContext ? `<div class="card-ctx">"${current.esContext}"</div>` : ''}
        </div>
      </div>
    </div>
    <div id="rr" style="display:none;">
      <p class="r-label">¿Qué tan bien lo recordaste?</p>
      <div class="ratings">
        <button class="rb ra" onclick="rate(0)">✗ No lo sé</button>
        <button class="rb rh" onclick="rate(2)">− Difícil</button>
        <button class="rb rg" onclick="rate(4)">✓ Bien</button>
        <button class="rb re" onclick="rate(5)">↑ Fácil</button>
      </div>
    </div>`;
}

function flipCard() {
  if (flipped) return;
  flipped = true;
  el('ci').classList.add('flipped');
  setTimeout(() => { el('rr').style.display = 'block'; }, 330);
}

function rate(q) {
  const card = deck.find(c => c.id === current.id);
  if (!card) return;
  const r = sm2(card.interval || 0, card.easeFactor || 2.5, card.repetitions || 0, q);
  card.interval    = r.iv;
  card.easeFactor  = r.ef;
  card.repetitions = r.reps;
  card.nextReview  = Date.now() + r.iv * 86400000;
  saveDeck();
  queue.shift();
  if (q < 3) queue.push(current); else sessionDone++;
  showCard();
  updateStats();
}

function checkKeyNotice() {
  el('no-key-notice').style.display = getKey() ? 'none' : 'block';
}

async function extractVocab() {
  const apiKey = getKey();
  if (!apiKey) { openSettings(); return; }

  const text = el('story-input').value.trim();
  if (!text) { setMsg('import-msg', 'Pega una historia primero.', 'err'); return; }

  const btn = el('btn-extract');
  btn.disabled = true;
  el('btn-txt').innerHTML = '<span class="spinner"></span> Analizando historia...';
  setMsg('import-msg', '', '');
  el('preview-area').innerHTML = '';

  try {
    // Llamamos al proxy de Vercel en vez de Gemini directamente
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, text })
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Error al procesar la historia.');
    }

    const items = data.items;
    if (!Array.isArray(items)) throw new Error('Respuesta inesperada. Intenta de nuevo.');

    const fresh = items.filter(nc =>
      nc.en && !deck.some(d => d.en.toLowerCase() === nc.en.toLowerCase())
    );
    const dupes = items.length - fresh.length;

    const newCards = fresh.map(item => ({
      id:          Date.now() + Math.random(),
      en:          item.en || '',
      es:          item.es || '',
      type:        item.type || 'word',
      context:     item.context || '',
      esContext:   item.esContext || '',
      interval:    0,
      easeFactor:  2.5,
      repetitions: 0,
      nextReview:  Date.now()
    }));

    deck.push(...newCards);
    saveDeck();
    updateStats();
    renderPreview(newCards);
    setMsg('import-msg', `✓ ${newCards.length} tarjetas añadidas${dupes ? ` (${dupes} ya existían)` : ''}`, 'ok');
    el('story-input').value = '';

  } catch (e) {
    console.error(e);
    setMsg('import-msg', e.message, 'err');
  }

  btn.disabled = false;
  el('btn-txt').textContent = '✦ Extraer vocabulario';
}

function renderPreview(cards) {
  if (!cards.length) {
    el('preview-area').innerHTML = '<p style="font-size:13px;color:var(--text3);margin-top:8px;">Todas las palabras ya estaban en el mazo.</p>';
    return;
  }
  el('preview-area').innerHTML =
    `<p class="prev-title">Tarjetas añadidas</p>` +
    cards.map(c => `
      <div class="prev-item">
        <div class="p-type">${c.type === 'word' ? 'palabra' : 'frase'}</div>
        <div>
          <div class="p-en">${c.en}</div>
          <div class="p-es">${c.es}</div>
          ${c.context ? `<div class="p-ctx">"${c.context}"</div>` : ''}
        </div>
      </div>`).join('');
}

function renderDeck() {
  el('deck-count').textContent = deck.length + ' tarjeta' + (deck.length !== 1 ? 's' : '');
  const list = el('deck-list');
  if (!deck.length) {
    list.innerHTML = '<div class="empty">El mazo está vacío.<br>Importa una historia para empezar.</div>';
    return;
  }
  const now = Date.now();
  list.innerHTML = deck.map((c, i) => {
    const due  = c.nextReview <= now;
    const days = Math.max(0, Math.round((c.nextReview - now) / 86400000));
    return `<div class="dr">
      <div class="dt">${c.type === 'word' ? 'pal' : 'frase'}</div>
      <div class="den">${c.en}</div>
      <div class="des">${c.es}</div>
      <div class="ddue${due ? ' today' : ''}">${due ? 'hoy' : days + 'd'}</div>
      <button class="ddel" onclick="deleteCard(${i})">✕</button>
    </div>`;
  }).join('');
}

function deleteCard(i) { deck.splice(i, 1); saveDeck(); renderDeck(); updateStats(); }

function clearDeck() {
  if (!deck.length || !confirm('¿Eliminar todas las tarjetas?')) return;
  deck = []; saveDeck(); renderDeck(); updateStats();
}

function openSettings() {
  el('modal').classList.add('open');
  el('api-key-input').value = getKey();
  setMsg('key-msg', '', '');
}
function closeSettings(e) {
  if (!e || e.target === el('modal')) el('modal').classList.remove('open');
}
function saveKey() {
  const k = el('api-key-input').value.trim();
  if (!k) { setMsg('key-msg', 'Ingresa una API key.', 'err'); return; }
  setKey(k);
  setMsg('key-msg', '✓ Guardada correctamente', 'ok');
  checkKeyNotice();
  setTimeout(() => el('modal').classList.remove('open'), 900);
}

function init() {
  updateStats();
  initStudy();
  checkKeyNotice();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', init);
