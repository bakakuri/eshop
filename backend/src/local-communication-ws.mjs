import {WebSocketServer,WebSocket} from 'ws';
export function attachCommunicationSocket(server,pool,auth){
 const wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
 const clients=new Map();let stopped=false,polling=false,pending=0;
 const reject=(socket,status)=>{if(!socket.destroyed)socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');};
 server.on('upgrade',async(req,socket,head)=>{
  socket.on('error',()=>{});
  const host=req.headers.host||'';
  if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)||req.headers.origin!=='http://'+host)return reject(socket,'403 Forbidden');
  let url;try{url=new URL(req.url,'http://'+host);}catch{return reject(socket,'400 Bad Request');}
  if(url.pathname!=='/api/v1/communication/live')return reject(socket,'404 Not Found');
  if(stopped||clients.size+pending>=32)return reject(socket,'503 Service Unavailable');
  pending++;
  try{
   const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('eshop_local_session='))?.slice('eshop_local_session='.length);
   const user=await auth.me(token);
   if(!user)return reject(socket,'401 Unauthorized');
   if(url.searchParams.get('userId')!==user.id)return reject(socket,'403 Forbidden');
   if(stopped||[...clients.values()].filter(c=>c.id===user.id).length>=4)return reject(socket,'503 Service Unavailable');
   if(socket.destroyed)return;
   wss.handleUpgrade(req,socket,head,ws=>{
    clients.set(ws,{id:user.id,role:user.role,token,version:null});
    ws.on('error',()=>ws.terminate());ws.on('close',()=>clients.delete(ws));
    // HTTP persists all messages; this channel is server-to-client invalidation only.
    ws.on('message',()=>ws.close(1008,'read only'));
    ws.send(JSON.stringify({type:'ready'}));
   });
  }catch{return reject(socket,'503 Service Unavailable');}finally{pending--;}
 });
 const timer=setInterval(async()=>{
  if(polling||stopped||!clients.size)return;polling=true;
  try{
   for(const [ws,c] of clients){
    if(ws.readyState!==WebSocket.OPEN)continue;
    try{
     const user=await auth.me(c.token);
     if(!user||user.id!==c.id||user.role!==c.role){ws.close(1008,'session expired');continue;}
     const {rows:[r]}=await pool.query(`SELECT
       (SELECT coalesce(max(id),0)::text FROM shop.communication_notifications WHERE user_id=$1) AS newest,
       (SELECT count(*)::text FROM shop.communication_notifications WHERE user_id=$1 AND read_at IS NULL AND archived_at IS NULL) AS unread,
       (SELECT coalesce(max(id),0)::text FROM shop.communication_messages WHERE author_id=$1) AS sent`,[c.id]);
     const version=JSON.stringify(r);
     if(c.version!==version){c.version=version;if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<4096)ws.send(JSON.stringify({type:'changed'}));}
    }catch{ws.close(1011,'unavailable');}
   }
  }finally{polling=false;}
 },1000);timer.unref();
 const shutdown=()=>{stopped=true;clearInterval(timer);for(const ws of clients.keys())ws.terminate();wss.close();};
 const close=server.close.bind(server);server.close=(...args)=>{shutdown();return close(...args);};
 return {revoke(token){for(const [ws,c] of clients)if(c.token===token)ws.close(1008,'logout');}};
}
