import {useEffect,useMemo,useRef,useState} from 'react'
import {Chess,type Move,type Square,type Color,type PieceSymbol} from 'chess.js'
import {ArrowDownUp,ArrowLeft,ArrowRight,BookOpen,ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,Download,FileUp,Lightbulb,Pause,Play,RotateCcw,ScanLine,Square as Stop,Star,Target,X} from 'lucide-react'
import Board from './Board'
import {evaluate,type Eval} from './engine'
import {fromPGN,moveUci,tryMove,uci,type Settings} from './model'
import {chances,explain,grades,isIssue,lineMoves,moveLabel,opera,position,review,score,type Grade,type Position,type Report} from './review'
import './analysis.css'

function Badge({grade}:{grade:Grade}){
 const [, ,symbol,color]=grades[grade]
 return <span className="rv-badge" style={{background:color}}>{grade==='best'?<Star size={13} fill="currentColor"/>:grade==='book'?<BookOpen size={13}/>:symbol}</span>
}
const sides:Color[]=['w','b']
type Branch={start:number;moves:Move[];index:number;solution?:boolean}
export default function Analysis({settings,pgn}:{settings:Settings;pgn:string}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const [game,setGame]=useState(()=>{try{return fromPGN(pgn||opera)}catch{return new Chess()}})
 const [example,setExample]=useState(!pgn)
 const [step,setStep]=useState(0),[flipped,setFlip]=useState(false),[playing,setPlaying]=useState(false)
 const [input,setInput]=useState(''),[format,setFormat]=useState<'PGN'|'FEN'>('PGN'),[invalid,setInvalid]=useState(false)
 const [positions,setPositions]=useState<Position[]>([]),[reports,setReports]=useState<Report[]>([])
 const [running,setRunning]=useState(false),[error,setError]=useState(''),[run,setRun]=useState(0)
 const [branch,setBranch]=useState<Branch>(),[live,setLive]=useState<Position>()
 const [practice,setPractice]=useState<''|'try'|'wrong'|'hint'>('')
 const batch=useRef<AbortController|null>(null),file=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null)
 const row=useRef<HTMLDivElement>(null)
 const history=useMemo(()=>game.history({verbose:true}),[game])
 const count=history.length,root=history[0]?.before||game.fen(),headers=game.getHeaders()
 const name=(c:Color)=>{
   const label=c==='w'?headers.White:headers.Black
   return !label||label==='?'?(c==='w'?t('Weiß','White'):t('Schwarz','Black')):label
 }
 const move=history[step-1],report=reports[step-1],index=branch?.start??(practice?step-1:step)
 const last=branch?.index?branch.moves[branch.index-1]:history[index-1]
 const fen=last?.after||root
 const display=useMemo(()=>new Chess(fen),[fen])
 const liveMode=!!branch||!count
 const current=liveMode?live:positions[index]
 const issues=reports.flatMap((r,i)=>isIssue(r)?[i+1]:[])
 const nextIssue=issues.find(i=>i>step)??issues[0]
 const complete=count>0&&reports.length===count
 const summary=!!count&&!step&&!branch
 const focus=report&&!branch&&!practice
 const hint=practice==='hint'?uci(report.best):practice?'':branch&&branch.index<branch.moves.length?uci(branch.moves[branch.index]):current?.lines[0]?.move
 const arrow=hint?{from:hint.slice(0,2) as Square,to:hint.slice(2,4) as Square,color:'#f2bc62'}:undefined
 const max=branch?.moves.length??count,at=branch?.index??step
 const progress=count?100*reports.length/count:0
 function jump(n:number,auto=false){
   if(!auto&&window.innerWidth<=880&&document.querySelector('.rv-board')!.getBoundingClientRect().top<40)document.querySelector('.rv-grid')?.scrollIntoView({block:'start'})
   setStep(Math.max(0,Math.min(count,n)));setBranch(undefined);setPractice('')
   if(!auto)setPlaying(false)
 }
 function navigate(n:number,auto=false){
   if(!auto)setPlaying(false)
   if(branch)setBranch({...branch,index:Math.max(0,Math.min(max,n))})
   else jump(n,auto)
 }
 useEffect(()=>{
   setPositions([]);setReports([]);setError('');setRunning(!!count)
   if(!count)return
   const c=new AbortController();batch.current=c
   void review(history,de,c.signal,(p,r)=>{setPositions(p);setReports(r)})
     .catch(()=>{if(!c.signal.aborted)setError(t('Stockfish konnte die Partie nicht auswerten.','Stockfish could not evaluate this game.'))})
     .finally(()=>{if(!c.signal.aborted)setRunning(false)})
   return()=>c.abort()
 },[history,run,de])
 useEffect(()=>{
   setLive(undefined)
   if(!liveMode)return
   if(display.isGameOver()){setLive(position(display,[]));return}
   const c=new AbortController()
   const timer=setTimeout(()=>{
     void evaluate({fen,ms:420,lines:3,signal:c.signal}).then(lines=>{
       if(!c.signal.aborted)setLive(position(display,lines))
     }).catch(()=>{if(!c.signal.aborted)setError(t('Stellung konnte nicht berechnet werden.','Unable to analyze this position.'))})
   },150)
   return()=>{clearTimeout(timer);c.abort()}
 },[display,liveMode,run])
 useEffect(()=>{
   if(!playing)return
   if(at===max){setPlaying(false);return}
   const timer=setTimeout(()=>navigate(at+1,true),1300)
   return()=>clearTimeout(timer)
 },[playing,at,max])
 useEffect(()=>{
   function key(e:KeyboardEvent){
     if(dialog.current?.open||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return
     if(e.key==='Escape'){jump(step);return}
     if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();navigate(at+(e.key==='ArrowRight'?1:-1))}
   }
   window.addEventListener('keydown',key)
   return()=>window.removeEventListener('keydown',key)
 })
 useEffect(()=>{
   const box=row.current,active=box?.querySelector<HTMLElement>('.selected')
   if(box&&active)box.scrollTop=active.offsetTop-box.clientHeight/2+17
   else if(box)box.scrollTop=0
 },[step,branch,practice])
 function load(text=input,type=format,sample=false){
   try{
     if(!text.trim())throw Error()
     const next=type==='FEN'?new Chess(text.trim()):fromPGN(text)
     if(type==='PGN'&&!next.history().length&&!next.getHeaders().FEN)throw Error()
     batch.current?.abort();setReports([]);setPositions([]);setLive(undefined);setExample(sample);setGame(next);jump(0);setInvalid(false);setInput('');dialog.current?.close()
   }catch{setInvalid(true)}
 }
 function exportGame(){
   const url=URL.createObjectURL(new Blob([game.pgn()],{type:'application/x-chess-pgn'}))
   const link=document.createElement('a');link.href=url;link.download='chessnova.pgn';link.click();setTimeout(()=>URL.revokeObjectURL(url),500)
 }
 function play(from:Square,to:Square,promotion?:PieceSymbol){
   setPlaying(false)
   const m=tryMove(new Chess(fen),from,to,promotion)
   if(!m)return
   if(practice){
     if(uci(m)!==uci(report.best)){setPractice('wrong');return}
     solution(1);return
   }
   if(!branch&&history[step]&&uci(m)===uci(history[step])){jump(step+1);return}
   const moves=[...(branch?.moves.slice(0,branch.index)||[]),m]
   setBranch({start:index,moves,index:moves.length})
 }
 function solution(n=0){
   const moves=lineMoves(move.before,positions[step-1].lines[0])
   setBranch({start:step-1,moves,index:n,solution:n===1})
   setPractice('');setPlaying(false)
 }
 function explore(line:Eval){
   const previous=branch?.moves.slice(0,branch.index)||[]
   setPlaying(false);setBranch({start:index,moves:[...previous,...lineMoves(fen,line)],index:previous.length+1})
 }
 const sideStats=sides.map(c=>{
   const list=reports.filter((_,i)=>history[i].color===c)
   return {c,list,accuracy:list.length?(list.reduce((sum,r)=>sum+r.accuracy,0)/list.length).toFixed(1)+'%':'—'}
 })
 const player=(c:Color)=><span className="rv-name"><i className={c}/>{name(c)}</span>
 const y=(p:Position)=>57-Math.tanh(p.cp/400)*52
 const x=(i:number)=>600*i/count
 const path=positions.map((p,i)=>(i?'L':'M')+x(i)+' '+y(p)).join(' ')
 const boardTop:Color=flipped?'w':'b'
 const dot=move&&{left:((flipped?7-(move.to.charCodeAt(0)-97):move.to.charCodeAt(0)-97)+.88)*12.5+'%',top:((flipped?Number(move.to[1])-1:8-Number(move.to[1]))+.12)*12.5+'%'}
 const toolbar=<div className="rv-toolbar panel">
   <button className="icon-btn" title={t('Brett drehen','Flip board')} onClick={()=>setFlip(x=>!x)}><ArrowDownUp size={18}/></button>
   <div>
   <button className="icon-btn" title={t('Anfang','Start')} disabled={!at} onClick={()=>navigate(0)}><ChevronsLeft size={20}/></button>
   <button className="icon-btn" title={t('Voriger Zug','Previous move')} disabled={!at} onClick={()=>navigate(at-1)}><ChevronLeft size={21}/></button>
   <button className="icon-btn rv-play" title={playing?'Pause':t('Abspielen','Play')} disabled={!max||!!practice} onClick={()=>{if(at===max)navigate(0);setPlaying(!playing)}}>{playing?<Pause size={17}/>:<Play size={17} fill="currentColor"/>}</button>
   <button className="icon-btn" title={t('Nächster Zug','Next move')} disabled={at>=max} onClick={()=>navigate(at+1)}><ChevronRight size={21}/></button>
   <button className="icon-btn" title={t('Ende','End')} disabled={at>=max} onClick={()=>navigate(max)}><ChevronsRight size={20}/></button>
   </div><span>{at} / {max}</span>
 </div>
 return <div className="review">
 <div className="rv-head"><div><p className="kicker">STOCKFISH 18 {example&&' · '+t('BEISPIELPARTIE','SAMPLE GAME')}</p><h1>{t('Partieanalyse','Game review')}</h1></div>
 <div><button className="outline" onClick={()=>{setPlaying(false);setInvalid(false);dialog.current?.showModal()}}><FileUp size={16}/>PGN / FEN</button>
 <button className="icon-btn" title={t('PGN exportieren','Export PGN')} onClick={exportGame}><Download size={18}/></button></div></div>
 <div className="rv-grid">
 <section className="board-stack">
 <div className="rv-between rv-players">{player(boardTop)}<strong>{score(current)}</strong></div>
 <div className="evaluation-layout">
 <div className="eval-bar" aria-label={t('Bewertungsleiste','Evaluation bar')} style={{alignItems:flipped?'flex-start':'flex-end'}}><div style={{height:chances(current?.cp??0)+'%'}}/></div>
 <div className="rv-board"><Board game={display} settings={settings} last={last} flip={flipped} arrow={arrow} onMove={current?.end||display.isGameOver()?undefined:play}/>
 {focus&&<div className="rv-marker" style={dot}><Badge grade={report.grade}/></div>}</div></div>
 <div className="rv-between rv-players">{player(flipped?'b':'w')}<span>{display.isCheckmate()?t('Schachmatt','Checkmate'):current?.end==='draw'?t('Remis','Draw'):display.turn()==='w'?t('Weiß am Zug','White to move'):t('Schwarz am Zug','Black to move')}</span></div>
 {toolbar}
 </section>
 <div className="rv-right">
 {error&&<p role="alert" className="status wrong">{error} <button className="text-button" onClick={()=>{jump(0);setRun(n=>n+1)}}>{t('Erneut versuchen','Retry')}</button></p>}
 {!!count&&<div className="panel rv-panel rv-summary">
 <div className="rv-between"><h2>{t('Genauigkeit','Accuracy')}</h2>
 {running?<button className="text-button" onClick={()=>{batch.current?.abort();setRunning(false)}}><Stop size={13}/>{reports.length} / {count} · {t('Stopp','Stop')}</button>:<button className="text-button" onClick={()=>{jump(0);setRun(n=>n+1)}}><RotateCcw size={14}/>{complete?t('Neu berechnen','Recalculate'):t('Analyse starten','Start review')}</button>}</div>
 <div className="rv-stats">{sideStats.map(({c,accuracy})=><div key={c}>{player(c)}<strong data-accuracy={c}>{accuracy}</strong></div>)}</div>
 <div className="rv-chart" role="slider" aria-label={t('Bewertungsverlauf','Evaluation graph')} aria-valuenow={step} aria-valuemin={0} aria-valuemax={count} tabIndex={0} onClick={e=>{const box=e.currentTarget.getBoundingClientRect();jump(Math.round((e.clientX-box.x)/box.width*count))}}>
 <svg viewBox="0 0 600 114" preserveAspectRatio="none">
 {positions.length>0&&<><path d={path+' V114 H0 Z'} fill="#f3e8d9" opacity=".92"/><path d={path} fill="none" stroke="#b995ff" strokeWidth="3"/></>}
 <path d="M0 57H600" stroke="#82768f" strokeDasharray="5 6" opacity=".7"/>
 <path d={'M'+x(step)+' 0v114'} stroke="#9758f9" strokeWidth="4"/>
 </svg>{reports.map((r,i)=>isIssue(r)&&<span key={i} style={{left:x(i+1)/6+'%',top:y(positions[i+1])/1.14+'%',background:grades[r.grade][3]}} title={moveLabel(history[i])}/>)}
 </div>
 {running&&<div className="progress-line"><span style={{width:progress+'%'}}/></div>}
 {summary&&<><div className="rv-counts">{(Object.keys(grades) as Grade[]).map(g=>{
   const indices=reports.flatMap((r,i)=>r.grade===g?[i+1]:[])
   return <button key={g} disabled={!indices.length} onClick={()=>jump(indices[0])}>
     <span>{sideStats[0].list.filter(r=>r.grade===g).length}</span>
     <span><Badge grade={g}/>{grades[g][de?0:1]}</span>
     <span>{sideStats[1].list.filter(r=>r.grade===g).length}</span>
   </button>
 })}</div>
 <button className="primary block" onClick={()=>jump(nextIssue||1)}><ScanLine size={17}/>{issues.length?t('Schlüsselmomente','Key moments')+' ('+issues.length+')':t('Partie durchgehen','Review game')}<ArrowRight size={16}/></button>
 </>}
 </div>}
 {!summary&&<section className="panel rv-panel rv-coach">
 <div className="rv-between"><span className="kicker">{practice?t('TRAINING','TRAINING'):branch?t('VARIANTE','VARIATION'):count?t('ZUGKRITIK','MOVE REVIEW'):t('FREIE ANALYSE','FREE ANALYSIS')}</span>
 {(!!count||branch)&&<button className="text-button" onClick={()=>jump(branch||practice?step:0)}><ArrowLeft size={15}/>{branch||practice?t('Zurück','Back'):t('Übersicht','Overview')}</button>}</div>
 {practice?<><h2>{move.color==='w'?t('Weiß am Zug','White to move'):t('Schwarz am Zug','Black to move')}</h2>
 <p role="status">{practice==='wrong'?t('Das war nicht der stärkste Zug. Versuche es noch einmal.','That was not the strongest move. Try again.'):t('Finde die beste Alternative zu ','Find the best alternative to ')+move.san+'.'}</p>
 <div className="rv-actions"><button className="outline" onClick={()=>setPractice('hint')}><Lightbulb size={15}/>{t('Hinweis','Hint')}</button><button className="primary" onClick={()=>solution()}>{t('Lösung zeigen','Show solution')}</button></div>
 </>:branch?<><h2>{branch.solution?t('Richtig!','Correct!'):t('Variante prüfen','Explore line')}</h2>
 <div className="rv-line">{branch.moves.map((m,i)=><button key={i} className={branch.index===i+1?'active':''} onClick={()=>navigate(i+1)}>{moveLabel(m)}</button>)}</div>
 </>:focus?<><h2 className="rv-judgement"><Badge grade={report.grade}/>{moveLabel(move)} · {grades[report.grade][de?0:1]}</h2>
 <p>{explain(move,report,positions[step],de)}</p>
 <div className="rv-between rv-swing"><strong>{score(positions[step-1])} → {score(positions[step])}</strong>
 <button className="text-button" onClick={()=>solution()}>{t('Bester Zug','Best move')} · {report.best.san}<ChevronRight size={15}/></button></div>
 <div className="rv-actions">
 {uci(report.best)!==uci(move)&&<button className="outline" onClick={()=>{setPlaying(false);setPractice('try')}}><Target size={16}/>{t('Zug verbessern','Retry move')}</button>}
 <button className="primary" onClick={()=>jump(nextIssue&&nextIssue!==step?nextIssue:step===count?0:step+1)}>{nextIssue&&nextIssue!==step?t('Nächster Fehler','Next mistake'):step===count?t('Zum Anfang','Start over'):t('Weiter','Continue')}<ArrowRight size={16}/></button>
 </div></>:<><h2>{move?moveLabel(move):t('Stellungsbewertung','Position evaluation')}</h2><p>{move?t('Die Bewertung erscheint, sobald Stockfish diesen Zug erreicht.','The review will appear when Stockfish reaches this move.'):t('Spiele einen Zug oder wähle eine Variante.','Make a move or choose a variation.')}</p></>}
 {!practice&&!!current?.lines.length&&<div className="variations rv-variations"><span className="kicker">{t('FORTSETZUNGEN','CONTINUATIONS')}</span>{current.lines.map((l,i)=><button key={i} onClick={()=>explore(l)}><strong>{score(position(display,[l]))}</strong><span>{lineMoves(fen,l).map(m=>m.san).join(' ')}</span></button>)}</div>}
 </section>}
 {!!count&&!practice&&<section className="rv-panel panel rv-history">
 <div className="rv-between"><h2>{t('Zugliste','Moves')}</h2><strong>{headers.Result!=='*'?headers.Result:''}</strong></div>
 <div className="grade-history" ref={row}>{history.map((m,i)=>{
   const g=reports[i]?.grade
   return <button key={i} data-grade={g} style={{gridColumn:m.color==='w'?1:2}} className={i+1===step?'selected':''} onClick={()=>jump(i+1)} title={g?grades[g][de?0:1]:undefined}>{moveLabel(m)}{g&&<Badge grade={g}/>}</button>
 })}</div></section>}
 <details className="rv-info"><summary>{t('Wie bewertet ChessNova?','How does ChessNova grade moves?')}</summary>
 {t('Die Leiste und die Kurve zeigen die Stellung aus Sicht von Weiß. Stockfish 18 prüft bis zu drei Varianten je Stellung. Die Genauigkeit ist der Mittelwert der eigenen Zugwerte. Diese sinken mit dem Verlust an geschätzter Gewinnchance. Ab 5, 10 und 22 Prozentpunkten sprechen wir von Ungenauigkeit, Fehler und Patzer. Eine vergebene Gewinnstellung oder ein ausgelassenes Matt kann als verpasste Chance gelten. Brillante Züge erfordern ein starkes Opfer, großartige Züge einen klaren Abstand zur zweiten Wahl. Buchzüge stammen aus unserem Eröffnungstraining. Die Werte sind ChessNova-Schätzungen und können je nach Rechenzeit variieren.','The bar and graph show the position from White’s perspective. Stockfish 18 checks up to three lines per position. Accuracy averages each side’s move scores, which fall as estimated winning chances drop. Losses of 5, 10 and 22 percentage points indicate inaccuracies, mistakes and blunders. Missing a win or mate can count as a missed chance. Brilliant moves require a strong sacrifice, great moves a clear gap over the runner-up. Book moves come from our opening trainer. ChessNova estimates may vary with search time.')}
 </details>
 </div></div>
 <dialog className="rv-modal panel" ref={dialog}>
 <div className="rv-between"><h2>{t('Partie importieren','Import game')}</h2><button className="icon-btn" title={t('Schließen','Close')} onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
 <div className="segmented">{(['PGN','FEN'] as const).map(item=><button key={item} className={item===format?'active':''} onClick={()=>{setFormat(item);setInvalid(false)}}>{item}</button>)}</div>
 <label>{format}<textarea rows={5} value={input} onChange={e=>setInput(e.target.value)} placeholder={format==='PGN'?'1. e4 e5 2. Nf3 Nc6':new Chess().fen()}/></label>
 {invalid&&<p className="status wrong" role="alert">{t('Format nicht erkannt. Prüfe die Eingabe.','Invalid format. Check your input.')}</p>}
 <div className="rv-actions"><button className="outline" onClick={()=>file.current?.click()}><FileUp size={16}/>{t('Datei öffnen','Open file')}</button><input hidden type="file" accept=".pgn,.fen,.txt" ref={file} onChange={e=>{const f=e.target.files?.[0];if(!f)return;void f.text().then(text=>{const type=f.name.toLowerCase().endsWith('.fen')?'FEN':'PGN';setInput(text);setFormat(type);load(text,type)});e.target.value=''}}/><button className="primary" onClick={()=>load()}>{t('Laden','Load')}</button></div>
 <button className="text-button" onClick={()=>load(opera,'PGN',true)}>{t('Beispielpartie laden','Load sample game')} · Paris 1858</button>
 </dialog></div>
}
