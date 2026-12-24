BEGIN;
CREATE TABLE IF NOT EXISTS padel_private.calendar_tokens (
 player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
 token text UNIQUE NOT NULL DEFAULT (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''))
);
ALTER TABLE padel_private.calendar_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON padel_private.calendar_tokens FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION padel_private.my_calendar_token() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_player uuid; v_token text;
BEGIN
 PERFORM padel_private.require_member();
 SELECT player_id INTO v_player FROM public.memberships WHERE user_id=auth.uid();
 INSERT INTO padel_private.calendar_tokens(player_id) VALUES(v_player) ON CONFLICT(player_id) DO NOTHING;
 SELECT token INTO v_token FROM padel_private.calendar_tokens WHERE player_id=v_player;
 RETURN v_token;
END; $$;
CREATE OR REPLACE FUNCTION public.my_calendar_token() RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT padel_private.my_calendar_token(); $$;
CREATE OR REPLACE FUNCTION padel_private.calendar_events(p_token text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM padel_private.calendar_tokens WHERE token=p_token) THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('id',d.id,'starts_at',d.starts_at,'ends_at',COALESCE(d.ends_at,d.starts_at+interval '3 hours'))) FROM padel_private.calendar_tokens t JOIN public.registrations r ON r.player_id=t.player_id JOIN public.play_days d ON d.id=r.day_id WHERE t.token=p_token AND r.status='registered' AND d.status IN ('planned','active','completed') AND d.starts_at IS NOT NULL),'[]'::jsonb) ELSE NULL END;
$$;
CREATE OR REPLACE FUNCTION public.calendar_events(p_token text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT padel_private.calendar_events(p_token); $$;
REVOKE ALL ON FUNCTION padel_private.my_calendar_token(),public.my_calendar_token(),padel_private.calendar_events(text),public.calendar_events(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION padel_private.my_calendar_token(),public.my_calendar_token() TO authenticated;
GRANT USAGE ON SCHEMA padel_private TO anon;
GRANT EXECUTE ON FUNCTION padel_private.calendar_events(text),public.calendar_events(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
