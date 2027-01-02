import {computeNative,serveKernel} from './oriKernelHost';

if(import.meta.env.VITE_WEB_APP==='true'){
  serveKernel(async input=>(await import('../app/precreaseWasm')).computePrecreaseWasm(input));
}else{
  serveKernel((input,host)=>computeNative('precrease',input,host));
}
