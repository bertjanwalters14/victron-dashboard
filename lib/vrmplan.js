// Maakt van de VRM-reeksen een rij per uur: tot het lopende kwartier wat er echt gebeurde, vanaf dat kwartier de planning.
// (Voor verstreken kwartieren bewaart VRM oude verwachtingen; die meetellen maakte het lopende uur te hoog.)
// Teken zoals in VRM: alles van het net is negatief.
const UUR = 3600000;
const perUur = (reeks, som) => {
  const m = new Map();
  for (const [t, w] of reeks) {
    const u = Math.floor(t / UUR) * UUR;
    m.set(u, som ? (m.get(u) || 0) + w : w);
  }
  return m;
};

export function bouwUren(data, nu) {
  if (!data) return [];
  const nuUur = Math.floor(nu / UUR) * UUR;
  const nuKwartier = Math.floor(nu / 900000) * 900000;
  const f = Object.fromEntries(Object.entries(data.verwacht).map(([k, r]) => [k, perUur(r.filter(([t]) => t >= nuKwartier), true)]));
  const e = Object.fromEntries(Object.entries(data.echt).map(([k, r]) => [k, perUur(r.filter(([t]) => t < nuKwartier), true)]));
  const socPlan = perUur(data.socPlan);
  const socEcht = perUur(data.socEcht);
  // Alleen uren waarvoor er iets is: het verleden, en vooruit zo ver als VRM een netplan heeft.
  const uren = [...new Set([...e.Gc.keys(), ...e.Bc.keys(), ...f.net.keys()])].sort((a, b) => a - b);

  return uren.map((t) => {
    const toekomst = t >= nuUur;
    // Wat er echt gebeurde, plus (vanaf het lopende uur) de planning voor de rest.
    let [Pc, Pg, Pb, Bc, Bg, Gc, Gb] = ['Pc', 'Pg', 'Pb', 'Bc', 'Bg', 'Gc', 'Gb'].map((k) => e[k].get(t) || 0);
    if (toekomst) {
      const verbruik = (f.verbruik.get(t) || 0) / 1000;
      const zon = (f.zon.get(t) || 0) / 1000;
      const accu = (f.accu.get(t) || 0) / 1000;
      const laden = Math.max(accu, 0);
      const ontladen = Math.max(-accu, 0);
      const zonDirect = Math.min(zon, verbruik);
      const zonAccu = Math.min(zon - zonDirect, laden);
      const accuHuis = Math.min(ontladen, verbruik - zonDirect);
      Pc += zonDirect;
      Pb += zonAccu;
      Pg += zon - zonDirect - zonAccu;
      Gb += laden - zonAccu;
      Bc += accuHuis;
      Bg += ontladen - accuHuis;
      Gc += verbruik - zonDirect - accuHuis;
    }
    const r = (x) => Math.round(x * 100) / 100;
    return {
      t, toekomst,
      Pc: r(Pc), Pg: r(Pg), Pb: r(Pb), Bc: r(Bc), Bg: r(Bg), Gc: -r(Gc), Gb: -r(Gb),
      soc: t <= nuUur ? socEcht.get(t) ?? null : null,
      socPlan: toekomst ? socPlan.get(t) ?? null : t === nuUur - UUR ? socEcht.get(t) ?? null : null,
    };
  });
}
