'use client';
import { useState } from 'react';
import TabBar from './TabBar';

const VOORSCHOT_PER_MAAND = 15;

// Maanden van vóór de Victron-installatie (4 april 2026) -- geen VRM-data, dus overgenomen uit
// de ANWB-app zelf (screenshot van de gebruiker). "Werkelijk" daar is de netto energiekosten die
// maand (positief = kosten, negatief = credit) -- exact hetzelfde begrip als netto_kosten hieronder;
// bevestigd doordat de overlappende maanden (april-september) op een paar euro na overeenkomen met
// de VRM-berekening. Volledige kalendermaanden, dus het volle voorschot, geen pro-rata nodig.
const HANDMATIGE_MAANDEN = [
  // Contractjaar 9 nov 2024 -- 9 nov 2025. Maandcijfers uit de ANWB-app; die tellen NIET precies op
  // tot het bedrag van de echte jaarafrekening (factuur 300007999, zie WERKELIJKE_EINDSTAND) -- een
  // verschil van ~€196,53 dat niet aan één specifieke maand toe te wijzen is (bevestigd: gebruiker
  // haalde alle 12 maanden uit dezelfde app-weergave). Daarom is de eindstand van déze cyclus
  // hieronder overschreven met het echte factuurbedrag; de maandrijen tonen alleen het patroon.
  { jaar: 2024, maandIdx: 10, nettoKosten: 119.30 }, // november
  { jaar: 2024, maandIdx: 11, nettoKosten: 180.88 }, // december
  { jaar: 2025, maandIdx: 0, nettoKosten: 225 },  // januari
  { jaar: 2025, maandIdx: 1, nettoKosten: 145 },  // februari
  { jaar: 2025, maandIdx: 2, nettoKosten: -71 },  // maart
  { jaar: 2025, maandIdx: 3, nettoKosten: -89 },  // april
  { jaar: 2025, maandIdx: 4, nettoKosten: -116 }, // mei
  { jaar: 2025, maandIdx: 5, nettoKosten: -94 },  // juni
  { jaar: 2025, maandIdx: 6, nettoKosten: -105 }, // juli
  { jaar: 2025, maandIdx: 7, nettoKosten: -126 }, // augustus
  { jaar: 2025, maandIdx: 8, nettoKosten: -81 },  // september
  { jaar: 2025, maandIdx: 9, nettoKosten: 4 },    // oktober
  // Contractjaar 9 nov 2025 -- 9 nov 2026 (lopend).
  { jaar: 2025, maandIdx: 10, nettoKosten: 76.65 },   // november
  { jaar: 2025, maandIdx: 11, nettoKosten: 144.77 },  // december
  { jaar: 2026, maandIdx: 0,  nettoKosten: 239.51 },  // januari
  { jaar: 2026, maandIdx: 1,  nettoKosten: 146.83 },  // februari
  { jaar: 2026, maandIdx: 2,  nettoKosten: -7.24 },   // maart
].map(m => ({
  ...m,
  key: `${m.jaar}-${String(m.maandIdx + 1).padStart(2, '0')}`,
  voorschot: VOORSCHOT_PER_MAAND,
  dagen: null,
  bron: 'anwb',
  // Optioneel in te vullen uit de ANWB-app of de jaarafrekening: dan verschijnt ook voor deze maand
  // de eigen prijs per kWh. verbruikKwh = verbruik, importKwh = uit het net afgenomen,
  // inkoopKosten = wat die afname kostte (EUR). Leeg laten = "–" in het overzicht.
  verbruikKwh: m.verbruikKwh ?? null,
  importKwh: m.importKwh ?? null,
  inkoopKosten: m.inkoopKosten ?? null,
}));

// Contractjaar loopt niet met het kalenderjaar mee maar met de ingangsdatum: 9 november.
// Elke 9e november begint een nieuwe cyclus (net als ANWB's eigen jaarafrekening).
const ANKER_JAAR = 2025, ANKER_MAAND = 10; // november = index 10

// Officiële, definitieve eindstand per afgesloten cyclus-index (uit de echte jaarafrekening-factuur),
// waar bekend. Deze heeft voorrang op de opgetelde maandcijfers -- die zijn immers een app-weergave
// die niet gegarandeerd precies aansluit (zie toelichting bij HANDMATIGE_MAANDEN).
const WERKELIJKE_EINDSTAND = {
  '-1': 8.71, // 9 nov 2024 -- 9 nov 2025, factuur 300007999: €8,71 te betalen
};

// Gemiddelde ALL-IN marktprijs per maand (EUR/kWh, ongewogen over alle uren; kale EnergyZero-prijs
// + opslag/energiebelasting/btw volgens de ANWB-opbouw, zelfde formule als /api/sync). Referentie
// om de eigen inkoopprijs aan te toetsen en om een maand met dezelfde maand vorig jaar te vergelijken.
// Eenmalig opgehaald (7 dec 2026). VRM-maanden gebruiken waar mogelijk de dagwaarden uit de database
// (kolom markt_gem), dit is de terugval en de bron voor de maanden van vóór de VRM-installatie.
// '2024-11' = 9 t/m 30 november (contractjaar begint op de 9e); '-a' = 1 t/m 8, '-b' = vanaf 9 november.
const MARKT_GEM = {
  '2024-11': 0.2657, '2024-12': 0.2653,
  '2025-01': 0.2759, '2025-02': 0.2869, '2025-03': 0.2457, '2025-04': 0.2253, '2025-05': 0.2124, '2025-06': 0.2166,
  '2025-07': 0.2406, '2025-08': 0.2249, '2025-09': 0.2286, '2025-10': 0.2343, '2025-11': 0.2481, '2025-11-a': 0.2335, '2025-11-b': 0.2534,
  '2025-12': 0.2407,
  '2026-01': 0.2649, '2026-02': 0.2472, '2026-03': 0.2544, '2026-04': 0.2371, '2026-05': 0.2496, '2026-06': 0.268,
  '2026-07': 0.2629, '2026-08': 0.2865, '2026-09': 0.3189, '2026-10': 0.3427, '2026-11': 0.4172, '2026-11-a': 0.4404, '2026-11-b': 0.4088,
};

// Zelfde maand een jaar eerder (voor de vergelijking). '2026-11-b' -> '2025-11-b'.
function vorigJaarKey(key) {
  return `${parseInt(key.slice(0, 4), 10) - 1}${key.slice(4)}`;
}

function daysInMonth(jaar, maandIdx) {
  return new Date(jaar, maandIdx + 1, 0).getDate();
}

// Vaste namenlijst i.p.v. toLocaleDateString('nl-NL', ...): die laatste kan op de Vercel-server
// (mogelijk beperkte ICU-locale-data) iets anders uitvoeren dan in de browser, wat een React
// hydration-mismatch gaf (error #418) en daarmee de uitklap-knoppen liet doodvallen.
const MAAND_NAMEN = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];

function maandNaam(jaar, maandIdx) {
  return `${MAAND_NAMEN[maandIdx]} ${jaar}`;
}

function contractCyclus(jaar, maandIdx) {
  const maandenSindsAnker = (jaar - ANKER_JAAR) * 12 + (maandIdx - ANKER_MAAND);
  return Math.floor(maandenSindsAnker / 12);
}

// Een nieuwe cyclus begint op 9 november, niet op de 1e van de maand: 1 t/m 8 november horen nog bij het vorige contractjaar.
function cyclusVanDag(jaar, maandIdx, dag) {
  const nieuwJaarGestart = maandIdx > ANKER_MAAND || (maandIdx === ANKER_MAAND && dag >= 9);
  return nieuwJaarGestart ? jaar - ANKER_JAAR : jaar - ANKER_JAAR - 1;
}

function cyclusLabel(cyclusIdx) {
  const startJaar = ANKER_JAAR + cyclusIdx;
  const eindJaar = startJaar + 1;
  return `9 nov ${startJaar} – 8 nov ${eindJaar}`;
}

// Groepeert de dagrijen per kalendermaand en rekent per dag een evenredig deel van het
// vaste voorschot toe -- zo klopt ook de eerste (installatie-)maand en de lopende maand,
// zonder aparte pro-rata-uitzonderingen nodig te hebben.
function berekenMaanden(data) {
  const perMaand = new Map();
  for (const r of data) {
    if (r.netto_kosten == null) continue; // dagen van vóór deze tracking bestond
    const d = new Date(r.datum + 'T12:00:00');
    // November wordt gesplitst op de 9e (contractjaar-wissel); alle andere maanden zijn één rij.
    const splits = d.getMonth() === ANKER_MAAND;
    const voorDeNegende = d.getDate() < 9;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}${splits ? (voorDeNegende ? '-a' : '-b') : ''}`;
    if (!perMaand.has(key)) {
      perMaand.set(key, {
        key, jaar: d.getFullYear(), maandIdx: d.getMonth(),
        cyclus: cyclusVanDag(d.getFullYear(), d.getMonth(), d.getDate()),
        deel: splits ? (voorDeNegende ? '1 t/m 8 nov' : 'vanaf 9 nov') : null,
        nettoKosten: 0, voorschot: 0, dagen: 0,
        verbruikKwh: 0, importKwh: 0, inkoopKosten: 0, importKwhMetInkoop: 0, marktSom: 0, marktDagen: 0,
        perDag: [],
      });
    }
    const m = perMaand.get(key);
    m.verbruikKwh += parseFloat(r.verbruik_kwh) || 0;
    // Inkoop per kWh alleen over dagen waarvan inkoop_kosten bekend is (oudere dagen krijgen het na een backfill).
    if (r.inkoop_kosten != null) {
      m.inkoopKosten += parseFloat(r.inkoop_kosten);
      m.importKwhMetInkoop += parseFloat(r.net_import_kwh) || 0;
    }
    m.importKwh += parseFloat(r.net_import_kwh) || 0;
    if (r.markt_gem != null) { m.marktSom += parseFloat(r.markt_gem); m.marktDagen += 1; }
    m.nettoKosten += parseFloat(r.netto_kosten);
    const dagVoorschot = VOORSCHOT_PER_MAAND / daysInMonth(d.getFullYear(), d.getMonth());
    m.voorschot += dagVoorschot;
    m.perDag.push({ datum: r.datum, kosten: parseFloat(r.netto_kosten), voorschot: dagVoorschot });
    m.dagen += 1;
    m.bron = 'vrm';
  }
  return [...perMaand.values(), ...HANDMATIGE_MAANDEN].sort((a, b) => a.key.localeCompare(b.key));
}

// Groepeert de maanden per contractjaar-cyclus en houdt het cumulatieve saldo per cyclus
// bij (begint dus opnieuw bij 0 zodra een nieuwe cyclus start op 9 november).
function berekenCycli(maanden) {
  const perCyclus = new Map();
  for (const m of maanden) {
    const idx = m.cyclus ?? contractCyclus(m.jaar, m.maandIdx);
    if (!perCyclus.has(idx)) perCyclus.set(idx, { idx, label: cyclusLabel(idx), maanden: [] });
    perCyclus.get(idx).maanden.push(m);
  }
  return [...perCyclus.values()]
    .sort((a, b) => b.idx - a.idx) // meest recente cyclus eerst
    .map(c => {
      let cumulatief = 0;
      const maandenMetSaldo = c.maanden.map(m => {
        const saldo = m.nettoKosten - m.voorschot; // negatief = je krijgt terug, positief = je betaalt bij
        cumulatief += saldo;
        return { ...m, saldo, cumulatief };
      });
      const officieel = WERKELIJKE_EINDSTAND[String(c.idx)];
      return {
        ...c,
        maanden: maandenMetSaldo,
        totaal: officieel ?? cumulatief,
        berekendTotaal: cumulatief,
        isOfficieel: officieel != null,
      };
    });
}

// Prijzen per kWh voor één maandrij. Alles null als het niet te berekenen is (dan toont de tabel "–").
//  inkoop = wat je gemiddeld betaalde per kWh die je uit het net haalde (inkoopkosten / afname): hoe slim je koopt
//  netto = wat een verbruikte kWh echt kostte: netto kosten (na teruglevering) gedeeld door het verbruik; in de zomer laag of negatief door zon
//  markt = gemiddelde all-in uurprijs van die maand; vorig = dezelfde maand een jaar eerder
function prijzenPerKwh(m) {
  const afname = m.importKwhMetInkoop != null ? m.importKwhMetInkoop : m.importKwh;
  const inkoop = m.inkoopKosten != null && m.inkoopKosten !== 0 && afname > 0 ? m.inkoopKosten / afname : null;
  const netto = m.verbruikKwh > 0 ? m.nettoKosten / m.verbruikKwh : null;
  const markt = m.marktDagen > 0 ? m.marktSom / m.marktDagen : (MARKT_GEM[m.key] ?? null);
  const vorig = MARKT_GEM[vorigJaarKey(m.key)] ?? null;
  return { inkoop, netto, markt, vorig };
}

const eur3 = (x) => (x == null ? '–' : `€${x.toFixed(3).replace('.', ',')}`);

function PrijsTabel({ maanden }) {
  const rijen = maanden.map(m => ({ m, ...prijzenPerKwh(m) }));
  if (!rijen.some(r => r.inkoop != null || r.netto != null || r.markt != null)) return null;
  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden mt-3">
      <p className="text-gray-300 text-sm font-medium px-3 pt-3 sm:px-4">Prijs per kWh</p>
      <table className="w-full text-xs sm:text-sm">
        <thead>
          <tr className="text-gray-400 text-[11px] sm:text-xs border-b border-gray-700">
            <th className="text-left font-normal p-2 sm:p-3">Maand</th>
            <th className="text-right font-normal p-2 sm:p-3" title="Uit het net gehaald: inkoopkosten gedeeld door de afgenomen kWh">Inkoop</th>
            <th className="text-right font-normal p-2 sm:p-3" title="Netto kosten (na teruglevering) gedeeld door je verbruik">Netto/verbruik</th>
            <th className="text-right font-normal p-2 sm:p-3" title="Gemiddelde all-in uurprijs van de maand">Markt</th>
            <th className="text-right font-normal p-2 sm:p-3 hidden sm:table-cell" title="Markt tegenover dezelfde maand een jaar eerder">Markt vs vorig jaar</th>
          </tr>
        </thead>
        <tbody>
          {rijen.map(({ m, inkoop, netto, markt, vorig }) => {
            const verschil = markt != null && vorig != null ? (markt / vorig - 1) * 100 : null;
            return (
              <tr key={m.key} className="border-b border-gray-700/50 last:border-0">
                <td className="p-2 sm:p-3 capitalize">
                  {maandNaam(m.jaar, m.maandIdx)}
                  {m.deel && <span className="text-gray-500 text-[10px] sm:text-xs ml-1 whitespace-nowrap normal-case">({m.deel})</span>}
                </td>
                <td className="p-2 sm:p-3 text-right text-gray-300 whitespace-nowrap">{eur3(inkoop)}</td>
                <td className="p-2 sm:p-3 text-right text-gray-300 whitespace-nowrap">{eur3(netto)}</td>
                <td className="p-2 sm:p-3 text-right text-gray-300 whitespace-nowrap">{eur3(markt)}</td>
                <td className={`hidden sm:table-cell p-2 sm:p-3 text-right whitespace-nowrap ${verschil == null ? 'text-gray-500' : verschil > 0 ? 'text-red-400' : 'text-green-400'}`}>
                  {verschil == null ? '–' : `${verschil > 0 ? '+' : ''}${verschil.toFixed(0)}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-gray-500 text-[11px] sm:text-xs px-3 pb-3 sm:px-4">
        Inkoop = wat een kWh uit het net je kostte: laat zien of je in goedkope uren koopt.
        Netto/verbruik = wat een verbruikte kWh je echt kostte: inkoop min teruglevering, gedeeld door je verbruik.
        Markt = gemiddelde all-in uurprijs van de maand (ongewogen). Ligt netto onder de markt, dan scheelt dat door
        je zon, accu en teruglevering. Een streepje betekent geen kWh-gegevens voor die maand.
      </p>
    </div>
  );
}

const dagNaam = (datum) => new Date(datum + 'T12:00:00').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
const bedrag = (x) => `${x > 0 ? '+' : ''}€${x.toFixed(2)}`;

// Eén maand in de kostentabel. Tik erop voor wat elke dag erbij kwam (nieuwste bovenaan). De lopende maand staat open.
// Maanden die uit de ANWB-app zijn overgenomen hebben geen dagen en zijn niet uit te klappen.
function MaandRijen({ r, standaardOpen }) {
  const dagen = [...(r.perDag || [])].sort((a, b) => b.datum.localeCompare(a.datum));
  const [open, setOpen] = useState(standaardOpen);
  const kan = dagen.length > 0;
  return (
    <>
      <tr className={`border-b border-gray-700/50 last:border-0 ${kan ? 'cursor-pointer' : ''}`} onClick={kan ? () => setOpen(!open) : undefined}>
        <td className="p-2 sm:p-3 capitalize">
          {kan && (
            <button type="button" aria-expanded={open} aria-label={`Dagen van ${maandNaam(r.jaar, r.maandIdx)}`}
              className={`mr-1.5 inline-block text-gray-500 text-[10px] transition-transform ${open ? 'rotate-90' : ''}`}>▶</button>
          )}
          {maandNaam(r.jaar, r.maandIdx)}
          {r.deel && <span className="text-gray-500 text-[10px] sm:text-xs ml-1 sm:ml-2 whitespace-nowrap normal-case">({r.deel})</span>}
          {r.bron === 'anwb' && <span className="text-gray-600 text-[10px] sm:text-xs ml-1 sm:ml-2 whitespace-nowrap" title="Overgenomen uit de ANWB-app, geen VRM-data beschikbaar">(ANWB)</span>}
        </td>
        <td className="p-2 sm:p-3 text-right text-gray-300 whitespace-nowrap">€{r.nettoKosten.toFixed(2)}</td>
        <td className="p-2 sm:p-3 text-right text-gray-300 whitespace-nowrap hidden sm:table-cell">€{r.voorschot.toFixed(2)}</td>
        <td className={`p-2 sm:p-3 text-right font-medium whitespace-nowrap ${r.saldo <= 0 ? 'text-green-400' : 'text-red-400'}`}>{bedrag(r.saldo)}</td>
      </tr>
      {open && dagen.map(d => (
        <tr key={d.datum} className="border-b border-gray-700/30 text-gray-400">
          <td className="py-1.5 pr-2 pl-7 sm:pl-9">{dagNaam(d.datum)}</td>
          <td className="py-1.5 px-2 sm:px-3 text-right whitespace-nowrap">€{d.kosten.toFixed(2)}</td>
          <td className="py-1.5 px-2 sm:px-3 text-right whitespace-nowrap hidden sm:table-cell">€{d.voorschot.toFixed(2)}</td>
          <td className={`py-1.5 px-2 sm:px-3 text-right whitespace-nowrap ${d.kosten - d.voorschot <= 0 ? 'text-green-400' : 'text-red-400'}`}>{bedrag(d.kosten - d.voorschot)}</td>
        </tr>
      ))}
    </>
  );
}

function CyclusSectie({ cyclus, isHuidig }) {
  const [open, setOpen] = useState(isHuidig); // lopend jaar staat open, afgesloten jaren dicht

  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen(!open)}
        className="w-full text-left bg-gray-800 rounded-xl p-5 hover:bg-gray-700 transition-colors"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-gray-400 text-xs mb-1 flex items-center gap-2">
              <span className={`inline-block transition-transform ${open ? 'rotate-90' : ''}`}>▶</span>
              Contractjaar {cyclus.label}{isHuidig && <span className="text-gray-500"> (lopend)</span>}
            </p>
            <p className={`text-3xl md:text-4xl font-bold ${cyclus.totaal <= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {cyclus.totaal > 0 ? '+' : ''}€{cyclus.totaal.toFixed(2)}
            </p>
            {cyclus.isOfficieel && <p className="text-gray-500 text-xs mt-0.5">Officiële jaarafrekening van ANWB</p>}
          </div>
        </div>
        {isHuidig && (
          <p className="text-gray-500 text-xs mt-2">
            Werkelijke kosten min betaald voorschot — negatief (groen) is wat je terugkrijgt,
            positief (rood) is wat je bijbetaalt. Eigen, consistente boekhouding, geen voorspelling
            van ANWB's exacte eindafrekening: die kan extra correcties bevatten (bv.
            energiebelasting-vermindering) die hier niet in zitten.
          </p>
        )}
        {cyclus.isOfficieel && Math.abs(cyclus.berekendTotaal - cyclus.totaal) > 0.5 && (
          <p className="text-gray-500 text-xs mt-2">
            De losse maandcijfers hieronder (uit de ANWB-app) tellen zelf op tot €{cyclus.berekendTotaal.toFixed(2)}
            {' '}— een verschil van €{Math.abs(cyclus.berekendTotaal - cyclus.totaal).toFixed(2)} met de officiële
            afrekening dat niet aan één maand toe te wijzen is. Het bedrag hierboven is het echte, betaalde bedrag;
            de tabel toont alleen het maandpatroon.
          </p>
        )}
      </button>

      {open && (
        <div className="bg-gray-800 rounded-xl overflow-hidden mt-3">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="text-gray-400 text-[11px] sm:text-xs border-b border-gray-700">
                <th className="text-left font-normal p-2 sm:p-3">Maand</th>
                <th className="text-right font-normal p-2 sm:p-3">Kosten</th>
                <th className="text-right font-normal p-2 sm:p-3 hidden sm:table-cell">Voorschot</th>
                <th className="text-right font-normal p-2 sm:p-3">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {cyclus.maanden.map((r, n) => <MaandRijen key={r.key} r={r} standaardOpen={isHuidig && n === cyclus.maanden.length - 1} />)}
            </tbody>
          </table>
        </div>
      )}
      {open && <PrijsTabel maanden={cyclus.maanden} />}
    </div>
  );
}

export default function JaaroverzichtClient({ data }) {
  const maanden = berekenMaanden(data);
  const cycli = berekenCycli(maanden);

  return (
    <main className="min-h-screen bg-gray-950 text-gray-50">
      <div className="max-w-5xl mx-auto px-4 py-5 md:py-8">
        <TabBar />
        <div className="max-w-3xl">
        <h1 className="text-2xl md:text-3xl font-bold mb-6">Jaaroverzicht</h1>

        {cycli.length === 0 && (
          <div className="bg-gray-800 rounded-xl p-6 text-center text-gray-500">Nog geen data beschikbaar</div>
        )}
        {cycli.map((c, i) => <CyclusSectie key={c.idx} cyclus={c} isHuidig={i === 0} />)}

        <p className="text-center text-gray-600 text-xs mt-2">
          Werkelijke kosten = echt verbruik/teruglevering × echte EnergyZero-uurprijzen, all-in.
          Voorschot = €{VOORSCHOT_PER_MAAND}/maand, evenredig verdeeld over de dagen met data.
          Contractjaar loopt van 9 november t/m 8 november, gelijk aan de ANWB-jaarafrekening.
        </p>
        </div>
      </div>
    </main>
  );
}
