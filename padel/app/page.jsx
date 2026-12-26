'use client';
import { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import { createClient } from '@supabase/supabase-js';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, db = url && key ? createClient(url, key, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}) : null;
const date = s => new Date(s + 'T12:00:00').toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
const sort = (a, b) => b.points - a.points || b.difference - a.difference || b.scored - a.scored;

// Native Clock alarms are scheduled by a user-installed Apple Shortcut, not by the PWA.
const PADEL_SHORTCUT = 'Torsdags Padel';
const shortcutShareURL = process.env.NEXT_PUBLIC_PADEL_SHORTCUT_URL || '';
const padelShortcutShare = /^https:\/\/www\.icloud\.com\/shortcuts\/[a-zA-Z0-9]+\/?$/.test(shortcutShareURL) ? shortcutShareURL : '';
function padelShortcutURL(times) {
    return 'shortcuts://run-shortcut?name='+encodeURIComponent(PADEL_SHORTCUT)+'&input=text&text='+encodeURIComponent(times.join('\n'));
}
function padelNativeAlarmTimes(day, draft, now = new Date()) {
    if (!day || !['planned','active'].includes(day.status)) throw Error('Vælg en aktiv eller planlagt spilledag.');
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
    const today = parts.year+'-'+parts.month+'-'+parts.day, time = parts.hour+':'+parts.minute;
    const two = n=>String(n).padStart(2,'0');
    const deviceDate = now.getFullYear()+'-'+two(now.getMonth()+1)+'-'+two(now.getDate());
    const deviceTime = two(now.getHours())+':'+two(now.getMinutes());
    if (day.play_date !== today) throw Error('iPhone alarmer kan først oprettes på selve spilledagen.');
    if (deviceDate !== today || deviceTime !== time) throw Error('Indstil iPhone til dansk lokaltid før du opretter alarmer.');
    const saved = day.round_alarms;
    const signature = list=>JSON.stringify(list.map(a=>[Number(a.round),a.time,a.enabled===true]).sort((a,b)=>a[0]-b[0]));
    if (!Array.isArray(saved) || saved.length !== day.rounds || signature(saved)!==signature(draft)) throw Error('Gem dine rundetider først.');
    const enabled = saved.filter(a=>a.enabled===true);
    if (enabled.some(a=>!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(a.time))) throw Error('Kontrollér de aktive rundetider.');
    const times = enabled.map(a=>a.time).filter(t=>t>time).sort();
    if (!times.length) throw Error('Der er ingen aktive alarmer tilbage i dag.');
    if (new Set(times).size!==times.length) throw Error('Giv de aktive runder forskellige alarmtidspunkter.');
    return times;
}
function IPhoneAlarmGuide({onTest}) {
    return <details>
        <summary>Opsæt iPhone alarmer (kun første gang)</summary>
        {padelShortcutShare?<p><a className="v2subscribe" href={padelShortcutShare}>Tilføj genvej til iPhone</a>Åbn linket, tryk Tilføj genvej og test alarmen nedenfor.</p>:<p>Har du modtaget et iCloud-link fra arrangøren? Åbn det og tryk Tilføj genvej. Ellers skal én spiller lave genvejen nedenfor og dele den.</p>}
        <ol style={{paddingLeft:23,lineHeight:1.55}}>
            <li>Åbn <a href="shortcuts://create-shortcut">Genveje på iPhone</a> og opret en genvej. Navngiv den præcis <b>{PADEL_SHORTCUT}</b>.</li>
            <li>Tilføj handlingen <b>Opdel tekst</b> (Split Text). Vælg variablen <b>Genvejsinput</b> som tekst, og vælg <b>Nye linjer</b> som separator. Hvis Genvejsinput ikke vises, slå Vis i delingsark til under genvejens oplysninger og vælg Tekst som input. Vælg Stop, hvis der ikke er input.</li>
            <li>Tilføj <b>Gentag med hvert element</b> (Repeat with Each) med resultatet fra Opdel tekst som input.</li>
            <li>Inde i gentagelsen: Tilføj <b>Hent datoer fra input</b> (Get Dates from Input) med <b>Gentagelseselement</b> som input. Tilføj derefter <b>Hent emne fra liste</b> (Get Item from List), vælg første emne fra datoerne.</li>
            <li>Stadig inde i gentagelsen: Tilføj <b>Opret alarm</b> (Create Alarm / Add Alarm) fra Ur. Vælg første dato som tidspunkt, navngiv alarmen <b>{PADEL_SHORTCUT}</b>, vælg ingen gentagelse og slå snooze fra.</li>
            <li>Gem genvejen. Gå tilbage hertil, tryk på testknappen og tillad adgang, hvis iPhone spørger. Kontrollér i Ur, at alarmen er oprettet, lås telefonen og lyt. Slet testalarmen bagefter.</li>
        </ol>
        <button type="button" className="wide" onClick={onTest}>Test alarm om 2 minutter</button>
        <p>Del den fungerende genvej fra Genvejes delingsmenu med et iCloud-link. De andre skal blot åbne linket og trykke Tilføj genvej. Navnet skal være det samme.</p>
        <small>Juster alarmlyden i Ur og lydstyrken i Indstillinger → Lyde og haptisk feedback. Genvejen kan ikke selv styre lydstyrken. <a href="https://support.apple.com/da-dk/118444" target="_blank" rel="noreferrer">Apples alarmvejledning</a>.</small>
    </details>;
}

function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
} return a; }
function draw(ids, rounds) { let a = shuffle(ids.slice(0, 4)), b = shuffle(ids.slice(4)), offset = shuffle([0, 1, 2, 3]), best; for (let t = 0; t < 500; t++) {
    let out = [], counts = {};
    for (let r = 0; r < rounds; r++) {
        let p = shuffle([0, 1, 2, 3]);
        for (let c = 0; c < 2; c++) {
            let i = p[c * 2], j = p[c * 2 + 1], A = [a[i], b[(i + offset[r]) % 4]], B = [a[j], b[(j + offset[r]) % 4]];
            for (let x of A)
                for (let y of B) {
                    let k = [x, y].sort().join(':');
                    counts[k] = (counts[k] || 0) + 1;
                }
            out.push({ id: `${r}-${c}`, round: r + 1, court: c + 1, a1: A[0], a2: A[1], b1: B[0], b2: B[1], score_a: null, score_b: null });
        }
    }
    let cost = Object.values(counts).reduce((s, n) => s + n * n, 0);
    if (!best || cost < best.cost)
        best = { cost, out };
} return best.out; }
function Court() { return <svg className="court" viewBox="0 0 400 220" aria-hidden="true">
<g fill="none" stroke="#b9cc9c" strokeWidth="2">
<rect x="12" y="12" width="376" height="196" rx="8" opacity=".35"/>
<rect x="25" y="25" width="350" height="170"/>
<path d="M80 25V195M320 25V195M80 110H320M198 20V200M204 20V200"/>
<path strokeDasharray="5 7" d="M112 70Q165 115 225 68"/>
</g>
<g fill="#dbe99b">
<circle cx="112" cy="70" r="8"/>
<circle cx="150" cy="158" r="8"/>
<circle cx="225" cy="68" r="5"/>
<circle cx="250" cy="48" r="8"/>
<circle cx="302" cy="143" r="8"/>
</g>
</svg>; }
function PlayerStats({ id, players, matches, days, seasons, initialSeason, onClose }) {
    const [period, setPeriod] = useState(initialSeason || 'all');
    const [compare, setCompare] = useState('');
    const names = Object.fromEntries(players.map(p => [p.id, p.name]));
    const dayMap = Object.fromEntries(days.filter(d => d.status === 'completed').map(d => [d.id, d]));
    const rows = matches.filter(m => dayMap[m.day_id] && (period === 'all' || dayMap[m.day_id].season_id === period) && m.score_a != null && m.score_b != null && [m.a1,m.a2,m.b1,m.b2].includes(id)).sort((a,b) => dayMap[a.day_id].play_date.localeCompare(dayMap[b.day_id].play_date) || a.round-b.round || a.court-b.court).map(m => {
        const a = [m.a1,m.a2], b = [m.b1,m.b2], left = a.includes(id);
        const scored = Number(left ? m.score_a : m.score_b), conceded = Number(left ? m.score_b : m.score_a);
        return { ...m, scored, conceded, result: scored > conceded ? 'V' : scored === conceded ? 'U' : 'T', partner: (left ? a : b).find(x => x !== id), opponents: left ? b : a };
    });
    const summarize = list => ({ n:list.length, wins:list.filter(r=>r.result==='V').length, draws:list.filter(r=>r.result==='U').length, losses:list.filter(r=>r.result==='T').length });
    const total = summarize(rows), points = total.wins*3+total.draws;
    const pct = (n,d) => d ? Math.round(n/d*100)+'%' : '—';
    const relations = kind => players.filter(p=>p.id!==id).map(p=>({id:p.id,name:p.name,...summarize(rows.filter(r=>kind==='partner'?r.partner===p.id:r.opponents.includes(p.id)))})).filter(p=>p.n);
    const partners = relations('partner'), opponents = relations('opponent');
    const rank = (list,key) => [...list].filter(p=>p.n>=3 && p[key]/p.n>0.5).sort((a,b)=>b[key]/b.n-a[key]/a.n || b.n-a.n || a.name.localeCompare(b.name))[0];
    const streak = result => {let max=0,run=0;for(const r of rows){run=r.result===result?run+1:0;max=Math.max(max,run)}return max};
    const best = [...rows].filter(r=>r.result==='V').sort((a,b)=>(b.scored-b.conceded)-(a.scored-a.conceded))[0];
    const worst = [...rows].filter(r=>r.result==='T').sort((a,b)=>(a.scored-a.conceded)-(b.scored-b.conceded))[0];
    const tile = (label,value) => <div style={{padding:12,border:'1px solid #d5dacd',borderRadius:10}}><small className="muted">{label}</small><div style={{fontSize:24,fontWeight:700}}>{value}</div></div>;
    const relationTable = list => <div style={{overflowX:'auto'}}><table><thead><tr><th>Spiller</th><th>Kampe</th><th>V</th><th>U</th><th>T</th><th>Sejre</th></tr></thead><tbody>{[...list].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name)).map(p=><tr key={p.id}><td>{p.name}</td><td>{p.n}</td><td>{p.wins}</td><td>{p.draws}</td><td>{p.losses}</td><td>{pct(p.wins,p.n)}</td></tr>)}</tbody></table></div>;
    const highlight = (label,p,key) => <div className="historyrow"><span>{label}</span><b>{p?`${p.name} · ${pct(p[key],p.n)} · ${p.n} kampe`:'Ingen endnu'}</b></div>;
    let cumulative=0; const curve=rows.map(r=>cumulative+=r.result==='V'?3:r.result==='U'?1:0);
    return <div className="overlay" style={{zIndex:100}}><section className="modal" role="dialog" aria-modal="true" aria-label="Spillerstatistik" style={{maxHeight:'90vh',overflowY:'auto',width:'min(720px, 96vw)'}}>
        <div className="heading"><h2>{names[id]} · Statistik</h2><button onClick={onClose}>Luk</button></div>
        <select aria-label="Sæson" value={period} onChange={e=>setPeriod(e.target.value)}><option value="all">Alle sæsoner</option>{[...seasons].sort((a,b)=>b.year-a.year||b.half-a.half).map(s=><option key={s.id} value={s.id}>{s.year} · {s.half===1?'Jan – juni':'Juli – dec'}</option>)}</select>
        <p className="muted">Kun afsluttede spilledage.</p>
        <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{tile('Kampe',total.n)}{tile('Sejrsprocent',pct(total.wins,total.n))}{tile('Point',points)}{tile('Spilledage',new Set(rows.map(r=>r.day_id)).size)}{tile('V / U / T',`${total.wins} / ${total.draws} / ${total.losses}`)}{tile('Partidifference',rows.reduce((s,r)=>s+r.scored-r.conceded,0))}{tile('Point pr. kamp',total.n?(points/total.n).toFixed(2):'—')}{tile('Partier pr. kamp',total.n?(rows.reduce((s,r)=>s+r.scored,0)/total.n).toFixed(2):'—')}</div>
        <h3>Seneste form</h3><div style={{display:'grid',gridTemplateColumns:'repeat(10,minmax(0,1fr))',gap:'clamp(2px,1vw,6px)',width:'100%'}}>{rows.slice(-10).map(r=><span key={r.id} title={`${r.scored}–${r.conceded}`} style={{background:r.result==='V'?'#398052':r.result==='T'?'#bd4848':'#777',color:'white',borderRadius:'50%',aspectRatio:'1 / 1',width:'100%',maxWidth:36,display:'grid',placeItems:'center',fontSize:'clamp(11px,3.5vw,16px)',padding:0}}>{r.result}</span>)}</div>
        <h3>Pointudvikling</h3>{curve.length>0?<svg viewBox="0 0 320 100" style={{width:'100%',maxHeight:160}} role="img" aria-label="Samlede point over tid"><path d="M10 10V90H310" fill="none" stroke="#aaa"/><polyline fill="none" stroke="#648c43" strokeWidth="3" points={[0,...curve].map((v,i)=>`${10+300*i/curve.length},${90-75*v/Math.max(1,...curve)}`).join(' ')}/><text x="12" y="12" fontSize="10">{points} point</text></svg>:<p>Ingen kampe endnu.</p>}
        <h3>Rekorder</h3>{highlight('Bedste makker',rank(partners,'wins'),'wins')}{highlight('Værste makker',rank(partners,'losses'),'losses')}{highlight('Største nemesis',rank(opponents,'losses'),'losses')}{highlight('Favoritmodstander',rank(opponents,'wins'),'wins')}<small className="muted">Mindst 3 kampe for at kvalificere sig.</small>
        <div className="historyrow"><span>Længste sejrsstime</span><b>{streak('V')}</b></div><div className="historyrow"><span>Længste nederlagsstime</span><b>{streak('T')}</b></div><div className="historyrow"><span>Største sejr</span><b>{best?`${best.scored}–${best.conceded}`:'—'}</b></div><div className="historyrow"><span>Største nederlag</span><b>{worst?`${worst.scored}–${worst.conceded}`:'—'}</b></div>
        <h3>Makkere</h3>{relationTable(partners)}<h3>Modstandere</h3>{relationTable(opponents)}
        <h3>Sammenlign spiller</h3><select value={compare} onChange={e=>setCompare(e.target.value)}><option value="">Vælg spiller</option>{players.filter(p=>p.id!==id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>{compare&&<><h4>Som makkere</h4>{relationTable(partners.filter(p=>p.id===compare))}<h4>Mod hinanden</h4>{relationTable(opponents.filter(p=>p.id===compare))}</>}
    </section></div>;
}

function GuestView({onClose}) {
 const [data,setData]=useState(null),[error,setError]=useState(''),[tab,setTab]=useState('Forside'),[season,setSeason]=useState(''),[profile,setProfile]=useState(null),[selected,setSelected]=useState(null);
 useEffect(()=>{let live=true;async function refresh(){const {data,error}=await db.rpc('guest_data');if(!live)return;if(error){setError(error.message);return;}setError('');setData(data);setSeason(old=>old||[...(data.seasons||[])].sort((a,b)=>b.year-a.year||b.half-a.half).find(s=>(data.season_standings||[]).some(r=>r.season_id===s.id))?.id||data.seasons?.[0]?.id||'');}refresh();const timer=setInterval(refresh,15000);return()=>{live=false;clearInterval(timer)};},[]);
 const players=data?.players||[],days=data?.play_days||[],matches=data?.matches||[],seasons=data?.seasons||[],name=id=>players.find(p=>p.id===id)?.name||'?';
 const clock=v=>v?new Date(v).toLocaleTimeString('da-DK',{timeZone:'Europe/Copenhagen',hour:'2-digit',minute:'2-digit'}):'';
 return <section className="v2layout" style={{paddingBottom:110}}><div className="heading"><h2>Velkommen, gæst</h2><button onClick={onClose}>Log ind</button></div><p className="muted">Du kan se resultater og spilledage, men ikke ændre noget.</p><nav className="v2nav" aria-label="Gæstemenu">{[["Forside","⌂"],["Stilling","♜"],["Spillere","♙"],["Mere","⋯"]].map(([t,icon])=><button key={t} className={tab===t?"active":""} onClick={()=>{setTab(t);setSelected(null);window.scrollTo(0,0)}}><span aria-hidden="true">{icon}</span>{t}</button>)}</nav>{error&&<p role="alert">{error}</p>}{!data&&!error&&<p>Indlæser…</p>}{data&&tab==='Stilling'&&<><select value={season} onChange={e=>setSeason(e.target.value)}>{[...seasons].sort((a,b)=>b.year-a.year||b.half-a.half).map(s=><option key={s.id} value={s.id}>{s.year} · {s.half===1?'Jan – juni':'Juli – dec'}</option>)}</select><div style={{overflowX:'auto'}}><table><thead><tr><th>Nr.</th><th>Spiller</th><th>Kampe</th><th>Point</th><th>+/−</th></tr></thead><tbody>{(data.season_standings||[]).filter(s=>s.season_id===season).sort(sort).map((p,i)=><tr key={p.player_id}><td>{i+1}</td><td><button onClick={()=>setProfile(p.player_id)}>{p.name}</button></td><td>{p.matches}</td><td>{p.points}</td><td>{p.difference}</td></tr>)}</tbody></table></div></>}{data&&tab==='Spillere'&&players.filter(p=>!p.archived).map(p=><div className="historyrow" key={p.id}><b>{p.name}</b><button onClick={()=>setProfile(p.id)}>Statistik</button></div>)}{data&&(tab==='Forside'||tab==='Mere')&&<>{['Kommende spilledage','Historik'].map((label,i)=>(tab==='Forside'?!i:!!i)&&<div key={label}><h3>{label}</h3>{days.filter(d=>i?d.status==='completed':['planned','active'].includes(d.status)).sort((a,b)=>i?b.play_date.localeCompare(a.play_date):a.play_date.localeCompare(b.play_date)).map(d=><div key={d.id} className="v2day"><button className="v2dayhead" onClick={()=>setSelected(selected===d.id?null:d.id)}><span className="v2date"><strong>{Number(d.play_date.slice(8))}</strong>{new Date(d.play_date+"T12:00:00").toLocaleDateString("da-DK",{month:"short"})}</span><span className="v2info"><b>{date(d.play_date)}</b><span>{clock(d.starts_at)} til {clock(d.ends_at)}</span></span><span>›</span></button>{selected===d.id&&<><p>{(data.registrations||[]).filter(r=>r.day_id===d.id).map(r=>name(r.player_id)).join(', ')}</p>{matches.filter(m=>m.day_id===d.id).sort((a,b)=>a.round-b.round||a.court-b.court).map(m=><div className="historyrow" key={m.id}><span>Runde {m.round}, bane {m.court}: {name(m.a1)} / {name(m.a2)} mod {name(m.b1)} / {name(m.b2)}</span><b>{m.score_a==null?'Ikke spillet':`${m.score_a} : ${m.score_b}`}</b></div>)}</>}</div>)}</div>)}</>}{profile&&<PlayerStats id={profile} players={players} matches={matches} days={days} seasons={seasons} initialSeason={season} onClose={()=>setProfile(null)}/>}</section>;
}

export default function Page() {
    const [statsPlayer, setStatsPlayer] = useState(null);
    const [guestMode,setGuestMode]=useState(false);
    const [startTime,setStartTime]=useState('17:00'), [endTime,setEndTime]=useState('20:00'), [repeat,setRepeat]=useState('1');
    const [alarmDraft,setAlarmDraft]=useState([]), [timingStart,setTimingStart]=useState('17:00'), [timingEnd,setTimingEnd]=useState('20:00');
    const [payDraft,setPayDraft]=useState({});
    const alarmAudio=useRef(null), fired=useRef(new Set());

    const [session, S] = useState(null), [ready, Y] = useState(false), [email, E] = useState(''), [password, P] = useState(''), [msg, M] = useState(''), [data, D] = useState({}), [season, Q] = useState(''), [slots, U] = useState(Array(8).fill('')), [rounds, R] = useState(4), [games, G] = useState([]), [draft, F] = useState({}), [tab, T] = useState('Kampprogram'), [filter, V] = useState(0), [history, H] = useState(false), [members, B] = useState(false), [day, J] = useState(null), [newDate, ND] = useState(''), [busy, BB] = useState(false), [deadlineInput, DI] = useState(''), [contact, C] = useState(null), [amount, A] = useState(''), [deleteTarget, DT] = useState(null), [saved, SV] = useState({}), [invite, IV] = useState(false), [qr, QR] = useState('');
    useEffect(() => {
      if (!msg) return;
      const timer = setTimeout(() => M(''), 3500);
      return () => clearTimeout(timer);
    }, [msg]);
    const [tableOrders,setTableOrders]=useState({});
    const [screen,setScreen]=useState("home"), [calendarLink,setCalendarLink]=useState(""), [calendarConnected,setCalendarConnected]=useState(false);
    const [installHidden,setInstallHidden]=useState(true), [installOpen,setInstallOpen]=useState(false), [installPlatform,setInstallPlatform]=useState('other');
    const installPrompt=useRef(null);
    useEffect(()=>{
      const media=window.matchMedia('(display-mode: standalone)');
      const sync=()=>{const installed=media.matches||navigator.standalone===true;setInstallHidden(installed);if(installed)setInstallOpen(false);};
      setInstallPlatform(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(navigator.userAgent)?'android':'other');
      const capture=e=>{e.preventDefault();installPrompt.current=e;};
      const installed=()=>{installPrompt.current=null;setInstallHidden(true);setInstallOpen(false);};
      sync();media.addEventListener?.('change',sync);window.addEventListener('beforeinstallprompt',capture);window.addEventListener('appinstalled',installed);window.addEventListener('pageshow',sync);
      return()=>{media.removeEventListener?.('change',sync);window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',installed);window.removeEventListener('pageshow',sync);};
    },[]);
    async function showInstall(){if(installHidden)return;if(installPrompt.current){const prompt=installPrompt.current;installPrompt.current=null;try{await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted')return;}catch{}}setInstallOpen(true);}
    useEffect(()=>{if(!members&&!history)return;const y=window.scrollY;const b=document.body;const old={position:b.style.position,top:b.style.top,width:b.style.width,overflow:b.style.overflow};Object.assign(b.style,{position:'fixed',top:`-${y}px`,width:'100%',overflow:'hidden'});return()=>{Object.assign(b.style,old);window.scrollTo(0,y);};},[members,history]);
    const openedInvite = useRef(false);
    const requestedOnce = useRef(null);
    const [guest, SG] = useState(''), [guestName, GN] = useState(''), [memberTab, MT] = useState(true), [signup, SU] = useState(false), [claim, CL] = useState(''), [claimNames, CN] = useState([]), [myMember, MM] = useState(null), [requests, RQ] = useState([]), [profilePhone, PP] = useState('');
    useEffect(()=>{setCalendarConnected(false);setCalendarLink('');if(myMember){try{setCalendarConnected(localStorage.getItem('padel-calendar-'+myMember)==='1');}catch{}}},[myMember]);
    function rememberCalendar(){setCalendarConnected(true);try{localStorage.setItem('padel-calendar-'+myMember,'1');}catch{}}
    async function load() { const membership = await db.from('memberships').select('player_id').maybeSingle(); MM(membership.data?.player_id || null); const req = await db.rpc('list_profile_requests'); RQ(req.data || []); const tables = ['players', 'seasons', 'play_days', 'season_standings', 'matches', 'registrations', 'payments', 'payment_requests']; const results = await Promise.all(tables.map(t => db.from(t).select('*'))); D(Object.fromEntries(tables.map((t, i) => [t, results[i].data || []]))); if (membership.error) M('Medlemsprofil: '+membership.error.message); else if (membership.data && results.some(x => x.error)) M(results.find(x => x.error).error.message); Q(s => s || results[1].data?.find(x => x.year === 2026 && x.half === 2)?.id || results[1].data?.[0]?.id || ''); }
    useEffect(() => { if (!db) {
        Y(true);
        return;
    } (async()=>{const u=new URL(window.location.href);if(u.searchParams.get("invite")==="1"){u.searchParams.delete("invite");window.history.replaceState({},"",u.href);}const {data}=await db.auth.getSession();S(data.session);Y(true);})(); const { data: { subscription } } = db.auth.onAuthStateChange((_, s) => S(s)); return () => subscription.unsubscribe(); }, []);
    useEffect(() => { if (!session)
        return; load(); const timer = setInterval(load, 5000); const resume = () => { if (!document.hidden) load(); }; document.addEventListener("visibilitychange", resume); window.addEventListener("focus", resume); return () => { clearInterval(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("focus", resume); }; }, [session]);
    useEffect(() => { if (!session) {
        requestedOnce.current = null;
        return;
    } const id = session.user.id; if (requestedOnce.current === id)
        return; requestedOnce.current = id; db.from('memberships').select('player_id').maybeSingle().then(({ data, error }) => { if (!error && !data && session.user.user_metadata?.requested_player)
        db.rpc('request_profile', { p_player: session.user.user_metadata.requested_player, p_phone: session.user.user_metadata.phone || '' }).then(({ error }) => { if (error)
            M(error.message);
        else
            M('Anmodning sendt til medlemmerne'); }); }); }, [session]);
    const clock=v=>v?new Date(v).toLocaleTimeString('da-DK',{timeZone:'Europe/Copenhagen',hour:'2-digit',minute:'2-digit'}).replace('.',':'):'';
    useEffect(()=>{if(!day)return;setTimingStart(clock(day.starts_at));setTimingEnd(clock(day.ends_at)||'20:00');setAlarmDraft(day.round_alarms?.length===day.rounds?day.round_alarms:Array.from({length:day.rounds},(_,i)=>({round:i+1,time:['17:30','18:00','18:30','19:00'][i],enabled:true})));},[day?.id,day?.starts_at,day?.ends_at,JSON.stringify(day?.round_alarms)]);
    useEffect(()=>{if(!day||!['planned','active'].includes(day.status))return;const timer=setInterval(()=>{const n=new Date();const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit'}).format(n);if(local!==day.play_date)return;for(const a of day.round_alarms||[]){const k=day.id+':'+a.round+':'+a.time;if(a.enabled&&clock(n)===a.time&&!fired.current.has(k)&&alarmAudio.current?.state==='running'){fired.current.add(k);const ctx=alarmAudio.current;for(let i=0;i<5;i++){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=880;g.gain.value=.18;o.connect(g);g.connect(ctx.destination);o.start(ctx.currentTime+i*.5);o.stop(ctx.currentTime+i*.5+.35);}try{navigator.vibrate?.([300,150,300]);}catch{}M('Runde '+a.round+' er slut!');}}},1000);return()=>clearInterval(timer);},[day]);
    async function enableAlarm(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Lyd understøttes ikke');alarmAudio.current ||= new AC();await alarmAudio.current.resume();M('Alarmlyd aktiveret mens appen er åben');}catch(e){M(e.message);}}
    function openNativeAlarms(){
        try{
            const times=padelNativeAlarmTimes(day,alarmDraft);
            window.location.href=padelShortcutURL(times);
        }catch(e){M(e.message);}
    }
    function testNativeAlarm(){
        const t=new Date(Date.now()+120000);
        window.location.href=padelShortcutURL([String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0')]);
    }
    function normalizePhone(value) { let digits = value.replace(/\D/g, ''); if (digits.length === 12 && digits.startsWith('0045')) digits = digits.slice(4); if (digits.length === 10 && digits.startsWith('45')) digits = digits.slice(2); return digits.length === 8 ? digits : ''; }
    async function login(e) {
 e.preventDefault(); await action(async()=>{
 const phone=normalizePhone(password);
 if(!phone)throw Error('Indtast et gyldigt telefonnummer på 8 cifre.');
 const result=await db.auth.signInWithPassword({email:email.trim().toLowerCase(),password:phone});
 if(result.error)throw Error('Login mislykkedes. Kontrollér din mail og dit telefonnummer.');
 S(result.data.session); P('');
 });
 }
    useEffect(()=>{
      if(!session || myMember) return;
      let live=true;
      db.rpc('available_member_names').then(({data,error})=>{if(!live)return;if(error) M('Spillerprofiler: '+error.message);else CN(data||[]);});
      return ()=>{live=false;};
    },[session?.user?.id,myMember]);

    const players = data.players || [], name = id => players.find(p => p.id === id)?.name || '?', days = data.play_days || [], allMatches = data.matches || [], standings = (data.season_standings || []).filter(s => s.season_id === season).sort(sort), played = games.filter(g => g.score_a !== null && g.score_b !== null).length;
    const outstanding = (data.payment_requests || []).filter(r => r.player_id === myMember && Number(r.amount) > (data.payments || []).filter(p => p.day_id === r.day_id && p.player_id === myMember && p.paid_at).reduce((sum,p)=>sum+Number(p.amount),0));
    const [paymentAlerts,setPaymentAlerts] = useState(false);
    useEffect(()=>{if(typeof Notification!=='undefined' && Notification.permission==='granted' && navigator.serviceWorker){navigator.serviceWorker.getRegistration('/').then(r=>{if(r?.active?.scriptURL.endsWith('/padel-notifications.js'))setPaymentAlerts(true);}).catch(()=>{});}},[]);
    const seenRequests = useRef(new Set());
    useEffect(()=>{if(myMember !== '2c24de5d-d011-4509-bd48-9fe0904a41a8' || !paymentAlerts || !myMember || typeof Notification==='undefined' || Notification.permission!=='granted')return;for(const r of outstanding){const k=myMember+':'+r.day_id+':'+r.requested_at;if(seenRequests.current.has(k))continue;try{if(localStorage.getItem('padel-notified:'+k))continue;}catch{}seenRequests.current.add(k);navigator.serviceWorker?.ready.then(reg=>reg.showNotification('Torsdags Padel',{body:'Du har en ny betalingsanmodning på '+r.amount+' kr.',tag:k})).then(()=>{try{localStorage.setItem('padel-notified:'+k,'1');}catch{}}).catch(()=>{seenRequests.current.delete(k);});}},[data,paymentAlerts,myMember]);
    async function enablePaymentAlerts(){try{if(typeof Notification==='undefined'||!navigator.serviceWorker)throw Error('Notifikationer understøttes ikke på denne enhed');const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notifikationer er ikke tilladt');await navigator.serviceWorker.register('/padel-notifications.js');setPaymentAlerts(true);M('Notifikationer aktiveret mens appen er åben');}catch(e){M(e.message);}}
    useEffect(() => { if (!day || !data.play_days)
        return; const fresh = data.play_days.find(d => d.id === day.id); if (!fresh) {
        J(null);
        G([]);
        return;
    } J(fresh); G((data.matches || []).filter(g => g.day_id === fresh.id).sort((a, b) => a.round - b.round || a.court - b.court)); }, [data, day?.id]);
    useEffect(() => { if (!session || !data.play_days || openedInvite.current)
        return; openedInvite.current = true; const id = new URLSearchParams(window.location.search).get('day'); if (!id)
        return; const d = data.play_days.find(x => x.id === id); if (d)
        openDay(d);
    else
        M('Spilledagen findes ikke eller er ikke tilgængelig'); }, [session, data]);
    function inviteLink() { const u = new URL(window.location.pathname, window.location.origin); u.searchParams.set("invite","1"); return u.href; }
    function showInvite() { action(async () => { QR(await QRCode.toDataURL(inviteLink(), { width: 260, margin: 2 })); IV(true); }); }
    function inviteText() { return 'Opret din profil i Torsdags Padel: ' + inviteLink(); }
    function shareInvite() { action(async () => { if (navigator.share) {
        try {
            await navigator.share({ title: 'Torsdags Padel', text: inviteText() });
        }
        catch (e) {
            if (e.name !== 'AbortError')
                throw e;
        }
    }
    else {
        await navigator.clipboard.writeText(inviteText());
        M('Invitation kopieret');
    } }); }
    function emailInvite() { const recipients = players.filter(p => p.fixed_member && p.email).map(p => p.email).join(','); window.location.href = 'mailto:?bcc=' + encodeURIComponent(recipients) + '&subject=' + encodeURIComponent('Torsdags Padel invitation') + '&body=' + encodeURIComponent(inviteText()); }
    async function startSignup() { SU(true); const { data, error } = await db.rpc('available_member_names'); if (error)
        M(error.message);
    else
        CN(data || []); }
    async function createProfile(e) { e.preventDefault(); await action(async () => { const phone = normalizePhone(password); if (!phone) throw new Error('Indtast et dansk telefonnummer med 8 cifre.'); const { data, error } = await db.auth.signUp({ email: email.trim().toLowerCase(), password: phone, options: { data: { requested_player: claim, phone } } }); if (error)
        throw error; M(data.session ? 'Profil oprettet. Afventer godkendelse.' : 'Profil oprettet. Kontakt administrator, hvis du ikke kan logge ind.'); SU(false); }); }
    function requestProfile() { action(async () => { await rpc('request_profile', { p_player: claim || session.user.user_metadata.requested_player, p_phone: profilePhone || session.user.user_metadata.phone || '' }); M('Anmodning sendt til medlemmerne'); }); }
    function createGuest() { action(async () => { await rpc('create_guest', { p_name: guestName }); GN(''); await load(); }); }
    function inviteGuest() { action(async () => { await rpc('invite_guest', { p_day: day.id, p_player: guest }); SG(''); await refreshDay(day.id); }); }
    function openDay(d) { setScreen("day"); J(d); R(d.rounds); U(Array(8).fill('')); G(allMatches.filter(g => g.day_id === d.id).sort((a, b) => a.round - b.round || a.court - b.court)); F({}); V(0); T('Kampprogram'); H(false); }
    async function action(fn) { if (busy)
        return; BB(true); M(''); try {
        await fn();
    }
    catch (e) {
        M(e.message || String(e));
    }
    finally {
        BB(false);
    } }
    async function rpc(fn, args) { const { data, error } = await db.rpc(fn, args); if (error)
        throw error; return data; }
    async function refreshDay(id) { await load(); const [d, m] = await Promise.all([db.from('play_days').select('*').eq('id', id).single(), db.from('matches').select('*').eq('day_id', id).order('round').order('court')]); if (d.error || m.error)
        throw d.error || m.error; J(d.data); G(m.data); }
    const regs = (data.registrations || []).filter(r => r.day_id === day?.id), registered = regs.filter(r => r.status === 'registered');
    const seedRanking = new Map((data.season_standings || []).filter(s => s.season_id === day?.season_id).map(s => [s.player_id, s]));
    const suggestedTop = registered.map(r => r.player_id).sort((a,b) => {
        const x = seedRanking.get(a), y = seedRanking.get(b);
        if (x && !y) return -1;
        if (!x && y) return 1;
        return (x && y ? sort(x,y) : 0) || name(a).localeCompare(name(b),'da') || a.localeCompare(b);
    }).slice(0,4);
    const seedKey = JSON.stringify([day?.id, registered.map(r=>r.player_id).sort(), suggestedTop]);
    useEffect(() => {
        if (day?.status === 'planned') U([...suggestedTop, ...Array(8-suggestedTop.length).fill('')]);
    }, [seedKey, day?.status]);
    async function calendar(target = day) { const stamp = v => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); const content = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Torsdags Padel//DA', 'BEGIN:VEVENT', 'UID:' + target.id + '@torsdagspadel', 'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(target.starts_at), 'DTEND:' + stamp(target.ends_at || new Date(new Date(target.starts_at).getTime()+10800000)), 'SUMMARY:Padel', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'); const file = new File([content], 'padel-'+target.play_date+'.ics', {type:'text/calendar'}); if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return;}catch(e){if(e.name==='AbortError')return;}} const u = URL.createObjectURL(file); const a = document.createElement('a'); a.href = u; a.download = 'padel-'+target.play_date+'.ics'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
    function saveContact() { action(async () => { await rpc('update_player_contact', { p_player: contact.id, p_email: contact.email || null, p_phone: contact.phone || null }); C(null); await load(); }); }
    function payment(id, paid) { action(async () => { const value = Number(amount); if (!paid && (!amount || !Number.isFinite(value) || value <= 0))
        throw Error('Indtast beløb pr. spiller'); await rpc('set_payment', { p_day: day.id, p_player: id, p_amount: paid ? null : value }); await load(); }); }
    const [roundEdit,setRoundEdit]=useState(null);
    function mailList(all){const selected=players.filter(p=>registered.some(r=>r.player_id===p.id));const recipients=players.filter(p=>all?p.fixed_member||selected.some(x=>x.id===p.id):selected.some(x=>x.id===p.id));const addresses=[...new Set(recipients.map(p=>p.email?.trim()).filter(Boolean))];if(!addresses.length){M('Ingen mailadresser registreret');return;}const missing=recipients.filter(p=>!p.email?.trim());if(missing.length&&!window.confirm('Mangler mailadresse: '+missing.map(p=>p.name).join(', ')+'. Fortsæt?'))return;const clock=v=>new Date(v).toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Copenhagen'});const body=['Hej alle,','','Vi spiller '+date(day.play_date)+' kl. '+clock(day.starts_at)+(day.ends_at?' til '+clock(day.ends_at):'')+' i Padel Lounge på bane 1 og 2.','','Dørkode: 219219ok','','Tilmeldte ('+selected.length+'/8):',...selected.map(p=>p.name),'',...(selected.length<8?['Vi mangler stadig '+(8-selected.length)+' spillere.','']:[]),'Mvh.','Henrik'].join('\n');window.location.href='mailto:?bcc='+encodeURIComponent(addresses.join(','))+'&subject='+encodeURIComponent('Torsdags Padel | '+date(day.play_date))+'&body='+encodeURIComponent(body);}
    function editRound(r){setRoundEdit({day:day.id,round:r,rows:games.filter(g=>g.round===r).map(g=>({id:g.id,a1:g.a1,a2:g.a2,b1:g.b1,b2:g.b2}))});}
    function saveRound(){action(async()=>{await rpc('update_round_players',{p_day:day.id,p_round:roundEdit.round,p_players:roundEdit.rows.flatMap(g=>[g.a1,g.a2,g.b1,g.b2])});setRoundEdit(null);await refreshDay(day.id);});}
    function copyResponses() { const lines = ['Torsdags Padel ' + date(day.play_date), ...['registered', 'waitlisted', 'declined', 'withdrawn', 'pending'].map(status => ({ registered: 'Tilmeldte', waitlisted: 'Venteliste', declined: 'Afbud', withdrawn: 'Afmeldte', pending: 'Intet svar' })[status] + ': ' + players.filter(p => !p.archived_at && (p.fixed_member || regs.some(r => r.player_id === p.id && r.invited_by)) && (regs.find(r => r.player_id === p.id)?.status || 'pending') === status).map(p => p.name).join(', '))]; action(async () => { await navigator.clipboard.writeText(lines.join('\n')); M('Oversigt kopieret'); }); }
    function createDay() { action(async()=>{const dates=[];let d=new Date(newDate+'T12:00:00Z');const end=new Date(d); if(repeat==='half'){const m=d.getUTCMonth();end.setUTCMonth(m<6?6:12,0);}else{end.setUTCDate(end.getUTCDate()+7*(Number(repeat)-1));}if(!Number.isFinite(+d)||end<d)throw Error('Vælg gyldige datoer');while(d<=end&&dates.length<61){dates.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+7);}if(dates.length>60)throw Error('Vælg højst 60 datoer');const count=await rpc('create_play_days',{p_dates:dates,p_start:startTime,p_end:endTime,p_rounds:rounds});await load();M(count+' spilledage oprettet');}); }
    function saveTiming(){action(async()=>{await rpc('update_day_timing',{p_day:day.id,p_start:timingStart,p_end:timingEnd,p_alarms:alarmDraft});await refreshDay(day.id);M('Spilletider gemt');});}
    function regenerate(){action(async()=>{await rpc('regenerate_schedule',{p_day:day.id});F({});await refreshDay(day.id);});}
    function register(id, status) { action(async () => { await rpc('set_registration', { p_day: day.id, p_player: id, p_status: status }); await refreshDay(day.id); }); }
    function removeDay(d) { DT(d); }
    function confirmDelete() { const d = deleteTarget; if (!d)
        return; action(async () => { await rpc('delete_day', { p_day: d.id }); DT(null); if (day?.id === d.id) {
        J(null);
        G([]);
        F({});
    } await load(); M('Spilledag slettet'); }); }
    function changeDeadline() { action(async () => { if (!deadlineInput)
        throw Error('Vælg en frist'); await rpc('change_deadline', { p_day: day.id, p_deadline: new Date(deadlineInput).toISOString() }); await refreshDay(day.id); }); }
    function generate() { action(async () => { await rpc('start_tournament', { p_day: day.id, p_top4: slots.slice(0, 4) }); await refreshDay(day.id); F({}); V(0); T('Kampprogram'); }); }
    function save(g) { action(async () => { let a = draft[g.id]?.a ?? g.score_a, b = draft[g.id]?.b ?? g.score_b; if (!/^\d+$/.test(String(a)) || !/^\d+$/.test(String(b)))
        throw Error('Indtast begge resultater som hele tal.'); await rpc('save_match_result', { p_match: g.id, p_score_a: Number(a), p_score_b: Number(b) }); await refreshDay(day.id); F(f => { let n = { ...f }; delete n[g.id]; return n; }); SV(v => ({ ...v, [g.id]: true })); setTimeout(() => SV(v => ({ ...v, [g.id]: false })), 2500); }); }
    function finish() { action(async () => { await rpc('finish_play_day', { p_day: day.id }); await refreshDay(day.id); Q(day.season_id); T('Sæson'); }); }
    let stats = {};
    for (let g of games) {
        for (let [id, a, b] of [[g.a1, g.score_a, g.score_b], [g.a2, g.score_a, g.score_b], [g.b1, g.score_b, g.score_a], [g.b2, g.score_b, g.score_a]]) {
            let s = stats[id] ??= { player_id: id, name: name(id), matches: 0, points: 0, scored: 0, conceded: 0, difference: 0 };
            if (a === null || b === null)
                continue;
            s.matches++;
            s.points += a > b ? 3 : a === b ? 1 : 0;
            s.scored += a;
            s.conceded += b;
            s.difference += a - b;
        }
    }
    function table(rows, isSeason) {
      const key=isSeason?'season':'day';
      const order=tableOrders[key]||{field:'points',asc:false};
      const ranked=[...rows].sort(sort);
      const positions=new Map(ranked.map((p,i)=>[p.player_id,i+1]));
      const ordered=[...ranked].sort((a,b)=>{
        const field=order.field;
        const cmp=field==='name'?a.name.localeCompare(b.name,'da'):field==='rank'?positions.get(a.player_id)-positions.get(b.player_id):Number(a[field]||0)-Number(b[field]||0);
        return (order.asc?cmp:-cmp)||positions.get(a.player_id)-positions.get(b.player_id);
      });
      const heading=(label,field)=><th aria-sort={order.field===field?(order.asc?'ascending':'descending'):'none'}><button type="button" style={{border:0,background:'transparent',color:'inherit',font:'inherit',padding:0,whiteSpace:'nowrap',cursor:'pointer',textAlign:'inherit'}} onClick={()=>setTableOrders(prev=>({...prev,[key]:{field,asc:order.field===field?!order.asc:['name','rank','conceded'].includes(field)}}))}>{label}</button></th>;
      return <table>
<thead>
<tr>
{heading('Nr.','rank')}
{heading('Spiller','name')}
{heading('Kampe','matches')}
{heading('Point','points')}
{heading('For','scored')}
{heading('Imod','conceded')}
{heading('+/−','difference')}
</tr>
</thead>
<tbody>{ordered.map(s => <tr key={s.player_id}>
<td>{positions.get(s.player_id)}</td>
<td>
<button style={{padding:0,border:0,background:"transparent",color:"inherit",fontWeight:700,textDecoration:"underline",fontSize:"inherit",textAlign:"left",minHeight:0,whiteSpace:"normal"}} onClick={()=>setStatsPlayer(s.player_id)}>{s.name}</button>{isSeason && <small className="sub">{s.days} spilledage</small>}</td>
<td>{s.matches}</td>
<td>
<b>{s.points}</b>
</td>
<td>{s.scored}</td>
<td>{s.conceded}</td>
<td>{s.difference > 0 ? '+' : ''}{s.difference}</td>
</tr>)}</tbody>
</table>; }
    const empty = (title, body) => <div className="empty">
<span>▥</span>
<h3>{title}</h3>
<p>{body}</p>
</div>;
    return <>
{installOpen&&<div className="overlay" style={{zIndex:200}} onClick={()=>setInstallOpen(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="Installer Torsdags Padel" onClick={e=>e.stopPropagation()} style={{width:'min(440px,94vw)',maxHeight:'85dvh',overflowY:'auto',padding:22}}><div className="heading"><h2>Installer app</h2><button onClick={()=>setInstallOpen(false)}>Luk</button></div><img src="/padel-180.png" alt="Padel appikon" width="64" height="64" style={{borderRadius:15}}/><p>Få Torsdags Padel direkte på hjemmeskærmen.</p>{(installPlatform==='ios'?[['1','Åbn i Safari','Hvis du er i en anden app, så åbn siden i Safari.'],['2','Tryk på Del','Tryk på ikonet med en firkant og en pil opad.'],['3','Føj til hjemmeskærm','Rul ned i delingsmenuen. Vælg Føj til hjemmeskærm.'],['4','Tryk på Tilføj','Slå Åbn som webapp til, hvis valget vises. Åbn derefter Padel fra hjemmeskærmen.']]:[['1','Åbn browsermenuen','Brug Chrome eller en anden browser med appinstallation.'],['2','Installer app','Vælg Installer app eller Føj til startskærm.'],['3','Bekræft','Åbn derefter Padel fra hjemmeskærmen.']]).map(([n,title,desc])=><div key={n} style={{display:'flex',gap:12,padding:'12px 0',borderBottom:'1px solid #dfe4d9'}}><span style={{background:'#e7eddf',borderRadius:12,width:40,height:40,display:'grid',placeItems:'center',flexShrink:0,fontWeight:700}}>{installPlatform==='ios'&&n==='2'?<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 15V2m-4 4 4-4 4 4M8 9H4v13h16V9h-4"/></svg>:n}</span><div><b>{title}</b><p style={{margin:'4px 0'}}>{desc}</p></div></div>)}<button className="primary wide" style={{marginTop:16}} onClick={()=>setInstallOpen(false)}>Forstået</button></section></div>}
{statsPlayer && session && myMember && <PlayerStats key={statsPlayer} id={statsPlayer} players={players} matches={allMatches} days={days} seasons={data.seasons||[]} initialSeason={season} onClose={()=>setStatsPlayer(null)}/>}
<div className="topbar">
<div>
<b>▥ &nbsp; Torsdags Padel</b>{session && <button onClick={() => H(true)}>◷ Spillehistorik</button>}</div>
</div>
<main><style>{` .v2layout{display:block!important;max-width:760px;margin:auto}.v2home{display:grid;gap:14px}.v2day,.v2calendar{background:white;border:1px solid #dfe4d9;border-radius:16px;padding:14px;box-shadow:0 2px 6px #26352208}.v2dayhead{display:flex!important;align-items:center;text-align:left;width:100%;gap:14px;background:transparent!important;border:0!important;padding:0!important;color:#243522!important}.v2date{display:grid;place-items:center;background:#eef1e6;border-radius:12px;min-width:64px;padding:8px}.v2date strong{font-size:30px;line-height:1.1}.v2info{display:grid;gap:5px;flex:1}.v2info b{font-size:18px}.v2info span{font-size:15px}.v2yesText{color:#315a37;font-weight:700}.v2status{color:#646b60}.v2actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}.v2actions button{min-height:50px;border:0;border-radius:10px;font-weight:700}.v2yes{background:#e8f0e2!important;color:#315a37!important}.v2yes.chosen{background:#315a37!important;color:white!important}.v2no{background:#f3f1ed!important;color:#565c50!important}.v2no.chosen{background:#a54838!important;color:white!important}.v2nav{position:fixed;left:0;right:0;bottom:0;z-index:20;background:#fff;display:flex;justify-content:space-around;border-top:1px solid #dfe4d9;padding:8px 0 calc(8px + env(safe-area-inset-bottom));margin:0}.v2nav button{display:grid;gap:4px;justify-items:center;border:0;background:white;color:#53634e;font-size:14px}.v2nav button span{font-size:24px}.v2nav button.active{color:#244e2b;font-weight:800}.v2subscribe{display:block;background:#315a37;color:white;padding:14px;border-radius:10px;text-align:center;margin:12px 0} .v2calendar small{display:block;margin-top:8px} main{padding-bottom:calc(110px + env(safe-area-inset-bottom))!important} .guestCompact{display:flex!important;align-items:center;gap:5px;flex-wrap:nowrap!important;min-width:0;white-space:nowrap} .guestCompact b,.guestCompact small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .guestCompact small{display:inline!important;font-size:12px} .v2membersOverlay{position:fixed!important;inset:0 0 calc(88px + env(safe-area-inset-bottom,0px)) 0!important;z-index:19!important;overflow:hidden!important;overscroll-behavior:none;padding:0!important;box-sizing:border-box;align-items:stretch!important}.v2membersOverlay>.modal{box-sizing:border-box;height:100%!important;max-height:100%!important;min-height:0;overflow-y:auto!important;overscroll-behavior:contain;padding-bottom:24px!important;-webkit-overflow-scrolling:touch}.v2historyOverlay{z-index:30!important}.v2historyOverlay>.modal{overscroll-behavior:contain}.v2nav{box-sizing:border-box;min-height:76px;overscroll-behavior:none}.v2nav button{min-width:0;flex:1;margin:0!important} `}</style><style>{`main button, main select, main input {min-height:44px;font-size:16px;} main summary {padding:12px 0;cursor:pointer;} main .historyrow {gap:10px;flex-wrap:wrap;} main .historyrow button {margin:3px;} @media(max-width:700px){main .heroText h1{font-size:36px;} main .heroText p{font-size:16px;} main .historyrow > div{display:flex;flex-wrap:wrap;gap:4px;}}`}</style>
<header>
<div className="heroText">
<small>● KLUBTURNERING</small>
<h1>Torsdags <em>Padel.</em>
</h1>
<p>Vi spiller for sjov, men hader at tabe.</p>
<small>8 SPILLERE · 2 BANER · 3 ELLER 4 RUNDER</small>
</div>
<Court />
</header>{!ready ? <section>Indlæser…</section> : !db ? <section>Udfyld .env.local.</section> : !session && guestMode ? <GuestView onClose={()=>setGuestMode(false)}/> : !session ? <section className="login">
<h2>Log ind</h2>
<form onSubmit={login}><input type="email" placeholder="Mail" value={email} onChange={e=>E(e.target.value)} required/><input type="tel" inputMode="tel" autoComplete="tel" placeholder="Telefonnummer" value={password} onChange={e=>P(e.target.value)} required/><button className="primary" disabled={busy}>Log ind</button></form><button className="wide" onClick={()=>setGuestMode(true)}>Fortsæt som gæst</button>{!installHidden&&<button className="wide" onClick={showInstall}>Installer app på telefonen</button>}
</section> : !myMember ? <section>
<h2>Vælg din spillerprofil</h2>
<button onClick={startSignup}>Vælg eksisterende navn</button>
<select value={claim || session.user.user_metadata.requested_player || ''} onChange={e => CL(e.target.value)}>
<option value="">Vælg navn</option>{claimNames.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
<button disabled={!claim && !session.user.user_metadata.requested_player || busy} onClick={requestProfile}>Send anmodning</button>
<button onClick={() => db.auth.signOut()}>Log ud</button>
</section> : <>
{!installHidden && screen==='home' && <button className="wide" onClick={showInstall}>Installer Torsdags Padel på telefonen</button>}
<div className="layout v2layout">
<section style={{display:screen==="home"||screen==="more"||screen==="day"?undefined:"none"}}>
<details style={{display:screen==="more"?undefined:"none"}}><summary style={{fontSize:18,fontWeight:700}}>Opret spilledage</summary>
<label>Dato <input type="date" value={newDate} onChange={e => ND(e.target.value)}/>
</label>
<label>Gentag<select value={repeat} onChange={e=>setRepeat(e.target.value)}><option value="1">Kun denne dag</option><option value="4">4 uger</option><option value="half">Resten af halvåret</option></select></label><label>Fra<input type="time" value={startTime} onChange={e=>setStartTime(e.target.value)}/></label><label>Til<input type="time" value={endTime} onChange={e=>setEndTime(e.target.value)}/></label><h4>Antal runder</h4>
<div className="slots">{[3, 4].map(r => <button key={r} className={rounds === r ? 'selected' : ''} onClick={() => R(r)}>{r} runder</button>)}</div>
<button className="primary wide" disabled={busy || !newDate} onClick={createDay}>Opret spilledag</button>
</details>{screen==='home'&&<div className="v2home">{requests.length>0&&<div role="region" aria-label="Profilgodkendelser" style={{background:'#fff',border:'1px solid #cbd9b9',borderRadius:16,padding:16,marginBottom:16}}><h3 style={{marginTop:0}}>Nye profiler ({requests.length})</h3>{requests.map(r=><div key={r.user_id} style={{padding:'12px 0',borderTop:'1px solid #e5e7df'}}><b>{name(r.player_id)}</b><small className="sub">{r.email}</small><button className="primary wide" disabled={busy} onClick={()=>action(async()=>{await rpc('approve_profile',{p_user:r.user_id});await load();})}>Godkend profil</button></div>)}</div>}<h2>Kommende spilledage</h2>{days.filter(d=>['planned','active'].includes(d.status)).sort((a,b)=>a.play_date.localeCompare(b.play_date)).map(d=>{const status=(data.registrations||[]).find(r=>r.day_id===d.id&&r.player_id===myMember)?.status;const dt=new Date(d.play_date+'T12:00:00');return <article className="v2day" key={d.id}><button className="v2dayhead" onClick={()=>openDay(d)}><span className="v2date"><small>{dt.toLocaleDateString('da-DK',{month:'short'}).toUpperCase()}</small><strong>{dt.getDate()}</strong></span><span className="v2info"><b>{date(d.play_date)}</b><span>{clock(d.starts_at)} til {clock(d.ends_at)}</span><span className={status==='registered'?'v2yesText':'v2status'}>{status==='registered'?'✓ Du er tilmeldt':status==='waitlisted'?'På venteliste':['declined','withdrawn'].includes(status)?'Du har meldt afbud':'Afventer dit svar'}</span></span><span aria-hidden="true">›</span></button>{d.status==='planned'&&<div className="v2actions">{[['registered','✓ Kan'],['declined','× Kan ikke']].map(([value,label])=><button key={value} className={(value==='registered'?'v2yes':'v2no')+(status===value?' chosen':'')} disabled={busy} aria-pressed={status===value} onClick={()=>action(async()=>{await rpc('set_registration',{p_day:d.id,p_player:myMember,p_status:value});await load();})}>{label}</button>)}</div>}</article>})}{!calendarConnected&&<div className="v2calendar"><button className="v2dayhead" onClick={()=>action(async()=>{const token=await rpc('my_calendar_token');const link=window.location.origin+'/api/calendar/'+token;setCalendarLink(link);})}><span aria-hidden="true">▣</span><span className="v2info"><b>Tilslut min kalender</b><span>Få dine spilledage automatisk</span></span><span>›</span></button>{calendarLink&&<><a className="v2subscribe" onClick={rememberCalendar} href={calendarLink.replace(/^https?:/, 'webcal:')}>Åbn Apple Kalender</a><button onClick={()=>navigator.clipboard.writeText(calendarLink).then(()=>M('Kalenderadresse kopieret')).catch(()=>M('Kunne ikke kopiere'))}>Kopiér kalenderadresse</button><small>Bekræft abonnementet i Kalender. Opdateringer kan være forsinkede.</small></>}</div>}</div>}{screen==='more'&&<>{!installHidden&&<button className="wide" onClick={showInstall}>Installation på telefonen</button>}<div className="v2calendar"><button className="v2dayhead" onClick={()=>action(async()=>{const token=await rpc('my_calendar_token');const link=window.location.origin+'/api/calendar/'+token;setCalendarLink(link);})}><span aria-hidden="true">▣</span><span className="v2info"><b>Tilslut kalender igen</b><span>Få dine spilledage automatisk</span></span><span>›</span></button>{calendarLink&&<><a className="v2subscribe" onClick={rememberCalendar} href={calendarLink.replace(/^https?:/, 'webcal:')}>Åbn Apple Kalender</a><button onClick={()=>navigator.clipboard.writeText(calendarLink).then(()=>M('Kalenderadresse kopieret')).catch(()=>M('Kunne ikke kopiere'))}>Kopiér kalenderadresse</button><small>Bekræft abonnementet i Kalender. Opdateringer kan være forsinkede.</small></>}</div><button onClick={()=>db.auth.signOut()}>Log ud</button><button className="wide" onClick={()=>H(true)}>Spillehistorik</button>{days.filter(d=>d.status==='planned').map(d=><div className="historyrow" key={d.id}><span>{date(d.play_date)}</span><button onClick={()=>removeDay(d)}>Slet</button></div>)}</>}{screen==='day' && day && <div className="practical">
<h3>Praktisk</h3><p>{clock(day.starts_at)} til {clock(day.ends_at)}</p>{['planned','active'].includes(day.status)&&<details><summary>Spilletider og rundealarmer</summary><label>Fra<input type="time" value={timingStart} onChange={e=>setTimingStart(e.target.value)}/></label><label>Til<input type="time" value={timingEnd} onChange={e=>setTimingEnd(e.target.value)}/></label>{alarmDraft.map((a,i)=><div className="historyrow" key={a.round}><span>Runde {a.round}</span><input type="time" value={a.time} onChange={e=>setAlarmDraft(old=>old.map((x,j)=>j===i?{...x,time:e.target.value}:x))}/><input aria-label="Aktiv alarm" type="checkbox" checked={a.enabled} onChange={e=>setAlarmDraft(old=>old.map((x,j)=>j===i?{...x,enabled:e.target.checked}:x))}/></div>)}<button disabled={busy} onClick={saveTiming}>Gem tider</button><button onClick={enableAlarm}>Aktivér alarmlyd i appen</button><small>Hold appen åben for alarmlyd.</small></details>}
{['planned','active'].includes(day.status)&&installPlatform==='ios'&&<div className="v2calendar" style={{margin:'12px 0'}}>
<h3 style={{marginTop:0}}>iPhone rundealarmer</h3>
<p>Brug iPhones Ur, så alarmerne også ringer, når Padel er lukket.</p>
<button type="button" className="primary wide" disabled={busy} onClick={openNativeAlarms}>Opret iPhone alarmer</button>
<small>På spilledagen: Gem først eventuelle ændringer. Opret alarmerne én gang og kontrollér dem i Ur. Hvis tiderne ændres, skal gamle Torsdags Padel alarmer slettes i Ur, før du opretter nye. Genvejen sletter ikke dine alarmer automatisk. Tjek også, at ingen af tiderne er passeret, mens du opretter alarmerne.</small>
<IPhoneAlarmGuide onTest={testNativeAlarm}/>
</div>}

<button className="wide" onClick={copyResponses}>Kopiér tilmeldingsoversigt</button>{myMember==='57e76079-4fb3-48ae-9925-80f47baad613'&&<details><summary>Send tilmeldingsliste</summary><button className="wide" onClick={()=>mailList(false)}>Mail til tilmeldte</button><button className="wide" onClick={()=>mailList(true)}>Mail til alle faste spillere</button></details>}
{myMember==='2c24de5d-d011-4509-bd48-9fe0904a41a8'&&<details>
<summary>Betaling og opkrævning</summary>{(data.payment_requests||[]).filter(r=>r.day_id===day.id&&r.player_id===myMember).map(r=><p key={r.player_id}>Din opkrævning: {r.amount} kr.</p>)}{myMember==='2c24de5d-d011-4509-bd48-9fe0904a41a8'&&<div><h4>Opkræv spillere</h4>{players.filter(p=>p.id!==myMember&&(registered.some(r=>r.player_id===p.id)||games.some(g=>[g.a1,g.a2,g.b1,g.b2].includes(p.id)))).map(p=><label key={p.id}>{p.name}<input type="number" min="0.01" step="0.01" value={payDraft[day.id+':'+p.id]??p.default_payment_amount??100} onChange={e=>setPayDraft(old=>({...old,[day.id+':'+p.id]:e.target.value}))}/></label>)}<button disabled={busy} onClick={()=>action(async()=>{const list=players.filter(p=>p.id!==myMember&&(registered.some(r=>r.player_id===p.id)||games.some(g=>[g.a1,g.a2,g.b1,g.b2].includes(p.id)))).map(p=>({player_id:p.id,amount:Number(payDraft[day.id+':'+p.id]??p.default_payment_amount??100)}));const n=await rpc('request_payments',{p_day:day.id,p_amounts:list,p_remember:true});await load();M(n+' anmodninger oprettet i appen');})}>Anmod alle spillere</button></div>}
<div className="paymentCompact">
<small>Mogens · 24 86 49 01</small>
<label>Beløb pr. spiller<input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="100" value={amount} onChange={e => A(e.target.value)}/>
</label>
<a className="mobilepay-button" href="mobilepay://" onClick={() => { navigator.clipboard?.writeText('24864901').catch(() => { }); }}>Åbn MobilePay</a>
<button className="wide" onClick={() => action(async () => { await navigator.clipboard.writeText('24864901'); M('Nummer kopieret'); })}>Kopiér nummer</button>
<h4>Betalingsoversigt</h4>
<small>{(data.payments || []).filter(x => x.day_id === day.id && x.paid_at).length} betalt · {(data.payments || []).filter(x => x.day_id === day.id && x.paid_at).reduce((sum, x) => sum + Number(x.amount), 0).toLocaleString('da-DK')} kr.</small>
</div>{players.filter(p => registered.some(r => r.player_id === p.id) || games.some(g => [g.a1, g.a2, g.b1, g.b2].includes(p.id))).map(p => { const pay = (data.payments || []).find(x => x.day_id === day.id && x.player_id === p.id); return <div className="historyrow" key={p.id}>
<span>{p.name}<small className="sub">{pay?.paid_at ? 'Betalt ' + pay.amount + ' kr.' : 'Ikke registreret'}</small>
</span>
<button disabled={busy} onClick={() => payment(p.id, !!pay?.paid_at)}>{pay?.paid_at ? 'Fortryd' : 'Markér betalt'}</button>
</div>; })}</details>}
</div>}{day?.status === 'planned' && <>
<h3>Tilmelding · {registered.length}/8</h3>
<p className="muted">Frist: {day.deadline ? new Date(day.deadline).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Ikke angivet'}</p>{new Date(day.deadline) <= new Date() && <p className="notice">Tilmeldingsfristen er overskredet, men du kan stadig tilmelde dig.</p>}<details><summary>Redigér frist</summary><label>Ny tilmeldingsfrist<input type="datetime-local" step={60} value={deadlineInput} onChange={e => DI(e.target.value)}/>
</label>
<button className="wide" disabled={busy || !deadlineInput} onClick={changeDeadline}>Gem ny vejledende frist</button></details>{[{ title: 'Tilmeldte', statuses: ['registered'] }, { title: 'Venteliste', statuses: ['waitlisted'] }, { title: 'Intet svar', statuses: ['pending'] }, { title: 'Afbud', statuses: ['declined', 'withdrawn'] }].map(group => ({ ...group, players: players.filter(p => !p.archived_at && (p.fixed_member || regs.some(r => r.player_id === p.id && r.invited_by)) && group.statuses.includes(regs.find(r => r.player_id === p.id)?.status || 'pending')).sort((a, b) => { const ra = regs.find(r => r.player_id === a.id), rb = regs.find(r => r.player_id === b.id); return (ra?.requested_at || '').localeCompare(rb?.requested_at || '') || a.id.localeCompare(b.id); }) })).map(group => <div key={group.title}>
<h4>{group.title} ({group.players.length})</h4>{!group.players.length && <p className="muted">Ingen</p>}{group.players.map(p => { const r = regs.find(x => x.player_id === p.id); return <div className="historyrow registration" key={p.id}>
<div className={!p.fixed_member?"guestCompact":undefined}>
<b>{p.name}</b>
<small className="sub">{!p.fixed_member ? (r?.invited_by ? '· via '+name(r.invited_by) : '· Gæst') : r?.status === 'waitlisted' ? 'Nr. '+(group.players.indexOf(p)+1) : ''}</small>
</div>
<div>
<button disabled={busy || ['registered', 'waitlisted'].includes(r?.status)} onClick={() => register(p.id, 'registered')}>Tilmeld</button>
<button disabled={busy} onClick={() => register(p.id, 'declined')}>Afbud</button>
</div>
</div>; })}</div>)}<details><summary>Inviter gæst</summary>
<select value={guest} onChange={e => SG(e.target.value)}>
<option value="">Vælg gæst</option>{players.filter(p => !p.archived_at && !p.fixed_member && !regs.some(r => r.player_id === p.id && r.invited_by)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
<button disabled={!guest || busy} onClick={inviteGuest}>Inviter gæst</button></details>
<details open={registered.length===8}><summary>Lav kampprogram</summary><h4>Top 4</h4><small className="muted">Valgt automatisk ud fra sæsonstillingen. Kan ændres manuelt.</small><button type="button" onClick={()=>U([...suggestedTop,...Array(8-suggestedTop.length).fill('')])}>Brug automatisk Top 4</button>
<div className="slots">{slots.slice(0, 4).map((id, i) => <select key={i} value={id} onChange={e => U(s => s.map((x, j) => j === i ? e.target.value : x))}>
<option value="">Spiller {i + 1}</option>{registered.filter(r => r.player_id === id || !slots.includes(r.player_id)).map(r => <option key={r.player_id} value={r.player_id}>{name(r.player_id)}</option>)}</select>)}</div>
<h4>Lige under</h4>
<p>{registered.filter(r => !slots.slice(0, 4).includes(r.player_id)).map(r => name(r.player_id)).join(', ')}</p>
<button className="primary wide" disabled={busy || registered.length !== 8 || slots.slice(0, 4).includes('') || new Set(slots.slice(0, 4)).size !== 4} onClick={generate}>Lav kampprogram →</button></details></>}<details style={{display:screen==='more'?undefined:'none'}}><summary>Administration</summary><button className="wide" onClick={() => B(true)}>Medlemmer</button>
<button className="wide" onClick={showInvite}>Inviter til appen / QR kode</button></details>
</section>
<section style={{display:screen==='standings'||screen==='day'?undefined:'none'}}>
<small className="eyebrow">02 &nbsp; TURNERINGEN</small>
<div className="heading">
<h2>{day ? date(day.play_date) : 'På banen'}</h2>
<span className="status">{games.length ? played === games.length ? 'Spilledag færdig' : `${played} af ${games.length} kampe spillet` : 'Afventer lodtrækning'}</span>
</div>{day && <button onClick={() => { setScreen("home"); J(null); G([]); F({}); V(0); }}>← Tilbage til ny spilledag</button>}<nav>{['Kampprogram', 'Stilling', 'Sæson'].map(t => <button key={t} className={tab === t ? 'current' : ''} onClick={() => T(t)}>{t}</button>)}</nav>{tab === 'Kampprogram' && (games.length ? <>
{day?.status==='active'&&<button disabled={busy||games.some(g=>g.score_a!=null||g.score_b!=null)} onClick={regenerate}>Generér nye kampe</button>}<div className="filters">{[0, ...Array.from(new Set(games.map(g => g.round)))].map(r => <button key={r} className={filter === r ? 'selected' : ''} onClick={() => V(r)}>{r ? 'Runde ' + r : 'Alle runder'}</button>)}</div>{Array.from(new Set(games.map(g => g.round))).filter(r => !filter || filter === r).map(r => <div key={r}>
<h3>Runde {r}</h3>{day?.status==='active'&&games.filter(g=>g.round===r).every(g=>g.score_a==null&&g.score_b==null)&&<button disabled={busy} onClick={()=>editRound(r)}>Rediger spillere</button>}{roundEdit?.day===day?.id&&roundEdit?.round===r&&<div className="notice">{roundEdit.rows.map((g,i)=><div key={g.id}><h4>Bane {i+1}</h4>{['a1','a2','b1','b2'].map((k,j)=><label key={k}>Hold {j<2?'A':'B'} · Spiller {j%2+1}<select value={g[k]} onChange={e=>setRoundEdit(old=>({...old,rows:old.rows.map(x=>x.id===g.id?{...x,[k]:e.target.value}:x)}))}>{players.filter(p=>p.fixed_member||regs.some(x=>x.player_id===p.id)||roundEdit.rows.some(x=>['a1','a2','b1','b2'].some(key=>x[key]===p.id))).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}</div>)}<button className="primary wide" disabled={busy||new Set(roundEdit.rows.flatMap(g=>[g.a1,g.a2,g.b1,g.b2])).size!==8} onClick={saveRound}>Gem spillere</button><button onClick={()=>setRoundEdit(null)}>Annuller</button></div>}
<div className="matches">{games.filter(g => g.round === r).map(g => <article key={g.id}>
<div className="matchhead">
<small>Bane {g.court}</small>
<small>Partier pr. hold</small>
</div>{['a', 'b'].map(k => <div className="team" key={k}>
<b>{name(g[k + '1'])} &amp; {name(g[k + '2'])}</b>
<input aria-label={`Bane ${g.court} hold ${k} resultat`} type="number" min="0" step="1" inputMode="numeric" disabled={busy || !day || !(['active', 'completed'].includes(day.status))} value={draft[g.id]?.[k] ?? g['score_' + k] ?? ''} placeholder="0" onChange={e => F(f => ({ ...f, [g.id]: { ...f[g.id], [k]: e.target.value } }))}/>
</div>)}{day && ['active', 'completed'].includes(day.status) && <button disabled={busy} className="wide selected" onClick={() => save(g)}>{g.score_a !== null && g.score_b !== null ? 'Opdater resultat' : 'Gem resultat'}</button>}{saved[g.id] && <p role="status" className="savedResult">✓ Resultat gemt</p>}</article>)}</div>
</div>)}</> : empty('Klar til lodtrækning', 'Tilføj spillerne, og vælg antal runder. Så laver vi kampene.'))}{day?.status === 'active' && games.length > 0 && played === games.length && <button className="primary wide" disabled={busy} onClick={finish}>Afslut spilledag</button>}{tab === 'Stilling' && (played ? <>{played === games.length && <div className="notice">
<b>Vinder</b> · {Object.values(stats).sort(sort)[0]?.name}</div>}{table(Object.values(stats).sort(sort), false)}<p className="muted">Sejr giver 3 point, uafgjort 1 og nederlag 0.</p></> : empty('Ingen stilling endnu', 'Registrér en kamp for at se stillingen.'))}{tab === 'Sæson' && <>
<label>Sæson &nbsp;<select value={season} onChange={e => Q(e.target.value)}>{[...(data.seasons || [])].sort((a, b) => b.year - a.year || b.half - a.half).map(s => <option key={s.id} value={s.id}>{s.year} · {s.half === 1 ? 'Jan – juni' : 'Juli – dec'}</option>)}</select>
</label>
<div className="notice">{days.filter(d => d.season_id === season && d.status === 'completed').length} færdige spilledage</div>{standings.length ? table(standings, true) : empty('Ingen færdige spilledage', 'Resultater vises her, når spilledagen er afsluttet.')}<h3>Spilledage i sæsonen</h3>{days.filter(d => d.season_id === season).sort((a, b) => b.play_date.localeCompare(a.play_date)).map(d => <div className="historyrow" key={d.id}>
<span>{date(d.play_date)}</span>
<div>
<button onClick={() => openDay(d)}>Åbn</button> <button className="danger" disabled={busy} onClick={() => removeDay(d)}>Slet</button>
</div>
</div>)}</>}</section>
</div>
<nav className="v2nav" aria-label="Hovedmenu">{[["home","⌂","Forside"],["standings","♜","Stilling"],["players","♙","Spillere"],["more","⋯","Mere"]].map(([id,icon,label])=><button key={id} className={(members?id==="players":screen===id)?"active":""} onClick={()=>{if(id==="players"){H(false);B(true);return;}B(false);H(false);J(null);G([]);setScreen(id);if(id==="standings")T("Sæson");}}><span aria-hidden="true">{icon}</span>{label}</button>)}</nav></>}{msg && <p role="alert" className="notice floatingNotice">{msg}</p>}</main>{(history || members) && <div className={"overlay "+(members&&!history?"v2membersOverlay":"v2historyOverlay")} onClick={() => { H(false); B(false); }}>
<section role="dialog" aria-modal="true" className="modal" onClick={e => e.stopPropagation()}>
<div className="heading">
<h2>{history ? 'Spillehistorik' : 'Medlemmer'}</h2>
<button aria-label="Luk" onClick={() => { H(false); B(false); }}>×</button>
</div>{history ? [...days].sort((a, b) => b.play_date.localeCompare(a.play_date)).map(d => <div className="historyrow" key={d.id}>
<div>
<b>{date(d.play_date)}</b>
<small className="sub">{allMatches.filter(g => g.day_id === d.id && g.score_a !== null && g.score_b !== null).length} af {d.rounds * 2} kampe</small>
</div>
<div>
<button onClick={() => openDay(d)}>Åbn</button> <button className="danger" disabled={busy} onClick={() => removeDay(d)}>Slet</button>
</div>
</div>) : <>
<nav>
<button onClick={() => MT(true)}>Faste medlemmer</button>
<button onClick={() => MT(false)}>Gæster</button>
</nav>{!memberTab && <div>
<input placeholder="Nyt gæstenavn" value={guestName} onChange={e => GN(e.target.value)}/>
<button disabled={busy || !guestName.trim()} onClick={createGuest}>Opret gæst</button>
</div>}{requests.map(r => <div key={r.user_id}>{name(r.player_id)} · {r.email}<button onClick={() => action(async () => { await rpc('approve_profile', { p_user: r.user_id }); await load(); })}>Godkend</button>
</div>)}{players.filter(p => !p.archived_at && p.fixed_member === memberTab).map(p => <div className="historyrow" key={p.id}>
<div>
<b>{p.name}</b>
<small className="sub">{p.fixed_member ? 'Fast medlem' : 'Gæst'}</small>{p.email && <small className="sub">{p.email}</small>}{p.phone && <small className="sub">{p.phone}</small>}</div>
<div><button onClick={()=>setStatsPlayer(p.id)}>Statistik</button> <button onClick={() => C({ ...p })}>Rediger</button></div>
</div>)}</>}{members && contact && <div className="contactedit">
<h3>Rediger {contact.name}</h3>
<label>Mail<input type="email" value={contact.email || ''} onChange={e => C({ ...contact, email: e.target.value })}/>
</label>
<label>Telefon<input type="tel" value={contact.phone || ''} onChange={e => C({ ...contact, phone: e.target.value })}/>
</label>
<button disabled={busy} onClick={saveContact}>Gem</button> <button onClick={() => C(null)}>Annuller</button>
<div style={{marginTop:16}}>{myMember==='57e76079-4fb3-48ae-9925-80f47baad613' && contact.id!==myMember && <button className="danger" disabled={busy} onClick={()=>{if(window.confirm("Fjern "+contact.name+"? Historiske resultater bevares."))action(async()=>{await rpc("archive_player",{p_player:contact.id});await load();C(null);});}}>Fjern spiller</button>}</div>
</div>}</section>
</div>}{invite && <div className="overlay">
<section className="modal" role="dialog" aria-modal="true">
<div className="heading">
<h2>Invitation</h2>
<button onClick={() => IV(false)}>Luk</button>
</div>
<p>Scan for at åbne appen og oprette profil.</p>
<img src={qr} alt="QR kode til appen" style={{ width: 260, maxWidth: '100%', display: 'block', margin: 'auto' }}/>
<p className="muted">Linket kræver medlemslogin. Lokale adresser virker ikke på andre telefoner.</p>
<input readOnly value={inviteLink()} onFocus={e => e.target.select()}/>
<button className="wide" onClick={shareInvite}>Del invitation</button>
<button className="wide" onClick={emailInvite}>Åbn mail med invitation</button>
<button className="wide" onClick={() => action(async () => { await navigator.clipboard.writeText(inviteLink()); M('Link kopieret'); })}>Kopiér link</button>
</section>
</div>}{deleteTarget && <div className="overlay deleteOverlay">
<section className="modal" role="dialog" aria-modal="true">
<h2>Slet spilledag?</h2>
<p>{date(deleteTarget.play_date)} slettes permanent sammen med kampresultater og sæsonpoint.</p>
<button disabled={busy} className="danger" onClick={confirmDelete}>Ja, slet spilledag</button> <button disabled={busy} onClick={() => DT(null)}>Annuller</button>{msg && <p role="alert">{msg}</p>}</section>
</div>}</>;
}
