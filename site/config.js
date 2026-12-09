// Configuracion publica del sitio (no pongas aqui secretos).
window.CONFIG = {
  titulo: "Directorio de Investigadores de Polinizadores de México",
  // Endpoint que reenvia mensajes de contacto sin exponer correos (ver docs/PRIVACIDAD.md).
  // Ej.: Supabase Edge Function o Formspree. Vacio = el formulario se desactiva.
  contactEndpoint: "/api/contacto",
  // Opcional: calificaciones entre pares (ver supabase/schema.sql). Vacio = solo indice calculado.
  // Si usas Supabase agrega su dominio a connect-src en index.html (la CSP lo bloquea por defecto).
  supabaseUrl: "",
  supabaseAnonKey: ""   // la clave "anon" es publica por diseno; la seguridad la dan las politicas RLS
};
