// Conexión a Supabase. Estos dos datos son públicos por diseño (la clave «publishable/anon» solo puede
// llamar a la función public.posada, que valida todo); los secretos viven en la base, no aquí.
window.POSADA_CONFIG = {
  supabaseUrl: 'PENDIENTE',
  supabaseKey: 'PENDIENTE',
};
