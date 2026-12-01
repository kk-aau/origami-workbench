import test from 'node:test';
import assert from 'node:assert/strict';
import {diagramPreferenceRequest} from '../../src/app/diagramPreferenceRequest';

test('small writes and null CAS retain the exact existing request protocol',()=>{
  for(const input of [{key:'test',value:'标题'},{key:'test',value:'',expectedValue:null},{key:'test',value:'new',expectedValue:'old'}]){
    assert.equal(diagramPreferenceRequest(input),JSON.stringify(input));
  }
});

test('large request Blob matches JSON bytes including surrogate boundaries and escapes',async()=>{
  const value='x'.repeat(65535)+'😀'+('\n"\\\t中文\ud800\udc00\ud800x\udc00').repeat(100000);
  for(const expectedValue of [undefined,null,value]){
    const input={key:'record',value,expectedValue},body=diagramPreferenceRequest(input);
    assert.ok(body instanceof Blob);assert.equal(body.type,'application/json');
    assert.equal(await body.text(),JSON.stringify(input));assert.deepEqual(JSON.parse(await body.text()),JSON.parse(JSON.stringify(input)));
  }
});
