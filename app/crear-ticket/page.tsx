'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, Send } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CrearTicket() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    titulo: '',
    descripcion: '',
    prioridad: 'media'
  });

  // ============================================
  // FUNCIÓN: Generar número de ticket ÚNICO
  // Formato: TKT-250330-143053-001 (fecha-hora-contador)
  // ============================================
  const generarNumeroTicket = async (): Promise<string> => {
    // 1. Obtener fecha y hora actual
    const ahora = new Date();
    const año = ahora.getFullYear().toString().slice(-2);
    const mes = (ahora.getMonth() + 1).toString().padStart(2, '0');
    const dia = ahora.getDate().toString().padStart(2, '0');
    const hora = ahora.getHours().toString().padStart(2, '0');
    const minutos = ahora.getMinutes().toString().padStart(2, '0');
    const segundos = ahora.getSeconds().toString().padStart(2, '0');
    
    // 2. Parte base: TKT-250330-143053
    const baseDate = `${año}${mes}${dia}-${hora}${minutos}${segundos}`;
    
    // 3. Buscar tickets con el mismo prefijo (mismo segundo)
    const { data, error } = await supabase
      .from('tickets')
      .select('ticket_number')
      .like('ticket_number', `TKT-${baseDate}%`)
      .order('ticket_number', { ascending: false })
      .limit(1);
    
    // 4. Calcular el siguiente contador
    let contador = 1;
    if (!error && data && data.length > 0) {
      const ultimoTicket = data[0].ticket_number;
      const partes = ultimoTicket.split('-');
      if (partes.length === 4) {
        contador = parseInt(partes[3], 10) + 1;
      }
    }
    
    // 5. Formato final: TKT-250330-143053-001
    const contadorFormateado = contador.toString().padStart(3, '0');
    return `TKT-${baseDate}-${contadorFormateado}`;
  };

  // ============================================
  // FUNCIÓN: Enviar formulario
  // ============================================
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Obtener usuario actual
      const { data: { user: authUser } } = await supabase.auth.getUser();
      
      if (!authUser) {
        toast.error('Debes iniciar sesión');
        router.push('/');
        return;
      }

      // Generar número de ticket único
      const ticketNumber = await generarNumeroTicket();

      // Insertar ticket
      const { data: nuevoTicket, error } = await supabase
        .from('tickets')
        .insert({
          titulo: formData.titulo,
          descripcion: formData.descripcion,
          prioridad: formData.prioridad,
          cliente_id: authUser.id,
          estado: 'abierto',
          ticket_number: ticketNumber
        })
        .select();

      if (error) throw error;

      // Mostrar éxito con el número del ticket
      toast.success(`✅ Ticket ${ticketNumber} creado exitosamente`);
      
      // Redirigir al detalle del ticket
      if (nuevoTicket && nuevoTicket[0]) {
        router.push(`/ticket/${nuevoTicket[0].id}`);
      } else {
        router.push('/dashboard/cliente');
      }
      
    } catch (error: any) {
      console.error('Error:', error);
      toast.error(error.message || 'Error al crear el ticket');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b">
            <h1 className="text-2xl font-bold text-gray-900">Crear Nuevo Ticket</h1>
            <p className="text-sm text-gray-500 mt-1">Describe tu incidente de soporte técnico</p>
            <p className="text-xs text-blue-600 mt-2">
              💡 Al crear el ticket, recibirás un número único para hacer seguimiento
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Título *
              </label>
              <input
                type="text"
                value={formData.titulo}
                onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Ej: Problema con el sistema de facturación"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Prioridad *
              </label>
              <select
                value={formData.prioridad}
                onChange={(e) => setFormData({ ...formData, prioridad: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="baja">Baja - Puedo esperar</option>
                <option value="media">Media - Afecta mi trabajo</option>
                <option value="alta">Alta - Urgente</option>
                <option value="critica">Crítica - Sistema caído</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Descripción del incidente *
              </label>
              <textarea
                value={formData.descripcion}
                onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                rows={6}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Describe detalladamente el problema que estás experimentando..."
                required
              />
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => router.back()}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {loading ? 'Creando...' : (
                  <>
                    <Send className="w-4 h-4" />
                    Crear Ticket
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}