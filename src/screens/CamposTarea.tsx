// Quién y para cuándo: lo mismo al crear una tarea, al cambiarla y al aceptar una idea.
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

export type Persona = { id: string; display_name: string }

export function usePersonas() {
  const [personas, setPersonas] = useState<Persona[]>([])
  useEffect(() => {
    void supabase?.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name')
      .then(({ data }) => setPersonas((data ?? []) as Persona[]))
  }, [])
  return personas
}

export function Campos({ personas, quien, para, onQuien, onPara }: { personas: Persona[]; quien: string; para: string; onQuien: (v: string) => void; onPara: (v: string) => void }) {
  return (
    <div className="fila-campos">
      <label>Quién
        <select value={quien} onChange={(e) => onQuien(e.target.value)}>
          <option value="">Sin dueño</option>
          {personas.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
        </select>
      </label>
      <label>Para cuándo<input type="date" value={para} onChange={(e) => onPara(e.target.value)} /></label>
    </div>
  )
}
