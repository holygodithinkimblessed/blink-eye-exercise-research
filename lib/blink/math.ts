export type Point={x:number;y:number;z:number};
const sub=(a:Point,b:Point):Point=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a:Point,b:Point)=>a.x*b.x+a.y*b.y+a.z*b.z;
const norm=(a:Point)=>Math.hypot(a.x,a.y,a.z);
const mul=(a:Point,n:number):Point=>({x:a.x*n,y:a.y*n,z:a.z*n});
const unit=(a:Point)=>mul(a,1/Math.max(1e-8,norm(a)));
const cross=(a:Point,b:Point):Point=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
export const clamp=(n:number,min=0,max=1)=>Math.max(min,Math.min(max,n));
export function eyeFeatures(p:Point[],aspect=1){
 if(p.length<478)return null;
 const pts:Point[]=[];for(const i of [33,263,10,152,468,473,133,362,159,145,386,374]){const v=p[i];pts[i]={x:v.x,y:v.y/aspect,z:v.z};}
 const center=mul({x:pts[33].x+pts[263].x,y:pts[33].y+pts[263].y,z:pts[33].z+pts[263].z},.5);
 const x=unit(sub(pts[263],pts[33])),approx=sub(pts[10],pts[152]);
 const y=unit(sub(approx,mul(x,dot(approx,x)))),z=unit(cross(x,y));
 const distance=norm(sub(pts[263],pts[33]));if(distance<.03)return null;
 const rotate=(v:Point)=>{const d=sub(v,center);return{x:dot(d,x)/distance,y:dot(d,y)/distance,z:dot(d,z)/distance};};
 const q=pts.map(rotate);
 const ratio=(iris:number,a:number,b:number,up:number,down:number)=>{const mid=mul({x:q[a].x+q[b].x,y:q[a].y+q[b].y,z:q[a].z+q[b].z},.5);const width=Math.max(.01,norm(sub(q[a],q[b])));return [(q[iris].x-mid.x)/width,(q[iris].y-(q[up].y+q[down].y)/2)/width];};
 const left=ratio(468,33,133,159,145),right=ratio(473,362,263,386,374);
 const yaw=Math.atan2(z.x,-z.z),pitch=Math.atan2(z.y,Math.hypot(z.x,z.z)),roll=Math.atan2(x.y,x.x);
 return [1,(left[0]+right[0])/2,(left[1]+right[1])/2,yaw,pitch,roll];
}
export type Sample={features:number[];target:number[]};
export function fitGaze(samples:Sample[]){
 const n=6;const solve=(axis:number)=>{const a=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>j===n?samples.reduce((s,p)=>s+p.features[i]*p.target[axis],0):samples.reduce((s,p)=>s+p.features[i]*p.features[j],0)+(i===j?(i===0?.00001:.001):0)));
 for(let i=0;i<n;i++){let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;[a[i],a[pivot]]=[a[pivot],a[i]];const d=a[i][i];if(Math.abs(d)<1e-12)throw new Error('다시 보정해 주세요.');for(let k=i;k<=n;k++)a[i][k]/=d;for(let j=0;j<n;j++){if(i===j)continue;const v=a[j][i];for(let k=i;k<=n;k++)a[j][k]-=v*a[i][k];}}
 return a.map(r=>r[n]);};return [solve(0),solve(1)];
}
export function predictGaze(weights:number[][],features:number[]){return weights.map(w=>clamp(w.reduce((s,v,i)=>s+v*features[i],0)));}
export const visionLevels=[0.1,0.2,0.3,0.5,0.7,1,1.2];
export function optotypeSize(acuity:number,pxPerMm:number,distanceMm=1000){return 2*distanceMm*Math.tan((5/acuity)*Math.PI/(180*60)/2)*pxPerMm;}
