'use server';

import { neon } from '@neondatabase/serverless';
import { revalidatePath, updateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { sessieTokenOk, SESSIE_COOKIE } from '@/lib/auth';
import { vandaagNl, morgenNl } from '@/lib/knoppen';
import { leesModules } from '@/lib/modules';

// Elke actie is een openbaar POST-eindpunt, dus controleert zelf de sessie (de proxy doet dat ook, dit is de tweede slot).
async function vereisInlog() {
  const token = (await cookies()).get(SESSIE_COOKIE)?.value;
  if (!(await sessieTokenOk(token))) throw new Error('Niet ingelogd');
}

// Elke wijziging aan een knop, schema of de slider vraagt ook meteen om een verse status: dit zet het push-token
// (zie vraagPush hieronder) zodat Node-RED binnen ~een minuut pusht en het dashboard vanzelf bijwerkt, zonder dat
// je op "Ververs nu" hoeft te klikken. Bij de elk-minuut-poll van Node-RED (zie lib/knoppen.js) is dat goedkoop.
async function markeerPush(sql) {
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('push_nu', ${String(Date.now())}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
}

// Server action: zet "laden uit net" aan/uit. Draait server-side (geen secret in de client nodig).
export async function setLaadVanNet(aan) {
  await vereisInlog();
  const sql = neon(process.env.DATABASE_URL);
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('laad_van_net', ${aan ? 'true' : 'false'}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return aan;
}

// Server action: sla het balanceren van VANDAAG over (balansdag, balanskoop, hold, doorladen en forceer-balans). We bewaren de DATUM
// waarvoor het geldt in plaats van een aan/uit-waarde: /api/laadvannet geeft alleen voor die dag true door, dus het vervalt vanzelf om middernacht.
// Overslaan wint van plannen: staat er een plan voor vandaag, dan wordt dat hier gewist (anders zou de knop iets tonen wat de sturing negeert).
export async function setBalansOverslaan(aan) {
  await vereisInlog();
  const sql = neon(process.env.DATABASE_URL);
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('balans_overslaan', ${aan ? vandaagNl() : ''}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  if (aan) {
    await sql`UPDATE instellingen SET waarde = '', bijgewerkt = NOW() WHERE sleutel = 'balans_plan' AND waarde = ${vandaagNl()}`;
  }
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return aan;
}

// Server action: plan een balansdag voor vandaag of morgen ('vandaag' | 'morgen' | 'geen'). We bewaren de DATUM (zoals bij overslaan):
// /api/laadvannet geeft alleen op die dag balansPlan: true door, dus het vervalt vanzelf om middernacht. De sturing maakt van die dag een
// balansdag (goedkoopste zonuren, hold, doorladen) en slaat daarbij de spreadgrens over. Vandaag plannen kan niet zolang "Balanceren
// overslaan" voor vandaag aan staat (dat wint in de sturing).
export async function setBalansPlan(keuze) {
  await vereisInlog();
  if (!['vandaag', 'morgen', 'geen'].includes(keuze)) throw new Error('Onbekende keuze: ' + keuze);
  const sql = neon(process.env.DATABASE_URL);
  if (keuze === 'vandaag') {
    const rij = await sql`SELECT waarde FROM instellingen WHERE sleutel = 'balans_overslaan'`;
    if (rij[0]?.waarde === vandaagNl()) throw new Error('Zet "Balanceren overslaan" eerst uit');
  }
  const datum = keuze === 'vandaag' ? vandaagNl() : keuze === 'morgen' ? morgenNl() : '';
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('balans_plan', ${datum}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return keuze;
}

// Server action: zet "accu altijd vol houden" aan/uit.
export async function setKeepCharged(aan) {
  await vereisInlog();
  const sql = neon(process.env.DATABASE_URL);
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('keep_charged', ${aan ? 'true' : 'false'}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return aan;
}

// Server action: pauzeert alleen VERKOPEN (verder alles normaal, geen geforceerd laden).
export async function setVerkoopPauze(aan) {
  await vereisInlog();
  const sql = neon(process.env.DATABASE_URL);
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('verkoop_pauze', ${aan ? 'true' : 'false'}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return aan;
}

// Server action: stelt de verkoop-bodem in (RESERVE_SOC in ess_logic.js, standaard 25%). Lager tijdens
// bv. vakantie: minder huisverbruik nodig als nachtbuffer, dus mag verder doorverkopen. Geklemd 10-40
// (zelfde grenzen als de UI-slider en de fallback in ess_logic.js) zodat een rare waarde nooit doorkomt.
export async function setReserveSoc(pct) {
  await vereisInlog();
  const sql = neon(process.env.DATABASE_URL);
  const v = Math.max(10, Math.min(40, Math.round(Number(pct)) || 25));
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('reserve_soc', ${String(v)}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return v;
}

// Server action: slaat een tijdschema op voor één van de drie knoppen. Het schema kan de
// knop alleen tijdelijk AANzetten binnen [start, end) -- buiten dat venster geldt de
// handmatige stand gewoon (zie lib/schedule.js voor de logica die dit toepast).
const SCHEMA_SLEUTELS = ['laad_van_net', 'keep_charged', 'verkoop_pauze'];
export async function setSchedule(key, { enabled, start, end }) {
  await vereisInlog();
  if (!SCHEMA_SLEUTELS.includes(key)) throw new Error('Onbekende schema-sleutel: ' + key);
  const sql = neon(process.env.DATABASE_URL);
  const config = JSON.stringify({ enabled: !!enabled, start: start || '12:00', end: end || '18:00' });
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES (${key + '_schedule'}, ${config}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  await markeerPush(sql);
  revalidatePath('/ess');
  updateTag('knoppen');   // de gecachte knopstanden voor /api/laadvannet (Node-RED) direct verversen
  return { enabled: !!enabled, start: start || '12:00', end: end || '18:00' };
}

// Server action: vraag Node-RED om nu de status naar Vercel te pushen (de 'Ververs nu'-knop). Het token wijzigt;
// Node-RED haalt /api/laadvannet elke minuut op, ziet het nieuwe token en pusht dan meteen (zie victron_ess_laadknop.json).
export async function vraagPush() {
  await vereisInlog();
  const token = String(Date.now());
  const sql = neon(process.env.DATABASE_URL);
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('push_nu', ${token}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  updateTag('knoppen');
  return Number(token);
}

// Server action: welke onderdelen van de livepagina zichtbaar zijn. Alleen weergave: geen push, raakt de sturing niet.
export async function setModules(keuze) {
  await vereisInlog();
  const sql = neon(process.env.DATABASE_URL);
  await sql`
    INSERT INTO instellingen (sleutel, waarde, bijgewerkt)
    VALUES ('modules', ${JSON.stringify(leesModules(JSON.stringify(keuze)))}, NOW())
    ON CONFLICT (sleutel) DO UPDATE SET
      waarde = EXCLUDED.waarde, bijgewerkt = EXCLUDED.bijgewerkt
  `;
  revalidatePath('/');
}
