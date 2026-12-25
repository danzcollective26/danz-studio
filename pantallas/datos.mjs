// Datos inventados para las pruebas de pantallas. Nada de esto es real.
const DIA = 86_400_000
export const iso = (dias, horas = 0) => new Date(Date.now() + dias * DIA + horas * 3_600_000).toISOString()
export const dia = (dias) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(Date.now() + dias * DIA))
export const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

const NOMBRES = ['Persona A', 'Persona B', 'Persona C']
const persona = (i) => ({ display_name: NOMBRES[i] })
const idea = (id, title, board_column, mas = {}) => ({
  id, title, board_column, area: 'moda', summary: 'Una propuesta de prueba.', score: 4, verdict: 'Tiene sentido.', next_step: 'Pedir dos presupuestos.', decide_by: null,
  note_count: 1, origin: 'miembro', author_id: 'm1', studio_members: persona(1), created_at: iso(-3), updated_at: iso(-1), ...mas,
})
const cosa = (id, name, category, mas = {}) => ({
  id, name, category, description: null, location: null, owner_member_id: null, status: 'disponible', consumable: false, quantity: null, unit: null, created_by: 'm0', has_photo: false, photo_data: null, updated_at: iso(-2), ...mas,
})

/** Una base nueva para cada prueba: lo que cambia una no lo ve la siguiente. */
export const base = () => ({
  studio_members: NOMBRES.map((display_name, i) => ({ id: `m${i}`, display_name, role: i ? 'member' : 'admin', areas: ['moda'], active: true })),
  studio_agent_settings: [{ member_id: 'm0', settings: { agentName: 'Yeppo' } }],
  studio_welcome_letters: [{ member_id: 'm0', title: 'Hola', body: 'Carta de prueba', signature: 'DANZ', seen_at: iso(-5), photo_data: null }],
  studio_tasks: [{ id: 't1', member_id: 'm0', title: 'Misión de prueba', intro: 'Un momento', steps: [{ title: 'Paso', text: 'Haz esto' }], done_steps: [], completed_at: null }],
  studio_meetings: [
    { id: 'r1', title: 'Reunión de prueba', status: 'preparada', scheduled_at: iso(4, 3), invitees: null, mode: 'mixta', place: 'Estudio', created_by: 'm0', attendees: [], created_at: iso(-2) },
    { id: 'r2', title: 'Reunión cerrada', status: 'cerrada', scheduled_at: iso(-9), started_at: iso(-9), ended_at: iso(-9, 1), invitees: null, mode: 'mixta', place: 'Estudio', created_by: 'm0', attendees: ['m0'], ai_minutes: 'RESUMEN\nSe habló de todo.', ai_minutes_at: iso(-9), created_at: iso(-12) },
  ],
  studio_meeting_points: [{ id: 'p1', meeting_id: 'r1', position: 0, title: 'Primer punto', minutes: 15, status: 'pendiente' }],
  studio_events: [{ id: 'e1', title: 'Bolo de prueba', starts_at: iso(3, 5), kind: 'bolo', all_day: false, place: 'Sala', created_by: 'm1' }],
  studio_board_items: [idea('i1', 'Idea con prisa', 'debate', { decide_by: dia(-1) }), idea('i2', 'Idea nueva', 'nuevas'), idea('i3', 'Idea aceptada', 'aceptadas')],
  studio_board_votes: [{ item_id: 'i2', member_id: 'm1' }],
  studio_board_comments: [{ id: 'c1', item_id: 'i2', member_id: 'm1', kind: 'comentario', body: 'Me apunto', created_at: iso(-1), studio_members: persona(1) }],
  studio_releases: [{ id: 'l1', title: 'Disco de prueba', artist: 'Artista', kind: 'ep', catalog_no: 'X001', stage: 'master', release_date: dia(30), owner_id: 'm1', checklist: [], links: {}, notes: null, cover_data: null, created_by: 'm0', audience: 'todos', audience_areas: [], audience_members: [], reminders: [] }],
  studio_announcements: [{ id: 'a1', author_id: 'm1', title: 'Comunicado de prueba', body: 'Texto.', important: false, options: null, deadline: null, created_at: iso(-1), penalty: false }],
  studio_items: [cosa('it1', 'Altavoz grande', 'sonido', { status: 'prestado' }), cosa('it2', 'Cámara', 'video', { has_photo: true, photo_data: FOTO }), cosa('it3', 'PLA negro', 'filamento', { consumable: true, quantity: 800, unit: 'g' })],
  studio_loans: [{ id: 'lo1', member_id: 'm0', item_id: 'it1', reason: 'Prueba', taken_at: iso(-2), due_on: dia(1), extensions: 0, returned_at: null, return_note: null, studio_items: { name: 'Altavoz grande' } }],
  studio_notes: [{ id: 'n1', member_id: 'm0', body: 'Nota de prueba.', visibility: 'publica', area: 'moda', attachments: [], created_at: iso(-1), studio_members: persona(0) }],
  studio_agent_messages: [{ id: 'g1', member_id: 'm0', role: 'assistant', content: 'Hola, soy tu agente.', created_at: iso(-1) }],
  studio_contacts: [],
  studio_shared_tasks: [
    { id: 's1', title: 'Tarea atrasada', owner_member_id: 'm0', due_on: dia(-2), done_at: null, done_by: null, meeting_id: null, board_item_id: null, source: 'persona', created_by: 'm0', created_at: iso(-4) },
    { id: 's2', title: 'Tarea sin dueño', owner_member_id: null, due_on: null, done_at: null, done_by: null, meeting_id: null, board_item_id: null, source: 'acta', created_by: 'm0', created_at: iso(-3) },
  ],
})
