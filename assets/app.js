// Shared helpers. Field names follow Guesty listing objects; everything is read defensively.
const API = 'api.php';
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function api(params) {
  const r = await fetch(API + '?' + new URLSearchParams(params));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = j.error; throw new Error((typeof e === 'object' && e ? (e.data?.errors?.map(x => x.message).join('; ') || e.message) : e) || j.message || ('HTTP ' + r.status)); }
  return j;
}
const img = l => l.picture?.regular || l.picture?.large || l.picture?.thumbnail || l.pictures?.[0]?.original || l.pictures?.[0]?.regular || l.pictures?.[0]?.thumbnail || '';
const price = l => {
  const p = l.prices?.basePrice ?? l.prices?.price;
  return p != null ? `${esc(l.prices?.currency || '')} ${esc(p)} <span class="muted">/ night</span>` : '';
};
const loc = l => esc(l.address?.full || [l.address?.city, l.address?.country].filter(Boolean).join(', '));
