import { database } from '@/db/raw';
import { getChatGPTUser } from '@/app/chatgpt-auth';
const headers = {'Cache-Control':'no-store'};
export async function GET(){
 const user=await getChatGPTUser();
 if(!user)return Response.json({error:'기록을 보려면 로그인해 주세요.'},{status:401,headers});
 try{
  const db=database();
  const [history,leaders,summary]=await db.batch([
   db.prepare('SELECT id,kind,score,duration,detail,created_at FROM activities WHERE user_id=? ORDER BY created_at DESC LIMIT 200').bind(user.userId),
   db.prepare("SELECT user_id, MAX(score) AS score FROM activities WHERE kind='game' GROUP BY user_id ORDER BY score DESC, user_id ASC LIMIT 20"),
   db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN kind='stretch' THEN 1 ELSE 0 END) AS stretches, MAX(CASE WHEN kind='game' THEN score ELSE 0 END) AS best FROM activities WHERE user_id=?").bind(user.userId)
  ]);
  return Response.json({history:history.results.map((r:any)=>({...r,detail:JSON.parse(r.detail)})),summary:summary.results[0],leaders:leaders.results.map((r:any,i:number)=>({rank:i+1,name:r.user_id===user.userId?'나':`플레이어 ${i+1}`,score:r.score,isMe:r.user_id===user.userId}))},{headers});
 }catch(e){console.error('Read activities failed',e);return Response.json({error:'기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'},{status:503,headers});}
}
export async function POST(request:Request){
 const user=await getChatGPTUser();
 if(!user)return Response.json({error:'저장하려면 로그인해 주세요.'},{status:401,headers});
 if(!request.headers.get('content-type')?.startsWith('application/json'))return Response.json({error:'JSON required'},{status:415});
 const origin=request.headers.get('origin');if(origin && origin!==new URL(request.url).origin)return Response.json({error:'Invalid origin'},{status:403});
 try{
  const raw=await request.text();if(raw.length>4096)return Response.json({error:'Too large'},{status:413});
  const b=JSON.parse(raw);if(!/^[a-f0-9-]{36}$/.test(b.id)||!['stretch','vision','game'].includes(b.kind)||!Number.isInteger(b.score)||b.score<0||b.score>20000||!Number.isInteger(b.duration)||b.duration<0||b.duration>1800||!b.detail||typeof b.detail!=='object')return Response.json({error:'유효하지 않은 기록입니다.'},{status:400});
  // Only activity summaries are accepted; never images, landmarks, or camera frames.
  const d=b.detail;const count=(v:unknown)=>Math.max(0,Math.min(8,Math.floor(Number(v)||0)));const detail=b.kind==='game'?{combo:Math.max(0,Math.min(100,Number(d.combo)||0)),accuracy:Math.max(0,Math.min(100,Number(d.accuracy)||0)),mode:d.mode==='camera'?'camera':'manual'}:b.kind==='stretch'?{mode:d.mode==='camera'?'camera':'manual',...(d.assessment===true?{assessment:true,model:'synthetic-logistic-v1',correct:count(d.correct),partial:count(d.partial),incorrect:count(d.incorrect),unrated:count(d.unrated)}:{}),blinks:Math.max(0,Math.min(300,Number(d.blinks)||0)),verified:Math.max(0,Math.min(100,Number(d.verified)||0))}:{left:String(d.left||'').slice(0,40),right:String(d.right||'').slice(0,40),distance:100,pxPerMm:Math.max(0,Math.min(20,Number(d.pxPerMm)||0))};
  await database().prepare('INSERT INTO activities (id,user_id,kind,score,duration,detail,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(b.id,user.userId,b.kind,b.score,b.duration,JSON.stringify(detail),Date.now()).run();
  return Response.json({saved:true},{headers});
 }catch(e){console.error('Save activity failed',e);return Response.json({error:'기록을 저장하지 못했습니다. 다시 저장을 눌러 주세요.'},{status:503,headers});}
}
