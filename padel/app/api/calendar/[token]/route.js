import { createClient } from '@supabase/supabase-js';
export const dynamic='force-dynamic';
export async function GET(request,{params}) {
 const {token}=await params;
 if(!/^[a-f0-9]{64}$/.test(token)) return new Response('Not found',{status:404});
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}});
 const {data,error}=await db.rpc('calendar_events',{p_token:token});
 if(error) return new Response('Calendar unavailable',{status:503});
 if(data===null) return new Response('Not found',{status:404});
 const stamp=v=>new Date(v).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Torsdags Padel//DA','CALSCALE:GREGORIAN','X-WR-CALNAME:Torsdags Padel'];
 for(const d of data) lines.push('BEGIN:VEVENT','UID:'+d.id+'@torsdagspadel','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(d.starts_at),'DTEND:'+stamp(d.ends_at),'SUMMARY:Padel','END:VEVENT');
 lines.push('END:VCALENDAR','');
 return new Response(lines.join('\r\n'),{headers:{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':'private, no-store'}});
}
