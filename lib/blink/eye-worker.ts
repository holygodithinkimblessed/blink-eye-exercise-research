import { eyeFeatures } from './math';
let detector:any;
self.onmessage=async (event:MessageEvent)=>{
 const message=event.data;
 try{
  if(message.type==='init'){
   const url='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/vision_bundle.mjs';
   const vision=await import(/* @vite-ignore */ url);
   const files=await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm');
   detector=await vision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
   self.postMessage({type:'ready'});
  }else if(message.type==='frame'){
   const begin=performance.now();
   try{
    const result=detector.detectForVideo(message.bitmap,message.time);
    const points=result.faceLandmarks?.[0];const shapes=result.faceBlendshapes?.[0]?.categories||[];
    const left=shapes.find((s:any)=>s.categoryName==='eyeBlinkLeft')?.score||0;
    const right=shapes.find((s:any)=>s.categoryName==='eyeBlinkRight')?.score||0;
    self.postMessage({type:'result',time:message.time,features:points?eyeFeatures(points,message.aspect):null,closed:left>.5&&right>.5,cost:performance.now()-begin});
   }finally{message.bitmap.close();}
  }
 }catch(error){self.postMessage({type:'error',message:error instanceof Error?error.message:'Eye tracking failed'});}
};
