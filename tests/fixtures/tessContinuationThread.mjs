import {parentPort,workerData} from 'node:worker_threads';
import {register} from 'tsx/esm/api';
register();
globalThis.postMessage=(message,transfer=[])=>parentPort.postMessage(message,transfer);
if(workerData==='preview')await import('../../src/workers/tessellationFlat.worker.ts');
else if(workerData==='layers')await import('../../src/workers/flatFold.worker.ts');
else throw Error('Unknown tessellation test thread');
parentPort.on('message',data=>globalThis.onmessage({data}));
