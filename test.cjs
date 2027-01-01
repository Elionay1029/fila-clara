'use strict';
// Teste com Node: executa o mesmo script referenciado no HTML contra um DOM mínimo.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const html = readFileSync(join(__dirname, 'index.html'), 'utf8');
const scriptName = html.match(/<script src="([^"]+)" defer>/)[1];
const source = readFileSync(join(__dirname, scriptName), 'utf8');

function open(storage = new Map(), allowStorage = true, allowWrite = allowStorage) {
  let focused = null;
  class Element {
    constructor() {this.handlers = new Map(); this.children = []; this.textContent = ''; this.disabled = false; this.hidden = false;}
    addEventListener(name, callback) {this.handlers.set(name, callback);}
    fire(name) {this.handlers.get(name)({preventDefault(){}});}
    click() {if (!this.disabled) this.fire('click');}
    append(node) {this.children.push(node);}
    replaceChildren() {this.children = [];}
    focus() {focused = this;}
  }
  const ids = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1],new Element()]));
  ids.filter.value = 'all';
  ids['filter-service'].value = 'all';
  ids.service.value = 'Cadastro';
  vm.runInNewContext(source, {
    document: {getElementById(id){return ids[id];},createElement(){return new Element();}},
    localStorage: {
      getItem(key){if(!allowStorage) throw new Error('Storage disabled'); return storage.get(key) ?? null;},
      setItem(key,value){if(!allowWrite) throw new Error('Storage disabled'); storage.set(key,value);}
    }
  });
  return {ids, storage, activeElement: () => focused};
}

const {ids, storage, activeElement} = open();
assert.equal(ids['n-wait'].textContent, 3);
assert.equal(ids['n-done'].textContent, 1);
assert.equal(ids.finish.disabled, true);
ids.next.click();
assert.equal(ids.current.textContent, 'A02');
assert.equal(ids.next.disabled, true);
ids.next.click();
assert.equal(ids.current.textContent, 'A02');
assert.equal(activeElement(),ids.finish);
ids.finish.click();
assert.equal(ids['n-done'].textContent, 2);
assert.equal(ids.next.disabled, false);
ids.filter.value = 'done';
ids.filter.fire('change');
assert.deepEqual(ids.tickets.children.map(li => li.children[0].textContent), ['A01','A02']);
ids.service.value = 'Documentos';
ids.issue.fire('submit');
assert.equal(ids['n-wait'].textContent, 3);
assert.match(ids.feedback.textContent, /A05 emitida/);
const reopened = open(storage).ids;
assert.equal(reopened['n-done'].textContent, 2);
assert.equal(reopened['n-wait'].textContent, 3);
assert.deepEqual(reopened.tickets.children.at(-1).children.map(n => n.textContent), ['A05','Documentos','Aguardando']);
reopened.filter.value = 'active';
reopened.filter.fire('change');
assert.equal(reopened.empty.hidden, false);
assert.equal(reopened.tickets.children.length, 0);
const storageDisabled = open(new Map(),false).ids;
storageDisabled.issue.fire('submit');
assert.match(storageDisabled.feedback.textContent,/armazenamento local está indisponível/);
const corrupted = open(new Map([['fila-clara-v1', '{"invalid":true}']])).ids;
assert.equal(corrupted['n-wait'].textContent,3);
console.log('OK: fila FIFO, atendimento único, foco, filtro, emissão, persistência e tratamento de armazenamento inválido/indisponível.');

// Dados persistidos podem estar fora de ordem: chamar sempre a menor senha aguardando.
const savedQueue = new Map([['fila-clara-v1', JSON.stringify([
  {id: 9, service: 'Cadastro', state: 'waiting'},
  {id: 4, service: 'Documentos', state: 'waiting'},
  {id: 2, service: 'Informações', state: 'done'}
])]]);
const unsorted = open(savedQueue).ids;
assert.deepEqual(unsorted.tickets.children.map(li => li.children[0].textContent), ['A02','A04','A09']);
unsorted.next.click();
assert.equal(unsorted.current.textContent, 'A04');
const withActive = open(savedQueue).ids;
assert.equal(withActive.current.textContent, 'A04');
assert.equal(withActive.next.disabled, true);
withActive.finish.click();
withActive.next.click();
assert.equal(withActive.current.textContent, 'A09');

// Um estado não textual com representação coercível não é um estado válido.
// O retorno à fila fictícia evita contadores e ações inconsistentes.
for (const bad of [
  [{id: 12, service: 'Cadastro', state: ['waiting']}],
  [{id: 12, service: 'Cadastro', state: 'waiting'}, {id: 12, service: 'Cadastro', state: 'done'}],
  [{id: 12, service: 'Cadastro', state: 'active'}, {id: 13, service: 'Cadastro', state: 'active'}]
]) {
  const recovered = open(new Map([['fila-clara-v1', JSON.stringify(bad)]])).ids;
  assert.deepEqual(recovered.tickets.children.map(li => li.children[0].textContent), ['A01','A02','A03','A04']);
  assert.equal(recovered['n-wait'].textContent, 3);
  assert.equal(recovered['n-active'].textContent, 0);
  recovered.next.click();
  assert.equal(recovered.current.textContent, 'A02');
}
console.log('OK: restauração FIFO, atendimento ativo após recarregar e rejeição de estados inválidos.');

// Another tab must not overwrite newer persisted tickets with an older snapshot.
const shared = new Map();
const firstTab = open(shared).ids;
const secondTab = open(shared).ids;
firstTab.service.value = 'Documentos';
firstTab.issue.fire('submit');
assert.match(firstTab.feedback.textContent, /A05 emitida/);
const updated = shared.get('fila-clara-v1');
secondTab.service.value = 'Cadastro';
secondTab.issue.fire('submit');
assert.equal(shared.get('fila-clara-v1'), updated, 'stale tab must not overwrite A05');
assert.deepEqual(secondTab.tickets.children.at(-1).children.map(n => n.textContent), ['A05','Documentos','Aguardando']);
assert.match(secondTab.feedback.textContent, /outra aba/);
secondTab.issue.fire('submit');
assert.deepEqual(secondTab.tickets.children.at(-1).children.map(n => n.textContent), ['A06','Cadastro','Aguardando']);
console.log('OK: alterações de outra aba preservadas e ação antiga cancelada.');

// Also guard calling and finishing: a stale click may not advance the queue.
const stateShared = new Map();
const one = open(stateShared).ids;
const two = open(stateShared).ids;
one.next.click();
const activeSnapshot = stateShared.get('fila-clara-v1');
two.next.click();
assert.equal(stateShared.get('fila-clara-v1'), activeSnapshot);
assert.equal(two.current.textContent, 'A02');
assert.match(two.feedback.textContent, /outra aba/);
one.finish.click();
one.next.click();
const nextSnapshot = stateShared.get('fila-clara-v1');
two.finish.click();
assert.equal(stateShared.get('fila-clara-v1'), nextSnapshot);
assert.equal(two.current.textContent, 'A03');
assert.equal(two['n-done'].textContent, 2);
two.finish.click();
assert.equal(two['n-done'].textContent, 3);

// A newly corrupt or removed snapshot cannot be silently overwritten.
for (const changed of [null, '{"invalid":true}']) {
  const memory = new Map();
  const page = open(memory).ids;
  page.issue.fire('submit');
  if (changed === null) memory.delete('fila-clara-v1');
  else memory.set('fila-clara-v1', changed);
  page.issue.fire('submit');
  assert.equal(memory.get('fila-clara-v1') ?? null, changed);
  assert.match(page.feedback.textContent,/Recarregue/);
  assert.equal(page['n-wait'].textContent,4);
}
console.log('OK: chamadas e conclusões desatualizadas, remoção e corrupção externas protegidas.');

// Failure to read storage must not allow a blind overwrite, even if writes work.
const protectedMemory = new Map([['fila-clara-v1', JSON.stringify([
  {id: 50, service: 'Documentos', state: 'waiting'}
])]]);
const protectedSnapshot = protectedMemory.get('fila-clara-v1');
const unreadable = open(protectedMemory, false, true).ids;
unreadable.issue.fire('submit');
assert.equal(protectedMemory.get('fila-clara-v1'), protectedSnapshot);
assert.match(unreadable.feedback.textContent, /armazenamento local está indisponível/);
assert.equal(unreadable['n-wait'].textContent, 4);
console.log('OK: não sobrescreve armazenamento que não pôde ler.');

// Combined filters affect visibility only, preserving global counts and FIFO.
const filtered = open().ids;
assert.ok(filtered['filter-service'], 'service filter exists');
filtered['filter-service'].value = 'Documentos';
filtered['filter-service'].fire('change');
assert.deepEqual(filtered.tickets.children.map(li => li.children[0].textContent), ['A03']);
assert.equal(filtered['n-wait'].textContent, 3);
assert.equal(filtered['n-done'].textContent, 1);
filtered.filter.value = 'done';
filtered.filter.fire('change');
assert.equal(filtered.tickets.children.length, 0);
assert.equal(filtered.empty.hidden, false);
filtered.next.click();
assert.equal(filtered.current.textContent, 'A02', 'filter must not change FIFO');
assert.equal(filtered['n-active'].textContent, 1);
filtered.filter.value = 'all';
filtered.filter.fire('change');
assert.equal(filtered.empty.hidden, true);
filtered['filter-service'].value = 'all';
filtered['filter-service'].fire('change');
assert.equal(filtered.tickets.children.length, 4);
console.log('OK: filtros combinados, métricas globais e FIFO preservados.');
