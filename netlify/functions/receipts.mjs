/** Public classroom gallery: Netlify Blobs persistence, no separate database keys. */
import { getStore } from '@netlify/blobs';

const receiptsStore = () => getStore('zero-receipt-public-v1');
const photosStore = () => getStore('zero-receipt-photos-v1');
const surveysStore = () => getStore('zero-receipt-research-v1');
const HEADERS = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': 'same-origin' };
const json = (value,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const text = (s,max) => typeof s==='string'?s.trim().slice(0,max):'';
const supportedIds = new Set(['walk','cook','repair','pass','unplug','kind','custom']);
const allowedAnswers = { planned:['Yes','No','Not sure'],replaced:['Yes','Partly','No'],shopped:['Yes','No'],again:['Yes','Maybe','No'] };
const safeSurvey = (value) => {
  const survey={};
  if(!value || typeof value!=='object' || Array.isArray(value))return survey;
  for(const [key,allowed] of Object.entries(allowedAnswers)) if(allowed.includes(value[key])) survey[key]=value[key];
  if(typeof value.feedback==='string')survey.feedback=text(value.feedback,400);
  return survey;
};
const validActivity = (a) => {
  if(!a || typeof a!=='object')return null;
  const title=text(a.title,140);
  if(!title)return null;
  let minutes=null;
  if(a.minutes !== null && a.minutes !== '' && a.minutes !== undefined){
    if(!Number.isInteger(Number(a.minutes)) || Number(a.minutes)<1 || Number(a.minutes)>1440) return null;
    minutes=Number(a.minutes);
  }
  return {id:supportedIds.has(a.id)?a.id:'custom',title,minutes};
};
const listAll = async() => {
  const result=await receiptsStore().list({prefix:'receipt/',paginate:false});
  const keys=(result.blobs||[]).map(v=>v.key);
  const records=await Promise.all(keys.slice(0,600).map(key=>receiptsStore().get(key,{type:'json'}).catch(()=>null)));
  return records.filter(r=>r && r.is_public===true && r.hidden!==true).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
};
export default async function handler(request) {
  try {
    if(request.method==='GET'){
      const url=new URL(request.url),offset=Math.min(1000,Math.max(0,Number(url.searchParams.get('offset'))||0));
      const limit=Math.min(24,Math.max(1,Number(url.searchParams.get('limit'))||24));
      const rows=await listAll();
      if(url.searchParams.get('stats')==='1'){
        const counts={};let minutes=0;
        for(const r of rows){minutes+=r.total_minutes||0;for(const a of r.activities||[])counts[a.id]=(counts[a.id]||0)+1}
        const top_moments=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,7).map(([id,n])=>({id,n}));
        return json({total:rows.length,public:rows.length,minutes,top_moments});
      }
      const data=rows.slice(offset,offset+limit).map(({id,created_at,name,receipt_date,activities,total_minutes,memory,photo_url})=>({id,created_at,name,receipt_date,activities,total_minutes,memory,photo_url}));
      return json({data,has_more:offset+limit<rows.length});
    }
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    const bytes=Number(request.headers.get('content-length')||0);
    if(bytes>2400000)return json({error:'Submission is too large. Try a smaller photo.'},413);
    let data;
    try {data=await request.json()} catch {return json({error:'Invalid submission'},400)}
    if(JSON.stringify(data).length>2400000)return json({error:'Submission is too large.'},413);
    const pub=data.is_public===true;
    if(pub && data.consent!==true)return json({error:'Please agree before posting publicly.'},400);
    if(!pub && data.consent===true)return json({error:'Invalid visibility choice.'},400);
    if(!Array.isArray(data.activities) || data.activities.length<1 || data.activities.length>20)return json({error:'Please choose 1–20 activities.'},400);
    const activities=data.activities.map(validActivity);
    if(activities.some(x=>!x))return json({error:'Please check the activity names and times.'},400);
    const date=text(data.receipt_date,10);
    if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))return json({error:'Invalid date'},400);
    const total_minutes=activities.reduce((sum,a)=>sum+(a.minutes||0),0);
    const survey=safeSurvey(data.survey);
    const id=crypto.randomUUID(),created_at=new Date().toISOString();
    if(!pub){
      await surveysStore().setJSON(`survey/${created_at}/${id}`,{created_at,activities:activities.map(a=>({id:a.id,minutes:a.minutes,title:a.id==='custom'?'Custom activity':a.title})),total_minutes,survey});
      return json({ok:true,public:false});
    }
    let photo_url=null;
    if(data.photo){
      if(typeof data.photo!=='string'||data.photo.length>2050000)return json({error:'Please choose a photo smaller than 1.5 MB.'},400);
      const match=/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(data.photo);
      if(!match)return json({error:'Only JPEG photos are supported.'},400);
      const binary=Buffer.from(match[1],'base64');
      if(binary.length>1500000||binary.length<4||binary[0]!==0xff||binary[1]!==0xd8)return json({error:'Please use a valid JPEG photo under 1.5 MB.'},400);
      await photosStore().set(`photo/${id}`,new Uint8Array(binary));
      photo_url=`/.netlify/functions/receipt-photo?id=${id}`;
    }
    const record={id,created_at,name:text(data.name,60),receipt_date:date||null,activities,total_minutes,memory:text(data.memory,200),photo_url,is_public:true,consent:true,hidden:false};
    await receiptsStore().setJSON(`receipt/${created_at}/${id}`,record);
    return json({ok:true,public:true,id});
  } catch(error){console.error('Gallery function failed',error);return json({error:'Gallery service is temporarily unavailable. Please try again.'},503)}
}
