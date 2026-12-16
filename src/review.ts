import {Chess,type Move,type Color} from 'chess.js'
import {reviewSession,type Eval} from './engine'
import {moveUci,uci} from './model'
import {openings} from './openings'

export const opera=`[Event "Paris 1858"]
[White "Paul Morphy"]
[Black "Karl II. & Graf Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`

export const grades={
  brilliant:['Brillant','Brilliant','!!','#41d7c6'],
  great:['Großartig','Great','!','#6cafff'],
  best:['Bester Zug','Best','★','#93df93'],
  excellent:['Ausgezeichnet','Excellent','✓','#b7d88d'],
  good:['Gut','Good','+','#a1b9cc'],
  book:['Buchzug','Book','B','#deb795'],
  inaccuracy:['Ungenauigkeit','Inaccuracy','?!','#f4cd60'],
  mistake:['Fehler','Mistake','?','#ff985b'],
  missed:['Verpasste Chance','Missed chance','×','#ef91cd'],
  blunder:['Patzer','Blunder','??','#ff707b']
} as const
export type Grade=keyof typeof grades
export type Report={grade:Grade;accuracy:number;loss:number;best:Move;reply?:Move;opening?:string}
export type Position={cp:number;mate?:number;lines:Eval[];end?:'mate'|'draw'}
export const chances=(cp:number)=>100/(1+Math.exp(-.0037*cp))
export const direction=(c:Color)=>c==='w'?1:-1
export const moveLabel=(m:Move)=>m.before.split(' ')[5]+(m.color==='w'?'. ':'… ')+m.san
export function position(game:Chess,lines:Eval[]):Position{
  const side=direction(game.turn())
  if(game.isCheckmate())return {cp:-10000*side,end:'mate',lines:[]}
  if(game.isDraw())return {cp:0,end:'draw',lines:[]}
  const top=lines[0]
  if(!top)throw new Error('Stockfish: no evaluation')
  return {cp:top.cp*side,mate:top.mate===undefined?undefined:top.mate*side,lines}
}
export function score(p?:Position){
  if(!p)return '—'
  if(p.end==='mate')return p.cp>0?'1–0':'0–1'
  if(p.end==='draw')return '½–½'
  if(p.mate)return (p.mate>0?'+':'−')+'M'+Math.abs(p.mate)
  return (p.cp>0?'+':'')+(p.cp/100).toFixed(2)
}
export function lineMoves(fen:string,line?:Eval){
  const c=new Chess(fen),moves:Move[]=[]
  for(const u of line?.pv.slice(0,10)||[]){
    try{moves.push(moveUci(c,u))}catch{break}
  }
  return moves
}
const material={p:1,b:3,n:3,r:5,q:9,k:100}
function classify(move:Move,before:Position,after:Position,opening?:string):Report{
  const [first,second]=before.lines
  const best=moveUci(new Chess(move.before),first.move)
  const reply=after.lines[0]?moveUci(new Chess(move.after),after.lines[0].move):undefined
  const exact=first.move===uci(move)||after.end==='mate'
  const value=after.cp*direction(move.color)
  const loss=exact?0:Math.max(0,chances(first.cp)-chances(value))
  const accuracy=Math.max(0,103.17*Math.exp(-.04354*loss)-3.17)
  const sacrifice=reply?.to===move.to&&reply.captured&&move.piece!=='p'&&
    material[reply.captured]-(move.captured?material[move.captured]:0)>=2
  let grade:Grade
  if(opening)grade='book'
  else if(exact&&sacrifice&&value>=0&&second&&first.cp-second.cp>=50)grade='brilliant'
  else if(exact&&second&&first.cp-second.cp>=140&&first.cp>=-45)grade='great'
  else if(exact)grade='best'
  else if(loss>=22)grade='blunder'
  else if((first.mate&&first.mate>0&&value<7000)||(first.cp>=180&&value<=70&&loss>=8))grade='missed'
  else if(loss>=10)grade='mistake'
  else if(loss>=5)grade='inaccuracy'
  else grade=loss>=2?'good':'excellent'
  return {grade,accuracy,loss,best,reply,opening}
}
export const isIssue=(r:Report)=>['inaccuracy','mistake','blunder','missed'].includes(r.grade)

export async function review(history:Move[],de:boolean,signal:AbortSignal,update:(positions:Position[],reports:Report[])=>void){
  const root=history[0].before
  const game=new Chess(root),session=reviewSession(signal)
  const moves:string[]=[],positions:Position[]=[],reports:Report[]=[]
  let candidates=root===new Chess().fen()?openings.flatMap(o=>o.lines.map(line=>({name:de?o.title:o.en,line}))):[]
  try{
    for(let i=0;i<=history.length;i++){
      if(signal.aborted)return
      const m=history[i-1]
      if(m){
        moves.push(uci(m));moveUci(game,uci(m))
        candidates=candidates.filter(x=>x.line.moves[i-1]===m.san)
      }
      const lines=game.isGameOver()?[]:await session.search(root,moves)
      if(signal.aborted)return
      positions.push(position(game,lines))
      if(m)reports.push(classify(m,positions[i-1],positions[i],candidates[0]?.name))
      update([...positions],[...reports])
    }
  }finally{session.close()}
}

export function explain(m:Move,r:Report,after:Position,de:boolean){
  const t=(a:string,b:string)=>de?a:b
  const reply=r.reply?.san
  const alt=r.best.san
  if(after.end==='mate')return t('Schachmatt. Der König hat kein Fluchtfeld und das Schach lässt sich nicht abwehren.','Checkmate. There is no escape, capture or block.')
  if(r.opening)return t('Dieser Zug gehört zur Eröffnung „'+r.opening+'“.','This move belongs to the '+r.opening+' opening.')
  if(r.grade==='brilliant')return t('Ein starkes Opfer! Selbst nach '+reply+' ist die Stellung mindestens ausgeglichen.','A strong sacrifice! Even after '+reply+' the position is at least equal.')
  if(r.grade==='great')return t('Du findest den klar stärksten Zug. Die nächstbeste Variante ist deutlich schwächer.','You found the standout move. The next best line is considerably weaker.')
  if(reply?.endsWith('#'))return t('Nach '+m.san+' setzt '+reply+' sofort matt. Prüfe, wie '+alt+' die Stellung verändert.',m.san+' allows immediate mate with '+reply+'. Compare the position after '+alt+'.')
  if(r.grade==='missed')return t('Mit '+alt+' war mehr möglich. Vergleiche die beiden Varianten auf dem Brett.','There was more to gain with '+alt+'. Compare both lines on the board.')
  if(isIssue(r)){
    const why=r.reply?.captured?t(' und schlägt auf '+r.reply.to,' and captures on '+r.reply.to):reply?.endsWith('+')?t(' mit Schach',' with check'):''
    return t((reply?'Die Gegenseite hat '+reply+why+'. ':'')+'Stärker war '+alt+'.',(reply?'Your opponent has '+reply+why+'. ':'')+alt+' was stronger.')
  }
  if(after.end==='draw')return t('Dieser Zug führt zum Remis.','This move leads to a draw.')
  if(after.mate&&after.mate*direction(m.color)>0)return t('Es gibt ein erzwungenes Matt. Spiele die Variante auf dem Brett nach.','There is a forced mate. Play through the line on the board.')
  if(alt!==m.san)return t('Die Bewertung bleibt nahe an der besten Variante mit '+alt+'.','The evaluation stays close to the best line with '+alt+'.')
  if(m.isKingsideCastle()||m.isQueensideCastle())return t('Die Rochade bringt den König aus dem Zentrum und aktiviert den Turm.','Castling moves the king out of the center and activates the rook.')
  return t('Erste Wahl von Stockfish.'+(reply?' Die stärkste Antwort ist '+reply+'.':''),'Stockfish’s first choice.'+(reply?' The strongest reply is '+reply+'.':''))
}
