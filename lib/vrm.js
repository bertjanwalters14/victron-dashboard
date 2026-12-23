import { unstable_cache } from 'next/cache';

// Het Minimum SOC van de ESS in VRM (code H4ms, "ESS Minimum SOC (unless grid fails)"). De sturing gebruikt het als vloer van de prognose: de accu ontlaadt daaronder nooit,
// het huis draait dan op het net. Het verandert zelden, dus een uur gecachet (één VRM-aanroep per uur, niet per minuut-poll van Node-RED).
// Een fout gooit door en wordt niet gecachet; de aanroeper vangt hem op (dan krijgt Node-RED null en geldt het gedrag zonder VRM-minimum).
export const VRM_MIN_TAG = 'vrm-min';

export const haalVrmMinSoc = unstable_cache(
  async () => {
    const site = process.env.VICTRON_SITE_ID;
    const token = process.env.VICTRON_API_TOKEN;
    if (!site || !token) return null;
    const res = await fetch(`https://vrmapi.victronenergy.com/v2/installations/${site}/diagnostics?count=1000`, {
      headers: { 'x-authorization': `Token ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`VRM diagnostics ${res.status}`);
    const records = (await res.json())?.records || [];
    const r = records.find((x) => x.code === 'H4ms');
    const v = r ? Number(r.rawValue) : NaN;
    return Number.isFinite(v) && v >= 0 && v <= 100 ? v : null;
  },
  ['vrm-min-soc'],
  { tags: [VRM_MIN_TAG], revalidate: 3600 }
);

// Dynamic ESS zoals VRM het zelf tekent: wat er echt gebeurde (uurtotalen en SOC) en wat VRM verwacht en van plan is.
// Alleen lezen. Het kwartier zit in de cachesleutel, dus hooguit een keer per kwartier drie VRM-aanroepen.
export const haalVrmPlan = unstable_cache(
  async (vanSec, _kwartier) => {
    const site = process.env.VICTRON_SITE_ID;
    const token = process.env.VICTRON_API_TOKEN;
    if (!site || !token) return null;
    const haal = async (q) => {
      const res = await fetch(`https://vrmapi.victronenergy.com/v2/installations/${site}/stats?${q}&start=${vanSec}&end=${vanSec + 2 * 86400}`, {
        headers: { 'x-authorization': `Token ${token}` },
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`VRM stats ${res.status}`);
      return (await res.json())?.records || {};
    };
    const [dess, kwh, soc] = await Promise.all([
      haal('type=dynamic_ess&interval=15mins'),
      haal('type=kwh&interval=15mins'),
      haal('type=custom&attributeCodes[]=SOC&interval=15mins'),
    ]);
    const reeks = (r) => (Array.isArray(r) ? r : []).map(([t, w]) => [t > 1e12 ? t : t * 1000, Number(w)]).filter(([, w]) => Number.isFinite(w));
    return {
      socPlan: reeks(dess.vrm_soc_plan),
      socEcht: reeks(soc.SOC),
      // Wh per kwartier; verbruik en zon staan er soms per uur in, optellen per uur klopt in beide gevallen
      verwacht: { verbruik: reeks(dess.vrm_consumption_fc), zon: reeks(dess.solar_yield_forecast), net: reeks(dess.vrm_to_grid_fc), accu: reeks(dess.vrm_to_battery_fc) },
      echt: Object.fromEntries(['Pc', 'Pg', 'Pb', 'Bc', 'Bg', 'Gc', 'Gb'].map((k) => [k, reeks(kwh[k])])),
    };
  },
  ['vrm-dess-plan'],
  { revalidate: 900 }
);
