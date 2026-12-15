import type {ReferenceSolver} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/referenceSolver';
import type {CreaseFoldRange} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/types';

/**
 * Batch the force passes of ReferenceSolver's ordinary and coincident Euler
 * steppers during offline recording. Based on the TypeScript port of Origami Simulator
 * (Amanda Ghassaei, MIT, see vendor/simulator/oristudio/packages/origami-simulator/NOTICE).
 *
 * Walk each material edge / triangle / hinge once, in prepared mesh order.
 * Use the same arithmetic and addition order at each vertex as the reference.
 * Normal and state writes round to float32; forces and absolute point sums
 * stay float64. Do not combine the three contributions before accumulating.
 * The model must be freshly seeded by the reference solver, with static pins
 * and material, before its first integration. Live simulation is unaffected.
 */
const epsilon=1e-6;
const bounded=(x:number)=>Math.min(1,Math.max(-1,x));


function restAngles(p:Float32Array,faces:readonly number[][]){
  // Rest angles use division, unlike the multiply by reciprocal in faceForce.
  const unit=(a:number,b:number)=>{
    const x=p[3*b]-p[3*a],y=p[3*b+1]-p[3*a+1],z=p[3*b+2]-p[3*a+2],l=Math.hypot(x,y,z);
    return l<=epsilon?[0,1,0]:[x/l,y/l,z/l];
  };
  const dot=(a:number[],b:number[])=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const angles=new Float64Array(3*faces.length);
  faces.forEach(([a,b,c],i)=>{
    const ab=unit(a,b),ac=unit(a,c),bc=unit(b,c);
    angles.set([Math.acos(bounded(dot(ab,ac))),Math.acos(bounded(-dot(ab,bc))),Math.acos(bounded(dot(ac,bc)))],3*i);
  });
  return angles;
}

function faceForces(vertices:Int32Array,points:Float64Array,normals:Float32Array,nominal:Float64Array,stiffness:number,out:Float64Array){
  out.fill(0);
  for(let f=0;f<vertices.length;f+=3){
    const a=vertices[f],b=vertices[f+1],c=vertices[f+2];
    const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
    const u=points[c]-points[a],v=points[c+1]-points[a+1],w=points[c+2]-points[a+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u,n=Math.hypot(nx,ny,nz);
    normals[f]=n<=epsilon?0:nx/n;normals[f+1]=n<=epsilon?1:ny/n;normals[f+2]=n<=epsilon?0:nz/n;
    if(stiffness<=0)continue;
    const r=points[c]-points[b],s=points[c+1]-points[b+1],t=points[c+2]-points[b+2];
    const lab=Math.hypot(x,y,z),lac=Math.hypot(u,v,w),lbc=Math.hypot(r,s,t);
    if(lab<epsilon||lac<epsilon||lbc<epsilon)continue;
    const i=1/lab,j=1/lac,k=1/lbc;
    const ax=x*i,ay=y*i,az=z*i,bx=u*j,by=v*j,bz=w*j,cx=r*k,cy=s*k,cz=t*k;
    const da=(nominal[f]-Math.acos(bounded(ax*bx+ay*by+az*bz)))*stiffness;
    const db=(nominal[f+1]-Math.acos(bounded(-(ax*cx+ay*cy+az*cz))))*stiffness;
    const dc=(nominal[f+2]-Math.acos(bounded(bx*cx+by*cy+bz*cz)))*stiffness;
    const X=normals[f],Y=normals[f+1],Z=normals[f+2];
    distribute(out,a,b,c,da,db,dc,(Y*az-Z*ay)*i,(Y*bz-Z*by)*j,(Y*cz-Z*cy)*k);
    distribute(out,a+1,b+1,c+1,da,db,dc,(Z*ax-X*az)*i,(Z*bx-X*bz)*j,(Z*cx-X*cz)*k);
    distribute(out,a+2,b+2,c+2,da,db,dc,(X*ay-Y*ax)*i,(X*by-Y*bx)*j,(X*cy-Y*cx)*k);
  }
}

// Each angle contributes to all corners. Preserve the three successive
// additions for each corner, including when it already has earlier faces.
function distribute(out:Float64Array,a:number,b:number,c:number,da:number,db:number,dc:number,ab:number,ac:number,bc:number){
  out[a]+=(ac-ab)*-da;out[a]+=ab*-db;out[a]+=ac*dc;
  out[b]+=ab*-da;out[b]+=(ab+bc)*db;out[b]+=bc*-dc;
  out[c]+=ac*da;out[c]+=bc*-db;out[c]+=(bc-ac)*dc;
}

function beamForces(edge:Int32Array,rest:Float64Array,stiffness:Float64Array,damping:Float64Array,base:Float32Array,delta:Float32Array,speed:Float32Array,out:Float64Array){
  out.fill(0);
  for(let i=0;i<rest.length;i++){
    const a=edge[2*i],b=edge[2*i+1];
    const x=(delta[b]-delta[a])+(base[b]-base[a]);
    const y=(delta[b+1]-delta[a+1])+(base[b+1]-base[a+1]);
    const z=(delta[b+2]-delta[a+2])+(base[b+2]-base[a+2]);
    const length=Math.hypot(x,y,z);
    if(length<epsilon)continue;
    const ratio=rest[i]/length,k=stiffness[i],d=damping[i];
    const fx=(x-x*ratio)*k+(speed[b]-speed[a])*d;
    const fy=(y-y*ratio)*k+(speed[b+1]-speed[a+1])*d;
    const fz=(z-z*ratio)*k+(speed[b+2]-speed[a+2])*d;
    out[a]+=fx;out[a+1]+=fy;out[a+2]+=fz;
    out[b]-=fx;out[b+1]-=fy;out[b+2]-=fz;
  }
}

function hingeForces(hinge:Int32Array,p:Float64Array,normals:Float32Array,theta:Float32Array,target:Float64Array,stiffness:Float64Array,out:Float64Array){
  out.fill(0);
  for(let i=0;i<theta.length;i++){
    const h=6*i,a=hinge[h],b=hinge[h+1],c=hinge[h+2],d=hinge[h+3],f=hinge[h+4],g=hinge[h+5];
    const x=p[d]-p[c],y=p[d+1]-p[c+1],z=p[d+2]-p[c+2],l=Math.hypot(x,y,z);
    const nx=l<=epsilon?0:x/l,ny=l<=epsilon?1:y/l,nz=l<=epsilon?0:z/l;
    const fx=normals[f],fy=normals[f+1],fz=normals[f+2],gx=normals[g],gy=normals[g+1],gz=normals[g+2];
    const angle=Math.atan2((fy*nz-fz*ny)*gx+(fz*nx-fx*nz)*gy+(fx*ny-fy*nx)*gz,bounded(fx*gx+fy*gy+fz*gz));
    let diff=angle-theta[i];
    if(diff < -5)diff+=Math.PI*2;else if(diff>5)diff-=Math.PI*2;
    theta[i]+=diff;
    if(l<epsilon)continue;
    const rx=x*(1/l),ry=y*(1/l),rz=z*(1/l);
    const ax=p[a]-p[c],ay=p[a+1]-p[c+1],az=p[a+2]-p[c+2],bx=p[b]-p[c],by=p[b+1]-p[c+1],bz=p[b+2]-p[c+2];
    const u=rx*ax+ry*ay+rz*az,v=rx*bx+ry*by+rz*bz;
    const ha=Math.sqrt(Math.abs(ax*ax+ay*ay+az*az-u*u)),hb=Math.sqrt(Math.abs(bx*bx+by*by+bz*bz-v*v));
    if(ha<epsilon||hb<epsilon)continue;
    const torque=stiffness[i]*(target[i]-theta[i]),s=u/l,t=v/l;
    for(let k=0;k<3;k++){
      const n=normals[f+k],m=normals[g+k];
      out[a+k]+=n*(torque/ha);
      out[b+k]+=m*(torque/hb);
      out[c+k]+=(n*((1-s)/ha)+m*((1-t)/hb))*-torque;
      out[d+k]+=(n*(s/ha)+m*(t/hb))*-torque;
    }
  }
}

export function createStackRecordingBatch(seed:ReferenceSolver,groups:readonly (readonly number[])[]){
  const {model,options}=seed,{prepared,originalPositions:base,positions,velocities}=model;
  const {facesVertices:faces,edgesVertices:edges,creaseParams:creases}=prepared;
  if(options.integrationType!=='euler'||faces.some(f=>f.length!==3))throw Error('叠层录制需要三角网格和 Euler 积分。');
  const pose=seed.capturePose(),delta=Float32Array.from(pose.displacements),theta=Float32Array.from(pose.creaseAngles);
  const rest=new Float64Array(edges.length),beamK=new Float64Array(edges.length),damping=new Float64Array(edges.length);
  let frequency=0;
  const edge=new Int32Array(2*edges.length),triangle=new Int32Array(3*faces.length),hinge=new Int32Array(6*creases.length);
  edges.forEach(([a,b],i)=>{
    edge[2*i]=3*a;edge[2*i+1]=3*b;
    rest[i]=Math.max(epsilon,model.edgeRestLength(i));
    beamK[i]=Math.max(0,options.axialStiffness)/rest[i];
    const omega=Math.sqrt(beamK[i]);
    frequency=Math.max(frequency,omega);damping[i]=Math.max(0,options.damping)*2*omega;
  });
  faces.forEach(([a,b,c],i)=>triangle.set([3*a,3*b,3*c],3*i));
  creases.forEach(({vertex1,vertex2,edge:e,face1,face2},i)=>hinge.set([3*vertex1,3*vertex2,edge[2*e],edge[2*e+1],3*face1,3*face2],6*i));
  const scale=options.timeStepScale,dt=options.timeStep>0?options.timeStep:frequency<=epsilon?1/60:
    (.9/(2*Math.PI*frequency))*(Number.isFinite(scale)&&scale>0?Math.min(1,Math.max(.05,scale)):1);
  const points=new Float64Array(base.length),normals=new Float32Array(3*faces.length),nominal=restAngles(base,faces);
  const beam=new Float64Array(base.length),bend=new Float64Array(base.length),panel=new Float64Array(base.length);
  const target=new Float64Array(creases.length),hingeK=new Float64Array(creases.length);
  const pins=new Map(pose.pins.map(({index,position})=>[index,position]));
  const used=new Set(groups.flat()),remaining=Array.from({length:prepared.vertexCount},(_,i)=>i).filter(v=>!used.has(v));
  const nodes=[...groups,...remaining.map(v=>[v])].map(ids=>({ids,root:3*ids[0],pin:pins.get(ids.find(v=>pins.has(v))??-1)}));

  let configured=false;
  return {
    // The recorder always gives one target per crease at 100% of the profile.
    profile(ranges:readonly CreaseFoldRange[]){
      const byEdge=new Map(ranges.map(r=>[r.edge,r]));
      creases.forEach(({edge},i)=>{
        const range=byEdge.get(edge);
        if(!range||!Number.isFinite(range.fromAngle)||!Number.isFinite(range.toAngle))throw Error('叠层录制的折角设置不完整。');
        const {fromAngle:a,toAngle:b}=range;
        target[i]=(a+(b-a))*Math.PI/180;
        hingeK[i]=(a===0&&b===0?options.panelStiffness:options.creaseStiffness)*model.edgeRestLength(edge);
      });
      configured=true;
    },
    step(count:number){
      if(!configured)throw Error('叠层录制尚未设置目标折角。');
      for(let iteration=0;iteration<count;iteration++){
        for(let i=0;i<points.length;i++)points[i]=base[i]+delta[i];
        faceForces(triangle,points,normals,nominal,options.faceStiffness,panel);
        beamForces(edge,rest,beamK,damping,base,delta,velocities,beam);
        hingeForces(hinge,points,normals,theta,target,hingeK,bend);
        if(!groups.length){
          // ReferenceSolver.step rounds velocity and displacement separately
          // to float32 *before* position sync. A stack of size one in the
          // reduced system does not have the same integration semantics.
          for(let j=0;j<base.length;j++){
            velocities[j]+=(beam[j]+bend[j]+panel[j])*dt;
            delta[j]+=velocities[j]*dt;
            if(!Number.isFinite(delta[j]))delta[j]=0;
            positions[j]=base[j]+delta[j];
            if(!Number.isFinite(positions[j])){positions[j]=base[j];delta[j]=0;velocities[j]=0;}
          }
          for(const [v,pin] of pins)for(let axis=0;axis<3;axis++){
            const j=3*v+axis;
            velocities[j]=0;positions[j]=pin[axis];delta[j]=pin[axis]-base[j];
          }
          continue;
        }
        // Disjoint integration nodes share mass. All forces are already frozen.
        for(const {ids,root,pin} of nodes)for(let axis=0;axis<3;axis++){
          let total=0;
          for(const v of ids){const j=3*v+axis;total+=beam[j]+bend[j]+panel[j];}
          const speed=pin?0:velocities[root+axis]+dt*total/ids.length;
          const value=pin?pin[axis]:base[root+axis]+(delta[root+axis]+speed*dt);
          for(const v of ids){
            const j=3*v+axis;
            positions[j]=value;velocities[j]=speed;delta[j]=value-base[j];
          }
        }
      }
    },
    projectEulerPositions(project:(positions:number[])=>void){
      const corrected=Array.from(positions);project(corrected);
      for(let i=0;i<corrected.length;i++){
        delta[i]=corrected[i]-base[i];positions[i]=corrected[i];
      }
    },
    readCreaseAngles:()=>theta.slice()
  };
}
