// types/index.ts
// Definición de tipos de datos para toda la aplicación

export type User = {
  id: string
  email: string
  role: 'cliente' | 'tecnico'
  hospital_name?: string
  created_at: string
}

export type Ticket = {
  id: string
  ticket_number?: string  // Número único del ticket (ej: TKT-001)
  titulo: string
  descripcion: string
  estado: 'abierto' | 'en_proceso' | 'resuelto'
  prioridad: 'baja' | 'media' | 'alta' | 'critica'
  cliente_id: string
  tecnico_id?: string
  cliente_confirmado?: boolean  // Cliente confirmó que el problema está resuelto
  ultimo_aviso?: string         // Fecha del último aviso enviado
  vencimiento_aviso?: string    // Fecha límite para responder
  created_at: string
  updated_at: string
}

export type Message = {
  id: string
  ticket_id: string
  autor_id: string
  contenido: string
  created_at: string
}