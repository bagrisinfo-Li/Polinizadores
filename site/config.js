// Configuracion publica del sitio (no pongas aqui secretos).
window.CONFIG = {
  titulo: "Directorio de Investigadores de Polinizadores de México",
  // Endpoint que reenvia mensajes de contacto sin exponer correos (ver docs/PRIVACIDAD.md).
  // Ej.: Supabase Edge Function o Formspree. Vacio = el formulario se desactiva.
  contactEndpoint: "",
  // Opcional: calificaciones entre pares (ver supabase/schema.sql). Vacio = solo indice calculado.
  supabaseUrl: "",
  supabaseAnonKey: ""   // la clave "anon" es publica por diseno; la seguridad la dan las politicas RLS
};
