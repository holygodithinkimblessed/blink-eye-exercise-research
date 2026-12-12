import model from './assessment-model.json';
export type GazeFrame={t:number;x:number;y:number;yaw:number;pitch:number;valid:boolean};
export type Trial={direction:number;frames:GazeFrame[];baseline:{x:number;y:number;yaw:number;pitch:number}};
export type Assessment={direction:number;label:'correct'|'partial'|'incorrect'|'unrated';features:number[];validFraction:number;reason:string};
export const directions=['오른쪽','오른쪽 아래','아래쪽','왼쪽 아래','왼쪽','왼쪽 위','위쪽','오른쪽 위'];
export const labels={correct:'정확한 수행 경향',partial:'부분 수행 경향',incorrect:'부정확한 수행 경향',unrated:'판정 보류'};
export const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/Math.max(1,xs.length);
function quantile(xs:number[],q:number){const a=[...xs].sort((x,y)=>x-y),p=(a.length-1)*q,lo=Math.floor(p);return a[lo]+(a[Math.ceil(p)]-a[lo])*(p-lo);}
export function classify(features:number[]){if(features.length!==8||features.some(x=>!Number.isFinite(x)))throw new Error('Invalid assessment features');const z=[1,...features.map((v,i)=>(v-model.mean[i])/model.std[i])];const scores=model.classes.map((_,j)=>z.reduce((s,v,i)=>s+v*model.weights[i][j],0));return model.classes[scores.indexOf(Math.max(...scores))] as 'correct'|'partial'|'incorrect';}
export function extractFeatures(frames:GazeFrame[],direction:number,baseline:Trial['baseline']){
 const a=direction*Math.PI/4,dx=Math.cos(a),dy=Math.sin(a);const valid=frames.filter(f=>f.valid&&[f.x,f.y,f.yaw,f.pitch].every(Number.isFinite));
 if(valid.length<2||!valid.some(f=>f.t>=1))return null;
 const v=valid.map(f=>({t:f.t,x:f.x-baseline.x,y:f.y-baseline.y,yaw:angleDelta(f.yaw,baseline.yaw),pitch:angleDelta(f.pitch,baseline.pitch)}));
 const errors=v.map(f=>Math.hypot(f.x-.3*dx,f.y-.3*dy));const proj=v.map(f=>f.x*dx+f.y*dy);let path=0;for(let i=1;i<v.length;i++)path+=Math.hypot(v[i].x-v[i-1].x,v[i].y-v[i-1].y);
 const reached=proj.findIndex(p=>p>.12);
 return [mean(errors.filter((_,i)=>v[i].t>=1)),quantile(proj,.9)/.3,reached<0?3:v[reached].t,Math.sqrt(mean(v.flatMap(f=>[f.yaw*f.yaw,f.pitch*f.pitch]))),valid.length/frames.length,errors.filter(e=>e<.12).length/errors.length,Math.hypot(v.at(-1)!.x-v[0].x,v.at(-1)!.y-v[0].y)/Math.max(path,1e-6),mean(v.map(f=>Math.abs(-f.x*dy+f.y*dx)))];
}
// Resample measured timestamps to the training generator's 20 Hz grid.
// Gaps over 200 ms stay invalid instead of inventing a trajectory.
export function resample(frames:GazeFrame[]):GazeFrame[]{
 const sorted=frames.filter(f=>Number.isFinite(f.t)).sort((a,b)=>a.t-b.t);return Array.from({length:60},(_,i)=>{const t=i/20;let right=sorted.findIndex(f=>f.t>=t);const exact=sorted[right];if(exact&&Math.abs(exact.t-t)<1e-6)return {...exact,t};const a=sorted[right-1],b=sorted[right];if(right<1||!a||!b||!a.valid||!b.valid||b.t-a.t>.2)return {t,x:0,y:0,yaw:0,pitch:0,valid:false};const u=(t-a.t)/(b.t-a.t);return {t,x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,yaw:a.yaw+angleDelta(b.yaw,a.yaw)*u,pitch:a.pitch+angleDelta(b.pitch,a.pitch)*u,valid:true};});
}
export function assess(trial:Trial):Assessment{
 const frames=resample(trial.frames),features=extractFeatures(frames,trial.direction,trial.baseline),validFraction=frames.filter(f=>f.valid).length/60;
 const unique=new Set(trial.frames.filter(f=>f.valid).map(f=>f.t)).size;
 if(!features||validFraction<.8||unique<20)return {direction:trial.direction,label:'unrated',features:features??[],validFraction,reason:'유효한 시선 표본이 부족합니다. 밝은 곳에서 다시 보정해 주세요.'};
 const label=classify(features);
 if(features[1]<.25||(label==='correct'&&(features[5]<.2||features[0]>.16)))return {direction:trial.direction,label:'unrated',features,validFraction,reason:'목표 도달 신호와 모델 출력이 일치하지 않습니다. 시선을 다시 보정한 뒤 측정해 주세요.'};
 return {direction:trial.direction,label,features,validFraction,reason:features[3]>.09?'머리 움직임을 줄이고 눈으로 목표를 따라가 보세요.':features[0]>.16?'목표점을 충분히 바라본 뒤 다음 동작으로 넘어가세요.':features[2]>1?'중앙에서 준비한 뒤 점이 움직이면 천천히 따라가세요.':'편안한 범위를 유지하며 같은 동작을 반복해 보세요.'};
}
export function downloadSession(trials:Trial[],results:Assessment[],demo:boolean){
 const rows=['source,model,direction,t_seconds,gaze_x,gaze_y,yaw,pitch,valid,predicted_label,ground_truth,baseline_x,baseline_y,baseline_yaw,baseline_pitch'];
 for(const trial of trials)for(const f of trial.frames)rows.push([demo?'simulated_demo':'webcam','synthetic-logistic-v1',directions[trial.direction],f.t,f.x,f.y,f.yaw,f.pitch,f.valid?1:0,results.find(r=>r.direction===trial.direction)?.label??'unrated','',trial.baseline.x,trial.baseline.y,trial.baseline.yaw,trial.baseline.pitch].join(','));
 const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.join('\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`blink-${demo?'demo':'webcam'}-${new Date().toISOString().slice(0,10)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

