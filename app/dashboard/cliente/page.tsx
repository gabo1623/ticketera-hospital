'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Ticket, User } from '@/types';
import { LogOut, Plus, TicketIcon, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function ClienteDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkUser();
    loadTickets();
  }, []);

  const checkUser = async () => {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) {
      router.push('/');
      return;
    }

    const { data: userData } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .single();

    if (userData?.role !== 'cliente') {
      router.push('/dashboard/tecnico');
      return;
    }

    setUser(userData);
  };

  const loadTickets = async () => {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;

    const { data, error } = await supabase
      .from('tickets')
      .select('*')
      .eq('cliente_id', authUser.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setTickets(data);
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
    toast.success('Sesión cerrada');
  };

  const getEstadoColor = (estado: string) => {
    switch (estado) {
      case 'abierto': return 'bg-yellow-100 text-yellow-800';
      case 'en_proceso': return 'bg-blue-100 text-blue-800';
      case 'resuelto': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPrioridadColor = (prioridad: string) => {
    switch (prioridad) {
      case 'baja': return 'bg-gray-100 text-gray-800';
      case 'media': return 'bg-blue-100 text-blue-800';
      case 'alta': return 'bg-orange-100 text-orange-800';
      case 'critica': return 'bg-red-100 text-red-800';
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

  const getPrioridadTexto = (prioridad: string) => {
    switch (prioridad) {
      case 'baja': return 'Baja';
      case 'media': return 'Media';
      case 'alta': return 'Alta';
      case 'critica': return 'Crítica';
      default: return prioridad;
    }
  };

  const stats = {
    abiertos: tickets.filter(t => t.estado === 'abierto').length,
    enProceso: tickets.filter(t => t.estado === 'en_proceso').length,
    resueltos: tickets.filter(t => t.estado === 'resuelto').length,
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-500">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* HEADER - NOMBRE DEL USUARIO EN GRANDE */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Soporte TI Hospitales</h1>
              {/* ================================================== */}
              {/* NOMBRE DEL HOSPITAL O USUARIO EN GRANDE Y VISIBLE */}
              {/* ================================================== */}
              <p className="text-xl font-bold text-blue-600 mt-1">
                🏥 {user?.hospital_name || user?.email?.split('@')[0] || 'Cliente'}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:text-gray-900 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Tickets Abiertos</p>
                <p className="text-3xl font-bold text-yellow-600">{stats.abiertos}</p>
              </div>
              <TicketIcon className="w-8 h-8 text-yellow-500" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">En Proceso</p>
                <p className="text-3xl font-bold text-blue-600">{stats.enProceso}</p>
              </div>
              <MessageCircle className="w-8 h-8 text-blue-500" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Resueltos</p>
                <p className="text-3xl font-bold text-green-600">{stats.resueltos}</p>
              </div>
              <TicketIcon className="w-8 h-8 text-green-500" />
            </div>
          </div>
        </div>

        {/* Botón Nuevo Ticket */}
        <div className="mb-6">
          <button
            onClick={() => router.push('/crear-ticket')}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nuevo Ticket
          </button>
        </div>

        {/* Lista de Tickets */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b">
            <h2 className="text-lg font-semibold">Mis Tickets</h2>
          </div>
          <div className="divide-y">
            {tickets.length === 0 ? (
              <div className="p-6 text-center text-gray-500">
                No tienes tickets creados. Haz clic en "Nuevo Ticket" para comenzar.
              </div>
            ) : (
              tickets.map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => router.push(`/ticket/${ticket.id}`)}
                  className="p-4 hover:bg-gray-50 cursor-pointer transition-colors"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-gray-900">{ticket.titulo}</h3>
                        <span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full">
                          {ticket.ticket_number}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{ticket.descripcion}</p>
                      <div className="flex gap-2 mt-2">
                        <span className={`text-xs px-2 py-1 rounded-full ${getEstadoColor(ticket.estado)}`}>
                          {getEstadoTexto(ticket.estado)}
                        </span>
                        <span className={`text-xs px-2 py-1 rounded-full ${getPrioridadColor(ticket.prioridad)}`}>
                          {getPrioridadTexto(ticket.prioridad)}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-gray-400">
                      {new Date(ticket.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}