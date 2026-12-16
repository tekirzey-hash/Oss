import { Chess, type Color, type Move } from 'chess.js'
import { useState } from 'react'

export type Settings = { name: string; language: 'de'|'en'; theme: 'violet'|'green'|'blue'|'brown'|'gray'; pieces: 'classic'|'contrast'; speed: number; sound: boolean; premove: boolean; light: boolean; avatar: string }
export const defaults: Settings = {name:'',language:'de',theme:'violet',pieces:'classic',speed:180,sound:true,premove:true,light:false,avatar:''}
export type GameRecord={id:string; at:string; opponent:string; result:'win'|'loss'|'draw'|'local'; pgn:string; mode?:string}
export type Stats={games:GameRecord[]; puzzles:string[]; puzzleRating:number; streak:number; bestStreak:number; days:string[]; openings:Record<string,number>}
export const initialStats:Stats={games:[],puzzles:[],puzzleRating:1200,streak:0,bestStreak:0,days:[],openings:{}}
export type Time = {base:number; inc:number}
export const controls: Time[]=[{base:1,inc:0},{base:2,inc:1},{base:3,inc:0},{base:3,inc:2},{base:5,inc:0},{base:10,inc:0},{base:15,inc:10},{base:30,inc:0},{base:0,inc:0}]
export const botNames = ['Leo','Emma','Max','Luna','Felix','Sophie','Viktor','Alexander','MagnusBot','Grandmaster','Titan','Stockfish']
export const botTraits = ['Neugieriger Einsteiger','Behutsame Entwicklerin','Mutiger Angreifer','Kreative Taktikerin','Aktiver Stratege','Präzise Positionsspielerin','Zäher Verteidiger','Vorausschauender Planer','Geduldiger Endspielprofi','Konsequenter Großmeister','Kompromissloser Rechner','Maximale Stärke']
export const botTraitsEn = ['Curious beginner','Careful developer','Bold attacker','Creative tactician','Active strategist','Precise positional player','Tenacious defender','Forward-thinking planner','Patient endgame expert','Consistent grandmaster','Relentless calculator','Maximum strength']
export const botElo = (index:number) => [250,500,750,1000,1250,1500,1750,2000,2250,2500,2800][index]
export const opposite = (c:Color):Color => c==='w'?'b':'w'
export const day = () => new Date().toISOString().slice(0,10)
export const activity = (s:Stats) => ({...s,days:[...new Set([...s.days,day()])].slice(-400)})
export function dayStreak(days:string[]) {
  const date=new Date()
  if(!days.includes(date.toISOString().slice(0,10))) date.setUTCDate(date.getUTCDate()-1)
  let streak=0
  while(days.includes(date.toISOString().slice(0,10))) {streak++;date.setUTCDate(date.getUTCDate()-1)}
  return streak
}
export function local<T>(key:string,fallback:T):T {try {return JSON.parse(localStorage.getItem('nova:'+key)||'null')??fallback}catch{return fallback}}
export function useStored<T>(key:string, fallback:T) {
  const [value,setValue]=useState(()=>local(key,fallback))
  const set=(next:T|((previous:T)=>T))=>setValue(previous=>{
    const result=typeof next==='function'?(next as (p:T)=>T)(previous):next
    try {localStorage.setItem('nova:'+key,JSON.stringify(result))}catch{/* Browser storage can be disabled. */}
    return result
  })
  return [value,set] as const
}
export function moveUci(chess:Chess,uci:string) {return chess.move({from:uci.slice(0,2),to:uci.slice(2,4),...(uci[4]?{promotion:uci[4]}:{})})}
export function tryMove(chess:Chess,from:string,to:string,promotion?:string) {try{return chess.move({from,to,promotion})}catch{return null}}
export const uci = (move:Move) => move.from+move.to+(move.promotion||'')
export function fromPGN(pgn:string) {const chess=new Chess(); if(pgn.trim()) chess.loadPgn(pgn); return chess}
export const formatClock=(ms:number)=>{const s=Math.ceil(Math.max(0,ms)/1000);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
export const squareName=(piece:string)=>({p:'Bauer',r:'Turm',n:'Springer',b:'Läufer',q:'Dame',k:'König'}[piece]||'')
export function playSound(kind:'move'|'capture'|'check'|'end') {
  try {
    const context=new AudioContext(), oscillator=context.createOscillator(), gain=context.createGain()
    oscillator.type=kind==='capture'?'triangle':'sine'
    const frequency={move:340,capture:170,check:460,end:590}[kind]
    oscillator.frequency.setValueAtTime(frequency,context.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(kind==='end'?790:frequency*.67,context.currentTime+.12)
    gain.gain.setValueAtTime(.055,context.currentTime)
    gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.16)
    oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+.17)
    oscillator.onended=()=>void context.close()
  } catch {/* Some browsers require a fresh user gesture. */}
}
export type Profile={name:string;rating:number;games:number;wins:number;history:{at:number;rating:number}[]}
const pagesBuild = import.meta.env.MODE === 'pages'
const apiOrigin = pagesBuild ? 'https://chessnova-six.vercel.app' : ''
const sessionKey = 'chessnova:Oss:session'

export async function api<T>(action:string, data?:Record<string,unknown>, query?:string) {
  const url = apiOrigin + '/api/chess?action=' + encodeURIComponent(action) + (query ? '&'+query : '')
  const headers = new Headers()
  if (data) headers.set('Content-Type', 'application/json')
  // GitHub Pages and the API have different origins. Avoid depending on third-party cookies.
  if (pagesBuild) {
    const session = sessionStorage.getItem(sessionKey)
    if (session) headers.set('Authorization', 'Bearer ' + session)
  }
  const res = await fetch(url, {
    method: data ? 'POST' : 'GET',
    headers,
    body: data ? JSON.stringify(data) : undefined,
    credentials: 'same-origin'
  })
  const reply=await res.json().catch(()=>({error:'Der Onlinedienst ist vorübergehend nicht erreichbar.'}))
  if(!res.ok) throw new Error(reply.error||'Onlinedienst nicht erreichbar.')
  if (pagesBuild) {
    const session = res.headers.get('X-ChessNova-Session')
    if (session) sessionStorage.setItem(sessionKey, session)
    if (action === 'logout' || (action === 'me' && !reply.profile)) sessionStorage.removeItem(sessionKey)
  }
  return reply as T
}
