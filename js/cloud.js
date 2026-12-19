// 명단 저장·불러오기 (Supabase private). 공개용 키만 쓰고, 암호는 DB 함수가 확인한다
const URL_BASE = 'https://ofmfkingnhykhwoopnfr.supabase.co';
const KEY = 'sb_publishable_Pj1WLAlRJdsobbMZ1pdR6g_Var70TvX';

export async function rpc(name, body) {
  const res = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 404) return { status: 'setup' };
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
