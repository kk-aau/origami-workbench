import test from 'node:test';
import assert from 'node:assert/strict';
import {createDiagramProject,exportDiagramProject} from '../../src/app/diagramProject';
import {generateMiuraHuffmanDocument,miuraHuffmanPreset} from '../../src/app/miuraHuffmanCP';
import {limitedJSON,snapshotLimit,validateSnapshot} from '../../src/tutorial/library/portable';

test('native tessellation practice preserves the generator and geometry in edit and diagram snapshots',()=>{
 for(const model of ['miura','huffman'] as const){
   const doc=generateMiuraHuffmanDocument(miuraHuffmanPreset(model));
   assert.deepEqual(limitedJSON(JSON.stringify(doc),snapshotLimit,'edit'),doc);
   const raw=exportDiagramProject(createDiagramProject(doc));
   assert.deepEqual(validateSnapshot(raw).states[0].doc.metadata,doc.metadata);
   assert.throws(()=>limitedJSON(raw,snapshotLimit),/保留字段/);
   const invalid=JSON.parse(raw);invalid.states[0].doc.metadata.originalMiuraHuffman.source.constructor='unrecognized';
   assert.throws(()=>validateSnapshot(JSON.stringify(invalid)),/保留字段/);
 }
});
