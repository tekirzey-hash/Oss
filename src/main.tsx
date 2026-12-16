import React,{Suspense,lazy,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity,ArrowLeft,ArrowRight,BarChart3,BookOpen,Bot,Check,ChevronRight,CircleHelp,Clock3,Flame,House,Menu,Moon,Play,Puzzle,ScanLine,Settings2,Swords,Target,Trophy,UserRound,X} from 'lucide-react'
import '@fontsource-variable/inter/wght.css'
import './styles.css'
import {activity,api,dayStreak,defaults,initialStats,playSound,useStored,type GameRecord,type Profile,type Settings,type Stats} from './model'
import {openings} from './openings'

const Game=lazy(()=>import('./Game'))
const Analysis=lazy(()=>import('./Analysis'))
const Puzzles=lazy(()=>import('./Training').then(module=>({default:module.Puzzles})))
const Openings=lazy(()=>import('./Training').then(module=>({default:module.Openings})))
type Route='home'|'play'|'bots'|'puzzles'|'openings'|'analysis'|'leaderboard'|'profile'|'settings'
const navigation=[
 ['home','Übersicht','Home',House],['play','Spielen','Play',Swords],['bots','Gegen Bots','Play vs. bots',Bot],['puzzles','Schachrätsel','Puzzles',Puzzle],['openings','Eröffnungen','Openings',BookOpen],['analysis','Analyse','Analysis',ScanLine],['leaderboard','Rangliste','Leaderboard',Trophy],['profile','Profil','Profile',UserRound],['settings','Einstellungen','Settings',Settings2]
] as const
const currentRoute=():Route=>{
 if(new URLSearchParams(location.search).has('room')&&!location.hash)return 'play'
 const slug=location.hash.slice(1).split('/')[0]
 return navigation.some(n=>n[0]===slug)?slug as Route:'home'
}
type Common={settings:Settings;stats:Stats;profile:Profile|null}
const resultText=(result:GameRecord['result'],de:boolean)=>({win:de?'Sieg':'Win',loss:de?'Niederlage':'Loss',draw:de?'Remis':'Draw',local:de?'Lokal':'Local'}[result])
function Dashboard({settings,stats,profile,go,analysis}:Common&{go:(path:Route,sub?:string)=>void;analysis:(pgn:string)=>void}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const name=settings.name||profile?.name
 const wins=stats.games.filter(g=>g.result==='win').length
 const games=stats.games.filter(g=>g.result!=='local').length
 const streak=dayStreak(stats.days)
 const learned=openings.filter(o=>Object.entries(stats.openings).some(([k,p])=>k.startsWith(o.id+'/')&&p===100)).length
 return <div className="dashboard">
 <section className="hero">
   <div className="hero-copy"><p className="kicker hero-kicker"><span/>{t('DEIN SCHACHCLUB','YOUR CHESS CLUB')}</p><h1>{name?t('Willkommen, '+name+'.','Welcome, '+name+'.'):t('Dein nächster<br/>starker Zug.','Your next<br/>strong move.').split('<br/>').map((part,i)=><React.Fragment key={part}>{i>0&&<br/>}{part}</React.Fragment>)}</h1>
   <p>{t('Spiele eine Partie, knacke Taktiken und lerne Zug für Zug dazu.','Play a game, solve tactics and learn with every move.')}</p>
   <div className="hero-actions"><button className="primary" onClick={()=>go('play')}><Play size={18}/>{t('Jetzt spielen','Play now')}<ArrowRight size={17}/></button><button className="outline" onClick={()=>go('bots')}><Bot size={18}/>{t('Gegen Bots','Play vs. bots')}</button></div></div>
 </section>
 <div className="dashboard-stats">
   <div className="panel stat"><div className="feature-mark"><Activity size={20}/></div><div><span>{t('Online-Rating','Online rating')}</span><strong>{profile?.rating??'—'}</strong></div></div>
   <div className="panel stat"><div className="feature-mark aqua"><Target size={20}/></div><div><span>{t('Rätselrating','Puzzle rating')}</span><strong>{stats.puzzleRating}</strong></div></div>
   <div className="panel stat"><div className="feature-mark amber"><Flame size={20}/></div><div><span>{t('Lernserie','Learning streak')}</span><strong>{streak} <small>{t(streak===1?'Tag':'Tage',streak===1?'day':'days')}</small></strong></div></div>
   <div className="panel stat"><div className="feature-mark pink"><Trophy size={20}/></div><div><span>{t('Siegquote','Win rate')}</span><strong>{games?Math.round(wins/games*100)+'%':'—'}</strong></div></div>
 </div>
 <div className="dashboard-columns"><section className="daily panel"><div className="feature-mark"><Puzzle size={21}/></div><div className="daily-copy"><p className="kicker">{t('TAKTIK DES TAGES','DAILY TACTIC')}</p><h2>{t('Ein Brett. Eine Lösung.','One board. One solution.')}</h2><p>{t('Finde die stärkste Fortsetzung in einer echten Partie.','Find the strongest continuation in a real game.')}</p><button className="text-button" onClick={()=>go('puzzles','daily')}>{t('Rätsel lösen','Solve puzzle')}<ArrowRight size={17}/></button></div><div className="daily-art" aria-hidden="true"/></section>
 <section className="panel progress-card"><div className="panel-header"><div className="feature-mark aqua"><BarChart3 size={20}/></div><h2>{t('Dein Fortschritt','Your progress')}</h2></div>
 <div className="progress-meta"><span>{t('Schachrätsel','Puzzles')}</span><b>{stats.puzzles.length} / 60</b></div><div className="progress-line"><span style={{width:Math.min(100,stats.puzzles.length/60*100)+'%'}}/></div>
 <div className="progress-meta"><span>{t('Eröffnungen gelernt','Openings learned')}</span><b>{learned} / 3</b></div><div className="progress-line cyan"><span style={{width:learned/3*100+'%'}}/></div>
 </section></div>
 <div className="dashboard-columns lower"><section className="panel home-list"><div className="section-heading"><h2>{t('Empfohlene Eröffnungen','Recommended openings')}</h2><button className="text-button" onClick={()=>go('openings')}>{t('Alle','All')} <ChevronRight size={16}/></button></div>
 {openings.map((item,i)=><button className="opening-row" key={item.id} onClick={()=>go('openings',item.id)}><img src={'./art/'+['book','compass','shield'][i]+'.webp'} alt=""/><span><strong>{de?item.title:item.en}</strong><small>{item.code}</small></span><ChevronRight size={17}/></button>)}</section>
 <section className="panel home-list"><div className="section-heading"><h2>{t('Letzte Partien','Recent games')}</h2><button className="text-button" onClick={()=>go('profile')}>{t('Profil','Profile')}<ChevronRight size={16}/></button></div>
 {stats.games.length?stats.games.slice(0,4).map(game=><button className="opening-row" key={game.id} disabled={!game.pgn} onClick={()=>analysis(game.pgn)}><Clock3 size={17}/><span><strong>{game.opponent}</strong><small>{new Date(game.at).toLocaleDateString(de?'de':'en')}</small></span><small>{resultText(game.result,de)}</small></button>):<div className="empty-note">{t('Deine abgeschlossenen Partien erscheinen hier.','Your completed games will appear here.')}</div>}</section></div>
 </div>
}
function Account({settings,close,complete}:{settings:Settings;close:()=>void;complete:(p:Profile)=>void}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const [register,setRegister]=useState(false),[name,setName]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{const closeOnEscape=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('keydown',closeOnEscape);return()=>window.removeEventListener('keydown',closeOnEscape)},[])
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)close()}}><section className="panel modal" role="dialog" aria-modal="true" aria-labelledby="account-title"><button className="icon-btn modal-close" type="button" aria-label={t('Schließen','Close')} onClick={close}><X size={20}/></button><img src="./art/mark.webp" className="modal-mark" alt=""/><h2 id="account-title">{register?t('Konto erstellen','Create an account'):t('Bei ChessNova anmelden','Sign in to ChessNova')}</h2>
 <form onSubmit={e=>{e.preventDefault();setError('');setBusy(true);void api<{profile:Profile}>(register?'register':'login',{name,password}).then(({profile})=>complete(profile)).catch(e=>setError(String(e.message))).finally(()=>setBusy(false))}}>
 <label>{t('Benutzername','Username')}<input autoFocus value={name} onChange={e=>setName(e.target.value)} minLength={3} maxLength={24} required autoComplete="username"/></label>
 <label>{t('Passwort','Password')}<input type="password" value={password} minLength={10} maxLength={160} onChange={e=>setPassword(e.target.value)} required autoComplete={register?'new-password':'current-password'}/></label>
 {register&&<p className="small muted">{t('Mindestens 10 Zeichen. Dein Benutzername erscheint bei Online-Partien und in der Rangliste.','Use at least 10 characters. Your username is visible in online matches and on the leaderboard.')}</p>}
 {error&&<p className="status wrong" role="alert">{error}</p>}
 <button className="primary block" type="submit" disabled={busy}>{busy?t('Bitte warten …','Please wait …'):register?t('Registrieren','Register'):t('Anmelden','Sign in')}</button></form>
 <button className="text-button" onClick={()=>{setRegister(!register);setError('')}}>{register?t('Ich habe bereits ein Konto','I already have an account'):t('Neues Konto erstellen','Create a new account')}<ArrowRight size={16}/></button></section></div>
}
function ProfilePanel({settings,stats,profile,account,signOut,go,analysis}:Common&{account:()=>void;signOut:()=>void;go:(path:Route)=>void;analysis:(pgn:string)=>void}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const milestones=[['pawn',t('Erste Partie','First game'),stats.games.length>0],['puzzle',t('Erstes Rätsel','First puzzle'),stats.puzzles.length>0],['trophy',t('Erster Sieg','First win'),stats.games.some(g=>g.result==='win')],['book',t('Eröffnung gemeistert','Opening mastered'),Object.values(stats.openings).some(n=>n===100)] ] as const
 const history=profile?.history||[]
 const lo=Math.min(1200,...history.map(p=>p.rating))-10,hi=Math.max(1200,...history.map(p=>p.rating))+10
 const points=[1200,...history.map(p=>p.rating)].map((rating,i)=>[i/Math.max(1,history.length)*380,60-(rating-lo)/(hi-lo)*52].join(',')).join(' ')
 return <><header className="profile-hero panel"><img src={settings.avatar||'./art/profile.webp'} alt=""/><div><h1>{settings.name||profile?.name||t('Dein Profil','Your profile')}</h1><p>{profile?t('ChessNova-Konto','ChessNova account'):t('Lokales Profil','Local profile')}</p></div><button className="outline" onClick={()=>go('settings')}><Settings2 size={17}/>{t('Bearbeiten','Edit')}</button></header>
 <div className="dashboard-columns"><section className="panel profile-card"><h2>{t('Spielstatistik','Game statistics')}</h2><div className="mini-stats"><div><Swords size={16}/><small>{t('Gerät','Device')}</small><strong>{stats.games.length}</strong></div><div><Trophy size={16}/><small>{t('Gewonnen','Won')}</small><strong>{stats.games.filter(g=>g.result==='win').length}</strong></div></div><p className="muted">{t('Online-Partien (gewertet)','Rated online games')} · {profile?.games||0}</p>{profile?<><p>{t('Online-Rating','Online rating')} · <strong>{profile.rating}</strong></p><svg className="profile-graph" viewBox="0 0 380 64" aria-label={t('Rating-Verlauf','Rating history')}><polyline points={points} fill="none" stroke="#ad89ff" strokeWidth="2.5"/></svg><button className="quiet" onClick={signOut}>{t('Abmelden','Sign out')}</button></>:<button className="outline" onClick={account}>{t('Anmelden','Sign in')}</button>}</section>
 <section className="panel profile-card"><h2>{t('Abzeichen','Achievements')}</h2><div className="badges">{milestones.map(([icon,label,earned])=><div key={icon} className={earned?'earned':''}><img src={'./art/'+icon+'.webp'} alt=""/><strong>{label}</strong><small>{earned?t('Freigeschaltet','Unlocked'):t('Offen','Locked')}</small></div>)}</div></section></div>
 <section className="panel profile-card"><h2>{t('Gespeicherte Partien','Saved games')}</h2>{stats.games.length?stats.games.map(game=><button className="opening-row" key={game.id} disabled={!game.pgn} onClick={()=>analysis(game.pgn)}><ScanLine size={17}/><span><strong>{game.opponent}</strong><small>{new Date(game.at).toLocaleDateString(de?'de':'en')}</small></span><small>{resultText(game.result,de)}</small><ChevronRight size={16}/></button>):<p className="muted">{t('Hier erscheinen deine abgeschlossenen Partien.','Completed games will appear here.')}</p>}</section></>
}
function Preferences({settings,onChange}:{settings:Settings;onChange:(s:Settings)=>void}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const assign=<K extends keyof Settings>(key:K,value:Settings[K])=>onChange({...settings,[key]:value})
 const [uploadStatus,setUploadStatus]=useState('')
 return <><header className="page-title"><p className="kicker">CHESSNOVA</p><h1>{t('Einstellungen','Settings')}</h1><p>{t('Passe Profil, Brett und Spielgefühl an.','Make your profile, board and game feel your own.')}</p></header>
 <div className="dashboard-columns"><section className="panel profile-card settings-panel"><h2>{t('Profil und Sprache','Profile and language')}</h2>
 <label>{t('Anzeigename auf diesem Gerät','Display name on this device')}<input value={settings.name} placeholder={t('Dein Name','Your name')} maxLength={24} onChange={e=>assign('name',e.target.value)}/></label>
 <label>{t('Sprache','Language')}<select value={settings.language} onChange={e=>assign('language',e.target.value as Settings['language'])}><option value="de">Deutsch</option><option value="en">English</option></select></label>
 <label>{t('Profilbild','Profile picture')}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
   const f=e.target.files?.[0]
   if(!f)return
   if(f.size>800000){setUploadStatus(t('Bitte wähle ein Bild unter 800 KB.','Choose an image below 800 KB.'));return}
   const reader=new FileReader()
   reader.onload=()=>{assign('avatar',String(reader.result));setUploadStatus('')}
   reader.readAsDataURL(f)
 }}/></label>{uploadStatus&&<p className="status">{uploadStatus}</p>}
 {settings.avatar&&<button className="quiet" onClick={()=>assign('avatar','')}>{t('Standardprofilbild verwenden','Restore default avatar')}</button>}
 </section><section className="panel profile-card settings-panel"><h2>{t('Brett und Bedienung','Board and controls')}</h2>
 <label>{t('Brettfarbe','Board color')}</label><div className="swatches">{(['violet','green','blue','brown','gray'] as const).map((theme,i)=><button type="button" key={theme} className={'swatch board-'+theme+' '+(settings.theme===theme?'active':'')} aria-label={(de?['Violett','Grün','Blau','Braun','Grau']:['Violet','Green','Blue','Brown','Gray'])[i]} onClick={()=>assign('theme',theme)}>{settings.theme===theme&&<Check size={18}/>}</button>)}</div>
 <label>{t('Figurenset','Piece set')}<select value={settings.pieces} onChange={e=>assign('pieces',e.target.value as Settings['pieces'])}><option value="classic">Staunton</option><option value="contrast">{t('Staunton Kontrast','Staunton Contrast')}</option></select></label>
 <label>{t('Animationsgeschwindigkeit','Animation speed')}<select value={settings.speed} onChange={e=>assign('speed',Number(e.target.value))}><option value="0">{t('Aus','Off')}</option><option value="150">{t('Schnell','Fast')}</option><option value="180">Standard</option><option value="240">{t('Sanft','Gentle')}</option></select></label>
 <label className="check-label"><input type="checkbox" checked={settings.sound} onChange={e=>{assign('sound',e.target.checked);if(e.target.checked)playSound('move')}}/>{t('Spielton','Move sounds')}</label>
 <label className="check-label"><input type="checkbox" checked={settings.premove} onChange={e=>assign('premove',e.target.checked)}/>{t('Premove aktivieren','Enable premoves')}</label>
 <label className="check-label"><input type="checkbox" checked={settings.light} onChange={e=>assign('light',e.target.checked)}/><Moon size={16}/>{t('Hellmodus','Light mode')}</label>
 </section></div></>
}
function Leaderboard({settings}: {settings:Settings}){
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const [players,setPlayers]=useState<Profile[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
 useEffect(()=>{let mounted=true;void api<{players:Profile[]}>('leaderboard').then(data=>{if(mounted)setPlayers(data.players)}).catch(e=>{if(mounted)setError(String(e.message))}).finally(()=>{if(mounted)setLoading(false)});return()=>{mounted=false}},[])
 return <><header className="page-title"><p className="kicker">CHESSNOVA</p><h1>{t('Rangliste','Leaderboard')}</h1><p>{t('Die besten Ratings in gewerteten Online-Partien.','The highest ratings in rated online games.')}</p></header>
 <section className="panel profile-card">{players.length?<table><thead><tr><th>#</th><th>{t('Spieler','Player')}</th><th>Rating</th><th>{t('Partien','Games')}</th><th>{t('Siege','Wins')}</th></tr></thead><tbody>{players.map((p,i)=><tr key={p.name}><td>{i+1}</td><td>{p.name}</td><td><strong>{p.rating}</strong></td><td>{p.games}</td><td>{p.wins}</td></tr>)}</tbody></table>:<p className="status" role="status">{loading?t('Rangliste wird geladen …','Loading leaderboard …'):error||t('Sobald gewertete Online-Partien beendet sind, erscheint hier die Rangliste.','Rankings will appear once rated online matches finish.')}</p>}</section></>
}
function App(){
 const [prefs,setPrefs]=useStored<Settings>('settings',defaults)
 const settings={...defaults,...prefs}
 const [data,setStats]=useStored<Stats>('stats',initialStats)
 const stats={...initialStats,...data}
 const [route,setRoute]=useState(currentRoute),[sub,setSub]=useState(location.hash.split('/')[1]||'')
 const [account,setAccount]=useState(false),[menu,setMenu]=useState(false),[help,setHelp]=useState(false)
 const [profile,setProfile]=useState<Profile|null>(null),[onlineError,setOnlineError]=useState('')
 const [pgn,setPgn]=useState(''),[revision,setRevision]=useState(0)
 const invite=new URLSearchParams(location.search).get('room')||undefined
 const de=settings.language==='de',t=(a:string,b:string)=>de?a:b
 const go=(path:Route,detail='')=>{
   const url='#'+path+(detail?'/'+detail:'')
   if(location.hash!==url)history.pushState(null,'',url)
   setRoute(path);setSub(detail);setMenu(false);window.scrollTo(0,0)
 }
 useEffect(()=>{
   const change=()=>{setRoute(currentRoute());setSub(location.hash.split('/')[1]||'');setMenu(false)}
   addEventListener('popstate',change);addEventListener('hashchange',change)
   return()=>{removeEventListener('popstate',change);removeEventListener('hashchange',change)}
 },[])
 useEffect(()=>{document.documentElement.lang=settings.language;document.documentElement.dataset.mode=settings.light?'light':'dark'},[settings.language,settings.light])
 const refresh=()=>void api<{profile:Profile|null}>('me').then(data=>setProfile(data.profile)).catch(()=>{})
 useEffect(refresh,[])
 const analysis=(value:string)=>{setPgn(value);setRevision(n=>n+1);go('analysis')}
 const save=(game:GameRecord)=>setStats(s=>s.games.some(item=>item.id===game.id)?s:activity({...s,games:[game,...s.games].slice(0,250)}))
 const onSettings=(value:Settings)=>setPrefs(value)
 const nav=(list:typeof navigation[number][])=>list.map(([path,ger,en,Icon])=><a key={path} href={'#'+path} onClick={e=>{e.preventDefault();go(path)}} className={route===path?'active':''} aria-current={route===path?'page':undefined}><Icon size={19}/><span>{de?ger:en}</span>{route===path&&<i/>}</a>)
 const label=navigation.find(item=>item[0]===route)
 return <div className="layout">
 <aside className={'sidebar '+(menu?'opened':'')}><a className="brand" href="#home" onClick={e=>{e.preventDefault();go('home')}}><img src="./art/mark.webp" alt=""/><span>Chess<span>Nova</span></span></a>
 <nav aria-label={t('Hauptmenü','Main navigation')}><p>{t('SPIELEN','PLAY')}</p>{nav(navigation.slice(0,3))}<p>{t('TRAINING','TRAIN')}</p>{nav(navigation.slice(3,6))}<p>{t('COMMUNITY','COMMUNITY')}</p>{nav(navigation.slice(6,9))}</nav>
 <div className="sidebar-bottom"><button className="sidebar-account" onClick={()=>profile?go('profile'):setAccount(true)}><img src={settings.avatar||'./art/profile.webp'} alt=""/><span><strong>{settings.name||profile?.name||t('Gastspieler','Guest player')}</strong><small>{profile?t('Mein Profil','My profile'):t('Anmelden','Sign in')}</small></span><ChevronRight size={16}/></button></div></aside>
 {menu&&<button className="menu-overlay" aria-label={t('Menü schließen','Close menu')} onClick={()=>setMenu(false)}/>}
 <div className="main-area"><header className="topbar"><div className="breadcrumb"><button className="icon-btn mobile-menu" aria-label={t('Menü','Menu')} onClick={()=>setMenu(x=>!x)}><Menu size={23}/></button><House className="crumb-home" size={16}/><ChevronRight className="crumb-home" size={15}/><span>{label?.[de?1:2]}</span></div><div className="top-actions"><button className="icon-btn" title={t('Hilfe','Help')} aria-label={t('Hilfe','Help')} onClick={()=>setHelp(true)}><CircleHelp size={20}/></button><button className="top-profile" onClick={()=>profile?go('profile'):setAccount(true)}><img src={settings.avatar||'./art/profile.webp'} alt=""/><span>{profile?.name||t('Anmelden','Sign in')}</span></button></div></header>
 <main className="content" id="main">
 <Suspense fallback={<p className="status" role="status">{t('Wird geladen …','Loading …')}</p>}>
 {route==='home'&&<Dashboard settings={settings} stats={stats} profile={profile} go={go} analysis={analysis}/>}
 {(route==='bots'||route==='play')&&<Game key={route} settings={settings} mode={route==='bots'?'bot':'play'} invite={route==='play'?invite:undefined} profile={profile} onAccount={()=>setAccount(true)} onSave={save} onAnalyse={analysis} onRating={refresh} onExitInvite={()=>{history.replaceState(null,'',location.pathname+'#play');go('play')}}/>}
 {route==='puzzles'&&<Puzzles key={sub} settings={settings} stats={stats} change={setStats} daily={sub==='daily'}/>}
 {route==='openings'&&<Openings key={sub} settings={settings} stats={stats} change={setStats} initial={sub}/>}
 {route==='analysis'&&<Analysis key={revision} settings={settings} pgn={pgn||stats.games[0]?.pgn||''}/>}
 {route==='leaderboard'&&<Leaderboard settings={settings}/>}
 {route==='profile'&&<ProfilePanel settings={settings} stats={stats} profile={profile} account={()=>setAccount(true)} signOut={()=>void api('logout',{}).then(()=>setProfile(null)).catch(e=>setOnlineError(String(e.message)))} go={go} analysis={analysis}/>}
 {route==='settings'&&<Preferences settings={settings} onChange={onSettings}/>}
 </Suspense>
 {onlineError&&<p className="status wrong" role="alert">{onlineError}</p>}
 <footer><span>ChessNova</span><span>{t('Open-Source-Komponenten','Open-source components')} · <a href="https://github.com/nmrugg/stockfish.js/tree/v18.0.8" target="_blank" rel="noreferrer">Stockfish 18 (GPLv3)</a> · <a href="./engine/GPL-3.0.txt" target="_blank" rel="noreferrer">GPL</a> · <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">Lichess (CC0)</a></span></footer>
 </main>
 <nav className="mobile-nav" aria-label={t('Schnellnavigation','Quick navigation')}>{nav([navigation[0],navigation[1],navigation[3],navigation[4],navigation[7]])}</nav>
 </div>
 {account&&<Account settings={settings} close={()=>setAccount(false)} complete={p=>{setProfile(p);setAccount(false)}}/>}
 {help&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setHelp(false)}}><section className="panel modal" role="dialog" aria-modal="true" aria-labelledby="help-title"><button className="icon-btn modal-close" aria-label={t('Schließen','Close')} onClick={()=>setHelp(false)}><X size={19}/></button><h2 id="help-title">{t('Kurz erklärt','Quick help')}</h2><p>{t('Tippe auf eine Figur und ihr Zielfeld oder ziehe sie. Mit der rechten Maustaste markierst du Felder und zeichnest Pfeile.','Tap a piece and its destination or drag it. Right-click to mark a square or draw an arrow.')}</p><p>{t('Partien am selben Gerät, Bots und Training stehen ohne Anmeldung bereit. Online-Partien benötigen ein ChessNova-Konto. Lokaler Fortschritt bleibt auf diesem Gerät.','Local games, bots and training work without an account. Online matches require a ChessNova account. Local progress stays on this device.')}</p><button className="outline" onClick={()=>setHelp(false)}><ArrowLeft size={17}/>{t('Zurück','Back')}</button></section></div>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
