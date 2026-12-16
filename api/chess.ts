import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {get,put,del,BlobPreconditionFailedError,BlobError} from '@vercel/blob'
import {Chess,type Color,type PieceSymbol,type Square} from 'chess.js'
import type {VercelRequest,VercelResponse} from '@vercel/node'

const derive=promisify(scrypt)
const sessionMs=30*24*60*60*1000
const pagesOrigin = 'https://tekirzey-hash.github.io'
const fromPages = (req: VercelRequest) => req.headers.origin === pagesOrigin
const hash=(value:string)=>createHash('sha256').update(value).digest('hex')
const random=(size:number)=>randomBytes(size).toString('hex')
const replyError=(status:number,message:string)=>Object.assign(new Error(message),{status})
const parent=()=>process.env.VERCEL_ENV==='production'?'production/':'preview/'
const opposite=(color:Color):Color=>color==='w'?'b':'w'
type Account={name:string;salt:string;digest:string}
type Session={id:string;name:string;expiry:number}
type Player={name:string;rating:number;games:number;wins:number;history:{at:number;rating:number}[]}
type Ratings={users:Record<string,Player>;applied:Record<string,number>}
type Time={base:number;inc:number}
type Room={id:string;w:Session|null;b:Session|null;time:Time;clock:Record<Color,number>;since:number;pgn:string;ranked:boolean;outcome?:{winner:Color|null;reason:string};created:number}
type Entry={user:Session;time:Time;updated:number;room?:string}
type Queue=Record<string,Entry>

async function read<T>(key:string) {
  const blob=await get(parent()+key,{access:'private',useCache:false})
  if(!blob||blob.statusCode!==200)return null
  return {value:await new Response(blob.stream).json() as T,etag:blob.blob.etag}
}
async function write(key:string,value:unknown,etag?:string,ttlDays?:number) {
  return put(parent()+key,JSON.stringify(value),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json',cacheControlMaxAge:60,ttlDays})
}
async function change<T>(key:string,update:(value:T|null)=>T|undefined|Promise<T|undefined>) {
  for(let attempt=0;attempt<5;attempt++){
    const current=await read<T>(key)
    const result=await update(current?.value??null)
    if(result===undefined)return current?.value??null
    try {
      await write(key,result,current?.etag)
      return result
    }catch(error){
      if(attempt===4||!(error instanceof BlobPreconditionFailedError||(!current&&error instanceof BlobError&&/already exists|overwrite/i.test(error.message))))throw error
    }
  }
  throw replyError(409,'Bitte erneut versuchen.')
}
const emptyRatings=():Ratings=>({users:{},applied:{}})
const player=(name:string):Player=>({name,rating:1200,games:0,wins:0,history:[]})
function setSession(req:VercelRequest,res:VercelResponse,token:string,expiry=30*24*60*60) {
  if (fromPages(req)) {
    if (token) res.setHeader('X-ChessNova-Session', token)
    return
  }
  res.setHeader('Set-Cookie',`nova_session=${token}; Max-Age=${expiry}; Path=/; HttpOnly; Secure; SameSite=Lax`)
}
function token(req:VercelRequest) {
  if (fromPages(req)) return req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1] || ''
  return req.cookies.nova_session||req.headers.cookie?.match(/(?:^|; )nova_session=([0-9a-f]{64})(?:;|$)/)?.[1]||''
}
async function currentUser(req:VercelRequest){
  const value=token(req)
  if(!/^[a-f0-9]{64}$/.test(value))return null
  const session=await read<Session>('session/'+hash(value)+'.json')
  return session&&session.value.expiry>Date.now()?session.value:null
}
async function auth(req:VercelRequest,res:VercelResponse,body:Record<string,unknown>,register:boolean){
  const name=String(body.name||'').trim().normalize('NFKC')
  const password=String(body.password||'')
  if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(name)||password.length<10||password.length>160)throw replyError(400,'3–24 Buchstaben, Ziffern, _ oder - und ein Passwort mit 10–160 Zeichen verwenden.')
  const id=hash(name.toLocaleLowerCase('de-DE'))
  const key='account/'+id+'.json'
  const network=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim()
  const windowKey='limits/'+hash(network+':'+Math.floor(Date.now()/900000))+'.json'
  for(let attempt=0;attempt<3;attempt++){
    const snapshot=await read<{count:number}>(windowKey)
    const count=snapshot?.value.count||0
    if(count>=15)throw replyError(429,'Zu viele Anmeldeversuche. Bitte warte einige Minuten.')
    try{await write(windowKey,{count:count+1},snapshot?.etag,1);break}catch(error){
      if(attempt===2||!(error instanceof BlobPreconditionFailedError||error instanceof BlobError&&/already exists|overwrite/i.test(error.message)))throw error
    }
  }
  let account:Account
  if(register){
    if(await read<Account>(key))throw replyError(409,'Dieser Benutzername ist bereits vergeben.')
    const salt=random(24)
    account={name,salt,digest:(await derive(password,salt,64) as Buffer).toString('hex')}
    try{await write(key,account)}catch(error){if(error instanceof BlobError&&/already exists|overwrite/i.test(error.message))throw replyError(409,'Dieser Benutzername ist bereits vergeben.');throw error}
  }else{
    const found=await read<Account>(key)
    const candidate=await derive(password,found?.value.salt||'440a1ccb9e85eea12ce83c2a114e1b09c8859c83d42f1b1a',64) as Buffer
    if(!found||!timingSafeEqual(candidate,Buffer.from(found.value.digest,'hex')))throw replyError(401,'Benutzername oder Passwort ist falsch.')
    account=found.value
  }
  const value=random(32)
  const lifetime = fromPages(req) ? 24 * 60 * 60 * 1000 : sessionMs
  await write('session/'+hash(value)+'.json',{id,name:account.name,expiry:Date.now()+lifetime},undefined,fromPages(req) ? 1 : 30)
  setSession(req,res,value)
  return (await read<Ratings>('ratings.json'))?.value.users[id]||player(account.name)
}
function timeOf(value:unknown,ranked=false):Time{
  const time=value as Partial<Time>|undefined
  const base=Number(time?.base),inc=Number(time?.inc)
  if(!Number.isInteger(base)||!Number.isInteger(inc)||base<(ranked?1:0)||base>180||inc<0||inc>120||(base===0&&inc!==0))throw replyError(400,'Ungültige Zeitkontrolle.')
  return {base,inc}
}
function roomOf(w:Session,b:Session|null,time:Time,ranked:boolean):Room{
  const now=Date.now(),start=time.base*60000
  return {id:random(12),w,b,time,clock:{w:start,b:start},since:b?now:0,pgn:'',ranked,created:now}
}
const roomKey=(id:string)=>'room/'+id+'.json'
function chessOf(pgn:string){const chess=new Chess();if(pgn)chess.loadPgn(pgn);return chess}
function colorOf(room:Room,id:string):Color|null{return room.w?.id===id?'w':room.b?.id===id?'b':null}
function assessTime(room:Room,chess:Chess,now:number) {
  if(room.outcome||!room.b||!room.time.base||!room.since)return false
  const turn=chess.turn()
  if(room.clock[turn]>now-room.since)return false
  const other=opposite(turn)
  const material=chess.board().flat().filter(p=>p?.color===other)
  room.clock[turn]=0
  room.outcome={winner:material.length===1||chess.isInsufficientMaterial()?null:other,reason:'time'}
  return true
}
function asPublic(room:Room,id:string){
  return {id:room.id,white:room.w?.name,black:room.b?.name,color:colorOf(room,id),time:room.time,clock:room.clock,since:room.since,pgn:room.pgn,ranked:room.ranked,outcome:room.outcome,now:Date.now()}
}
async function settle(room:Room){
  if(!room.ranked||!room.outcome||!room.w||!room.b)return
  const w=room.w,b=room.b,result=room.outcome.winner
  await change<Ratings>('ratings.json',value=>{
    const current=value||emptyRatings()
    if(current.applied[room.id])return
    const a=current.users[w.id]||player(w.name),z=current.users[b.id]||player(b.name)
    const actual=result==='w'?1:result==='b'?0:.5
    const delta=Math.round(24*(actual-1/(1+10**((z.rating-a.rating)/400))))
    const at=Date.now()
    const update=(p:Player,rating:number,won:boolean):Player=>({...p,rating,games:p.games+1,wins:p.wins+(won?1:0),history:[...p.history,{at,rating}].slice(-100)})
    current.users[w.id]=update(a,Math.max(100,a.rating+delta),result==='w')
    current.users[b.id]=update(z,Math.max(100,z.rating-delta),result==='b')
    current.applied[room.id]=at
    return current
  })
}
async function matchmaking(user:Session,time:Time) {
  const key='matchmaking.json',now=Date.now()
  let candidate:Room|undefined
  for(let attempt=0;attempt<5;attempt++){
    const snapshot=await read<Queue>(key)
    const queue=Object.fromEntries(Object.entries(snapshot?.value||{}).filter(([,entry])=>now-entry.updated<(entry.room?90000:18000))) as Queue
    const mine=queue[user.id]
    if(mine?.room){delete queue[user.id]}
    else{
      const other=Object.values(queue).find(e=>e.user.id!==user.id&&!e.room&&e.time.base===time.base&&e.time.inc===time.inc)
      if(other){
        const {user:opponent}=other
        candidate=Math.random()<.5?roomOf(user,opponent,time,true):roomOf(opponent,user,time,true)
        await write(roomKey(candidate.id),candidate,undefined,30)
        queue[opponent.id]={...other,room:candidate.id,updated:now}
        delete queue[user.id]
      }else if(mine&&now-mine.updated<4500&&mine.time.base===time.base&&mine.time.inc===time.inc)return {waiting:true}
      else queue[user.id]={user,time,updated:now}
    }
    try{
      await write(key,queue,snapshot?.etag)
      return {waiting:!candidate&&!mine?.room,room:candidate?.id||mine?.room}
    }catch(error){
      if(candidate){await del(parent()+roomKey(candidate.id));candidate=undefined}
      if(attempt===4||!(error instanceof BlobPreconditionFailedError||error instanceof BlobError&&/already exists|overwrite/i.test(error.message)))throw error
    }
  }
  return {waiting:true}
}
export default async function handler(req:VercelRequest,res:VercelResponse) {
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Vary', 'Origin')
  if (fromPages(req)) {
    res.setHeader('Access-Control-Allow-Origin', pagesOrigin)
    res.setHeader('Access-Control-Expose-Headers', 'X-ChessNova-Session')
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      res.setHeader('Access-Control-Max-Age', '600')
      return res.status(204).end()
    }
  }
  try{
    if(!['GET','POST'].includes(req.method||''))return res.status(405).json({error:'Methode nicht erlaubt.'})
    if(req.method==='POST'&&(!String(req.headers['content-type']).startsWith('application/json')||Number(req.headers['content-length']||0)>4096))return res.status(415).json({error:'Ungültige Anfrage.'})
    const action=String(req.query.action||'')
    const body=(req.body||{}) as Record<string,unknown>
    if(req.method==='POST'&&(action==='register'||action==='login'))return res.json({profile:await auth(req,res,body,action==='register')})
    if(req.method==='GET'&&action==='leaderboard'){
      const data=(await read<Ratings>('ratings.json'))?.value||emptyRatings()
      return res.json({players:Object.values(data.users).sort((a,b)=>b.rating-a.rating||b.games-a.games).slice(0,100).map(({name,rating,games,wins})=>({name,rating,games,wins}))})
    }
    const user=await currentUser(req)
    if(req.method==='GET'&&action==='me')return res.json({profile:user?((await read<Ratings>('ratings.json'))?.value.users[user.id]||player(user.name)):null})
    if(req.method==='POST'&&action==='logout'){
      const value=token(req)
      if(/^[a-f0-9]{64}$/.test(value))await del(parent()+'session/'+hash(value)+'.json')
      setSession(req,res,'',0)
      return res.json({profile:null})
    }
    if(!user)throw replyError(401,'Melde dich für Online-Partien an.')
    if(req.method==='POST'&&action==='match')return res.json(await matchmaking(user,timeOf(body.time,true)))
    if(req.method==='POST'&&action==='unqueue'){
      await change<Queue>('matchmaking.json',queue=>{
        if(!queue?.[user.id]||queue[user.id].room)return
        delete queue[user.id];return queue
      })
      return res.json({waiting:false})
    }
    if(req.method==='POST'&&action==='create'){
      const room=roomOf(user,null,timeOf(body.time),false)
      await write(roomKey(room.id),room,undefined,30)
      return res.json({room:asPublic(room,user.id)})
    }
    if(!['join','room','move','resign'].includes(action))throw replyError(404,'Unbekannte Aktion.')
    if(req.method!==(action==='room'?'GET':'POST'))throw replyError(405,'Methode nicht erlaubt.')
    const id=String(req.query.id||body.id||'')
    if(!/^[0-9a-f]{24}$/.test(id))throw replyError(404,'Partie nicht gefunden.')
    const room=await change<Room>(roomKey(id),value=>{
      if(!value)throw replyError(404,'Partie nicht gefunden.')
      const color=colorOf(value,user.id)
      if(action==='join'){
        if(color)return
        if(value.b||value.ranked||value.outcome)throw replyError(409,'Diese Einladung wurde bereits genutzt.')
        value.b=user;value.since=Date.now();return value
      }
      if(!color)throw replyError(403,'Du nimmst an dieser Partie nicht teil.')
      if(!value.b||value.outcome)return
      const now=Date.now(),chess=chessOf(value.pgn)
      if(assessTime(value,chess,now))return value
      if(action==='room')return
      if(action==='resign'){value.outcome={winner:opposite(color),reason:'resign'};return value}
      if(chess.turn()!==color)throw replyError(409,'Der Gegner ist am Zug.')
      if(!/^[a-h][1-8]$/.test(String(body.from))||!/^[a-h][1-8]$/.test(String(body.to))||(body.promotion&&!/^[qrbn]$/.test(String(body.promotion))))throw replyError(400,'Ungültiger Zug.')
      try{chess.move({from:body.from as Square,to:body.to as Square,promotion:body.promotion as PieceSymbol|undefined})}catch{throw replyError(400,'Dieser Zug ist nicht legal.')}
      if(value.time.base)value.clock[color]=Math.max(0,value.clock[color]-(now-value.since))+value.time.inc*1000
      value.since=now;value.pgn=chess.pgn()
      if(chess.isGameOver())value.outcome={winner:chess.isCheckmate()?color:null,reason:chess.isCheckmate()?'mate':'draw'}
      return value
    })
    if(!room)throw replyError(404,'Partie nicht gefunden.')
    await settle(room)
    return res.json({room:asPublic(room,user.id)})
  }catch(error){
    const status=(error as {status?:number}).status||500
    if(status===500)console.error('ChessNova service',error instanceof Error?error.name:'Unknown error')
    return res.status(status).json({error:status===500?'Der Onlinedienst ist vorübergehend nicht erreichbar.':(error as Error).message})
  }
}
