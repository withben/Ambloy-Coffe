// Konfigurasi Supabase (anon key aman di frontend selama RLS aktif).
// JANGAN pernah memasukkan service_role key ke file ini.
export const SUPABASE_URL = 'https://psgdxkshmhfsmhhmwqdp.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_dg6INfHMYZjiDP8MWdL0aQ_8gLiiINs';

export const STORE_NAME = 'Ambloy Coffe';
export const STORE_TIMEZONE = 'Asia/Jakarta';

// Isi QRIS statis Ambloy (hasil baca QR cetak). Ganti jika QRIS merchant berubah.
export const QRIS_STATIS = '00020101021126610014COM.GO-JEK.WWW01189360091432815731220210G2815731220303UMI51440014ID.CO.QRIS.WWW0215ID10243471639730303UMI5204541153033605802ID5918Ambloy warkop, CGK6013JAKARTA BARAT61051171062070703A0163042AF8';
export const QRIS_BATAS_DETIK = 180;
