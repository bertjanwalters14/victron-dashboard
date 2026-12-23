'use client';
import { useState } from 'react';
import { MODULES } from '@/lib/modules';

function Schakelaar({ module, aan, onWissel }) {
  return (
    <button type="button" role="switch" aria-checked={aan} onClick={() => onWissel(module.id)}
      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
      <span>
        <span className="block text-sm font-semibold">{module.naam}</span>
        <span className="block text-xs text-gray-400">{module.uitleg}</span>
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full ${aan ? 'bg-green-600' : 'bg-gray-700'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${aan ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

const Pijl = ({ label, onClick, uit, children }) => (
  <button type="button" onClick={onClick} disabled={uit} aria-label={label} title={label}
    className="flex h-7 w-9 items-center justify-center rounded-lg bg-gray-700 text-xs text-gray-200 hover:bg-gray-600 disabled:opacity-30">
    {children}
  </button>
);

export default function IndeelKnop({ aan, onWissel, onSchuif, fout }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3">
      <div className="flex justify-end">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="rounded-xl border border-gray-800 bg-gray-900 px-3 py-1.5 text-sm text-gray-400 hover:text-gray-200">
          {open ? 'Klaar' : 'Indelen'}
        </button>
      </div>
      {open && (
        <div className="mt-2 flex flex-col gap-2 rounded-2xl border border-gray-800 bg-gray-900/60 p-3">
          {aan.volgorde.map((id, i) => {
            const m = MODULES.find((x) => x.id === id);
            return (
              <div key={id} className="rounded-xl bg-gray-800/60 px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col gap-1">
                    <Pijl label={`${m.naam} omhoog`} onClick={() => onSchuif(id, -1)} uit={i === 0}>▲</Pijl>
                    <Pijl label={`${m.naam} omlaag`} onClick={() => onSchuif(id, 1)} uit={i === aan.volgorde.length - 1}>▼</Pijl>
                  </div>
                  <Schakelaar module={m} aan={aan[id]} onWissel={onWissel} />
                </div>
                {MODULES.filter((x) => x.bij === id).map((x) => (
                  <div key={x.id} className="mt-2 flex border-t border-gray-700 pl-12 pt-2">
                    <Schakelaar module={x} aan={aan[x.id]} onWissel={onWissel} />
                  </div>
                ))}
              </div>
            );
          })}
          {fout && <p className="text-xs text-red-300">{fout}</p>}
        </div>
      )}
    </div>
  );
}
