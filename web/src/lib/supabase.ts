import { createClient } from '@supabase/supabase-js'

// Ces deux valeurs sont PUBLIQUES par conception (Supabase les appelle "publishable").
// La sécurité vient des règles (RLS) de la base : seul ton compte peut lire et écrire.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const cle = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const MODE_DEMO = import.meta.env.VITE_DEMO === '1' || !url || !cle
export const supabase = MODE_DEMO ? null : createClient(url!, cle!)
