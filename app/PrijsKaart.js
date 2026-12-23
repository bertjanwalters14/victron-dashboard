'use client';
import { useState } from 'react';
import { ComposedChart, Bar, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';

const euro = (v) => (v == null ? '—' : `€${Number(v).toFixed(2).replace('.', ',')}`);

// Kleur per uur op rangorde binnen de dag: de 8 goedkoopste uren groen, de 8 duurste rood. (Op de prijs zelf schalen maakte bijna de hele dag rood zodra er een uitschieter was.)
function kleur(prijs, gesorteerd) {
  if (prijs <= 0) return '#06b6d4';
  const n = gesorteerd.length;
  return prijs <= gesorteerd[Math.floor((n - 1) / 3)] ? '#22c55e' : prijs >= gesorteerd[Math.ceil(2 * (n - 1) / 3)] ? '#ef4444' : '#f59e0b';
}

function Tip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: 'var(--chart-tip-bg)', border: '1px solid var(--chart-tip-border)', borderRadius: 8, padding: '8px 11px', color: 'var(--chart-tip-text)', fontSize: 12, lineHeight: 1.5 }}>
      <div style={{ fontWeight: 'bold', fontSize: 13 }}>{d.uur}</div>
      <div>Inkoop: <b>{euro(d.koop)}</b></div>
      <div>Teruglevering: <b>{euro(d.terug)}</b></div>
    </div>
  );
}

function Cijfer({ label, waarde, sub, klasse }) {
  return (
    <div className="rounded-xl bg-gray-800/60 px-3.5 py-3">
      <div className="text-xs text-gray-400">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums ${klasse || ''}`}>{waarde}</div>
      {sub && <div className="text-xs text-gray-400">{sub}</div>}
    </div>
  );
}

export default function PrijsKaart({ prijzen, nu }) {
  const [dag, setDag] = useState('vandaag');
  const heeftMorgen = prijzen.some((p) => p.dag === 'morgen');
  const uren = prijzen.filter((p) => p.dag === dag);
  const huidig = prijzen.find((p) => nu >= p.t && nu < p.t + 3600000);
  const min = uren.length ? uren.reduce((a, b) => (b.koop < a.koop ? b : a)) : null;
  const max = uren.length ? uren.reduce((a, b) => (b.koop > a.koop ? b : a)) : null;
  const gem = uren.length ? uren.reduce((s, p) => s + p.koop, 0) / uren.length : null;
  const gesorteerd = uren.map((u) => u.koop).sort((a, b) => a - b);

  return (
    <section className="mb-3 rounded-2xl border border-gray-800 bg-gray-900/60 p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-gray-200">Stroomprijzen</h2>
        <div className="inline-flex gap-1 rounded-full bg-gray-800/80 p-1 text-sm">
          {[['vandaag', 'Vandaag'], ['morgen', 'Morgen']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => setDag(k)} disabled={k === 'morgen' && !heeftMorgen}
              title={k === 'morgen' && !heeftMorgen ? 'Komt rond 15:00' : undefined}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${dag === k ? 'bg-gray-600 text-gray-50' : 'text-gray-400 hover:text-gray-200'} ${k === 'morgen' && !heeftMorgen ? 'cursor-not-allowed opacity-40' : ''}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {!uren.length ? <p className="text-sm text-gray-400">De prijzen konden niet worden opgehaald.</p> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Cijfer label="Nu" waarde={euro(huidig?.koop)} sub={huidig ? `teruglevering ${euro(huidig.terug)}` : null} />
            <Cijfer label="Goedkoopst" waarde={euro(min.koop)} sub={`om ${min.uur}`} klasse="text-green-400" />
            <Cijfer label="Duurst" waarde={euro(max.koop)} sub={`om ${max.uur}`} klasse="text-red-400" />
            <Cijfer label="Gemiddeld" waarde={euro(gem)} sub={dag} />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={uren} margin={{ top: 16, right: 5, left: -10, bottom: 5 }} barCategoryGap="18%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis dataKey="uur" tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} interval="preserveStartEnd" minTickGap={16} />
              <YAxis yAxisId="prijs" tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickFormatter={(v) => v.toFixed(2).replace('.', ',')} />
              <Tooltip content={<Tip />} cursor={{ fill: 'rgba(255,255,255,0.06)' }} />
              {dag === 'vandaag' && huidig && (
                <ReferenceLine yAxisId="prijs" x={huidig.uur} stroke="var(--chart-ref)" strokeDasharray="4 3" strokeOpacity={0.7}
                  label={{ value: '▼ nu', position: 'top', fill: 'var(--chart-ref)', fontSize: 11 }} />
              )}
              <Bar yAxisId="prijs" dataKey="koop" maxBarSize={22} radius={[3, 3, 0, 0]}>
                {uren.map((u) => (
                  <Cell key={u.t} fill={kleur(u.koop, gesorteerd)} fillOpacity={huidig && u.t + 3600000 <= nu ? 0.45 : 0.95} />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
          <p className="mt-2 text-xs text-gray-500">
            Inkoop all-in per uur: <span style={{ color: '#22c55e' }}>■</span> goedkoop · <span style={{ color: '#f59e0b' }}>■</span> gemiddeld · <span style={{ color: '#ef4444' }}>■</span> duur
          </p>
        </>
      )}
    </section>
  );
}
