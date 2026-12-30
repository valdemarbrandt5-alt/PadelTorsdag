
import { createClient } from '@supabase/supabase-js';

const db = createClient(
  'https://rclqdfztpcvvmerqixqg.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

async function main() {
  const { data: players, error } = await db
    .from('players')
    .select('id, name, email, phone')
    .eq('fixed_member', true)
    .is('archived_at', null);

  if (error) throw error;

  const users = [];
  let page = 1;

  while (true) {
    const { data, error } =
      await db.auth.admin.listUsers({
        page,
        perPage: 100
      });

    if (error) throw error;

    users.push(...data.users);

    if (data.users.length < 100) break;
    page++;
  }

  for (const player of players) {
    const email = player.email?.trim().toLowerCase();
    const phone = (player.phone || '')
      .replace(/\D/g, '')
      .replace(/^45(?=\d{8}$)/, '');

    if (!email || phone.length !== 8) {
      console.log(`SPRINGER OVER: ${player.name}`);
      continue;
    }

    try {
      const { data: membership, error: memberError } =
        await db.from('memberships')
          .select('user_id')
          .eq('player_id', player.id)
          .maybeSingle();

      if (memberError) throw memberError;

      let user = users.find(
        u => u.email?.toLowerCase() === email
      );

      if (membership && membership.user_id !== user?.id) {
        throw new Error('Eksisterende profil har en anden konto');
      }

      if (user) {
        const { data: linked, error: linkError } =
          await db.from('memberships')
            .select('player_id')
            .eq('user_id', user.id)
            .maybeSingle();

        if (linkError) throw linkError;

        if (linked && linked.player_id !== player.id) {
          throw new Error('Kontoen tilhører en anden spiller');
        }

        const { error } =
          await db.auth.admin.updateUserById(user.id, {
            password: phone,
            email_confirm: true
          });

        if (error) throw error;
      } else {
        const { data, error } =
          await db.auth.admin.createUser({
            email,
            password: phone,
            email_confirm: true
          });

        if (error) throw error;
        user = data.user;
        users.push(user);
      }

      const { error: saveError } = await db
        .from('memberships')
        .upsert({
          user_id: user.id,
          player_id: player.id
        });

      if (saveError) throw saveError;

      console.log(`KLAR: ${player.name}`);
    } catch (error) {
      console.error(`FEJL: ${player.name}: ${error.message}`);
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
