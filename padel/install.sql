BEGIN;
CREATE OR REPLACE FUNCTION padel_private.delete_day(p_day uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM padel_private.require_member();
 PERFORM 1 FROM public.play_days WHERE id=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Spilledag findes ikke'; END IF;
 DELETE FROM public.payments WHERE day_id=p_day;
 DELETE FROM public.matches WHERE day_id=p_day;
 DELETE FROM public.seeds WHERE day_id=p_day;
 DELETE FROM public.registrations WHERE day_id=p_day;
 DELETE FROM public.play_days WHERE id=p_day;
END; $$;
CREATE OR REPLACE FUNCTION padel_private.change_deadline(p_day uuid,p_deadline timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM padel_private.require_member();
 UPDATE public.play_days SET deadline=p_deadline WHERE id=p_day AND status='planned' AND p_deadline IS NOT NULL AND p_deadline<=starts_at;
 IF NOT FOUND THEN RAISE EXCEPTION 'Fristen skal ligge inden spillestart'; END IF;
END; $$;
CREATE OR REPLACE FUNCTION public.delete_day(p_day uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT padel_private.delete_day(p_day); $$;
CREATE OR REPLACE FUNCTION public.change_deadline(p_day uuid,p_deadline timestamptz) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT padel_private.change_deadline(p_day,p_deadline); $$;
REVOKE ALL ON FUNCTION padel_private.delete_day(uuid),padel_private.change_deadline(uuid,timestamptz),public.delete_day(uuid),public.change_deadline(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION padel_private.delete_day(uuid),padel_private.change_deadline(uuid,timestamptz),public.delete_day(uuid),public.change_deadline(uuid,timestamptz) TO authenticated;
COMMIT;
BEGIN;
CREATE OR REPLACE FUNCTION padel_private.update_player_contact(p_player uuid,p_email text,p_phone text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN PERFORM padel_private.require_member(); UPDATE public.players SET email=p_email,phone=p_phone WHERE id=p_player; IF NOT FOUND THEN RAISE EXCEPTION 'Spiller findes ikke'; END IF; END; $$;
CREATE OR REPLACE FUNCTION padel_private.set_payment(p_day uuid,p_player uuid,p_amount numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN PERFORM padel_private.require_member(); PERFORM 1 FROM public.play_days WHERE id=p_day FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Spilledag findes ikke'; END IF; IF p_amount IS NULL THEN DELETE FROM public.payments WHERE day_id=p_day AND player_id=p_player; ELSE IF p_amount<=0 OR p_amount>100000 THEN RAISE EXCEPTION 'Ugyldigt beløb'; END IF; INSERT INTO public.payments(day_id,player_id,amount,paid_at) VALUES(p_day,p_player,p_amount,now()) ON CONFLICT(day_id,player_id) DO UPDATE SET amount=excluded.amount,paid_at=excluded.paid_at; END IF; END; $$;
CREATE OR REPLACE FUNCTION public.update_player_contact(p_player uuid,p_email text,p_phone text) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT padel_private.update_player_contact(p_player,p_email,p_phone); $$;
CREATE OR REPLACE FUNCTION public.set_payment(p_day uuid,p_player uuid,p_amount numeric) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT padel_private.set_payment(p_day,p_player,p_amount); $$;
REVOKE ALL ON FUNCTION padel_private.update_player_contact(uuid,text,text),padel_private.set_payment(uuid,uuid,numeric),public.update_player_contact(uuid,text,text),public.set_payment(uuid,uuid,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION padel_private.update_player_contact(uuid,text,text),padel_private.set_payment(uuid,uuid,numeric),public.update_player_contact(uuid,text,text),public.set_payment(uuid,uuid,numeric) TO authenticated;
COMMIT;
