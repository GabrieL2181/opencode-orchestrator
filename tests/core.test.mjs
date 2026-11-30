import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layers } from '../dist/dag/index.js';
import { route } from '../dist/router/index.js';
test('organiza tarefas independentes antes das dependentes sem mutação', () => {
 const nodes = [{id:'a',dependencies:[]},{id:'b',dependencies:[]},{id:'c',dependencies:['a','b']}];
 assert.deepEqual(layers(nodes), [['a','b'],['c']]);
 assert.deepEqual(nodes[2].dependencies,['a','b']);
});
test('rejeita ciclos, dependências ausentes e duplicatas', () => {
 for (const nodes of [[{id:'a',dependencies:['a']}],[{id:'a',dependencies:['b']}],[{id:'a',dependencies:[]},{id:'a',dependencies:[]}]]) assert.throws(() => layers(nodes));
});
test('mantém velocidade independente e usa variante disponível', () => {
 const result = route([{provider:'openai',id:'model-fast',variants:['low']}], {preferred:['openai/missing','openai/model-fast'],reasoning:['high','low']});
 assert.equal(result.model,'model-fast'); assert.equal(result.variant,'low'); assert.equal(result.fallback,true);
});
test('bloqueia provedores não autorizados e não inventa variantes', () => {
 assert.throws(() => route([{provider:'opencode',id:'free',variants:[]}],{preferred:['opencode/free'],reasoning:[]}));
 assert.equal(route([{provider:'openai',id:'model',variants:[]}],{preferred:['openai/model'],reasoning:['high']}).variant,undefined);
});
