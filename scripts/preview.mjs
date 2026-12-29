import http from 'node:http';
import {localEnv} from './local-db.mjs';
import worker from '../worker/index.js';
const args=process.argv.slice(2);
const i=args.indexOf('--port');
const port=Number((i>=0?args[i+1]:args.find(a=>a.startsWith('--port='))?.split('=')[1])||process.env.PORT||3000);
const env=localEnv();
http.createServer(async(req,res)=>{
  // In-memory file operations only. Preview never forwards an event.
  const u=new URL(req.url,'http://localhost');
  const read=req.method==='GET'&&(['/','/api/status','/app.js','/repeat','/repeat.js','/api/repeat','/desktop','/favicon.svg'].includes(u.pathname)||u.pathname.startsWith('/desktop/')||u.pathname.startsWith('/api/desk/'));
  const write=req.method==='POST'&&['/api/desk/file','/api/desk/search'].includes(u.pathname)&&req.headers['x-d5']==='1';
  if(!read&&!write){res.writeHead(405);res.end();return}
  try {
    const headers={'oai-authenticated-user-id':'local-preview'};
    const parts=[];
    if(write){
      Object.assign(headers,{'content-type':'application/json',origin:u.origin,'x-d5':'1'});
      for await(const part of req)parts.push(part);
    }
    const request=new Request(u,{headers,method:req.method,body:write?Buffer.concat(parts):undefined});
    const page=await worker.fetch(request,env,{});
    res.writeHead(page.status,Object.fromEntries(page.headers));
    res.end(Buffer.from(await page.arrayBuffer()));
  } catch {res.writeHead(500);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('D5 preview ready on port',port));
