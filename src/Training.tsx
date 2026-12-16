import {useEffect,useMemo,useState} from 'react'
import {Chess,type Color,type PieceSymbol,type Square} from 'chess.js'
import {ArrowDownUp,ArrowLeft,ArrowRight,BookOpen,CalendarDays,ChevronLeft,ChevronRight,Eye,Flame,Lightbulb,Pause,Play,RotateCcw,Target} from 'lucide-react'
import Board from './Board'
import {Title} from './Game'
import {openings} from './openings'
import puzzles from './puzzles.json'
import {activity,day,moveUci,tryMove,uci,playSound,type Settings,type Stats} from './model'

type StatsProps={settings:Settings;stats:Stats;change:(f:(s:Stats)=>Stats)=>void}
const categories:Record<string,[string,string,string,string]>={
 mateIn1:['Matt in 1','Mate in 1','Der König kann weder ausweichen noch das Schach abwehren.','The king cannot escape or block the check.'],
 mateIn2:['Matt in 2','Mate in 2','Der erste Zug erzwingt die Verteidigung und bereitet das Matt vor.','The first move forces a reply and prepares checkmate.'],
 mateIn3:['Matt in 3','Mate in 3','Die Folge aus Drohungen nimmt dem König seine Fluchtfelder.','The series of threats takes away the king’s escape squares.'],
 fork:['Gabel','Fork','Ein Doppelangriff zwingt den Gegner, eines der Ziele preiszugeben.','A double attack forces the opponent to give up one target.'],
 pin:['Fesselung','Pin','Die gebundene Figur kann nicht sinnvoll ziehen, weil sie eine wertvollere Figur oder den König schützt.','The pinned piece is tied to a more valuable piece or the king.'],
 skewer:['Spieß','Skewer','Die angegriffene wertvollere Figur muss ziehen und gibt die Figur dahinter frei.','The more valuable piece has to move, exposing the piece behind it.'],
 discoveredAttack:['Abzugstaktik','Discovered attack','Eine Figur zieht und öffnet dadurch die Angriffslinie einer anderen.','One piece moves to open another piece’s line of attack.'],
 hangingPiece:['Figurengewinn','Winning material','Nutze eine ungedeckte Figur oder zwinge die verteidigende Figur zum Wegzug.','Exploit a loose piece or force its defender away.'],
 endgame:['Endspiel','Endgame','Berechne die konkreten Antworten. Stellung und Zugreihenfolge entscheiden im Endspiel.','Calculate the concrete replies. Position and move order decide the endgame.'],
 middlegame:['Gemischte Taktik','Mixed tactics','Vergleiche Schachs, Schlagzüge und Drohungen in der gezeigten Reihenfolge.','Compare checks, captures and threats in the shown sequence.'],
}
const dailyId=()=>puzzles[Math.floor(Date.parse(day())/86400000)%puzzles.length].id
function replayPuzzle(puzzle:typeof puzzles[number],step:number) {
 const chess=new Chess(puzzle.fen)
 for(const move of puzzle.moves.slice(0,step+1))moveUci(chess,move)
 return chess
}
export function Puzzles({settings,stats,change,daily}:StatsProps&{daily?:boolean}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const [filter,setFilter]=useState('all'),[level,setLevel]=useState('all')
 const [selected,setSelected]=useState(daily?dailyId():puzzles[0].id)
 const [step,setStep]=useState(0),[feedback,setFeedback]=useState(''),[hint,setHint]=useState(false),[revealed,setRevealed]=useState(false),[mistakes,setMistakes]=useState(0),[flip,setFlip]=useState(false)
 const [passed,setPassed]=useState(false)
 const pool=puzzles.filter(p=>(filter==='all'||p.category===filter)&&(level==='all'||level==='easy'&&p.rating<1200||level==='medium'&&p.rating>=1200&&p.rating<1550||level==='hard'&&p.rating>=1550))
 const puzzle=puzzles.find(p=>p.id===selected)||puzzles[0]
 const game=useMemo(()=>replayPuzzle(puzzle,step),[puzzle,step])
 const player=useMemo(()=>replayPuzzle(puzzle,0).turn(),[puzzle])
 const solution=useMemo(()=>replayPuzzle(puzzle,puzzle.moves.length-1).history({verbose:true}).slice(1),[puzzle])
 const expected=puzzle.moves[step+1]
 function choose(id:string){setSelected(id);setStep(0);setFeedback('');setHint(false);setRevealed(false);setMistakes(0);setFlip(false);setPassed(false)}
 function next(){
   if(!pool.length)return
   const index=pool.findIndex(p=>p.id===selected)
   const rotated=[...pool.slice(index+1),...pool.slice(0,index+1)]
   choose((rotated.find(p=>!stats.puzzles.includes(p.id))||rotated[0]).id)
 }
 function pick(category:string,difficulty:string){
   setFilter(category);setLevel(difficulty)
   const first=puzzles.find(p=>(category==='all'||p.category===category)&&(difficulty==='all'||difficulty==='easy'&&p.rating<1200||difficulty==='medium'&&p.rating>=1200&&p.rating<1550||difficulty==='hard'&&p.rating>=1550))
   if(first)choose(first.id)
 }
 function move(from:Square,to:Square,promotion?:PieceSymbol){
   if(!expected||revealed||passed||!tryMove(new Chess(game.fen()),from,to,promotion))return
   if(from+to+(promotion||'')!==expected){
     setFeedback('wrong');setHint(false);setMistakes(n=>n+1)
     if(!mistakes&&!stats.puzzles.includes(puzzle.id))change(s=>activity({...s,streak:0,puzzleRating:Math.max(100,s.puzzleRating-8)}))
     return
   }
   const end=step+2>=puzzle.moves.length
   setStep(Math.min(step+2,puzzle.moves.length-1));setHint(false);setFeedback('right')
   if(settings.sound)playSound(end?'end':'move')
   if(end){setPassed(true);change(s=>{
     if(s.puzzles.includes(puzzle.id)||mistakes||revealed)return activity(s)
     const streak=s.streak+1
     const increase=Math.max(2,Math.round(20*(1-1/(1+10**((puzzle.rating-s.puzzleRating)/400)))))
     return activity({...s,puzzles:[...s.puzzles,puzzle.id],puzzleRating:s.puzzleRating+increase,streak,bestStreak:Math.max(s.bestStreak,streak)})
   })}
 }
 const last=game.history({verbose:true}).at(-1)
 return <><Title tag={t('TAKTIKTRAINING','TACTICS')} title={t('Schachrätsel','Chess puzzles')} description={t('Entdecke den stärksten Zug in echten Partiestellungen.','Find the strongest move in real game positions.')}/>
   <div className="game-grid"><section className={'board-stack puzzle-board '+feedback} key={puzzle.id}>
    <Board game={game} last={last} settings={settings} flip={(player==='b')!==flip} onMove={move} arrow={hint&&expected?{from:expected.slice(0,2) as Square,to:expected.slice(2,4) as Square}:undefined}/>
   </section><section className="panel game-panel training-panel">
   <div className="panel-header"><div className="feature-mark"><Target size={19}/></div><div><h2>{categories[puzzle.category][de?0:1]}</h2><p className="muted">{puzzle.rating} · {player==='w'?t('Weiß am Zug','White to move'):t('Schwarz am Zug','Black to move')}</p></div></div>
   <div className="mini-stats"><div><Target size={16}/><small>{t('Rätselrating','Puzzle rating')}</small><strong>{stats.puzzleRating}</strong></div><div><Flame size={16}/><small>{t('Serie','Streak')}</small><strong>{stats.streak}</strong></div></div>
   <div className="field-pair"><label>{t('Kategorie','Category')}<select value={filter} onChange={e=>pick(e.target.value,level)}><option value="all">{t('Alle','All')}</option>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v[de?0:1]}</option>)}</select></label>
   <label>{t('Niveau','Difficulty')}<select value={level} onChange={e=>pick(filter,e.target.value)}><option value="all">{t('Alle','All')}</option><option value="easy">{t('Leicht','Easy')}</option><option value="medium">{t('Mittel','Medium')}</option><option value="hard">{t('Schwer','Hard')}</option></select></label></div>
   {!pool.length&&<p className="status">{t('Für diese Kombination gibt es kein Rätsel.','No puzzles match these filters.')}</p>}
   <div className="controls-line"><button className="outline" disabled={!expected||passed||revealed} onClick={()=>setHint(true)}><Lightbulb size={17}/>{t('Hinweis','Hint')}</button><button className="outline" disabled={revealed||passed} onClick={()=>{setRevealed(true);setStep(puzzle.moves.length-1);setHint(false);setFeedback('');if(!stats.puzzles.includes(puzzle.id))change(s=>activity({...s,streak:0}))}}><Eye size={17}/>{t('Lösung','Solution')}</button><button className="icon-btn" title={t('Brett drehen','Flip board')} onClick={()=>setFlip(x=>!x)}><ArrowDownUp size={18}/></button></div>
   <p role="status" className={'status '+feedback}>{passed?t('Gelöst!','Solved!'):revealed?t('Lösung auf dem Brett','Solution shown'):feedback==='wrong'?t('Noch nicht. Prüfe deine taktischen Möglichkeiten.','Try again. Look for tactical moves.'):feedback==='right'?t('Richtig. Finde den nächsten Zug.','Correct. Find the next move.'):t('Finde die stärkste Fortsetzung.','Find the strongest continuation.')}</p>
   {(revealed||passed)&&<div className="explanation"><strong>{solution.map(m=>m.san).join(' · ')}</strong><p>{categories[puzzle.category][de?2:3]}</p><a href={'https://lichess.org/training/'+puzzle.id} target="_blank" rel="noreferrer">Lichess · {puzzle.id}</a></div>}
   <div className="game-actions"><button className="outline" onClick={()=>{setFilter('all');setLevel('all');choose(dailyId())}}><CalendarDays size={16}/>{t('Tägliches Rätsel','Daily puzzle')}</button><button className="primary" onClick={next} disabled={!pool.length}>{t('Nächstes','Next')}<ArrowRight size={17}/></button></div>
   <p className="muted small">{stats.puzzles.length} / {puzzles.length} {t('gelöst','solved')}</p>
 </section></div></>
}
type Mode='learn'|'practice'|'test'
export function Openings({settings,stats,change,initial}:StatsProps&{initial?:string}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const [selected,setSelected]=useState(initial||'')
 const [lineIndex,setLine]=useState(0),[step,setStep]=useState(0),[mode,setMode]=useState<Mode>('learn'),[side,setSide]=useState<Color>('w'),[flip,setFlip]=useState(false)
 const [running,setRunning]=useState(false),[attempts,setAttempts]=useState(0),[right,setRight]=useState(0),[feedback,setFeedback]=useState('')
 const opening=openings.find(o=>o.id===selected)
 const line=opening?.lines[lineIndex]
 const game=useMemo(()=>{const c=new Chess();for(const move of line?.moves.slice(0,step)||[])c.move(move);return c},[line,step])
 const last=game.history({verbose:true}).at(-1)
 const nextSAN=line?.moves[step]
 const percent=line?Math.round(step/line.moves.length*100):0
 const done=!!line&&step>=line.moves.length
 useEffect(()=>{
   if(!opening||!line||!percent||mode==='test'&&!done)return
   const key=opening.id+'/'+line.id+'/'+mode+'/'+side
   const value=mode==='test'?Math.round(100*right/Math.max(attempts,1)):percent
   change(s=>{
     if((s.openings[key]??-1)>=value)return s
     return activity({...s,openings:{...s.openings,[key]:value}})
   })
 },[opening,line,percent,mode,side,done,right,attempts])
 useEffect(()=>{
   if(!line||done)return
   if(mode==='learn'&&running||mode!=='learn'&&game.turn()!==side){
     const timer=setTimeout(()=>setStep(n=>Math.min(line.moves.length,n+1)),mode==='learn'?1050:400)
     return()=>clearTimeout(timer)
   }
 },[line,done,mode,running,game,side])
 function reset(){setStep(0);setRunning(false);setAttempts(0);setRight(0);setFeedback('')}
 function move(from:Square,to:Square,promotion?:PieceSymbol){
   if(!line||mode==='learn'||!nextSAN||game.turn()!==side)return
   const actual=tryMove(new Chess(game.fen()),from,to,promotion)
   if(!actual)return
   const expected=new Chess(game.fen()).move(nextSAN)
   setAttempts(n=>n+1)
   if(uci(actual)!==uci(expected)){
     setFeedback(mode==='practice'?t('Versuche einen anderen Zug. ','Try a different move. ')+(de?line.notes[step]:'Follow the position’s opening plan.'):t('Dieser Zug gehört nicht zur gewählten Variante.','This move is outside the chosen line.'));return
   }
   setRight(n=>n+1);setFeedback(t('Richtig.','Correct.'));setStep(n=>n+1)
   if(settings.sound)playSound('move')
 }
 if(!opening||!line)return <><Title tag={t('ERÖFFNUNGSTRAINER','OPENING TRAINER')} title={t('Eröffnungen','Openings')} description={t('Lerne Pläne und Varianten für deine ersten Züge.','Build plans and learn lines for your first moves.')}/>
   <div className="opening-cards">{openings.map((item,i)=>{
     const pos=new Chess();item.lines[0].moves.slice(0,5).forEach(m=>pos.move(m))
     const values=Object.entries(stats.openings).filter(([k])=>k.startsWith(item.id+'/')).map(([,v])=>v)
     return <article key={item.id} className={'opening-card panel opening-'+item.id}><div className="opening-preview"><img className="opening-mark" src={'./art/'+['book','compass','shield'][i]+'.webp'} alt=""/><div><Board game={pos} settings={{...settings,speed:0}}/></div></div><div className="opening-copy"><small>{item.code}</small><h2>{de?item.title:item.en}</h2><p>{de?item.description:item.descriptionEn}</p><div className="progress-line"><span style={{width:Math.max(0,...values)+'%'}}/></div><button className="opening-link" onClick={()=>{setLine(0);reset();setSelected(item.id)}}>{t('Variante öffnen','Open line')}<ArrowRight size={17}/></button></div></article>
   })}</div></>
 const arrowMove=mode==='learn'&&nextSAN?new Chess(game.fen()).move(nextSAN):undefined
 return <><header className="game-header"><button className="quiet" onClick={()=>{setSelected('');reset()}}><ArrowLeft size={17}/>{t('Alle Eröffnungen','All openings')}</button><span className="muted">{opening.code}</span></header>
   <div className="game-grid"><section className="board-stack"><Board game={game} settings={settings} last={last} flip={(side==='b')!==flip} side={mode==='learn'?undefined:side} arrow={arrowMove?{from:arrowMove.from,to:arrowMove.to}:undefined} onMove={mode==='learn'?undefined:move}/>
    <div className="board-toolbar"><button className="icon-btn" title={t('Brett drehen','Flip board')} onClick={()=>setFlip(x=>!x)}><ArrowDownUp size={18}/></button><button className="icon-btn" title={t('Neu beginnen','Restart')} onClick={reset}><RotateCcw size={18}/></button></div>
   </section><section className="panel game-panel training-panel">
    <div className="panel-header"><div className="feature-mark"><BookOpen size={19}/></div><h2>{de?opening.title:opening.en}</h2></div>
    <label>{t('Variante','Variation')}<select value={lineIndex} onChange={e=>{setLine(Number(e.target.value));reset()}}>{opening.lines.map((l,i)=><option value={i} key={l.id}>{de?l.name:l.en||l.name}</option>)}</select></label>
    <div className="segmented">{(['learn','practice','test'] as const).map(m=><button key={m} className={m===mode?'active':''} onClick={()=>{setMode(m);reset()}}>{de?{learn:'Lernen',practice:'Üben',test:'Test'}[m]:{learn:'Learn',practice:'Practice',test:'Test'}[m]}</button>)}</div>
    <label>{t('Perspektive','Perspective')}<select value={side} onChange={e=>{setSide(e.target.value as Color);setFlip(false);reset()}}><option value="w">{t('Weiß','White')}</option><option value="b">{t('Schwarz','Black')}</option></select></label>
    <div className="progress-meta"><span>{t('Fortschritt','Progress')}</span><strong>{percent}%</strong></div><div className="progress-line"><span style={{width:percent+'%'}}/></div>
    {mode==='learn'?<><p className="explanation">{nextSAN?<><strong>{nextSAN}</strong> · {de?line.notes[step]:opening.planEn}</>:t('Variante abgeschlossen.','Line complete.')}</p><div className="controls-line">
      <button className="icon-btn" title={t('Voriger Zug','Previous move')} disabled={!step} onClick={()=>{setRunning(false);setStep(n=>n-1)}}><ChevronLeft size={19}/></button><button className="outline" onClick={()=>{if(done){setStep(0);setRunning(true)}else setRunning(x=>!x)}}>{running&&!done?<Pause size={17}/>:<Play size={17}/>} {running&&!done?t('Pause','Pause'):t('Abspielen','Play')}</button><button className="icon-btn" title={t('Nächster Zug','Next move')} disabled={done} onClick={()=>{setRunning(false);setStep(n=>n+1)}}><ChevronRight size={19}/></button></div></>:<p className="status" role="status">{done?(mode==='test'?t('Testergebnis: ','Test score: ')+Math.round(100*right/Math.max(attempts,1))+'%':t('Variante abgeschlossen.','Line complete.')):feedback||t('Spiele den nächsten Zug.','Play the next move.')}</p>}
    {mode!=='test'&&<div className="lesson-notes"><details open><summary>{t('Strategischer Plan','Strategic plan')}</summary><p>{de?opening.plan:opening.planEn}</p></details><details><summary>{t('Häufiger Fehler','Common mistake')}</summary><p>{de?opening.mistake:opening.mistakeEn}</p></details><details><summary>{t('Typische Falle','Typical trap')}</summary><p>{de?opening.trap:opening.trapEn}</p></details></div>}
   </section></div></>
}
