import { nlVandaagStr, nlDagVensterSec } from './tijd';

// Uurprijzen van vandaag en (vanaf ongeveer 15:00) morgen. Zelfde opbouw als de sturing en /api/live:
// all-in = (kale marktprijs + opslag + energiebelasting) x btw. Teruglevering: t/m 31-12-2026 gelijk aan inkoop (salderen),
// daarna de kale marktprijs (dynamisch contract zonder terugleverkosten).
const allIn = (spot) => (spot + 0.0197 + 0.0916) * 1.21;

export async function haalPrijzen() {
  const vandaag = nlVandaagStr();
  const morgen = nlVandaagStr(new Date(nlDagVensterSec(vandaag).eind * 1000 + 3600000));
  const van = new Date(nlDagVensterSec(vandaag).start * 1000).toISOString();
  const tot = new Date(nlDagVensterSec(morgen).eind * 1000).toISOString();
  const res = await fetch(
    `https://api.energyzero.nl/v1/energyprices?fromDate=${van}&tillDate=${tot}&interval=4&usageType=1&inclBtw=false`,
    { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) throw new Error(`EnergyZero ${res.status}`);
  const rijen = (await res.json())?.Prices || [];
  return rijen.map((p) => {
    const t = new Date(p.readingDate);
    const datum = nlVandaagStr(t);
    const uur = t.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
    return { t: t.getTime(), dag: datum === vandaag ? 'vandaag' : datum === morgen ? 'morgen' : null, uur, koop: allIn(p.price), terug: datum < '2027-01-01' ? allIn(p.price) : p.price };
  }).filter((r) => r.dag);
}
