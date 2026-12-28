import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {decodeDraft} from '../../src/tutorial/author/storage';
import {compile,catalog} from '../../src/tutorial/author/draft';
import {adaptPlaybackCards} from '../../src/tutorial/cardViews';
import {loadTutorial} from '../../src/tutorial/schema';

for(const [guide,phase] of [['diagram','before'],['practice-material','before'],['practice-regions','after']]){
  test(guide+' playback maps validated CP references without changing the source',()=>{
    const draft=decodeDraft(readFileSync('tests/fixtures/legacy-tutorial-guides/'+guide+'.tutorial-draft.json','utf8'));
    const original=JSON.stringify(draft);
    const doc=compile(draft);
    adaptPlaybackCards(doc);
    const result=loadTutorial(doc,catalog.registry);
    assert.equal(result.steps[0].viewportId,'card-'+phase);
    assert.ok(result.targets.length);
    assert.ok(result.targets.every(t=>t.viewportId==='card-'+phase));
    assert.equal(JSON.stringify(draft),original);
  });
}
