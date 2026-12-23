import EssClient from './EssClient';
import { neon } from '@neondatabase/serverless';
import { parseSchedule } from '@/lib/schedule';
import { vandaagNl, planKeuze } from '@/lib/knoppen';
import { leesModules } from '@/lib/modules';
import { haalPrijzen } from '@/lib/prijzen';
import { haalVrmPlan } from '@/lib/vrm';
import { nlVandaagStr, nlDagVensterSec } from '@/lib/tijd';

// Altijd vers renderen: elke refresh leest direct de laatste stand uit de DB
// (voorkomt het "stale-while-revalidate"-effect waarbij je 2x moet verversen).
export const dynamic = 'force-dynamic';

export default async function EssPage() {
  let status: any = {};
  let forecast: any[] = [];
  let bijgewerkt: string | null = null;
  let balansOverslaan = false;
  let balansPlan = '';   // 'vandaag' | 'morgen' | ''
  let keepCharged = false;
  let verkoopPauze = false;
  let keepChargedSchedule = parseSchedule(null);
  let verkoopPauzeSchedule = parseSchedule(null);
  let reserveSoc = 25;
  let cellen: any = null;
  let modules = leesModules(null);
  // Prijzen en VRM-planning komen van buiten; een storing daar mag de pagina niet breken.
  const [prijzen, plan] = await Promise.all([
    haalPrijzen().catch((e) => { console.error('Prijzen:', e); return []; }),
    haalVrmPlan(nlDagVensterSec(nlVandaagStr()).start, Math.floor(Date.now() / 900000)).catch((e) => { console.error('VRM-planning:', e); return null; }),
  ]);

  try {
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`SELECT status, forecast, bijgewerkt, to_jsonb(ess_live)->'cellen' AS cellen FROM ess_live WHERE id = 1`;
    if (rows[0]) {
      status = rows[0].status || {};
      forecast = rows[0].forecast || [];
      bijgewerkt = rows[0].bijgewerkt as any;
      cellen = rows[0].cellen ?? null;
    }
    const inst = await sql`SELECT sleutel, waarde FROM instellingen WHERE sleutel IN (
      'balans_overslaan', 'balans_plan', 'keep_charged', 'verkoop_pauze', 'reserve_soc',
      'keep_charged_schedule', 'verkoop_pauze_schedule', 'modules'
    )`;
    const m: any = {};
    inst.forEach((r: any) => { m[r.sleutel] = r.waarde; });
    modules = leesModules(m['modules']);
    balansOverslaan = m['balans_overslaan'] === vandaagNl();
    balansPlan = planKeuze(m['balans_plan']);
    keepCharged = m['keep_charged'] === 'true';
    verkoopPauze = m['verkoop_pauze'] === 'true';
    keepChargedSchedule = parseSchedule(m['keep_charged_schedule']);
    verkoopPauzeSchedule = parseSchedule(m['verkoop_pauze_schedule']);
    const reserveSocRaw = Number(m['reserve_soc']);
    reserveSoc = (reserveSocRaw >= 10 && reserveSocRaw <= 40) ? reserveSocRaw : 25;
  } catch (e) {
    console.error('ESS live DB error:', e);
  }

  return <EssClient
    status={status} forecast={forecast} bijgewerkt={bijgewerkt} cellen={cellen}
    balansOverslaan={balansOverslaan} balansPlan={balansPlan} keepCharged={keepCharged} verkoopPauze={verkoopPauze}
    keepChargedSchedule={keepChargedSchedule} verkoopPauzeSchedule={verkoopPauzeSchedule}
    reserveSoc={reserveSoc}
    modules={modules} prijzen={prijzen} vrmPlan={plan} nu={Date.now()}
  />;
}
