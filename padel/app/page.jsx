'use client';
import { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import { createClient } from '@supabase/supabase-js';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, db = url && key ? createClient(url, key) : null;
const date = s => new Date(s + 'T12:00:00').toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
const sort = (a, b) => b.points - a.points || b.difference - a.difference || b.scored - a.scored;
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
export default function Page() {
    const [session, S] = useState(null), [ready, Y] = useState(false), [email, E] = useState(''), [password, P] = useState(''), [msg, M] = useState(''), [data, D] = useState({}), [season, Q] = useState(''), [slots, U] = useState(Array(8).fill('')), [rounds, R] = useState(4), [games, G] = useState([]), [draft, F] = useState({}), [tab, T] = useState('Kampprogram'), [filter, V] = useState(0), [history, H] = useState(false), [members, B] = useState(false), [day, J] = useState(null), [newDate, ND] = useState(''), [busy, BB] = useState(false), [deadlineInput, DI] = useState(''), [contact, C] = useState(null), [amount, A] = useState(''), [deleteTarget, DT] = useState(null), [saved, SV] = useState({}), [invite, IV] = useState(false), [qr, QR] = useState('');
    const openedInvite = useRef(false);
    const requestedOnce = useRef(null);
    const [guest, SG] = useState(''), [guestName, GN] = useState(''), [memberTab, MT] = useState(true), [signup, SU] = useState(false), [claim, CL] = useState(''), [claimNames, CN] = useState([]), [myMember, MM] = useState(null), [requests, RQ] = useState([]), [profilePhone, PP] = useState('');
    async function load() { const membership = await db.from('memberships').select('player_id').maybeSingle(); MM(membership.data?.player_id || null); const req = await db.rpc('list_profile_requests'); RQ(req.data || []); const tables = ['players', 'seasons', 'play_days', 'season_standings', 'matches', 'registrations', 'payments']; const results = await Promise.all(tables.map(t => db.from(t).select('*'))); D(Object.fromEntries(tables.map((t, i) => [t, results[i].data || []]))); if (results.some(x => x.error))
        M(results.find(x => x.error).error.message); Q(s => s || results[1].data?.find(x => x.year === 2026 && x.half === 2)?.id || results[1].data?.[0]?.id || ''); }
    useEffect(() => { if (!db) {
        Y(true);
        return;
    } db.auth.getSession().then(({ data }) => { S(data.session); Y(true); }); const { data: { subscription } } = db.auth.onAuthStateChange((_, s) => S(s)); return () => subscription.unsubscribe(); }, []);
    useEffect(() => { if (!session)
        return; load(); const timer = setInterval(load, 5000); return () => clearInterval(timer); }, [session]);
    useEffect(() => { if (!session) {
        requestedOnce.current = null;
        return;
    } const id = session.user.id; if (requestedOnce.current === id)
        return; requestedOnce.current = id; db.from('memberships').select('player_id').maybeSingle().then(({ data, error }) => { if (!error && !data && session.user.user_metadata?.requested_player)
        db.rpc('request_profile', { p_player: session.user.user_metadata.requested_player, p_phone: session.user.user_metadata.phone || '' }).then(({ error }) => { if (error)
            M(error.message);
        else
            M('Anmodning sendt til medlemmerne'); }); }); }, [session]);
    async function login(e) { e.preventDefault(); const { error } = await db.auth.signInWithPassword({ email, password }); M(error?.message || ''); }
    const players = data.players || [], name = id => players.find(p => p.id === id)?.name || '?', days = data.play_days || [], allMatches = data.matches || [], standings = (data.season_standings || []).filter(s => s.season_id === season).sort(sort), played = games.filter(g => g.score_a !== null && g.score_b !== null).length;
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
    function inviteLink() { const u = new URL(window.location.pathname, window.location.origin); return u.href; }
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
    async function createProfile(e) { e.preventDefault(); await action(async () => { const { data, error } = await db.auth.signUp({ email, password, options: { data: { requested_player: claim, phone: profilePhone } } }); if (error)
        throw error; M('Profil oprettet. Bekræft din mail, log ind og afvent godkendelse.'); SU(false); }); }
    function requestProfile() { action(async () => { await rpc('request_profile', { p_player: claim || session.user.user_metadata.requested_player, p_phone: profilePhone || session.user.user_metadata.phone || '' }); M('Anmodning sendt til medlemmerne'); }); }
    function createGuest() { action(async () => { await rpc('create_guest', { p_name: guestName }); GN(''); await load(); }); }
    function inviteGuest() { action(async () => { await rpc('invite_guest', { p_day: day.id, p_player: guest }); SG(''); await refreshDay(day.id); }); }
    function openDay(d) { J(d); R(d.rounds); U(Array(8).fill('')); G(allMatches.filter(g => g.day_id === d.id).sort((a, b) => a.round - b.round || a.court - b.court)); F({}); V(0); T('Kampprogram'); H(false); }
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
    function calendar() { const stamp = v => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); const content = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Torsdags Padel//DA', 'BEGIN:VEVENT', 'UID:' + day.id + '@torsdagspadel', 'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(day.starts_at), 'SUMMARY:Torsdags Padel', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'); const u = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' })); const a = document.createElement('a'); a.href = u; a.download = 'torsdags-padel.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
    function saveContact() { action(async () => { await rpc('update_player_contact', { p_player: contact.id, p_email: contact.email || null, p_phone: contact.phone || null }); C(null); await load(); }); }
    function payment(id, paid) { action(async () => { const value = Number(amount); if (!paid && (!amount || !Number.isFinite(value) || value <= 0))
        throw Error('Indtast beløb pr. spiller'); await rpc('set_payment', { p_day: day.id, p_player: id, p_amount: paid ? null : value }); await load(); }); }
    function copyResponses() { const lines = ['Torsdags Padel ' + date(day.play_date), ...['registered', 'waitlisted', 'declined', 'withdrawn', 'pending'].map(status => ({ registered: 'Tilmeldte', waitlisted: 'Venteliste', declined: 'Afbud', withdrawn: 'Afmeldte', pending: 'Intet svar' })[status] + ': ' + players.filter(p => (p.fixed_member || regs.some(r => r.player_id === p.id && r.invited_by)) && (regs.find(r => r.player_id === p.id)?.status || 'pending') === status).map(p => p.name).join(', '))]; action(async () => { await navigator.clipboard.writeText(lines.join('\n')); M('Oversigt kopieret'); }); }
    function createDay() { action(async () => { const id = await rpc('create_play_day', { p_date: newDate, p_rounds: rounds }); U(Array(8).fill('')); F({}); await refreshDay(id); T('Kampprogram'); }); }
    function register(id, status) { action(async () => { await rpc('set_registration', { p_day: day.id, p_player: id, p_status: status }); U(Array(8).fill('')); await refreshDay(day.id); }); }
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
    function table(rows, isSeason) { return <table>
<thead>
<tr>
<th>Nr.</th>
<th>Spiller</th>
<th>Kampe</th>
<th>Point</th>
<th>For</th>
<th>Imod</th>
<th>+/−</th>
</tr>
</thead>
<tbody>{rows.map((s, i) => <tr key={s.player_id}>
<td>{i + 1}</td>
<td>
<strong>{s.name}</strong>{isSeason && <small className="sub">{s.days} spilledage</small>}</td>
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
<div className="topbar">
<div>
<b>▥ &nbsp; Torsdags Padel</b>{session && <button onClick={() => H(true)}>◷ Spillehistorik</button>}</div>
</div>
<main>
<header>
<div className="heroText">
<small>● KLUBTURNERING</small>
<h1>Torsdags <em>Padel.</em>
</h1>
<p>Vi spiller for sjov, men hader at tabe.</p>
<small>8 SPILLERE · 2 BANER · 3 ELLER 4 RUNDER</small>
</div>
<Court />
</header>{!ready ? <section>Indlæser…</section> : !db ? <section>Udfyld .env.local.</section> : !session ? <section className="login">
<h2>{signup ? 'Opret profil' : 'Log ind'}</h2>
<form onSubmit={signup ? createProfile : login}>{signup && <>
<select required value={claim} onChange={e => CL(e.target.value)}>
<option value="">Vælg dit navn</option>{claimNames.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
<input placeholder="Telefon" value={profilePhone} onChange={e => PP(e.target.value)}/></>}<input type="email" placeholder="Mail" value={email} onChange={e => E(e.target.value)} required/>
<input type="password" placeholder="Adgangskode" value={password} onChange={e => P(e.target.value)} required/>
<button className="primary">{signup ? 'Opret profil' : 'Log ind'}</button>
</form>
<button onClick={() => signup ? SU(false) : startSignup()}>{signup ? 'Tilbage til login' : 'Opret profil'}</button>
</section> : !myMember ? <section>
<h2>Afventer medlemsadgang</h2>
<button onClick={startSignup}>Vælg eksisterende navn</button>
<select value={claim || session.user.user_metadata.requested_player || ''} onChange={e => CL(e.target.value)}>
<option value="">Vælg navn</option>{claimNames.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
<button onClick={requestProfile}>Send anmodning</button>
<button onClick={() => db.auth.signOut()}>Log ud</button>
</section> : <>
<details>
<summary>Installer Torsdags Padel på telefonen</summary>
<p>Åbn appen i Safari eller Chrome, og vælg Føj til hjemmeskærm i browserens menu. Installation afhænger af browseren.</p>
</details>
<div className="layout">
<section>
<small className="eyebrow">01 &nbsp; SPILLERE OG RUNDER</small>
<h2>Opret spilledag</h2>
<label>Dato <input type="date" value={newDate} onChange={e => ND(e.target.value)}/>
</label>
<h4>Antal runder</h4>
<div className="slots">{[3, 4].map(r => <button key={r} className={rounds === r ? 'selected' : ''} onClick={() => R(r)}>{r} runder</button>)}</div>
<button className="primary wide" disabled={busy || !newDate} onClick={createDay}>Opret spilledag</button>
<h4>Planlagte og aktive spilledage</h4>{days.filter(d => ['planned', 'active'].includes(d.status)).sort((a, b) => a.play_date.localeCompare(b.play_date)).map(d => <div className="historyrow" key={d.id}>
<span>{date(d.play_date)}</span>
<div>
<button onClick={() => openDay(d)}>Åbn</button> <button className="danger" disabled={busy} onClick={() => removeDay(d)}>Slet</button>
</div>
</div>)}{day && <div className="practical">
<h3>Praktisk</h3>
<button className="wide" onClick={calendar}>Føj til kalender</button>
<button className="wide" onClick={copyResponses}>Kopiér tilmeldingsoversigt</button>
<details>
<summary>Betaling til Mogens</summary>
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
</div>; })}</details>
</div>}{day?.status === 'planned' && <>
<h3>Tilmelding · {registered.length}/8</h3>
<p className="muted">Frist: {day.deadline ? new Date(day.deadline).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' }) : 'Ikke angivet'}</p>{new Date(day.deadline) <= new Date() && <p className="notice">Tilmeldingsfristen er overskredet.</p>}<label>Ny tilmeldingsfrist<input type="datetime-local" value={deadlineInput} onChange={e => DI(e.target.value)}/>
</label>
<button className="wide" disabled={busy || !deadlineInput} onClick={changeDeadline}>Gem ny frist / genåbn</button>{[{ title: 'Tilmeldte', statuses: ['registered'] }, { title: 'Venteliste', statuses: ['waitlisted'] }, { title: 'Intet svar', statuses: ['pending'] }, { title: 'Afbud', statuses: ['declined', 'withdrawn'] }].map(group => ({ ...group, players: players.filter(p => (p.fixed_member || regs.some(r => r.player_id === p.id && r.invited_by)) && group.statuses.includes(regs.find(r => r.player_id === p.id)?.status || 'pending')).sort((a, b) => { const ra = regs.find(r => r.player_id === a.id), rb = regs.find(r => r.player_id === b.id); return (ra?.requested_at || '').localeCompare(rb?.requested_at || '') || a.id.localeCompare(b.id); }) })).map(group => <div key={group.title}>
<h4>{group.title} ({group.players.length})</h4>{!group.players.length && <p className="muted">Ingen</p>}{group.players.map(p => { const r = regs.find(x => x.player_id === p.id); return <div className="historyrow registration" key={p.id}>
<div>
<b>{p.name}</b>
<small className="sub">{({ registered: 'Tilmeldt', waitlisted: 'Venteliste', declined: 'Afbud', withdrawn: 'Afmeldt' })[r?.status] || 'Intet svar'}{r?.status === 'waitlisted' ? ' · Nr. ' + (group.players.indexOf(p) + 1) : ''}{!p.fixed_member ? ' · Gæst' + (r?.invited_by ? ' · Inviteret af ' + name(r.invited_by) : '') : ''}</small>
</div>
<div>
<button disabled={busy || ['registered', 'waitlisted'].includes(r?.status) || new Date(day.deadline) <= new Date()} onClick={() => register(p.id, 'registered')}>Tilmeld</button>
<button disabled={busy} onClick={() => register(p.id, 'declined')}>Afbud</button>
</div>
</div>; })}</div>)}<h4>Inviter gæst</h4>
<select value={guest} onChange={e => SG(e.target.value)}>
<option value="">Vælg gæst</option>{players.filter(p => !p.fixed_member && !regs.some(r => r.player_id === p.id && r.invited_by)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
<button disabled={!guest || busy} onClick={inviteGuest}>Inviter gæst</button>
<h4>Top 4</h4>
<div className="slots">{slots.slice(0, 4).map((id, i) => <select key={i} value={id} onChange={e => U(s => s.map((x, j) => j === i ? e.target.value : x))}>
<option value="">Spiller {i + 1}</option>{registered.filter(r => r.player_id === id || !slots.includes(r.player_id)).map(r => <option key={r.player_id} value={r.player_id}>{name(r.player_id)}</option>)}</select>)}</div>
<h4>Lige under</h4>
<p>{registered.filter(r => !slots.slice(0, 4).includes(r.player_id)).map(r => name(r.player_id)).join(', ')}</p>
<button className="primary wide" disabled={busy || registered.length !== 8 || slots.slice(0, 4).includes('') || new Set(slots.slice(0, 4)).size !== 4} onClick={generate}>Lav kampprogram →</button></>}<button className="wide" onClick={() => B(true)}>Medlemmer</button>
<button className="wide" onClick={showInvite}>Inviter til appen / QR kode</button>
</section>
<section>
<small className="eyebrow">02 &nbsp; TURNERINGEN</small>
<div className="heading">
<h2>{day ? date(day.play_date) : 'På banen'}</h2>
<span className="status">{games.length ? played === games.length ? 'Spilledag færdig' : `${played} af ${games.length} kampe spillet` : 'Afventer lodtrækning'}</span>
</div>{day && <button onClick={() => { J(null); G([]); F({}); V(0); }}>← Tilbage til ny spilledag</button>}<nav>{['Kampprogram', 'Stilling', 'Sæson'].map(t => <button key={t} className={tab === t ? 'current' : ''} onClick={() => T(t)}>{t}</button>)}</nav>{tab === 'Kampprogram' && (games.length ? <>
<div className="filters">{[0, ...Array.from(new Set(games.map(g => g.round)))].map(r => <button key={r} className={filter === r ? 'selected' : ''} onClick={() => V(r)}>{r ? 'Runde ' + r : 'Alle runder'}</button>)}</div>{Array.from(new Set(games.map(g => g.round))).filter(r => !filter || filter === r).map(r => <div key={r}>
<h3>Runde {r}</h3>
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
<footer>
<b>TORSDAGS PADEL</b>
<button onClick={load}>Opdater</button>
<button onClick={() => db.auth.signOut()}>Log ud</button>
</footer></>}{msg && <p role="alert" className="notice floatingNotice">{msg}</p>}</main>{(history || members) && <div className="overlay" onClick={() => { H(false); B(false); }}>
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
</div>)}{players.filter(p => p.fixed_member === memberTab).map(p => <div className="historyrow" key={p.id}>
<div>
<b>{p.name}</b>
<small className="sub">{p.fixed_member ? 'Fast medlem' : 'Gæst'}</small>{p.email && <small className="sub">{p.email}</small>}{p.phone && <small className="sub">{p.phone}</small>}</div>
<button onClick={() => C({ ...p })}>Rediger</button>
</div>)}</>}{members && contact && <div className="contactedit">
<h3>Rediger {contact.name}</h3>
<label>Mail<input type="email" value={contact.email || ''} onChange={e => C({ ...contact, email: e.target.value })}/>
</label>
<label>Telefon<input type="tel" value={contact.phone || ''} onChange={e => C({ ...contact, phone: e.target.value })}/>
</label>
<button disabled={busy} onClick={saveContact}>Gem</button> <button onClick={() => C(null)}>Annuller</button>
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
