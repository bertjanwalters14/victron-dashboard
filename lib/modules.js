// De onderdelen van de livepagina die je zelf aan of uit kunt zetten en in een eigen volgorde kunt schuiven. De keuze staat in `instellingen` (sleutel 'modules'),
// dus telefoon en computer tonen hetzelfde. Een onbekende of ontbrekende waarde valt terug op de standaard.
export const MODULES = [
  { id: 'accu', naam: 'Accu', uitleg: 'Laadniveau, prijs nu en de cellen', standaard: true },
  { id: 'prijzen', naam: 'Stroomprijzen', uitleg: 'Vandaag en morgen, per uur', standaard: true },
  { id: 'weer', naam: 'Weer en zon', uitleg: 'Verwachte zon en temperatuur', standaard: true },
  { id: 'energie', naam: 'Energiestromen', uitleg: 'Wat accu, zon en net echt deden', standaard: true },
  // `bij`: geen eigen blok maar een optie binnen een ander onderdeel (schuift daarmee mee)
  { id: 'vrmplan', naam: 'Planning van VRM', uitleg: 'Verwachting en accu-doel in de energiestromen', standaard: true, bij: 'energie' },
  { id: 'sturing', naam: 'Knoppen eigen sturing', uitleg: 'Werken alleen als onze logica stuurt, niet bij DESS', standaard: false },
  { id: 'voorspelling', naam: 'Voorspelling eigen sturing', uitleg: 'Wat onze logica zou doen (schaduw)', standaard: false },
];

export function leesModules(ruw) {
  let opgeslagen = {};
  try { opgeslagen = JSON.parse(ruw || '{}') || {}; } catch {}
  const blokken = MODULES.filter((m) => !m.bij).map((m) => m.id);
  // Opgeslagen volgorde, zonder onbekende of dubbele namen; een nieuw onderdeel komt achteraan.
  const bewaard = [...new Set(Array.isArray(opgeslagen.volgorde) ? opgeslagen.volgorde : [])].filter((id) => blokken.includes(id));
  return {
    ...Object.fromEntries(MODULES.map((m) => [m.id, typeof opgeslagen[m.id] === 'boolean' ? opgeslagen[m.id] : m.standaard])),
    volgorde: [...bewaard, ...blokken.filter((id) => !bewaard.includes(id))],
  };
}
