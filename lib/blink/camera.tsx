"use client";
import {useState,useRef,useEffect,useCallback} from 'react';
import {Camera,CameraOff,ScanFace,CheckCircle2,RefreshCw} from 'lucide-react';
import {eyeFeatures,fitGaze,predictGaze,clamp,type Sample} from '@/lib/blink/math';
import {Progress} from '@/components/ui/progress';
export type Tracking={ready:boolean;face:boolean;x:number;y:number;blinks:number;closed:boolean;features:number[]|null;timestamp:number;rawX:number;rawY:number};
export const initialTracking:Tracking={ready:false,face:false,x:.5,y:.5,blinks:0,closed:false,features:null,timestamp:0,rawX:.5,rawY:.5};
const targets=[[.5,.5],[.12,.5],[.88,.5],[.5,.15],[.5,.85]];
export function useEyeCamera(){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),model=useRef<Worker|null>(null),generation=useRef(0),frame=useRef(0),weights=useRef<number[][]|null>(null);
 const tracking=useRef<Tracking>({...initialTracking});const [data,setData]=useState<Tracking>({...initialTracking});const [status,setStatus]=useState('off');const [error,setError]=useState('');const [calibration,setCalibration]=useState(-1);const [captureProgress,setCaptureProgress]=useState(0);
 const calibrated=useRef(false),samples=useRef<Sample[]>([]),calState=useRef({index:-1,started:0,count:0}),blinkState=useRef({closed:false,at:0});
 const stop=useCallback(()=>{generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;model.current?.terminate();model.current=null;weights.current=null;calibrated.current=false;tracking.current={...initialTracking};setData({...initialTracking});blinkState.current={closed:false,at:0};setStatus('off');setCalibration(-1);calState.current.index=-1;if(video.current)video.current.srcObject=null;},[]);
 useEffect(()=>()=>{generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());model.current?.terminate();},[]);
 const calibrate=()=>{weights.current=null;calibrated.current=false;samples.current=[];calState.current={index:0,started:performance.now(),count:0};setCalibration(0);setCaptureProgress(0);setError('');tracking.current.ready=false;setData({...tracking.current});};
 async function start(){if(status==='loading')return;stop();const run=generation.current;setStatus('loading');setError('');try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('이 브라우저에서는 카메라를 사용할 수 없습니다.');
  const media=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480,frameRate:{ideal:30,max:30},facingMode:'user'},audio:false});if(run!==generation.current){media.getTracks().forEach(t=>t.stop());return;}stream.current=media;
  if(!video.current)throw new Error('카메라 화면을 찾지 못했습니다.');video.current.srcObject=media;await video.current.play();if(run!==generation.current)return;
  const detector=new Worker(new URL('./eye-worker.ts',import.meta.url),{type:'module'});
  model.current=detector;
  await new Promise<void>((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('인식 모델을 불러오지 못했습니다. 네트워크를 확인하고 다시 연결해 주세요.')),45000);detector.onmessage=e=>{if(e.data.type==='ready'){clearTimeout(timeout);resolve();}else if(e.data.type==='error'){clearTimeout(timeout);reject(new Error(e.data.message));}};detector.onerror=()=>{clearTimeout(timeout);reject(new Error('이 브라우저에서 시선 인식을 실행하지 못했습니다. 최신 Chrome 또는 Edge를 이용해 주세요.'));};detector.postMessage({type:'init'});});
  if(run!==generation.current){detector.terminate();return;}setStatus('on');let last=0,lastVideo=-1,busy=false,busyAt=0,interval=70,lastUi=0,lastFace=false;
  detector.onmessage=(event)=>{
   if(run!==generation.current)return;busy=false;const result=event.data;
   if(result.type==='error'){stop();setError('시선 인식이 중단되었습니다. 카메라를 다시 연결해 주세요.');return;}
   if(result.type!=='result')return;
   interval=Math.max(65,Math.min(160,result.cost*1.4));
   const time=result.time,f=result.features;
    if(f){const closed=result.closed;let count=tracking.current.blinks;
     if(closed&&!blinkState.current.closed)blinkState.current.at=time;
     if(!closed&&blinkState.current.closed&&time-blinkState.current.at>65&&time-blinkState.current.at<1000)count++;
     blinkState.current.closed=closed;
     let gaze=weights.current?predictGaze(weights.current,f):[.5,.5];
     const smooth=.35;tracking.current={ready:calibrated.current,face:true,x:tracking.current.x*(1-smooth)+gaze[0]*smooth,y:tracking.current.y*(1-smooth)+gaze[1]*smooth,blinks:count,closed,features:f,timestamp:time,rawX:gaze[0],rawY:gaze[1]};
     const c=calState.current;if(c.index>=0&&!closed){if(time-c.started>800){samples.current.push({features:f,target:targets[c.index]});c.count++;setCaptureProgress(clamp(c.count/22)*100);}if(c.count>=22){if(c.index<4){c.index++;c.started=time;c.count=0;setCalibration(c.index);setCaptureProgress(0);}else{try{const fitted=fitGaze(samples.current);const loss=samples.current.reduce((sum,s)=>{const v=predictGaze(fitted,s.features);return sum+(v[0]-s.target[0])**2+(v[1]-s.target[1])**2;},0)/samples.current.length;const spread=(axis:number)=>Math.max(...samples.current.map(s=>s.features[axis]))-Math.min(...samples.current.map(s=>s.features[axis]));if(loss>.04||spread(1)<.015||spread(2)<.01)throw new Error('Insufficient calibration');weights.current=fitted;calibrated.current=true;tracking.current.ready=true;setCalibration(-1);c.index=-1;}catch{setError('시선 보정에 실패했습니다. 다시 보정해 주세요.');c.index=-1;setCalibration(-1);}}}}
    }else{tracking.current={...tracking.current,face:false,features:null};if(calState.current.index>=0)calState.current.started=time;}
    if(time-lastUi>=150||tracking.current.face!==lastFace){setData({...tracking.current});lastUi=time;lastFace=tracking.current.face;}
  };
  detector.onerror=()=>{if(run===generation.current){stop();setError('시선 인식이 중단되었습니다. 다시 연결해 주세요.');}};
  const tick=(time:number)=>{
   if(run!==generation.current)return;if(busy&&time-busyAt>5000){stop();setError('인식 응답이 지연되었습니다. 카메라를 다시 연결해 주세요.');return;}const v=video.current;
   if(v&&v.readyState>=2&&!busy&&!document.hidden&&time-last>=interval&&v.currentTime!==lastVideo){
    last=time;lastVideo=v.currentTime;busy=true;busyAt=time;
    createImageBitmap(v).then(bitmap=>{if(run!==generation.current){bitmap.close();return;}detector.postMessage({type:'frame',bitmap,time,aspect:v.videoWidth/v.videoHeight},[bitmap]);}).catch(()=>{busy=false;});
   }
   frame.current=requestAnimationFrame(tick);
  };frame.current=requestAnimationFrame(tick);
 }catch(e){if(run!==generation.current)return;stop();setError(e instanceof Error&&e.name==='NotAllowedError'?'카메라 권한이 허용되지 않았습니다. 수동 모드를 이용하거나 브라우저에서 권한을 허용해 주세요.':e instanceof Error?e.message:'카메라를 연결하지 못했습니다.');}}
 return {video,tracking,data,status,error,start,stop,calibrate,calibration,captureProgress};
}
export type EyeCamera=ReturnType<typeof useEyeCamera>;
export function CameraPanel({camera}:{camera:EyeCamera}){return <><section className="camera-panel"><div className="mini-heading"><span><Camera size={18}/> 시선 인식</span><span className={'camera-state '+camera.status}>{camera.status==='on'?'카메라 연결됨':camera.status==='loading'?'연결 중':'카메라 꺼짐'}</span></div><div className="video-box"><video ref={camera.video} muted autoPlay playsInline/>{camera.status!=='on'&&<div className="video-placeholder"><ScanFace size={44}/><span>{camera.status==='loading'?'카메라와 인식 모델을 준비 중입니다.':'시선으로 참여하려면 카메라를 연결하세요.'}</span></div>}</div>{camera.status==='on'?<><p className="camera-feedback">{!camera.data.face?'얼굴이 화면 중앙에 오도록 해 주세요.':camera.data.ready?'시선 보정 완료 · 준비되었습니다.':'화면의 점을 따라보며 시선을 보정하세요.'}</p><div className="button-row"><button className="secondary-button" onClick={camera.calibrate}><RefreshCw size={16}/>{camera.data.ready?'다시 보정':'시선 보정'}</button><button className="icon-button" onClick={camera.stop} aria-label="카메라 끄기"><CameraOff size={19}/></button></div>{camera.data.ready&&<div className="gaze-meter"><span style={{left:`${camera.data.x*100}%`}}/><small>왼쪽</small><small>오른쪽</small></div>}</>:<button className="primary-button full" onClick={camera.start} disabled={camera.status==='loading'}><Camera size={17}/>{camera.status==='loading'?'연결하는 중…':'카메라 연결'}</button>}{camera.error&&<p role="alert" className="error-message">{camera.error}</p>}<p className="fine-print">영상과 시선 정보는 이 기기에서만 처리됩니다. 밝은 곳에서 머리를 편안하게 고정해 주세요.</p></section>
 {camera.calibration>=0&&<div className="calibration-overlay" role="dialog" aria-modal="true" aria-label="시선 보정"><div className="calibration-info"><strong>파란 점을 바라봐 주세요.</strong><p>{camera.calibration+1} / 5 · {camera.data.face?'머리를 고정하고 점을 바라봐 주세요.':'카메라에서 얼굴을 찾고 있습니다.'}</p><Progress value={camera.captureProgress}/><button className="secondary-button" onClick={camera.stop}>보정 취소</button></div><span className="calibration-target" style={{left:`${targets[camera.calibration][0]*100}%`,top:`${targets[camera.calibration][1]*100}%`}}/></div>}</>;}


