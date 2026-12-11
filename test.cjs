'use strict';
// Teste com Node: executa o mesmo script referenciado no HTML contra um DOM mínimo.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const html = readFileSync(join(__dirname, 'index.html'), 'utf8');
const scriptName = html.match(/<script src="([^"]+)" defer>/)[1];
const source = readFileSync(join(__dirname, scriptName), 'utf8');

function open(storage = new Map(), allowStorage = true) {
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
  ids.service.value = 'Cadastro';
  vm.runInNewContext(source, {
    document: {getElementById(id){return ids[id];},createElement(){return new Element();}},
    localStorage: {
      getItem(key){if(!allowStorage) throw new Error('Storage disabled'); return storage.get(key) ?? null;},
      setItem(key,value){if(!allowStorage) throw new Error('Storage disabled'); storage.set(key,value);}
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
