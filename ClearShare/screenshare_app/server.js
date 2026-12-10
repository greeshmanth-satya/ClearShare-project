'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const hostPass = process.env.HOST_PASSWORD || '';
const viewPass = process.env.VIEWER_PASSWORD || '';
if (hostPass.length < 12 || viewPass.length < 12 || hostPass === viewPass) {
  console.error('Set distinct HOST_PASSWORD and VIEWER_PASSWORD, each at least 12 characters.'); process.exit(1);
}
const iceServers = [];
if (process.env.STUN_URL) iceServers.push({urls: process.env.STUN_URL});
if (process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_PASSWORD) {
  iceServers.push({urls:process.env.TURN_URL,username:process.env.TURN_USERNAME,credential:process.env.TURN_PASSWORD});
}
const sessions = new Map(); const roles = {host:null, viewer:null};
let pair = 0, approved = false;
const attempts = new Map(); const TTL=25000, MAX_AGE=8*60*60*1000;
function resetPair(){pair++; approved=false; for(const s of sessions.values())s.queue=[];}
function drop(token){const s=sessions.get(token);if(!s)return; sessions.delete(token); if(roles[s.role]===token){roles[s.role]=null;resetPair();}}
function sweep(){const now=Date.now();for(const [t,s] of sessions)if(now-s.seen>TTL||now-s.created>MAX_AGE)drop(t);for(const [k,v] of attempts)if(now-v.start>60000)attempts.delete(k);}
setInterval(sweep,5000).unref();
function eq(a,b){return typeof a==='string'&&crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(),crypto.createHash('sha256').update(b).digest());}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>128*1024)throw Error('large');chunks.push(c);}return JSON.parse(Buffer.concat(chunks).toString()||'{}');}
const assets={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Permissions-Policy','display-capture=(self), camera=(), microphone=()');
  try{
    const url=new URL(req.url,'http://localhost');const p=url.pathname;sweep();
    if(req.method==='GET'&&assets[p]){const [file,type]=assets[p];res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});return res.end(fs.readFileSync(path.join(__dirname,'public',file)));}
    if(p==='/health'&&req.method==='GET')return json(res,200,{ok:true});
    if(!p.startsWith('/api/'))return json(res,404,{error:'Not found'});
    if(p==='/api/login'&&req.method==='POST'){
      const ip=req.socket.remoteAddress||'unknown'; const a=attempts.get(ip)||{start:Date.now(),count:0};
      if(a.count>=20)return json(res,429,{error:'Too many attempts. Retry in a minute.'});
      a.count++;attempts.set(ip,a);
      const {role,password}=await body(req);
      if(!['host','viewer'].includes(role)||!eq(password,role==='host'?hostPass:viewPass))return json(res,401,{error:'Incorrect role or password.'});
      if(roles[role])return json(res,409,{error:'This role already has an active session. Sign out there or retry in 25 seconds.'});
      const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{role,seen:Date.now(),created:Date.now(),queue:[]});roles[role]=token;resetPair();
      return json(res,200,{token,iceServers});
    }
    const token=(req.headers.authorization||'').replace(/^Bearer /,'');const s=sessions.get(token);
    if(!s)return json(res,401,{error:'Session expired. Sign in again.'});s.seen=Date.now();
    if(p==='/api/state'&&req.method==='GET')return json(res,200,{pair,approved,host:!!roles.host,viewer:!!roles.viewer,signals:s.queue.splice(0)});
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed'});
    if(p==='/api/logout'){drop(token);return json(res,200,{ok:true});}
    const data=await body(req);
    if(data.pair!==pair)return json(res,409,{error:'Connection changed. Try again.'});
    if(p==='/api/approve'&&s.role==='host'&&roles.viewer){approved=true;return json(res,200,{ok:true});}
    if(p==='/api/stop'&&s.role==='host'){resetPair();return json(res,200,{ok:true});}
    if(p==='/api/signal'&&approved){
      const other=sessions.get(roles[s.role==='host'?'viewer':'host']);
      const type=data.signal?.type;
      if(!other||!['offer','answer','ice'].includes(type)||(type==='offer'&&s.role!=='host')||(type==='answer'&&s.role!=='viewer'))return json(res,400,{error:'Invalid signal'});
      if(other.queue.length>=128)return json(res,429,{error:'Signal queue full'});
      other.queue.push(data.signal);return json(res,200,{ok:true});
    }
    return json(res,403,{error:'Not permitted'});
  }catch(e){if(!res.headersSent)json(res,400,{error:'Invalid request'});else res.end();}
});
server.listen(Number(process.env.PORT||8080),process.env.BIND_HOST||'127.0.0.1',()=>console.log('ClearShare server listening on port '+(process.env.PORT||8080)));
