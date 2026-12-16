import {useEffect,useMemo,useRef,useState} from 'react'
import {Chess,type Color,type Move,type PieceSymbol,type Square} from 'chess.js'
import {ArrowDownUp,ArrowLeft,Bot,Check,ChevronLeft,ChevronRight,Clock3,Flag,Lightbulb,Plus,RotateCcw,ScanLine,Shield,Users} from 'lucide-react'
import Board from './Board'
import {evaluate} from './engine'
import {api,botElo,botNames,botTraits,botTraitsEn,controls,formatClock,fromPGN,opposite,playSound,tryMove,uci,moveUci,type GameRecord,type Profile,type Settings,type Time} from './model'

type Mode='bot'|'local'|'invite'|'ranked'
type Options={mode:Mode;bot:number;color:Color;time:Time;hints:boolean;undo:boolean}
type Result={winner:Color|null;reason:string}
type Room={id:string;white:string;black?:string;color:Color;time:Time;clock:Record<Color,number>;since:number;pgn:string;ranked:boolean;outcome?:Result;now:number}
type Props={settings:Settings;mode:'bot'|'play';invite?:string;profile:Profile|null;onAccount:()=>void;onSave:(record:GameRecord)=>void;onAnalyse:(pgn:string)=>void;onExitInvite:()=>void;onRating:()=>void}
const id=()=>crypto.randomUUID()
const clockText=(time:Time)=>time.base?time.base+' + '+time.inc:'∞'
export const captions=(language:Settings['language'])=>language==='de'
  ?{white:'Weiß',black:'Schwarz',loading:'Stockfish denkt …',await:'Warte auf Mitspieler …',turn:'am Zug',draw:'Unentschieden',mate:'Schachmatt',time:'Zeit abgelaufen',resign:'Aufgabe',done:'Partie beendet',win:'Sieg',loss:'Niederlage',engine:'Stockfish konnte nicht gestartet werden.'}
  :{white:'White',black:'Black',loading:'Stockfish is thinking …',await:'Waiting for the other player …',turn:'to move',draw:'Draw',mate:'Checkmate',time:'Time expired',resign:'Resignation',done:'Game over',win:'Win',loss:'Loss',engine:'Stockfish failed to start.'}
export function MoveList({moves,step,onStep}:{moves:Move[];step:number;onStep:(step:number)=>void}){
  return <div className="move-list">{Array.from({length:Math.ceil(moves.length/2)},(_,i)=><div className="move-row" key={i}>
    <span>{i+1}.</span>{[2*i,2*i+1].map(n=>moves[n]?<button type="button" className={step===n+1?'current':''} key={n} onClick={()=>onStep(n+1)}>{moves[n].san}</button>:<span key={n}/>)}
  </div>)}</div>
}
export function Title({tag,title,description}:{tag:string;title:string;description:string}){
  return <header className="page-title"><p className="kicker">{tag}</p><h1>{title}</h1><p>{description}</p></header>
}
export default function Game({settings,mode,invite,profile,onAccount,onSave,onAnalyse,onExitInvite,onRating}:Props){
  const de=settings.language==='de', words=captions(settings.language)
  const [type,setType]=useState<Mode>(mode==='bot'?'bot':'local')
  const [bot,setBot]=useState(3)
  const [color,setColor]=useState<'w'|'b'|'random'>('w')
  const [time,setTime]=useState<Time>(controls[5])
  const [custom,setCustom]=useState(false)
  const [hints,setHints]=useState(true),[undo,setUndo]=useState(true)
  const [game,setGame]=useState(()=>new Chess())
  const [opts,setOpts]=useState<Options>()
  const [room,setRoom]=useState<Room>()
  const [queue,setQueue]=useState(false)
  const [waiting,setWaiting]=useState(false)
  const [status,setStatus]=useState('')
  const [end,setEnd]=useState<Result>()
  const [clocks,setClocks]=useState<Record<Color,number>>({w:0,b:0})
  const [started,setStarted]=useState(0),[now,setNow]=useState(Date.now())
  const [flipped,setFlipped]=useState(false)
  const [replay,setReplay]=useState<number>()
  const [arrow,setArrow]=useState<{from:Square;to:Square}>()
  const [queued,setQueued]=useState<{from:Square;to:Square}>()
  const [confirm,setConfirm]=useState(false)
  const [comment,setComment]=useState('')
  const [retry,setRetry]=useState(0)
  const activeClock=useRef(false), gameId=useRef(''), saved=useRef(''), touched=useRef(false)
  const history=useMemo(()=>game.history({verbose:true}),[game])
  const t=(a:string,b:string)=>de?a:b
  const roomId=room?.id
  const outcome=room?.outcome||end
  const setup=(selected:Options)=>{
    setOpts(selected);setEnd(undefined);setReplay(undefined);setGame(new Chess());setArrow(undefined);setQueued(undefined);setConfirm(false);setStatus('');setComment('')
    setFlipped(selected.color==='b');setClocks({w:selected.time.base*60000,b:selected.time.base*60000})
    const at=Date.now();setStarted(at);setNow(at);activeClock.current=true;gameId.current=id()
  }
  const receive=(next:Room,initial=false)=>{
    if(initial){setup({mode:next.ranked?'ranked':'invite',bot:0,color:next.color,time:next.time,hints:false,undo:false});touched.current=true}
    setRoom(old=>old&&old.id===next.id&&old.now>next.now?old:next)
    setGame(previous=>previous.pgn()===next.pgn?previous:fromPGN(next.pgn))
  }
  const message=(error:unknown)=>error instanceof Error?error.message:String(error)
  useEffect(()=>{
    if(!invite||!profile||roomId===invite||touched.current)return
    let cancelled=false
    setWaiting(true)
    void api<{room:Room}>('join',{id:invite}).then(({room:joined})=>{if(!cancelled)receive(joined,true)}).catch(e=>{if(!cancelled)setStatus(message(e))}).finally(()=>{if(!cancelled)setWaiting(false)})
    return ()=>{cancelled=true}
  },[invite,profile?.name,roomId])
  useEffect(()=>{
    if(!roomId||room?.outcome)return
    let ended=false, busy=false
    const poll=async()=>{
      if(busy||document.hidden)return
      busy=true
      try{const response=await api<{room:Room}>('room',undefined,'id='+roomId);if(!ended)receive(response.room)}
      catch(e){if(!ended)setStatus(message(e))}
      finally{busy=false}
    }
    const timer=setInterval(poll,1500)
    return ()=>{ended=true;clearInterval(timer)}
  },[roomId,room?.outcome])
  useEffect(()=>{
    if(!queue)return
    let ended=false,busy=false
    const poll=async()=>{
      if(busy)return
      busy=true
      try{
        const result=await api<{room?:string}>('match',{time})
        if(result.room&&!ended){
          const response=await api<{room:Room}>('room',undefined,'id='+result.room)
          if(!ended){setQueue(false);receive(response.room,true)}
        }
      }catch(e){if(!ended){setQueue(false);setStatus(message(e))}}
      finally{busy=false}
    }
    void poll()
    const timer=setInterval(poll,2700)
    return ()=>{ended=true;clearInterval(timer)}
  },[queue,time])
  useEffect(()=>{
    if(!opts||outcome||!opts.time.base)return
    const timer=setInterval(()=>setNow(Date.now()),180)
    return ()=>clearInterval(timer)
  },[opts,outcome])
  useEffect(()=>{
    if(!opts||room||end||!opts.time.base||!activeClock.current)return
    const turn=game.turn()
    if(clocks[turn]-(now-started)>0)return
    activeClock.current=false
    const other=opposite(turn)
    const material=game.board().flat().filter(p=>p?.color===other)
    setClocks(previous=>({...previous,[turn]:0}))
    setEnd({winner:material.length===1||game.isInsufficientMaterial()?null:other,reason:'time'})
  },[now,opts,room,end,game,clocks,started])
  function apply(from:Square,to:Square,promotion?:PieceSymbol){
    if(!opts||outcome||replay!==undefined)return false
    const next=fromPGN(game.pgn())
    const move=tryMove(next,from,to,promotion)
    if(!move)return false
    setGame(next);setArrow(undefined);setStatus('')
    const at=Date.now()
    if(opts.time.base){
      setClocks(previous=>({...previous,[move.color]:Math.max(0,previous[move.color]-(at-started))+opts.time.inc*1000}))
      setStarted(at);setNow(at)
    }
    if(settings.sound)playSound(next.isGameOver()?'end':next.isCheck()?'check':move.captured?'capture':'move')
    if(next.isGameOver()){activeClock.current=false;setEnd({winner:next.isCheckmate()?move.color:null,reason:next.isCheckmate()?'mate':'draw'})}
    return true
  }
  useEffect(()=>{
    if(!opts||opts.mode!=='bot'||game.turn()===opts.color||outcome)return
    const controller=new AbortController()
    const index=opts.bot
    const botEloValue=botElo(index)
    const timer=setTimeout(()=>{
      void evaluate({fen:new Chess().fen(),history:history.map(uci),ms:index<4?110:index<9?220:index===11?850:440,skill:index<4?3+index:20,elo:index>=5&&index<11?Math.max(1320,botEloValue):undefined,lines:index<5?Math.min(game.moves().length,5):1,signal:controller.signal}).then(result=>{
        if(controller.signal.aborted)return
        const options=game.moves({verbose:true})
        const chance=[.65,.53,.42,.29,.12][index]||0
        const choose=Math.random()<chance? (index<2?uci(options[Math.floor(Math.random()*options.length)]):result[Math.min(result.length-1,2+Math.floor(Math.random()*3))]?.move):result[0]?.move
        if(!choose)throw new Error(words.engine)
        apply(choose.slice(0,2) as Square,choose.slice(2,4) as Square,choose[4] as PieceSymbol|undefined)
        if(history.length>2&&history.length%6===3)setComment(game.isCheck()?t('Gut aufgepasst.','Nicely spotted.'):t('Jetzt wird es interessant.','This is getting interesting.'))
      }).catch(e=>{if(!controller.signal.aborted)setStatus(message(e))})
    },240)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[game,opts,outcome,retry])
  useEffect(()=>{
    if(!opts||!queued||outcome||game.turn()!==opts.color)return
    const {from,to}=queued
    setQueued(undefined)
    if(tryMove(fromPGN(game.pgn()),from,to,'q'))move(from,to,'q')
  },[game,queued,opts,outcome])
  useEffect(()=>{
    if(!opts||!outcome||!gameId.current||saved.current===gameId.current)return
    if(!history.length&&outcome.reason!=='time'&&outcome.reason!=='resign')return
    saved.current=gameId.current
    const result=outcome.winner===null?'draw':opts.mode==='local'?'local':outcome.winner===opts.color?'win':'loss'
    const value=room?(opts.color==='w'?room.black:room.white)||t('Online','Online'):opts.mode==='bot'?botNames[opts.bot]:t('Lokal','Local')
    onSave({id:room?.id||gameId.current,at:new Date().toISOString(),opponent:value,result,pgn:reviewPGN(),mode:opts.mode})
    if(room?.ranked)onRating()
  },[outcome,opts,room,game])
  async function start(){
    setStatus('')
    const options={mode:type,bot,color:color==='random'?(Math.random()<.5?'w':'b'):color,time,hints,undo} as Options
    if(type==='bot'||type==='local'){setup(options);return}
    if(!profile){onAccount();return}
    if(type==='ranked'){
      if(!time.base){setStatus(t('Wähle eine Zeitkontrolle für Ranglistenpartien.','Choose a clock for rated matches.'));return}
      setQueue(true);return
    }
    setWaiting(true)
    try {const response=await api<{room:Room}>('create',{time});receive(response.room,true)}
    catch(e){setStatus(message(e))}
    finally{setWaiting(false)}
  }
  function move(from:Square,to:Square,promotion?:PieceSymbol){
    if(!opts||outcome||replay!==undefined)return
    if(room){
      if(waiting||!room.black||game.turn()!==room.color)return
      setWaiting(true)
      void api<{room:Room}>('move',{id:room.id,from,to,promotion}).then(({room:next})=>{receive(next);setStatus('');if(settings.sound&&next.pgn!==game.pgn())playSound('move')}).catch(e=>setStatus(message(e))).finally(()=>setWaiting(false))
      return
    }
    if(opts.mode==='bot'&&game.turn()!==opts.color)return
    apply(from,to,promotion)
  }
  const leave=()=>{setOpts(undefined);setRoom(undefined);setEnd(undefined);setReplay(undefined);setQueued(undefined);setStatus('');setConfirm(false);if(invite)onExitInvite()}
  const concede=()=>{
    setConfirm(false)
    if(room){void api<{room:Room}>('resign',{id:room.id}).then(({room:next})=>receive(next)).catch(e=>setStatus(message(e)));return}
    activeClock.current=false
    setEnd({winner:opposite(opts?.mode==='local'?game.turn():opts?.color||'w'),reason:'resign'})
    if(settings.sound)playSound('end')
  }
  const hint=()=>{
    setStatus(t('Stockfish sucht …','Stockfish is searching …'))
    const position=game.fen()
    void evaluate({fen:position,ms:280}).then(result=>{
      if(result[0])setArrow({from:result[0].move.slice(0,2) as Square,to:result[0].move.slice(2,4) as Square})
      setStatus('')
    }).catch(e=>setStatus(message(e)))
  }
  const takeback=()=>{
    const next=fromPGN(game.pgn())
    next.undo()
    if(opts?.mode==='bot'&&next.turn()!==opts.color)next.undo()
    setGame(next);setEnd(undefined);setReplay(undefined);setArrow(undefined);setQueued(undefined);setComment('');setStarted(Date.now());setNow(Date.now())
  }
  if(!opts)return <>
    <Title tag={mode==='bot'?'STOCKFISH':'CHESSNOVA'} title={mode==='bot'?t('Gegen Bots spielen','Play against bots'):t('Eine Partie starten','Start a game')} description={mode==='bot'?t('Zwölf Gegner. Dein Tempo.','Twelve opponents. Your pace.'):t('Spiele am selben Brett, mit Freunden oder um Ratingpunkte.','Play on one board, invite a friend or play for rating.')} />
    {invite&&<div className="panel callout"><Users size={20}/><span>{t('Du hast eine Einladung zu einer Partie.','You have an invitation to play.')}</span>{!profile&&<button className="primary" onClick={onAccount}>{t('Anmelden','Sign in')}</button>}</div>}
    <div className="setup-grid"><div className="panel setup-main">
      {mode==='bot'?<div className="bots-grid">{botNames.map((name,i)=><button key={name} className={'bot-card '+(bot===i?'active':'')} aria-pressed={bot===i} onClick={()=>setBot(i)}><img src={'./art/bot-'+i+'.webp'} alt=""/><span><strong>{name}</strong><small>{i===11?t('Maximum','Maximum'):'≈ '+botElo(i)+' Elo'}</small></span></button>)}</div>:
      <div className="play-choices">{([['local',Users,t('Lokal zu zweit','Local two-player'),t('Zwei Spieler an einem Gerät.','Two players on one device.')],['invite',Plus,t('Freunde einladen','Invite a friend'),t('Erstelle einen persönlichen Partielink.','Create a private match link.')],['ranked',Shield,t('Ranglistenpartie','Rated match'),t('Finde online einen Gegner.','Find an opponent online.')]] as const).map(([key,Icon,title,description])=><button key={key} className={'choice '+(type===key?'active':'')} onClick={()=>setType(key)}><Icon/><span><strong>{title}</strong><small>{description}</small></span>{type===key&&<Check size={18}/>}</button>)}</div>}
    </div><div className="panel setup-options">
      <h2>{mode==='bot'?botNames[bot]:t('Partieoptionen','Game options')}</h2>
      {mode==='bot'&&<p className="muted">{(de?botTraits:botTraitsEn)[bot]} · {t('Elo ist geschätzt','Estimated Elo')}</p>}
      <label>{t('Zeitkontrolle','Time control')}</label><div className="option-grid">{controls.map(c=><button disabled={queue} key={clockText(c)} className={!custom&&c.base===time.base&&c.inc===time.inc?'active':''} onClick={()=>{setTime(c);setCustom(false)}} aria-label={c.base?clockText(c):t('Unbegrenzt','Unlimited')}>{clockText(c)}</button>)}<button disabled={queue} className={custom?'active':''} onClick={()=>{setCustom(true);setTime({base:10,inc:5})}}>{t('Eigene','Custom')}</button></div>
      {custom&&<div className="field-pair"><label>{t('Minuten','Minutes')}<input type="number" min="1" max="180" value={time.base} onChange={e=>setTime({...time,base:Math.max(1,Math.min(180,Number(e.target.value)))})}/></label><label>{t('Inkrement (s)','Increment (s)')}<input type="number" min="0" max="120" value={time.inc} onChange={e=>setTime({...time,inc:Math.max(0,Math.min(120,Number(e.target.value)))})}/></label></div>}
      {mode==='bot'&&<><label>{t('Deine Farbe','Your color')}</label><div className="segmented">{(['w','random','b'] as const).map(c=><button key={c} className={color===c?'active':''} onClick={()=>setColor(c)}>{c==='w'?words.white:c==='b'?words.black:t('Zufall','Random')}</button>)}</div><label className="check-label"><input type="checkbox" checked={hints} onChange={e=>setHints(e.target.checked)}/>{t('Hinweise erlauben','Allow hints')}</label><label className="check-label"><input type="checkbox" checked={undo} onChange={e=>setUndo(e.target.checked)}/>{t('Zurücknehmen erlauben','Allow takebacks')}</label></>}
      {queue?<button className="outline block" onClick={()=>{setQueue(false);void api('unqueue',{}).catch(e=>setStatus(message(e)))}}>{t('Suche abbrechen','Cancel search')}</button>:<button className="primary block" disabled={waiting} onClick={()=>void start()}>{type==='ranked'?t('Gegner suchen','Find opponent'):type==='invite'?t('Einladung erstellen','Create invitation'):t('Partie starten','Start game')}</button>}
      {queue&&<p className="status" role="status">{t('Suche nach einem passenden Gegner …','Looking for an opponent …')}</p>}{status&&<p className="status" role="status">{status}</p>}
    </div></div></>
  const turn=game.turn()
  const side=opts.mode==='local'?undefined:opts.color
  const display=replay===undefined?game:new Chess(history[0]?.before||new Chess().fen())
  if(replay!==undefined)for(const m of history.slice(0,replay))moveUci(display,uci(m))
  const last=history[(replay??history.length)-1]
  function timeFor(c:Color){
    if(!opts?.time.base)return '∞'
    if(room)return formatClock(room.clock[c]-((!outcome&&room.black&&turn===c)?Math.max(0,now-room.since):0))
    return formatClock(clocks[c]-((!outcome&&turn===c)?Math.max(0,now-started):0))
  }
  function reviewPGN(){
    const complete=fromPGN(game.pgn())
    complete.setHeader('Result',outcome?.winner==='w'?'1-0':outcome?.winner==='b'?'0-1':'1/2-1/2')
    for(const c of ['w','b'] as const)complete.setHeader(c==='w'?'White':'Black',participant(c).replace(/["\\\r\n]/g,''))
    return complete.pgn()
  }
  function participant(c:Color){
    if(room)return c==='w'?room.white:room.black||t('Wartet …','Waiting …')
    if(opts?.mode==='bot'&&c!==opts.color)return botNames[opts.bot]
    return opts?.mode==='local'?(c==='w'?words.white:words.black):settings.name||profile?.name||t('Du','You')
  }
  const player=(c:Color)=><div className="player-row"><img src={opts.mode==='bot'&&c!==opts.color?'./art/bot-'+opts.bot+'.webp':settings.avatar||'./art/profile.webp'} alt=""/><div><strong>{participant(c)}</strong><small>{c==='w'?words.white:words.black}</small></div><span className={'clock '+(!outcome&&turn===c?'running':'')}><Clock3 size={15}/>{timeFor(c)}</span></div>
  const top=flipped?'w':'b'
  const resultText=outcome?(outcome.winner===null?words.draw:opts.mode==='local'?(outcome.winner==='w'?words.white:words.black)+' '+t('gewinnt','wins'):outcome.winner===opts.color?words.win:words.loss):''
  const invitation=room&&!room.ranked?location.origin+import.meta.env.BASE_URL+'?room='+room.id:''
  return <><header className="game-header"><button className="quiet" onClick={()=>{if(!outcome&&(!room||room.black))setConfirm(true);else leave()}}><ArrowLeft size={17}/>{t('Partien','Games')}</button><span className="muted">{opts.mode==='bot'?'Stockfish':opts.mode==='ranked'?t('Rangliste','Rated'):opts.mode==='invite'?t('Freundschaftspartie','Friendly match'):t('Zwei Spieler','Two players')} · {clockText(opts.time)}</span></header>
    <div className="game-grid"><section className="board-stack">{player(top)}
      <Board game={display} settings={settings} last={last} flip={flipped} side={side} arrow={replay===undefined?arrow:undefined} onMove={!outcome&&replay===undefined&&(!room||room.black)?move:undefined} premove={queued} onQueue={settings.premove?(from,to)=>setQueued({from,to}):undefined}/>
      {player(opposite(top))}
    </section><section className="panel game-panel">
      <header className="game-panel-title"><h2>{t('Zugliste','Moves')}</h2><button className="icon-btn" title={t('Brett drehen','Flip board')} aria-label={t('Brett drehen','Flip board')} onClick={()=>setFlipped(!flipped)}><ArrowDownUp size={19}/></button></header>
      {outcome?<div className={'result-card '+(outcome.winner===opts.color&&opts.mode!=='local'?'victory':'')}><img src={'./art/'+(outcome.winner===null?'draw':outcome.winner===opts.color||opts.mode==='local'?'win':'loss')+'.webp'} alt=""/><div><strong>{resultText}</strong><small>{words[outcome.reason as keyof typeof words]||words.done}</small></div></div>:<p className="status" role="status">{room&&!room.black?words.await:opts.mode==='bot'&&turn!==opts.color?words.loading:(turn==='w'?words.white:words.black)+' '+words.turn}</p>}
      {!history.length&&<p className="empty-note">{t('Die Züge erscheinen hier.','Moves will appear here.')}</p>}
      <MoveList moves={history} step={replay??history.length} onStep={n=>setReplay(n===history.length?undefined:n)}/>
      <div className="controls-line"><button className="icon-btn" title={t('Voriger Zug','Previous move')} disabled={(replay??history.length)===0} onClick={()=>setReplay((replay??history.length)-1)}><ChevronLeft size={19}/></button><button className="icon-btn" title={t('Nächster Zug','Next move')} disabled={replay===undefined} onClick={()=>setReplay(replay===history.length-1?undefined:(replay??0)+1)}><ChevronRight size={19}/></button>
      {opts.hints&&!outcome&&<button className="icon-btn" title={t('Hinweis','Hint')} disabled={!history.length||replay!==undefined||side!==turn} onClick={hint}><Lightbulb size={18}/></button>}
      {opts.undo&&!outcome&&!room&&<button className="icon-btn" title={t('Zurücknehmen','Take back')} disabled={!history.length} onClick={takeback}><RotateCcw size={18}/></button>}
      {!outcome&&(!room||room.black)&&<button className="icon-btn" title={t('Aufgeben','Resign')} onClick={()=>setConfirm(true)}><Flag size={17}/></button>}
      </div>
      {status&&<p className="status" role="status">{status} {opts.mode==='bot'&&turn!==opts.color&&<button className="quiet" onClick={()=>{setStatus('');setRetry(x=>x+1)}}>{t('Erneut versuchen','Retry')}</button>}</p>}
      {comment&&!outcome&&<p className="bot-comment"><Bot size={16}/> {comment}</p>}
      {invitation&&!room?.black&&<div className="invite"><label>{t('Einladungslink','Invitation link')}<input readOnly value={invitation} onFocus={e=>e.target.select()}/></label><button className="outline block" onClick={()=>void navigator.clipboard.writeText(invitation).then(()=>setStatus(t('Link kopiert.','Link copied.'))).catch(()=>setStatus(t('Markiere den Link zum Kopieren.','Select the link to copy it.')))}>{t('Link kopieren','Copy link')}</button></div>}
      {outcome&&<div className="game-actions"><button className="primary" disabled={!history.length} onClick={()=>onAnalyse(reviewPGN())}><ScanLine size={17}/>{t('Analysieren','Analyze')}</button><button className="outline" onClick={leave}>{t('Neue Partie','New game')}</button></div>}
      {confirm&&<div className="confirm"><p>{t('Möchtest du die Partie aufgeben?','Would you like to resign?')}</p><button className="outline" onClick={()=>setConfirm(false)}>{t('Weiterspielen','Keep playing')}</button><button className="danger" onClick={concede}>{t('Aufgeben','Resign')}</button></div>}
    </section></div></>
}
