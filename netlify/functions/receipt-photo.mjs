import { getStore } from '@netlify/blobs';
export default async function handler(request){
  if(request.method!=='GET')return new Response('Method not allowed',{status:405});
  const id=new URL(request.url).searchParams.get('id')||'';
  if(!/^[0-9a-f-]{36}$/i.test(id))return new Response('Not found',{status:404});
  try{
    const files=await getStore('zero-receipt-photos-v1').get(`photo/${id}`,{type:'arrayBuffer'});
    if(!files)return new Response('Not found',{status:404});
    return new Response(files,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public,max-age=3600','X-Content-Type-Options':'nosniff'}});
  }catch(e){console.error('Photo load failed',e);return new Response('Image unavailable',{status:503})}
}
