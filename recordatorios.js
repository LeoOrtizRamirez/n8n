// Este código va en un nodo "Code" o "Function" en n8n
// Procesa TODOS los registros y marca cuáles están listos para enviar
// Adaptado para campo "Recordatorios" (Single Select)

const items = $input.all();
const resultados = [];

for (const item of items) {
  const data = item.json;
  
  // Obtener la fecha de la cita
  const fechaCita = new Date(data.Fecha);
  const ahora = new Date();
  
  // Calcular diferencia en milisegundos
  const diferenciaMs = fechaCita - ahora;
  
  // Convertir a horas y minutos
  const horasRestantes = diferenciaMs / (1000 * 60 * 60);
  const minutosRestantes = diferenciaMs / (1000 * 60);
  const diasRestantes = horasRestantes / 24;
  
  // Obtener el estado actual del recordatorio
  const recordatorioActual = data.Recordatorios?.value || null;
  
  // Determinar qué recordatorio enviar
  let estado = 'espera'; // Estados: 'listo', 'espera', 'completado', 'inactivo', 'pasada'
  let tipoRecordatorio = null;
  let nuevoEstadoRecordatorio = recordatorioActual; // Para actualizar Baserow después
  let razon = '';
  
  // Verificar si la cita ya pasó
  if (diferenciaMs < 0) {
    estado = 'pasada';
    razon = 'La cita ya pasó';
    nuevoEstadoRecordatorio = 'Post'; // Marcar como Post cuando ya pasó
  }
  // Verificar si la cita está inactiva
  else if (!data['ACTIVO?']) {
    estado = 'inactivo';
    razon = 'La cita está marcada como inactiva';
  }
  // Verificar si ya está marcado como terminado
  else if (recordatorioActual === 'Terminado') {
    estado = 'completado';
    razon = 'Todos los recordatorios fueron enviados';
  }
  // Recordatorio 24 horas antes (desde 26h hasta 20h antes)
  else if (horasRestantes <= 26 && horasRestantes > 20) {
    // Solo si aún no se ha enviado el de 24h (estados válidos: null, "Sin Enviar")
    if (recordatorioActual === 'Sin Enviar' || recordatorioActual === null || recordatorioActual === '') {
      estado = 'listo';
      tipoRecordatorio = '24h';
      nuevoEstadoRecordatorio = '24h';
      razon = 'Dentro de ventana de 24h - listo para enviar';
    } else if (recordatorioActual === '24h') {
      estado = 'espera';
      razon = 'Recordatorio de 24h ya enviado, esperando ventana de 2h';
    } else {
      estado = 'espera';
      razon = 'Ya se envió recordatorio posterior, esperando siguiente ventana';
    }
  }
  // Recordatorio 2 horas antes (desde 3h hasta que inicie la cita)
  else if (horasRestantes <= 3 && horasRestantes > 0) {
    // Solo si ya se envió el de 24h pero no el de 2h
    if (recordatorioActual === '24h') {
      estado = 'listo';
      tipoRecordatorio = '2h';
      nuevoEstadoRecordatorio = '2h';
      razon = 'Dentro de ventana de 2h - listo para enviar';
    } else if (recordatorioActual === '2h') {
      estado = 'espera';
      razon = 'Recordatorio de 2h ya enviado, esperando que termine la cita';
    } else if (recordatorioActual === 'Sin Enviar' || recordatorioActual === null || recordatorioActual === '') {
      // Si no se envió el de 24h, avisar que se perdió pero enviar el de 2h
      estado = 'listo';
      tipoRecordatorio = '2h';
      nuevoEstadoRecordatorio = '2h';
      razon = 'Enviando recordatorio de 2h (se perdió el de 24h)';
    } else {
      estado = 'espera';
      razon = 'Esperando que termine la cita';
    }
  }
  // Después de la cita (cuando ya pasó)
  else if (horasRestantes <= 0) {
    estado = 'espera';
    razon = 'Esperando a que termine la cita para marcar como Post';
  }
  // Fuera de ventanas de tiempo
  else {
    estado = 'espera';
    if (horasRestantes > 26) {
      razon = `Faltan ${diasRestantes.toFixed(1)} días para la cita`;
    } else if (horasRestantes > 3) {
      razon = `Ya pasó ventana de 24h, esperando ventana de 2h`;
    } else {
      razon = `Esperando siguiente ventana de recordatorio`;
    }
  }
  
  // Obtener URL si existe y extraer el slug
  const urlMeet = data.URL && data.URL.trim() !== '' ? data.URL : null;
  let slugMeet = null;
  
  if (urlMeet) {
    // Extraer el slug de diferentes formatos de URL de Meet
    // Ejemplos: meet.google.com/abc-def-ghi o g.co/meet/abc-def-ghi
    const matchGoogleMeet = urlMeet.match(/meet\.google\.com\/([a-z\-]+)/i);
    const matchShortUrl = urlMeet.match(/g\.co\/meet\/([a-z\-]+)/i);
    
    if (matchGoogleMeet) {
      slugMeet = matchGoogleMeet[1];
    } else if (matchShortUrl) {
      slugMeet = matchShortUrl[1];
    }
  }
  
  // Construir el item de salida con TODA la info
  const itemSalida = {
    json: {
      // Datos originales
      id: data.id,
      nombre: data.Nombre,
      nombreUsuario: data['Nombre Usuario'] || null,
      telefono: data.Telefono,
      email: data['Correo electrónico'],
      fechaCita: data.Fecha,
      activo: data['ACTIVO?'],
      urlMeet: urlMeet,
      slugMeet: slugMeet,
      
      // Datos calculados
      fechaCitaFormateada: fechaCita.toLocaleString('es-MX', { 
        timeZone: 'America/Mexico_City',
        dateStyle: 'full',
        timeStyle: 'short'
      }),
      horasRestantes: parseFloat(horasRestantes.toFixed(2)),
      minutosRestantes: Math.floor(minutosRestantes),
      diasRestantes: parseFloat(diasRestantes.toFixed(2)),
      
      // Estado y tipo de recordatorio
      estado: estado,
      tipoRecordatorio: tipoRecordatorio,
      recordatorioActual: recordatorioActual,
      nuevoEstadoRecordatorio: nuevoEstadoRecordatorio,
      razon: razon,
      
      // Mensaje (solo si está listo)
      mensaje: estado === 'listo' ? generarMensaje(data.Nombre, fechaCita, tipoRecordatorio, urlMeet) : null
    }
  };
  
  resultados.push(itemSalida);
}

// Función para generar el mensaje personalizado
function generarMensaje(nombre, fecha, tipo, urlMeet) {
  const fechaFormateada = fecha.toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit'
  });
  
  // Parte del mensaje con la URL si existe
  const linkMeet = urlMeet ? `\n\n🔗 Link de la reunión: ${urlMeet}` : '';
  
  const mensajes = {
    '24h': `¡Hola! 👋 Te recordamos que mañana tienes tu cita el ${fechaFormateada}. ¿Nos confirmás tu asistencia? 📅${linkMeet}`,
    '2h': `Hola, tu cita es en 2 horas (${fechaFormateada}). ¡Te esperamos! ⏰${linkMeet}`
  };
  
  return mensajes[tipo] || `Recordatorio de tu cita: ${fechaFormateada}${linkMeet}`;
}

return resultados;
