'use strict';

const LABELS = Object.freeze({waiting: 'Aguardando', active: 'Em atendimento', done: 'Concluída'});
const SERVICES = Object.freeze(['Cadastro', 'Informações', 'Documentos']);
const STORAGE_KEY = 'fila-clara-v1';
const SEED = [
  {id: 1, service: 'Informações', state: 'done'},
  {id: 2, service: 'Cadastro', state: 'waiting'},
  {id: 3, service: 'Documentos', state: 'waiting'},
  {id: 4, service: 'Informações', state: 'waiting'}
];
const byId = id => document.getElementById(id);
const serial = id => 'A' + String(id).padStart(2,'0');

function validState(value) {
  if (!Array.isArray(value) || value.length > 10000) return false;
  const validItems = value.every(t => t && Number.isSafeInteger(t.id) && t.id > 0 &&
    SERVICES.includes(t.service) && typeof t.state === 'string' && Object.hasOwn(LABELS,t.state));
  return validItems && new Set(value.map(t => t.id)).size === value.length &&
    value.filter(t => t.state === 'active').length <= 1;
}

let lastStored; // Raw snapshot last read or successfully written.
let storageReadable = false;

function load() {
  try {
    lastStored = localStorage.getItem(STORAGE_KEY);
    storageReadable = true;
    const saved = JSON.parse(lastStored);
    if (validState(saved)) return saved.sort((a,b) => a.id-b.id);
  } catch {
    // Some browsers disable storage or may have an incompatible old value.
  }
  return SEED.map(t => ({...t}));
}

let tickets = load();

// Best-effort check for changes already saved by another tab. This is not
// an atomic cross-tab transaction: the demo is still for a single operator.
function canChangeQueue() {
  let current;
  try {
    current = localStorage.getItem(STORAGE_KEY);
    storageReadable = true;
  } catch {
    storageReadable = false;
    return true; // Continue in memory, but do not write an unverified snapshot.
  }
  if (current === lastStored || (lastStored === undefined && current === null)) {
    lastStored = current;
    return true;
  }
  try {
    const saved = JSON.parse(current);
    if (validState(saved)) {
      tickets = saved.sort((a,b) => a.id-b.id);
      lastStored = current;
      render();
      byId('feedback').textContent = 'A fila mudou em outra aba. Atualizei a lista; confira e repita a ação.';
      return false;
    }
  } catch {
    // Do not overwrite storage changed to an invalid value by another tab.
  }
  byId('feedback').textContent = 'O armazenamento da fila mudou ou foi removido. Recarregue antes de continuar.';
  return false;
}

function flash(text) {
  try {
    if (!storageReadable) throw new Error('Storage unreadable');
    const snapshot = JSON.stringify(tickets);
    localStorage.setItem(STORAGE_KEY,snapshot);
    lastStored = snapshot;
    byId('feedback').textContent = text;
  } catch {
    byId('feedback').textContent = text + ' O armazenamento local está indisponível nesta sessão.';
  }
}

function render() {
  const status = byId('filter').value;
  const service = byId('filter-service').value;
  const shown = tickets.filter(t => (status === 'all' || t.state === status) &&
    (service === 'all' || t.service === service));
  const list = byId('tickets');
  list.replaceChildren();
  for (const ticket of shown) {
    const li = document.createElement('li');
    li.className = 'ticket';
    const pieces = [
      ['serial',serial(ticket.id)],
      ['service',ticket.service],
      ['state '+ticket.state,LABELS[ticket.state]]
    ];
    for (const [className,text] of pieces) {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      li.append(span);
    }
    list.append(li);
  }
  byId('empty').hidden = shown.length > 0;
  const active = tickets.find(t => t.state === 'active');
  const waiting = tickets.filter(t => t.state === 'waiting').length;
  byId('current').textContent = active ? serial(active.id) : '—';
  byId('n-wait').textContent = waiting;
  byId('n-active').textContent = active ? 1 : 0;
  byId('n-done').textContent = tickets.length - waiting - Number(Boolean(active));
  byId('next').disabled = Boolean(active) || waiting === 0;
  byId('finish').disabled = !active;
}

byId('filter').addEventListener('change',render);
byId('filter-service').addEventListener('change',render);
byId('issue').addEventListener('submit', event => {
  event.preventDefault();
  const service = byId('service').value;
  if (!SERVICES.includes(service) || !canChangeQueue()) return;
  const nextId = (tickets.at(-1)?.id ?? 0) + 1;
  if (!Number.isSafeInteger(nextId) || tickets.length >= 10000) {
    byId('feedback').textContent = 'Limite de senhas desta demonstração atingido.';
    return;
  }
  tickets.push({id: nextId, service, state: 'waiting'});
  render();
  flash('Senha '+serial(nextId)+' emitida.');
});
byId('next').addEventListener('click', () => {
  if (!canChangeQueue()) return;
  if (tickets.some(t => t.state === 'active')) return;
  const first = tickets.find(t => t.state === 'waiting');
  if (!first) return;
  first.state = 'active';
  render();
  byId('finish').focus();
  flash('Senha '+serial(first.id)+' chamada.');
});
byId('finish').addEventListener('click', () => {
  if (!canChangeQueue()) return;
  const active = tickets.find(t => t.state === 'active');
  if (!active) return;
  active.state = 'done';
  render();
  (byId('next').disabled ? byId('service') : byId('next')).focus();
  flash('Atendimento '+serial(active.id)+' concluído.');
});

render();
