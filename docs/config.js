// Conexión a Supabase. Estos dos datos son públicos por diseño (la clave «publishable/anon» solo puede
// llamar a la función public.posada, que valida todo); los secretos viven en la base, no aquí.
window.POSADA_CONFIG = {
  supabaseUrl: 'https://fuihklvepbfaqofqhast.supabase.co',
  supabaseKey: 'sb_publishable_sfhuJGR18Tn0Myf1aJVgEA_qxX_XA_5',
};
