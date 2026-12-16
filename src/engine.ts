export type Eval = {move:string; cp:number; mate?:number; pv:string[]}
type Request = {fen:string; ms:number; lines?:number; skill?:number; moves?:string[]; elo?:number; history?:string[]; signal?:AbortSignal}
let manifest:Promise<{worker:string}>|undefined

type Session={worker?:Worker}
async function run({fen,ms,lines=1,skill=20,moves=[],elo,history=[],signal}:Request,session?:Session):Promise<Eval[]> {
  manifest??=fetch('./engine/manifest.json').then(res=>{
    if(!res.ok) throw new Error('Stockfish-Manifest fehlt.')
    return res.json()
  }).catch((error:unknown)=>{manifest=undefined;throw error})
  const {worker:filename}=await manifest
  if(signal?.aborted) throw new DOMException('Aborted','AbortError')
  return new Promise((resolve,reject)=>{
    const reused=session?.worker
    const worker=reused||new Worker('./engine/'+filename)
    if(session)session.worker=worker
    const evaluations=new Map<number,Eval>()
    const send=(line:string)=>worker.postMessage(line)
    const timeout=window.setTimeout(()=>close(new Error('Stockfish hat nicht geantwortet.')),Math.max(15000,ms+10000))
    const abort=()=>close(new DOMException('Aborted','AbortError'))
    const close=(error?:Error,result?:Eval[])=>{
      if(!session||error)worker.terminate()
      worker.onmessage=null;worker.onerror=null;clearTimeout(timeout);signal?.removeEventListener('abort',abort)
      if(error) reject(error);else resolve(result||[])
    }
    signal?.addEventListener('abort',abort,{once:true})
    worker.onerror=()=>close(new Error('Stockfish WASM konnte nicht geladen werden.'))
    worker.onmessage=({data}:MessageEvent<string>)=>{
      for(const line of String(data).split(/\r?\n/)){
        if(line==='uciok'){
          send('setoption name MultiPV value '+lines)
          send('setoption name Skill Level value '+skill)
          if(elo){send('setoption name UCI_LimitStrength value true');send('setoption name UCI_Elo value '+elo)}
          send('isready')
        }else if(line==='readyok'){
          send('position fen '+fen+(history.length?' moves '+history.join(' '):''))
          send('go movetime '+ms+(moves.length?' searchmoves '+moves.join(' '):''))
        }else if(line.startsWith('info depth')){
          const score=line.match(/\bscore (cp|mate) (-?\d+)/)
          const pv=line.split(' pv ')[1]?.trim().split(' ')
          const index=Number(line.match(/\bmultipv (\d+)/)?.[1]||1)
          if(score&&pv?.[0]){
            const value=Number(score[2])
            evaluations.set(index,{move:pv[0],cp:score[1]==='mate'?Math.sign(value||-1)*(10000-Math.abs(value)*100):value,mate:score[1]==='mate'?value:undefined,pv})
          }
        }else if(line.startsWith('bestmove')){
          const move=line.split(' ')[1]
          const result=[...evaluations.entries()].sort(([a],[b])=>a-b).map(([,value])=>value)
          if(lines>1){
            const unique=result.filter((v,i)=>result.findIndex(o=>o.move===v.move)===i)
            close(undefined,unique.sort((a,b)=>b.cp-a.cp))
          }else if(lines===1&&move!=='(none)'&&move!=='0000'){
            const first=result[0]
            close(undefined,[first?.move===move?first:{move,cp:first?.cp||0,pv:[move]}])
          }else close(undefined,result)
        }
      }
    }
    send(reused?'isready':'uci')
  })
}
export const evaluate=(request:Request)=>run(request)

// Sequential searches share a single WASM instance only within one game.
export function reviewSession(signal:AbortSignal){
  const session:Session={}
  return {
    search:(fen:string,history:string[])=>run({fen,history,lines:3,ms:200,signal},session),
    close:()=>session.worker?.terminate()
  }
}
