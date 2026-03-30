// app/ticket/[id]/page.tsx
// Página de detalle de un ticket individual con sistema de chat y adjuntos

'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Ticket, Message, User } from '@/types';
import { ArrowLeft, Send, CheckCircle, Paperclip, X, UserCircle } from 'lucide-react';
import toast from 'react-hot-toast';

// ============================================
// FUNCIÓN: Subir archivos a Supabase Storage
// ============================================
const subirArchivo = async (file: File, ticketId: string): Promise<string | null> => {
  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `${ticketId}/${Date.now()}.${fileExt}`;
    
    const { error } = await supabase.storage
      .from('tickets-attachments')
      .upload(fileName, file);
    
    if (error) throw error;
    
    const { data: { publicUrl } } = supabase.storage
      .from('tickets-attachments')
      .getPublicUrl(fileName);
    
    return publicUrl;
  } catch (error) {
    console.error('Error al subir archivo:', error);
    return null;
  }
};

export default function TicketDetail() {
  // ============================================
  // ESTADO DEL COMPONENTE
  // ============================================
  
  const params = useParams();
  const router = useRouter();
  
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [clienteTicket, setClienteTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [mensajeEnviado, setMensajeEnviado] = useState(false);
  const [ultimoMensaje, setUltimoMensaje] = useState<{ texto: string, hora: string } | null>(null);
  const [archivoAdjunto, setArchivoAdjunto] = useState<File | null>(null);
  const [subiendoArchivo, setSubiendoArchivo] = useState(false);

  // ============================================
  // EFECTO PRINCIPAL: Carga los datos al montar el componente
  // ============================================
  
  useEffect(() => {
    loadData();
  }, []);

  // ============================================
  // FUNCIÓN: Cargar ticket, mensajes y suscripción en tiempo real
  // ============================================
  
  const loadData = async () => {
    const ticketId = params.id as string;
    
    // 1. OBTENER USUARIO ACTUAL
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) {
      router.push('/');
      return;
    }

    // 2. OBTENER PERFIL DEL USUARIO
    const { data: userData } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();
    
    setCurrentUser(userData);

    // 3. OBTENER DATOS DEL TICKET
    const { data: ticketData, error: ticketError } = await supabase
      .from('tickets')
      .select('*')
      .eq('id', ticketId)
      .maybeSingle();
    
    if (ticketError || !ticketData) {
      console.error('Error al cargar ticket:', ticketError);
      toast.error('Error al cargar el ticket');
      setLoading(false);
      return;
    }
    
    setTicket(ticketData);

    // 4. OBTENER INFORMACIÓN DEL CLIENTE (si es técnico)
    if (userData?.role === 'tecnico' && ticketData) {
      const { data: cliente } = await supabase
        .from('users')
        .select('email, hospital_name')
        .eq('id', ticketData.cliente_id)
        .maybeSingle();
      setClienteTicket(cliente);
    }

    // 5. OBTENER MENSAJES DEL CHAT
    const { data: messagesData, error: messagesError } = await supabase
      .from('messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });
    
    if (!messagesError && messagesData) {
      setMessages(messagesData);
    }
    
    setLoading(false);

    // 6. SUSCRIPCIÓN EN TIEMPO REAL
    const subscription = supabase
      .channel(`ticket-${ticketId}`)
      .on('postgres_changes', 
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'messages', 
          filter: `ticket_id=eq.${ticketId}`
        },
        (payload) => {
          setMessages(prev => [...prev, payload.new as Message]);
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  };

  // ============================================
  // FUNCIÓN: Verificar si el CLIENTE puede escribir
  // Los TÉCNICOS SIEMPRE pueden escribir
  // ============================================
  const puedeEscribirCliente = () => {
    // 🔧 LOS TÉCNICOS SIEMPRE PUEDEN ESCRIBIR
    if (currentUser?.role === 'tecnico') return true;
    
    // Si el ticket está resuelto, no puede escribir
    if (ticket?.estado === 'resuelto') return false;
    
    // Si no hay mensajes, el cliente no puede escribir (solo creó el ticket)
    if (messages.length === 0) return false;
    
    // Buscar si hay algún mensaje del técnico en la conversación
    const mensajeDelTecnico = messages.some(msg => {
      return msg.autor_id !== ticket?.cliente_id;
    });
    
    return mensajeDelTecnico;
  };

  // ============================================
  // FUNCIÓN: Enviar un nuevo mensaje al chat
  // ============================================
  
  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Solo bloquear si es CLIENTE y no puede escribir
    if (currentUser?.role === 'cliente' && !puedeEscribirCliente()) {
      toast.error('Debes esperar a que el técnico responda para poder escribir.');
      return;
    }
    
    if (!newMessage.trim() && !archivoAdjunto) return;

    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;

    let contenido = newMessage.trim();
    
    // Si hay archivo adjunto, subirlo primero
    if (archivoAdjunto) {
      setSubiendoArchivo(true);
      const urlArchivo = await subirArchivo(archivoAdjunto, params.id as string);
      
      if (urlArchivo) {
        contenido = contenido 
          ? `${contenido}\n\n📎 Archivo adjunto: ${archivoAdjunto.name}\n🔗 ${urlArchivo}`
          : `📎 Archivo adjunto: ${archivoAdjunto.name}\n🔗 ${urlArchivo}`;
      }
      setArchivoAdjunto(null);
      setSubiendoArchivo(false);
    }
    
    if (!contenido) return;

    // Insertar el mensaje en la base de datos
    const { error } = await supabase
      .from('messages')
      .insert({
        ticket_id: params.id as string,
        autor_id: authUser.id,
        contenido: contenido
      });

    if (error) {
      toast.error('Error al enviar mensaje');
    } else {
      // Guardar el mensaje enviado para mostrar en notificación
      const ahora = new Date();
      const horaActual = ahora.toLocaleTimeString();
      setUltimoMensaje({ 
        texto: contenido.substring(0, 50) + (contenido.length > 50 ? '...' : ''), 
        hora: horaActual 
      });
      
      setNewMessage('');
      setMensajeEnviado(true);
      
      // Ocultar la notificación después de 2 segundos
      setTimeout(() => {
        setMensajeEnviado(false);
        setUltimoMensaje(null);
      }, 2000);
    }
  };

  // ============================================
  // FUNCIÓN: Cliente confirma que el problema está resuelto
  // ============================================
  
  const confirmarResolucion = async () => {
    if (!ticket) return;
    
    const { error } = await supabase
      .from('tickets')
      .update({ cliente_confirmado: true })
      .eq('id', ticket.id);

    if (!error) {
      toast.success('¡Gracias por confirmar! El ticket se ha cerrado.');
      loadData();
    } else {
      toast.error('Error al confirmar');
    }
  };

  // ============================================
  // FUNCIONES AUXILIARES: Colores y textos según estado
  // ============================================
  
  const getEstadoColor = (estado: string) => {
    switch (estado) {
      case 'abierto': return 'bg-yellow-100 text-yellow-800';
      case 'en_proceso': return 'bg-blue-100 text-blue-800';
      case 'resuelto': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getEstadoTexto = (estado: string) => {
    switch (estado) {
      case 'abierto': return 'Abierto';
      case 'en_proceso': return 'En Proceso';
      case 'resuelto': return 'Resuelto';
      default: return estado;
    }
  };

  // ============================================
  // LÓGICA DE ALERTA: Ticket vencido (más de 72 horas sin resolver)
  // ============================================
  
  const horasDesdeCreacion = ticket 
    ? Math.floor((new Date().getTime() - new Date(ticket.created_at).getTime()) / (1000 * 60 * 60)) 
    : 0;
  
  const ticketVencido = horasDesdeCreacion >= 72 && ticket?.estado !== 'resuelto';

  // ============================================
  // ELIMINAR ARCHIVO ADJUNTO SELECCIONADO
  // ============================================
  
  const eliminarArchivoAdjunto = () => {
    setArchivoAdjunto(null);
  };

  // ============================================
  // RENDERIZADO: Pantalla de carga
  // ============================================
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-500">Cargando...</div>
      </div>
    );
  }

  // ============================================
  // RENDERIZADO: Ticket no encontrado
  // ============================================
  
  if (!ticket) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-500">Ticket no encontrado</div>
      </div>
    );
  }

  // ============================================
  // RENDERIZADO PRINCIPAL: Interfaz del ticket
  // ============================================
  
  return (
    <div className="min-h-screen bg-gray-100">
      {/* HEADER: Barra superior con botón "Volver" */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        
        {/* ============================================ */}
        {/* INFORMACIÓN DEL CLIENTE (solo para técnicos) */}
        {/* ============================================ */}
        {currentUser?.role === 'tecnico' && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-blue-500 p-4 mb-4 rounded-lg shadow-sm">
            <div className="flex items-start gap-3">
              <UserCircle className="w-8 h-8 text-blue-600 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-xs text-blue-600 uppercase tracking-wide font-semibold">
                  Cliente que reportó el problema
                </p>
                <p className="text-lg font-bold text-blue-900">
                  {clienteTicket?.hospital_name || clienteTicket?.email?.split('@')[0] || 'Cliente'}
                </p>
                {clienteTicket?.email && (
                  <p className="text-sm text-blue-700 mt-1">
                    📧 {clienteTicket.email}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/* ALERTA: Ticket vencido (más de 72 horas) */}
        {/* ============================================ */}
        {ticketVencido && !ticket.cliente_confirmado && (
          <div className="mb-4 bg-red-50 border-l-4 border-red-500 p-4 rounded">
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h3 className="text-sm font-medium text-red-800">Ticket sin respuesta</h3>
                <p className="text-sm text-red-700 mt-1">
                  Este ticket lleva más de 72 horas sin ser resuelto. Por favor, contacta al soporte.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/* INFORMACIÓN DEL TICKET: Título, estado, prioridad */}
        {/* ============================================ */}
        <div className="bg-white rounded-lg shadow mb-6">
          <div className="px-6 py-4 border-b">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Ticket #{ticket.ticket_number || ticket.id.slice(0,8)}
                </h1>
                <p className="text-sm text-gray-500 mt-1">{ticket.titulo}</p>
              </div>
              <div className="flex gap-2">
                <span className={`text-xs px-2 py-1 rounded-full ${getEstadoColor(ticket.estado)}`}>
                  {getEstadoTexto(ticket.estado)}
                </span>
                <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-800">
                  Prioridad: {ticket.prioridad}
                </span>
              </div>
            </div>
          </div>
          <div className="px-6 py-4">
            <p className="text-gray-700 whitespace-pre-wrap">{ticket.descripcion}</p>
            <div className="flex justify-between items-center mt-4">
              <p className="text-xs text-gray-400">
                Creado: {new Date(ticket.created_at).toLocaleString()}
              </p>
              <p className="text-xs text-gray-400">
                {horasDesdeCreacion} horas desde creación
              </p>
            </div>
          </div>
        </div>

        {/* ============================================ */}
        {/* CONFIRMACIÓN DE RESOLUCIÓN (solo para clientes) */}
        {/* ============================================ */}
        {ticket.estado === 'resuelto' && !ticket.cliente_confirmado && currentUser?.role === 'cliente' && (
          <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="flex items-start">
              <CheckCircle className="w-5 h-5 text-yellow-600 mt-0.5 mr-2" />
              <div>
                <p className="text-sm text-yellow-800 font-medium">
                  El técnico marcó este ticket como resuelto
                </p>
                <p className="text-sm text-yellow-700 mt-1">
                  ¿El problema fue solucionado correctamente?
                </p>
                <button
                  onClick={confirmarResolucion}
                  className="mt-3 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm"
                >
                  Sí, confirmar resolución
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/* CHAT: Conversación entre cliente y técnico */}
        {/* ============================================ */}
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b">
            <h2 className="text-lg font-semibold">Conversación</h2>
          </div>
          
          {/* Área de mensajes (scrollable) */}
          <div className="h-96 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 ? (
              /* Mensaje diferente según el rol */
              currentUser?.role === 'tecnico' ? (
                <div className="text-center text-gray-500 py-8">
                  <div className="text-4xl mb-2">💬</div>
                  <p className="font-medium">No hay mensajes aún</p>
                  <p className="text-sm mt-1">Escribe tu primera respuesta al cliente para comenzar la conversación.</p>
                </div>
              ) : (
                <div className="text-center text-gray-500 py-8">
                  <div className="text-4xl mb-2">⏳</div>
                  <p className="font-medium">Esperando respuesta del técnico</p>
                  <p className="text-sm mt-1">El técnico responderá a la brevedad.</p>
                </div>
              )
            ) : (
              messages.map((msg) => {
                // Detectar si el mensaje contiene un enlace de archivo
                const tieneArchivo = msg.contenido.includes('📎 Archivo adjunto:');
                const enlaceArchivo = msg.contenido.match(/🔗 (https?:\/\/[^\s]+)/);
                
                // Determinar si el mensaje es del técnico o del cliente
                const esTecnico = msg.autor_id !== ticket.cliente_id;
                
                return (
                  <div
                    key={msg.id}
                    className={`flex ${msg.autor_id === currentUser?.id ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[70%] rounded-lg p-3 ${
                        msg.autor_id === currentUser?.id
                          ? 'bg-blue-600 text-white'
                          : esTecnico 
                            ? 'bg-green-100 text-gray-900'  // Mensaje del técnico (vista cliente)
                            : 'bg-gray-100 text-gray-900'   // Mensaje del cliente (vista técnica)
                      }`}
                    >
                      {/* Mostrar nombre del autor en mensajes del otro rol */}
                      {msg.autor_id !== currentUser?.id && (
                        <p className="text-xs font-semibold mb-1">
                          {esTecnico ? '🔧 Técnico' : '🏥 Cliente'}
                        </p>
                      )}
                      
                      {tieneArchivo ? (
                        <>
                          <p className="text-sm whitespace-pre-wrap">
                            {msg.contenido.split('🔗')[0]}
                          </p>
                          {enlaceArchivo && (
                            <a 
                              href={enlaceArchivo[1]} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-xs underline block mt-1 break-all"
                            >
                              📎 Ver archivo adjunto
                            </a>
                          )}
                        </>
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{msg.contenido}</p>
                      )}
                      <p className={`text-xs mt-1 ${
                        msg.autor_id === currentUser?.id ? 'text-blue-200' : 'text-gray-400'
                      }`}>
                        {new Date(msg.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* ============================================ */}
          {/* NOTIFICACIÓN: Mensaje enviado correctamente (2 segundos) */}
          {/* ============================================ */}
          {mensajeEnviado && ultimoMensaje && (
            <div className="mx-4 mb-2 p-3 bg-green-100 border-l-4 border-green-500 rounded-lg shadow-md">
              <div className="flex items-center gap-2">
                <div className="text-green-600 text-xl">✅</div>
                <div className="flex-1">
                  <p className="text-green-800 font-medium">Mensaje enviado correctamente</p>
                  <p className="text-xs text-green-600 mt-0.5">
                    {ultimoMensaje.texto} • {ultimoMensaje.hora}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ARCHIVO SELECCIONADO */}
          {archivoAdjunto && (
            <div className="mx-4 mb-2 p-2 bg-blue-50 border border-blue-200 rounded-lg flex justify-between items-center">
              <span className="text-sm text-blue-700">
                📎 {archivoAdjunto.name} ({(archivoAdjunto.size / 1024).toFixed(1)} KB)
              </span>
              <button
                onClick={eliminarArchivoAdjunto}
                className="text-red-500 hover:text-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ============================================ */}
          {/* FORMULARIO PARA ENVIAR MENSAJES */}
          {/* ============================================ */}
          {ticket.estado !== 'resuelto' && (
            <form onSubmit={sendMessage} className="border-t p-4">
              {/* BLOQUEO SOLO PARA CLIENTES SIN RESPUESTA DEL TÉCNICO */}
              {currentUser?.role === 'cliente' && !puedeEscribirCliente() && (
                <div className="p-3 bg-yellow-50 rounded-lg text-center text-yellow-700">
                  ⏳ El técnico aún no ha respondido a tu ticket. 
                  Espera su respuesta para poder escribir nuevamente.
                </div>
              )}
              
              {/* FORMULARIO NORMAL: Técnicos siempre lo ven, Clientes solo cuando pueden escribir */}
              {(currentUser?.role === 'tecnico' || (currentUser?.role === 'cliente' && puedeEscribirCliente())) && (
                <>
                  <div className="flex gap-2">
                    {/* Botón para adjuntar archivo */}
                    <label className="cursor-pointer bg-gray-100 p-2 rounded-lg hover:bg-gray-200 transition-colors">
                      <Paperclip className="w-5 h-5 text-gray-600" />
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.png,.jpeg"
                        className="hidden"
                        onChange={(e) => setArchivoAdjunto(e.target.files?.[0] || null)}
                      />
                    </label>
                    
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={
                        currentUser?.role === 'tecnico' 
                          ? "Escribe tu respuesta al cliente..." 
                          : "Escribe tu mensaje..."
                      }
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={subiendoArchivo}
                    />
                    
                    <button
                      type="submit"
                      disabled={subiendoArchivo || (!newMessage.trim() && !archivoAdjunto)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                      {subiendoArchivo ? (
                        'Subiendo...'
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          Enviar
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">
                    📎 Formatos permitidos: PDF, Word, Excel, imágenes (máx 10MB)
                  </p>
                </>
              )}
            </form>
          )}

          {/* Mensaje de cierre cuando el ticket está resuelto y confirmado */}
          {ticket.estado === 'resuelto' && ticket.cliente_confirmado && (
            <div className="border-t p-4 text-center text-green-600">
              ✅ Ticket resuelto y confirmado por el cliente
            </div>
          )}
        </div>
      </main>
    </div>
  );
}