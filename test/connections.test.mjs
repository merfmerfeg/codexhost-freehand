import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {endpoint, localModels, localRoute, readConnections, writeConnections} from '../src/connections.mjs';

test('two servers can publish the same model ID independently of the native provider', () => {
  const model = {id:'org/model',label:'Chat'};
  const servers = ['one','two'].map(id => ({id,name:id,models:[model]}));
  const models = localModels(servers);
  assert.equal(new Set(models.map(m => m.ref.id)).size, 2);
  assert.deepEqual(localRoute(servers, models[1].ref.id), {server:servers[1],model:'org/model'});
  assert.equal(localRoute(servers, 'gpt-6.2-sol'), null);
  assert.throws(() => localRoute(servers.slice(0,1), models[1].ref.id));
});
test('endpoint normalization preserves paths and rejects embedded credentials', () => {
  assert.equal(endpoint('http://localhost:8100/api/v1/'), 'http://localhost:8100/api/v1');
  for (const value of ['file:///tmp/models','https://name:pass@host/v1','https://host/v1?key=x','bad'])
    assert.throws(() => endpoint(value));
});
test('named connections survive re-opening the store', async t => {
  const dir = await mkdtemp(path.join(tmpdir(),'freehand-settings-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  assert.deepEqual(await readConnections(dir), {revision:0,servers:[]});
  const config = {revision:1,servers:[{id:'one',url:'http://localhost:8000/v1',name:'Local',models:[],hasKey:true}]};
  await writeConnections(dir,config);
  assert.deepEqual(await readConnections(dir),config);
  assert.equal(JSON.parse(await readFile(path.join(dir,'connections.json'),'utf8')).servers[0].hasKey,true);
});
