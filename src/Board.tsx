import {useEffect,useId,useLayoutEffect,useRef,useState,type CSSProperties,type PointerEvent} from 'react'
import {Chess,type Color,type Move,type PieceSymbol,type Square} from 'chess.js'
import {opposite,squareName,type Settings} from './model'

const paths:Record<PieceSymbol,string>={
 p:'M22 8c-5 0-7 6-4 9l2 2c-1 6-4 7-6 10l-1 5h18l-1-5c-2-3-5-4-6-10l2-2c3-3 1-9-4-9Z',
 r:'M11 8h6v5h3V8h5v5h3V8h6v10l-5 4 1 10 3 4H12l3-4 1-10-5-4Z',
 n:'M32 35H13c0-6 3-10 8-14l-3-1-5 3-5-4 3-6 7-5 1-4 5 4c8 2 12 9 11 15-1 5-3 8-3 12Z',
 b:'M22 7c-5 4-9 10-9 15 0 3 3 5 6 6l-4 4-2 4h19l-2-4-4-4c3-1 6-3 6-6 0-3-2-7-5-10l-5 7m0-12 3 3-5 7',
 q:'m9 13 7 11 2-13 5 11 5-11 2 13 7-11-4 17-3 6H16l-3-6Z',
 k:'M15 36l-2-7c-5-5-6-12-1-14 3-2 7 0 10 4 3-4 7-6 11-4 4 2 4 9-1 14l-2 7Z'
}
export function Piece({type,color,style}: {type:PieceSymbol;color:Color;style?:CSSProperties}) {
 const id=useId()
 const white=color==='w'
 return <svg className={'piece '+color} style={style} viewBox="0 0 45 45" aria-hidden="true">
   <defs><linearGradient id={id} x2=".35" y2="1" gradientUnits="objectBoundingBox"><stop stopColor={white?'#fff9ec':'#514762'}/><stop offset="1" stopColor={white?'#d8c6a9':'#171223'}/></linearGradient></defs>
   <g fill={'url(#'+id+')'} stroke={white?'#4c3b4e':'#c6afdb'} strokeWidth={white?1.35:1.55} strokeLinejoin="round" strokeLinecap="round">
     {type==='k'&&<path d="M22 5v13m-5-9h10" fill="none" strokeWidth="2.5"/>}
     {type==='q'&&[9,18,23,28,37].map((x,i)=><circle key={x} cx={x} cy={i===2?7:i===1||i===3?9:11} r="2.1"/>)}
     {type==='b'&&<circle cx="22" cy="6" r="2.4"/>}
     {type==='b'?<path d="M22 8c-5 4-9 10-9 15 0 3 3 5 6 6l-4 4-2 3h19l-2-3-4-4c3-1 6-3 6-6 0-3-2-7-5-10l-5 7-2-2 5-7Z"/>:<path d={paths[type]}/>}
     <path d="M12 35h21l2 3v2H10v-2Z"/>
     <path d="M12 37h21" opacity=".55"/>
     {type==='r'&&<path d="M13 18h19M16 23h13"/>}
     {type==='k'&&<path d="M13 29c4-3 15-3 19 0" fill="none"/>}
     {type==='n'&&<><circle cx="18" cy="14" r="1" fill={white?'#4c3b4e':'#ebd7f4'}/><path d="M22 10c6 4 9 10 8 15" fill="none" opacity=".55"/></>}
   </g>
 </svg>
}
type Mark={from:Square;to:Square; color?:string}
type Props={game:Chess;last?:Move;flip?:boolean;settings:Settings;onMove?:(from:Square,to:Square,promo?:PieceSymbol)=>void;side?:Color;arrow?:Mark;premove?:Mark;onQueue?:(from:Square,to:Square)=>void}
export default function Board({game,last,flip,settings,onMove,side,arrow,premove,onQueue}:Props){
 const [selected,setSelected]=useState<Square>()
 const [marks,setMarks]=useState<Mark[]>([])
 const [promotion,setPromotion]=useState<Mark>()
 const [drag,setDrag]=useState<Square>()
 const down=useRef<{square:Square;x:number;y:number;button:number}|undefined>(undefined)
 const point=useRef<string>('')
 const cells=useRef<HTMLDivElement>(null)
 const id=useId()
 const fen=game.fen()
 const grid=game.board().flat()
 const squares=flip?[...grid].reverse():grid
 const names=(flip?'hgfedcba':'abcdefgh').split('')
 const ranks=(flip?'12345678':'87654321').split('')
 const legal=selected&&(!side||side===game.turn())?game.moves({square:selected,verbose:true}):[]
 useEffect(()=>{setSelected(undefined);setPromotion(undefined);setMarks([]);setDrag(undefined)},[fen])
 useLayoutEffect(()=>{
   if(!last||point.current===fen||!settings.speed)return
   point.current=fen
   const animations=[[last.from,last.to]]
   if(last.isKingsideCastle()) animations.push([`h${last.to[1]}` as Square,`f${last.to[1]}` as Square])
   if(last.isQueensideCastle()) animations.push([`a${last.to[1]}` as Square,`d${last.to[1]}` as Square])
   for(const [from,to] of animations){
     const root=cells.current
     const origin=root?.querySelector('[data-square='+from+']')?.getBoundingClientRect()
     const target=root?.querySelector('[data-square='+to+'] .piece')
     if(!origin||!target)continue
     const end=target.parentElement?.getBoundingClientRect()
     if(end)target.animate([{transform:`translate(${origin.x-end.x}px,${origin.y-end.y}px)`},{transform:'translate(0,0)'}],{duration:settings.speed,easing:'ease-out'})
   }
 },[fen,last,settings.speed])
 const trySelect=(square:Square)=>{
   if(!onMove)return
   if(selected&&selected!==square){
     if(legal.some(x=>x.to===square)){perform(selected,square);return}
     if(side&&game.turn()!==side&&game.get(square)?.color!==side&&onQueue){onQueue(selected,square);setSelected(undefined);return}
   }
   setSelected(game.get(square)?.color===(side||game.turn())&&selected!==square?square:undefined)
 }
 const perform=(from:Square,to:Square)=>{
   if(!onMove)return
   if(side&&game.turn()!==side){onQueue?.(from,to);setSelected(undefined);return}
   const options=game.moves({square:from,verbose:true}).filter(m=>m.to===to)
   if(!options.length)return
   if(options.some(m=>m.promotion))setPromotion({from,to})
   else onMove(from,to)
   setSelected(undefined)
 }
 const finish=(e:PointerEvent<HTMLDivElement>)=>{
   const start=down.current;down.current=undefined;setDrag(undefined)
   if(!start)return
   const end=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-square]')?.dataset.square as Square|undefined
   if(!end||!cells.current?.querySelector('[data-square='+end+']'))return
   if(start.button===2){
     setMarks(previous=>previous.some(m=>m.from===start.square&&m.to===end)?previous.filter(m=>m.from!==start.square||m.to!==end):[...previous,{from:start.square,to:end}])
   }else if(start.square!==end&&Math.hypot(start.x-e.clientX,start.y-e.clientY)>5){
     if(game.get(start.square)?.color===(side||game.turn()))perform(start.square,end)
   }else {setMarks([]);trySelect(end)}
 }
 const follow=(e:PointerEvent<HTMLDivElement>)=>{
   const start=down.current, element=cells.current
   if(!start||start.button!==0||!element||!onMove||game.get(start.square)?.color!==(side||game.turn()))return
   if(!drag&&Math.hypot(start.x-e.clientX,start.y-e.clientY)<5)return
   const bounds=element.getBoundingClientRect()
   element.style.setProperty('--drag-x',e.clientX-bounds.x+'px')
   element.style.setProperty('--drag-y',e.clientY-bounds.y+'px')
   if(!drag)setDrag(start.square)
 }
 const dragged=drag?game.get(drag):undefined
 const coord=(sq:Square)=>[names.indexOf(sq[0])*10+5,ranks.indexOf(sq[1])*10+5]
 const checkColor=game.isCheck()?game.turn():null
 return <div className={'chessboard board-'+settings.theme+(settings.pieces==='contrast'?' contrast':'')} onContextMenu={e=>e.preventDefault()} onPointerUp={finish} onPointerMove={follow} onPointerCancel={()=>{down.current=undefined;setDrag(undefined)}} ref={cells} aria-label={settings.language==='de'?'Schachbrett':'Chessboard'}>
   {squares.map((piece,i)=>{
     const col=i%8,row=Math.floor(i/8),sq=(names[col]+ranks[row]) as Square
     const option=legal.find(m=>m.to===sq)
     const active=selected===sq,hilite=last?.from===sq||last?.to===sq
     return <button key={sq} data-square={sq} type="button" className={['square',(col+row)%2?'dark':'light',active?'selected':'',hilite?'last':'',drag===sq?'drag-origin':'',piece?.type==='k'&&piece.color===checkColor?'check':''].join(' ')}
       aria-label={sq+(piece?' '+(settings.language==='de'?squareName(piece.type):piece.type):'')} onPointerDown={e=>{down.current={square:sq,x:e.clientX,y:e.clientY,button:e.button};if(e.button===0)e.currentTarget.setPointerCapture(e.pointerId)}}
       onClick={e=>{if(e.detail===0)trySelect(sq)}}>
       {col===0&&<small className="rank">{ranks[row]}</small>}{row===7&&<small className="file">{names[col]}</small>}
       {piece&&<Piece color={piece.color} type={piece.type}/>}
       {option&&<span className={piece?'target capture':'target'}/>}
     </button>
   })}
   <svg className="board-arrows" viewBox="0 0 80 80" aria-hidden="true">
     <defs><marker id={id} orient="auto" markerWidth="4" markerHeight="4" refX="2.9" refY="2"><path d="M0 0 4 2 0 4z" fill="#f2bc62"/></marker></defs>
     {[...marks,...(arrow?[arrow]:[]),...(premove?[premove]:[])].map((m,i)=>{
       const [x,y]=coord(m.from),[xx,yy]=coord(m.to)
       if(m.from===m.to)return <circle key={i} cx={x} cy={y} r={4.1} fill="none" stroke={m.color||'#f2bc62'} strokeWidth="1.15"/>
       const dx=xx-x,dy=yy-y,d=Math.hypot(dx,dy)
       return <line key={i} x1={x} y1={y} x2={xx-dx/d*1.9} y2={yy-dy/d*1.9} stroke={m.color||'#f2bc62'} opacity=".85" strokeWidth="1.65" markerEnd={'url(#'+id+')'}/>
     })}
   </svg>
   {dragged&&<span className="drag-piece"><Piece type={dragged.type} color={dragged.color}/></span>}
   {promotion&&<div className="promotion" role="dialog" aria-label={settings.language==='de'?'Bauernumwandlung':'Promotion'}>
     {(['q','r','b','n'] as const).map(type=><button type="button" key={type} aria-label={settings.language==='de'?squareName(type):type} onClick={()=>{onMove?.(promotion.from,promotion.to,type);setPromotion(undefined)}}><Piece type={type} color={game.turn()}/></button>)}
   </div>}
 </div>
}
