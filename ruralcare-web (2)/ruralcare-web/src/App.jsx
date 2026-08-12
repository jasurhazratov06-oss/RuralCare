import React, { useState, useEffect, useCallback, useContext, useRef, createContext } from 'react';
import {
  User, Baby, HeartPulse, UserRound, Plus, ChevronLeft, Wifi, WifiOff, RefreshCw,
  AlertTriangle, CheckCircle2, Clock, Search, Loader2, MapPin, Building2, RotateCcw,
  Lock, LogOut, ShieldCheck, Users, Inbox, Bell, X, Volume2, Mic, Phone
} from 'lucide-react';
import { storage } from './storage';

// ---------- Design tokens ----------
const T = {
  bg: '#F3F6F4',
  surface: '#FFFFFF',
  ink: '#17302B',
  inkSoft: '#4C635E',
  primary: '#1F6F63',
  primaryDark: '#123F38',
  line: '#DCE3DE',
  red: '#C0392B',
  redBg: '#FBEAE8',
  amber: '#B4780F',
  amberBg: '#FBF1DF',
  green: '#2F7A4F',
  greenBg: '#E7F3EB',
};

const FONTS = `
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap');
`;

// ---------- Patient categories ----------
const PATIENT_TYPES = [
  { key: 'mother', label: 'Homilador ayol', icon: User },
  { key: 'newborn', label: 'Chaqaloq/bola', icon: Baby },
  { key: 'chronic', label: 'Surunkali bemor', icon: HeartPulse },
  { key: 'elderly', label: 'Keksa/umumiy', icon: UserRound },
];
const TYPE_LABEL = Object.fromEntries(PATIENT_TYPES.map(t => [t.key, t.label]));
const TYPE_ICON = Object.fromEntries(PATIENT_TYPES.map(t => [t.key, t.icon]));

// ---------- Rule-based risk engine ----------
const RANK = { green: 0, amber: 1, red: 2 };
function esc(current, target) { return RANK[target] > RANK[current] ? target : current; }

function bpCheck(d, flags, zone, label = 'Qon bosimi') {
  const sys = parseFloat(d.bpSys), dia = parseFloat(d.bpDia);
  const hasSys = d.bpSys !== '' && d.bpSys != null && !isNaN(sys);
  const hasDia = d.bpDia !== '' && d.bpDia != null && !isNaN(dia);
  if ((hasSys && sys >= 140) || (hasDia && dia >= 90)) {
    zone = esc(zone, 'red'); flags.push(`${label} juda yuqori`);
  } else if ((hasSys && sys < 90) || (hasDia && dia < 60)) {
    zone = esc(zone, 'red'); flags.push(`${label} juda past (shok xavfi)`);
  } else if ((hasSys && sys >= 130) || (hasDia && dia >= 85)) {
    zone = esc(zone, 'amber'); flags.push(`${label} meʼyordan yuqori`);
  } else if ((hasSys && sys < 100) || (hasDia && dia < 65)) {
    zone = esc(zone, 'amber'); flags.push(`${label} meʼyordan past`);
  }
  return zone;
}

function tempCheck(d, flags, zone) {
  const temp = parseFloat(d.temperature);
  if (!d.temperature || isNaN(temp)) return zone;
  if (temp >= 38) { zone = esc(zone, 'red'); flags.push('Tana harorati juda yuqori (infeksiya xavfi)'); }
  else if (temp < 35) { zone = esc(zone, 'red'); flags.push('Tana harorati juda past (gipotermiya xavfi)'); }
  else if (temp >= 37.5) { zone = esc(zone, 'amber'); flags.push('Harorat meʼyordan biroz yuqori'); }
  else if (temp < 36) { zone = esc(zone, 'amber'); flags.push('Harorat meʼyordan biroz past'); }
  return zone;
}

function computeZoneMother(d) {
  let zone = 'green'; const flags = [];
  zone = bpCheck(d, flags, zone, 'Qon bosimi (preeklampsiya xavfi)');
  const hb = parseFloat(d.hemoglobin);
  if (d.hemoglobin && !isNaN(hb)) {
    if (hb < 7) { zone = esc(zone, 'red'); flags.push('Ogʼir kamqonlik (Hb < 7)'); }
    else if (hb > 18) { zone = esc(zone, 'red'); flags.push('Gemoglobin gʼayritabiiy yuqori — qiymatni tekshiring'); }
    else if (hb < 11) { zone = esc(zone, 'amber'); flags.push('Kamqonlik belgisi (Hb < 11)'); }
    else if (hb > 15) { zone = esc(zone, 'amber'); flags.push('Gemoglobin meʼyordan yuqori'); }
  }
  zone = tempCheck(d, flags, zone);
  if (flags.length === 0) flags.push('Koʼrsatkichlar meʼyorida');
  return { zone, flags };
}

function computeZoneNewborn(d) {
  let zone = 'green'; const flags = [];
  const weight = parseFloat(d.weight);
  zone = tempCheck(d, flags, zone);
  if (d.jaundice === 'severe') { zone = esc(zone, 'red'); flags.push('Kuchli sariqlik (zardob)'); }
  else if (d.jaundice === 'mild') { zone = esc(zone, 'amber'); flags.push('Yengil sariqlik kuzatilmoqda'); }
  if (d.weight && !isNaN(weight)) {
    if (weight < 2000) { zone = esc(zone, 'red'); flags.push('Vazn juda past (ogʼir past vazn)'); }
    else if (weight < 2500) { zone = esc(zone, 'amber'); flags.push('Vazn meʼyordan past'); }
    else if (weight > 4500) { zone = esc(zone, 'amber'); flags.push('Vazn meʼyordan yuqori'); }
  }
  if (d.feeding === 'poor') { zone = esc(zone, 'red'); flags.push('Emizishda muammo'); }
  if (flags.length === 0) flags.push('Koʼrsatkichlar meʼyorida');
  return { zone, flags };
}

function computeZoneChronic(d) {
  let zone = 'green'; const flags = [];
  zone = bpCheck(d, flags, zone, 'Qon bosimi (yurak-qon tomir xavfi)');
  const glucose = parseFloat(d.glucose);
  if (d.glucose && !isNaN(glucose)) {
    if (glucose >= 200) { zone = esc(zone, 'red'); flags.push('Qon shakar juda yuqori (≥200 mg/dL)'); }
    else if (glucose < 54) { zone = esc(zone, 'red'); flags.push('Qon shakar juda past (gipoglikemiya xavfi)'); }
    else if (glucose >= 140) { zone = esc(zone, 'amber'); flags.push('Qon shakar meʼyordan yuqori'); }
    else if (glucose < 70) { zone = esc(zone, 'amber'); flags.push('Qon shakar meʼyordan past'); }
  }
  if (d.swelling === 'severe') { zone = esc(zone, 'red'); flags.push('Kuchli shish (yurak yetishmovchiligi belgisi)'); }
  else if (d.swelling === 'mild') { zone = esc(zone, 'amber'); flags.push('Yengil shish kuzatilmoqda'); }
  if (d.breathlessness === 'severe') { zone = esc(zone, 'red'); flags.push('Kuchli nafas qisilishi'); }
  else if (d.breathlessness === 'mild') { zone = esc(zone, 'amber'); flags.push('Harakatda nafas qisilishi bor'); }
  if (flags.length === 0) flags.push('Koʼrsatkichlar meʼyorida');
  return { zone, flags };
}

function computeZoneElderly(d) {
  let zone = 'green'; const flags = [];
  zone = bpCheck(d, flags, zone);
  zone = tempCheck(d, flags, zone);
  if (d.mobility === 'bedbound') { zone = esc(zone, 'amber'); flags.push('Yotoq holatda — yiqilish/yotoq yarasi xavfi'); }
  if (d.livesAlone === 'yes' && d.mobility !== 'independent') { zone = esc(zone, 'amber'); flags.push('Yolgʼiz yashaydi, kundalik yordamga muhtoj'); }
  if (d.medsAdherence === 'no') { zone = esc(zone, 'red'); flags.push('Dori qabul qilishda uzilish bor'); }
  if (flags.length === 0) flags.push('Koʼrsatkichlar meʼyorida');
  return { zone, flags };
}

function computeZone(d) {
  switch (d.type) {
    case 'mother': return computeZoneMother(d);
    case 'newborn': return computeZoneNewborn(d);
    case 'chronic': return computeZoneChronic(d);
    case 'elderly': return computeZoneElderly(d);
    default: return { zone: 'green', flags: ['Koʼrsatkichlar meʼyorida'] };
  }
}

const ZONE_LABEL = { red: 'Qizil', amber: 'Sariq', green: 'Yashil' };
const ZONE_COLOR = { red: T.red, amber: T.amber, green: T.green };
const ZONE_BG = { red: T.redBg, amber: T.amberBg, green: T.greenBg };

const SEVERITY_LABEL = { high: 'Juda jiddiy', medium: "Oʼrtacha", low: 'Kam' };
const SEVERITY_COLOR = { high: T.red, medium: T.amber, low: T.green };
const SEVERITY_BG = { high: T.redBg, medium: T.amberBg, low: T.greenBg };
const REQUEST_STATUS_LABEL = { pending: 'Yangi', reviewed: "Koʼrib chiqildi", converted: 'Bemorga aylantirildi' };

function emptyPatient(type = 'mother') {
  return {
    id: null, type, name: '', age: '', village: '', status: 'active', location: null, geo: null,
    week: '', bpSys: '', bpDia: '', hemoglobin: '', temperature: '',
    weight: '', jaundice: 'none', feeding: 'ok',
    glucose: '', swelling: 'none', breathlessness: 'none',
    mobility: 'independent', livesAlone: 'no', medsAdherence: 'yes',
    notes: '', createdByName: '', createdById: '', sourceRequestId: '',
    followUpDate: '', followUpNote: '',
  };
}

// Asks Claude to read the nurse's free-text note and suggest a short,
// actionable follow-up recommendation plus how many days until the next
// visit. Only works inside the Claude-hosted preview (which proxies the
// API call); on a plain deployed website this will fail gracefully and
// the nurse can just pick a date by hand instead.
async function getAiFollowUpSuggestion(noteText, patientTypeLabel) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 300,
      messages: [{
        role: 'user',
        content: `Sen qishloq patronaj hamshirasiga yordam beruvchi tibbiy yordamchisan. ` +
          `Hamshira "${patientTypeLabel}" turidagi bemor haqida quyidagi izohni yozdi: "${noteText}"\n\n` +
          `Faqat quyidagi JSON formatida javob ber, boshqa hech qanday matn yozma, izoh qo'shma:\n` +
          `{"suggestion": "o'zbek tilida, 1-2 gapli, amaliy va tushunarli tavsiya", "days": (butun son, 1 dan 30 gacha, necha kundan keyin qayta tashrif buyurish tavsiya etiladi)}`,
      }],
    }),
  });
  const data = await response.json();
  const text = (data.content || []).map(b => b.text || '').join('');
  const clean = text.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(clean);
  const days = Math.max(1, Math.min(30, parseInt(parsed.days, 10) || 7));
  return { suggestion: String(parsed.suggestion || '').trim(), days };
}

function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Open-ended health-question chat for citizens. Same Claude-in-artifact
// mechanism as the nurse's AI suggestion feature — only works inside the
// Claude preview, not on a plain deployed site (needs a real backend there).
async function getAiChatReply(history) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      system: "Sen RuralCare ilovasidagi yordamchisan — O'zbekiston qishloqlaridagi oddiy fuqarolarga sog'liq savollari bo'yicha umumiy, tushunarli maslahat berasan. " +
        "Har doim o'zbek tilida, sodda va qisqa (3-5 gap) javob ber. Tashxis qo'ymaysan. " +
        "Ikki holat bor: " +
        "(1) Agar odam hali shifokorga bormagan bo'lsa va alomatlarini tasvirlayotgan bo'lsa — faqat umumiy, aniq bo'lmagan (nospetsifik) yo'nalish ber (masalan dam olish, suyuqlik ichish, kuzatish kabi), aniq dori nomi yoki dozasini hech qachon tavsiya qilma, va javobing oxirida albatta shifokor yoki patronaj hamshirasiga ko'rinish kerakligini ayt. " +
        "(2) Agar odam shifokorga borib kelgan va unga dori-darmon (nomi, necha mahal, soati) belgilangan bo'lsa — shu ma'lumotni to'liq aniqlashtirish uchun savol ber (dorining nomi, kuniga necha marta, aynan soat nechada, necha kun davomida ichish kerak), toki keyinroq eslatma tizimi shu ma'lumot asosida unga signal bera olsin. " +
        "Suhbat davom etaversa ham (necha marta bo'lishidan qat'iy nazar), har doim shu ikki qoidaga rioya qilib, oldingi xabarlarni hisobga olib javob berishda davom et. " +
        "Har doim samimiy va qisqa yoz.",
      messages: history.map(m => ({ role: m.role, content: m.text })),
    }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error.message || 'API error');
  const text = (data.content || []).map(b => b.text || '').join('');
  if (!text) throw new Error('Empty response');
  return text.trim();
}

// After a chat exchange mentions medication, this asks Claude to pull out
// a structured reminder list (medicine name, times of day, days, duration)
// from the whole conversation so far. Returns an empty array if nothing
// concrete was found yet — the chat keeps asking clarifying questions
// until the person has given enough detail.
async function extractMedicationReminders(history) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: 'Quyidagi suhbatni oʼqib, unda tilga olingan har bir dori-darmon uchun eslatma maʼlumotini chiqar. ' +
          'Faqat JSON formatida javob ber, boshqa hech narsa yozma: ' +
          '{"reminders": [{"medicine": "dori nomi", "times": ["HH:MM", ...], "days": "har kuni yoki masalan dush-chor-juma", "durationDays": son yoki null, "notes": "qisqa izoh"}]}. ' +
          'Agar hali yetarli aniq maʼlumot (soat va kunlar) boʼlmasa, "reminders": [] qaytar.\n\n' +
          'Suhbat:\n' + history.map(m => `${m.role === 'user' ? 'Fuqaro' : 'Yordamchi'}: ${m.text}`).join('\n'),
      }],
    }),
  });
  const data = await response.json();
  const text = (data.content || []).map(b => b.text || '').join('');
  const clean = text.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(clean);
  return Array.isArray(parsed.reminders) ? parsed.reminders : [];
}

// ---------- Local notification + alarm helpers (client-side only) ----------
// These work while the app/tab is open (foreground or background tab).
// They do NOT reliably fire once the browser is fully closed — that needs
// real Web Push + a backend scheduler (Firebase Cloud Functions), which is
// documented as a next step rather than built here.
async function ensureNotificationPermission() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  const res = await Notification.requestPermission();
  return res === 'granted';
}

function notifyBrowser(title, body) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/pwa-192.png' });
    }
  } catch (e) { /* ignore */ }
}

function playAlarmSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.22, 0.44].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = i % 2 === 0 ? 880 : 660;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.18);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.2);
    });
  } catch (e) { /* ignore */ }
}


// ---------- UI atoms ----------
function ZoneRing({ zone, size = 44, initials }) {
  const c = ZONE_COLOR[zone] || T.line;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      border: `3px solid ${c}`, display: 'flex', alignItems: 'center',
      justifyContent: 'center', flexShrink: 0, background: '#fff',
    }}>
      <span style={{ fontFamily: 'Fraunces, serif', fontWeight: 600, fontSize: size * 0.36, color: c }}>
        {initials}
      </span>
    </div>
  );
}

function ZonePill({ zone }) {
  return (
    <span style={{
      fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 999,
      background: ZONE_BG[zone], color: ZONE_COLOR[zone], letterSpacing: 0.2,
    }}>
      {ZONE_LABEL[zone]} zona
    </span>
  );
}

function StatusPill({ status }) {
  const recovered = status === 'recovered';
  return (
    <span style={{
      fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 999,
      background: recovered ? '#EAEFEC' : T.greenBg, color: recovered ? T.inkSoft : T.green,
    }}>
      {recovered ? 'Tuzaldi' : 'Faol'}
    </span>
  );
}

function TypeTag({ type }) {
  const Icon = TYPE_ICON[type] || User;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, color: T.inkSoft }}>
      <Icon size={13} /> {TYPE_LABEL[type]}
    </span>
  );
}

function Field({ label, children, hint }) {
  return (
    <label style={{ display: 'block', marginBottom: 16 }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 6 }}>{label}</span>
      {children}
      {hint && <span style={{ display: 'block', fontSize: 11.5, color: '#8CA39C', marginTop: 4 }}>{hint}</span>}
    </label>
  );
}

function FieldBlock({ label, children, hint }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 6 }}>{label}</span>
      {children}
      {hint && <span style={{ display: 'block', fontSize: 11.5, color: '#8CA39C', marginTop: 8 }}>{hint}</span>}
    </div>
  );
}

const inputStyle = {
  width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10,
  border: `1.5px solid ${T.line}`, fontSize: 15, fontFamily: 'IBM Plex Sans, sans-serif',
  color: T.ink, background: '#fff', outline: 'none',
};

// ---------- Real map (Leaflet + OpenStreetMap) — used only when online ----------
// Loads the Leaflet library from a CDN at runtime (it isn't a pre-bundled
// dependency), so this only works with internet access. No API key needed —
// OpenStreetMap tiles are free for reasonable use, unlike Google Maps.
let leafletLoadPromise = null;
function loadLeaflet() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;
  leafletLoadPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Leaflet load timed out')), 10000);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    script.async = true;
    script.onload = () => { clearTimeout(timer); resolve(window.L); };
    script.onerror = () => { clearTimeout(timer); reject(new Error('Leaflet failed to load')); };
    document.body.appendChild(script);
  });
  return leafletLoadPromise;
}

const NAVOIY_CENTER = [40.104, 65.379]; // fallback center: Navoiy city

function RealMap({ points = [], center, zoom = 13, pickable = false, onPick, marker, height = 300 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current) return;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      const initialCenter = center || (points[0] ? [points[0].lat, points[0].lng] : NAVOIY_CENTER);
      const map = L.map(containerRef.current, { attributionControl: true }).setView(initialCenter, zoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);
      if (pickable && onPick) {
        map.on('click', (e) => onPick(e.latlng.lat, e.latlng.lng));
      }
      mapRef.current = map;
      setReady(true);
    }).catch((err) => {
      console.error('RealMap: Leaflet load failed', err);
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => {
    if (!ready || !window.L || !mapRef.current) return;
    const L = window.L;
    layersRef.current.forEach(l => mapRef.current.removeLayer(l));
    layersRef.current = [];
    (points || []).forEach(p => {
      const dot = L.circleMarker([p.lat, p.lng], {
        radius: 10, color: '#fff', weight: 3,
        fillColor: ZONE_COLOR[p.zone] || T.primary, fillOpacity: 1,
      }).addTo(mapRef.current);
      if (p.onClick) dot.on('click', p.onClick);
      if (p.label) dot.bindTooltip(p.label);
      layersRef.current.push(dot);
    });
    if (marker) {
      const pin = L.marker([marker.lat, marker.lng]).addTo(mapRef.current);
      layersRef.current.push(pin);
      mapRef.current.setView([marker.lat, marker.lng], mapRef.current.getZoom());
    }
  }, [ready, points, marker]);

  if (failed) {
    return (
      <div style={{
        minHeight: height, borderRadius: 16, background: T.bg, border: `1.5px dashed ${T.line}`,
        padding: 16,
      }}>
        <div style={{ textAlign: 'center', marginBottom: points.length > 0 ? 12 : 0 }}>
          <span style={{ fontSize: 12, color: T.inkSoft }}>Xarita rasmlarini yuklab bo'lmadi.</span>
          <button type="button" onClick={() => setAttempt(a => a + 1)} style={{
            display: 'block', margin: '8px auto 0', background: T.primary, color: '#fff', border: 'none',
            borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 700,
          }}>
            Qayta urinish
          </button>
        </div>
        {points.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
            {points.map((p, i) => (
              <a key={i} href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                target="_blank" rel="noopener noreferrer"
                onClick={p.onClick}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 10,
                  background: '#fff', border: `1px solid ${T.line}`, textDecoration: 'none', fontSize: 12.5, color: T.ink,
                }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: ZONE_COLOR[p.zone] || T.primary, flexShrink: 0 }} />
                {p.label || `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`}
              </a>
            ))}
          </div>
        )}
        {marker && (
          <p style={{ fontSize: 11.5, color: T.inkSoft, textAlign: 'center', marginTop: 10 }}>
            Joylashuv baribir saqlanadi: {marker.lat.toFixed(5)}, {marker.lng.toFixed(5)} — faqat rasm ko'rinmayapti.
          </p>
        )}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height, borderRadius: 16, overflow: 'hidden', border: `1.5px solid ${T.line}` }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {!ready && (
        <div style={{
          position: 'absolute', inset: 0, background: T.bg, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Loader2 size={20} color={T.inkSoft} className="spin" />
        </div>
      )}
    </div>
  );
}

// Picks a real GPS point using the device's location when online, showing an
// interactive real map; falls back to the offline schematic tap-picker when
// there's no connectivity or GPS permission is denied.
function LocationPicker({ pickedGeo, onPickGeo, pickedSchematic, onPickSchematic }) {
  const [networkOn] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : false);
  const [gpsStatus, setGpsStatus] = useState('idle'); // idle | locating | ok | denied

  function useMyLocation() {
    if (!('geolocation' in navigator)) { setGpsStatus('denied'); return; }
    setGpsStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => { onPickGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGpsStatus('ok'); },
      () => setGpsStatus('denied'),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  if (networkOn) {
    return (
      <div>
        <button type="button" onClick={useMyLocation} style={{
          width: '100%', padding: '10px', borderRadius: 10, border: `1.5px solid ${T.primary}`,
          background: T.greenBg, color: T.primary, fontWeight: 700, fontSize: 12.5, marginBottom: 10,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
        }}>
          <MapPin size={14} /> {gpsStatus === 'locating' ? 'Aniqlanmoqda...' : "Mening joylashuvimdan foydalanish"}
        </button>
        <RealMap
          height={260}
          pickable
          onPick={(lat, lng) => onPickGeo({ lat, lng })}
          marker={pickedGeo}
          center={pickedGeo ? [pickedGeo.lat, pickedGeo.lng] : undefined}
        />
        <p style={{ fontSize: 11, color: T.inkSoft, marginTop: 8 }}>
          {pickedGeo ? "✓ Aniq joylashuv belgilandi" : "Xaritani bosib ham belgilash mumkin"}
        </p>
      </div>
    );
  }

  return (
    <div>
      <SchematicMap size={260} pickable onPick={(x, y) => onPickSchematic({ x, y })} marker={pickedSchematic} />
      <p style={{ fontSize: 11, color: T.inkSoft, marginTop: 8 }}>
        Internet yo'q — taxminiy joy belgilandi. Internet kelganda aniq GPS bilan yangilashingiz mumkin.
      </p>
    </div>
  );
}

// ---------- Schematic offline map ----------
// No real map tiles are loaded (those require internet). Instead this draws a
// relative schematic: a center "FAP" node plus distance rings, and patients
// are placed by the nurse tapping where they are relative to that center.
function SchematicMap({ size = 300, centerLabel = 'FAP', points = [], pickable = false, onPick, marker }) {
  function pickAt(clientX, clientY, rect) {
    const x = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(2, Math.min(98, ((clientY - rect.top) / rect.height) * 100));
    onPick(x, y);
  }
  function handlePointerUp(e) {
    if (!pickable || !onPick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pickAt(e.clientX, e.clientY, rect);
  }
  function handleTouchEnd(e) {
    if (!pickable || !onPick) return;
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    pickAt(t.clientX, t.clientY, rect);
  }
  return (
    <div
      onPointerUp={handlePointerUp}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'relative', width: '100%', maxWidth: size, height: size, margin: '0 auto',
        borderRadius: 20, background: 'radial-gradient(circle at 50% 50%, #F3F8F5 0%, #E7EFEA 100%)',
        border: `1.5px solid ${T.line}`, overflow: 'hidden',
        cursor: pickable ? 'crosshair' : 'default',
        touchAction: pickable ? 'none' : 'auto',
        userSelect: 'none', WebkitUserSelect: 'none',
      }}>
      {[0.34, 0.67, 1].map((r, i) => (
        <div key={i} style={{
          position: 'absolute', left: '50%', top: '50%',
          width: `${r * 100}%`, height: `${r * 100}%`,
          transform: 'translate(-50%,-50%)', borderRadius: '50%',
          border: `1px dashed ${T.line}`,
        }} />
      ))}
      {[18, 70, 145, 250, 300].map((deg, i) => (
        <div key={`road-${i}`} style={{
          position: 'absolute', left: '50%', top: '50%', width: '2px', height: '48%',
          background: 'repeating-linear-gradient(to bottom, #C9D4CE 0, #C9D4CE 5px, transparent 5px, transparent 9px)',
          transformOrigin: 'top center', transform: `rotate(${deg}deg)`,
        }} />
      ))}
      <div style={{
        position: 'absolute', bottom: 8, left: 10, fontSize: 9, color: '#8CA39C',
        display: 'flex', alignItems: 'center', gap: 4,
      }}>
        <span style={{ width: 14, height: 1.5, background: '#8CA39C' }} /> ≈ shartli masofa
      </div>
      <span style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', fontSize: 10, color: T.inkSoft, fontWeight: 600 }}>SHIMOL</span>
      <span style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', fontSize: 10, color: T.inkSoft, fontWeight: 600 }}>JANUB</span>
      <span style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: T.inkSoft, fontWeight: 600 }}>G'ARB</span>
      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: T.inkSoft, fontWeight: 600 }}>SHARQ</span>

      <div style={{
        position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, zIndex: 2,
      }}>
        <div style={{
          width: 28, height: 28, borderRadius: 8, background: T.primaryDark,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
        }}>
          <Building2 size={15} color="#fff" />
        </div>
        <span style={{ fontSize: 9.5, fontWeight: 700, color: T.primaryDark, background: '#fff', padding: '1px 5px', borderRadius: 4 }}>{centerLabel}</span>
      </div>

      {points.map(p => (
        <button key={p.id} type="button" onClick={(e) => { e.stopPropagation(); p.onClick && p.onClick(); }}
          style={{
            position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%,-50%)',
            background: 'none', border: 'none', padding: 4, zIndex: 1,
          }}>
          <div style={{
            width: 20, height: 20, borderRadius: '50%', background: ZONE_COLOR[p.zone],
            border: '2.5px solid #fff', boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
          }} />
        </button>
      ))}

      {marker && (
        <div style={{
          position: 'absolute', left: `${marker.x}%`, top: `${marker.y}%`,
          transform: 'translate(-50%,-100%)', zIndex: 3, pointerEvents: 'none',
        }}>
          <MapPin size={28} color={T.primary} fill={T.primary} strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}

// ---------- Patient-management app (used after nurse login) ----------
function PatronajApp({ nurse, onExitToProfile }) {
  const [view, setView] = useState('list'); // list | form | detail | sync | map | requests | requestDetail
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [networkOn, setNetworkOn] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : false);
  const [syncing, setSyncing] = useState(false);
  const [syncLog, setSyncLog] = useState([]);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [error, setError] = useState('');
  const [requests, setRequests] = useState([]);
  const [requestDetailId, setRequestDetailId] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiLastSuggestion, setAiLastSuggestion] = useState('');
  const { t } = useTranslation();

  useVoiceRegister(`Hamshira ilovasi. Asosiy bo'limlar mavjud`, [
    { label: 'Bemorlar', onSelect: () => setView('list') },
    { label: 'Xarita', onSelect: () => setView('map') },
    { label: 'Murojaatlar', onSelect: () => setView('requests') },
    { label: 'Sinxron', onSelect: () => setView('sync') },
    { label: 'Yangi bemor qoʼshish', onSelect: () => openNew() },
    { label: 'Profilga qaytish', onSelect: onExitToProfile },
  ], 'nurse');

  // Track the device's real connectivity — no manual override, this reflects
  // actual WiFi/mobile-data state so offline behaviour is genuine, not simulated.
  useEffect(() => {
    function updateStatus() { setNetworkOn(navigator.onLine); }
    updateStatus();
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    return () => {
      window.removeEventListener('online', updateStatus);
      window.removeEventListener('offline', updateStatus);
    };
  }, []);

  // Auto-sync the moment internet becomes available — covers both "just
  // reconnected while the app is open" and "app was opened while already
  // online with leftover unsynced records". No button press required.
  useEffect(() => {
    if (!loading && networkOn) {
      const hasPending = patients.some(p => !p.synced);
      if (hasPending && !syncing) simulateSync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [networkOn, loading]);

  useEffect(() => {
    (async () => {
      try {
        const res = await storage.get('patronaj:patients');
        setPatients(res ? JSON.parse(res.value) : []);
      } catch (e) { setPatients([]); }
      try {
        const log = await storage.get('patronaj:synclog');
        setSyncLog(log ? JSON.parse(log.value) : []);
      } catch (e) { setSyncLog([]); }
      try {
        const req = await storage.get('ruralcare:requests');
        setRequests(req ? JSON.parse(req.value) : []);
      } catch (e) { setRequests([]); }
      setLoading(false);
    })();
  }, []);

  // Live-ish updates: poll for new citizen requests every few seconds so a
  // murojaat submitted from another phone shows up here without the nurse
  // needing to manually refresh — important for a two-device demo. When a
  // genuinely new pending request appears, also fire a local notification +
  // alarm sound so the nurse notices even without staring at the screen.
  useEffect(() => {
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const req = await storage.get('ruralcare:requests');
        const fresh = req ? JSON.parse(req.value) : [];
        if (!cancelled) {
          setRequests(prev => {
            if (JSON.stringify(prev) === JSON.stringify(fresh)) return prev;
            const prevIds = new Set(prev.map(r => r.id));
            const justArrived = fresh.filter(r => !prevIds.has(r.id) && r.status === 'pending');
            justArrived.forEach(r => {
              if (!nurse.fap || !r.targetFap || r.targetFap.trim().toLowerCase() === nurse.fap.trim().toLowerCase()) {
                notifyBrowser('Yangi murojaat', r.complaint ? r.complaint.slice(0, 80) : 'Fuqarodan yangi murojaat keldi');
                playAlarmSound();
              }
            });
            return fresh;
          });
        }
      } catch (e) { /* keep last known state on transient failure */ }
    }, 3000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [nurse.fap]);

  // Ask for notification permission once, on entering the nurse app, so
  // background alerts above actually have permission to show.
  useEffect(() => { ensureNotificationPermission(); }, []);

  const persist = useCallback(async (next) => {
    setPatients(next);
    try {
      const res = await storage.set('patronaj:patients', JSON.stringify(next));
      setError(res ? '' : "Saqlashda muammo bo'ldi. Qayta urinib ko'ring.");
    } catch (e) {
      console.error('storage.set failed', e);
      setError("Saqlashda muammo bo'ldi. Qayta urinib ko'ring.");
    }
  }, []);

  const persistLog = useCallback(async (next) => {
    setSyncLog(next);
    try {
      await storage.set('patronaj:synclog', JSON.stringify(next));
    } catch (e) { /* non-critical */ }
  }, []);

  const persistRequests = useCallback(async (next) => {
    setRequests(next);
    try {
      await storage.set('ruralcare:requests', JSON.stringify(next));
    } catch (e) { /* non-critical */ }
  }, []);

  async function markRequestReviewed(req) {
    const next = requests.map(r => r.id === req.id ? { ...r, status: 'reviewed', reviewedAt: new Date().toISOString() } : r);
    await persistRequests(next);
  }

  function convertRequestToPatient(req) {
    const patientType = req.source === 'quick' && req.quickCategory ? req.quickCategory : 'elderly';
    const geoLine = req.geo
      ? `\nGPS: ${req.geo.lat.toFixed(5)}, ${req.geo.lng.toFixed(5)} — https://www.google.com/maps/dir/?api=1&destination=${req.geo.lat},${req.geo.lng}`
      : '';
    setEditing({
      ...emptyPatient(patientType),
      name: req.citizenName || '',
      age: req.age || '',
      village: req.village || '',
      location: req.location || null,
      geo: req.geo || null,
      notes: `Fuqaro murojaati orqali qoʼshildi (${new Date(req.createdAt).toLocaleString('uz-UZ')}): ${req.complaint}${geoLine}`,
      sourceRequestId: req.id,
    });
    setView('form');
  }

  function openNew() {
    setEditing(emptyPatient('mother'));
    setAiError(''); setAiLastSuggestion('');
    setView('form');
  }

  function openEdit(p) {
    setEditing({ ...emptyPatient(p.type), ...p });
    setAiError(''); setAiLastSuggestion('');
    setView('form');
  }

  async function requestAiSuggestion() {
    if (!editing || !editing.notes.trim()) {
      setAiError("Avval izoh maydoniga bemor holatini yozing.");
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const { suggestion, days } = await getAiFollowUpSuggestion(editing.notes, TYPE_LABEL[editing.type]);
      setAiLastSuggestion(suggestion);
      setEditing(prev => ({ ...prev, followUpDate: addDaysIso(days), followUpNote: suggestion }));
    } catch (e) {
      console.error('AI suggestion failed', e);
      setAiError("AI tavsiya xizmati hozir ishlamayapti (bu faqat Claude preview ichida ishlaydi). Sanani qo'lda tanlashingiz mumkin.");
    } finally {
      setAiLoading(false);
    }
  }

  async function savePatient(e) {
    e.preventDefault();
    const d = editing;
    if (!d.name.trim()) { setError('Ism kiritilishi shart.'); return; }
    setError('');
    const result = computeZone(d);
    const record = {
      ...d,
      id: d.id || `p_${Date.now()}`,
      createdByName: d.createdByName || nurse.fullName,
      createdById: d.createdById || nurse.personalId,
      zone: result.zone,
      flags: result.flags,
      updatedAt: new Date().toISOString(),
      synced: false,
    };
    const next = d.id ? patients.map(p => p.id === d.id ? record : p) : [record, ...patients];
    await persist(next);
    if (d.sourceRequestId) {
      const nextReq = requests.map(r => r.id === d.sourceRequestId
        ? { ...r, status: 'converted', convertedPatientId: record.id, reviewedAt: new Date().toISOString() }
        : r);
      await persistRequests(nextReq);
    }
    setEditing(null);
    setView('list');
  }

  async function toggleStatus(p) {
    const next = patients.map(x => x.id === p.id
      ? { ...x, status: x.status === 'recovered' ? 'active' : 'recovered', synced: false, updatedAt: new Date().toISOString() }
      : x);
    await persist(next);
  }

  async function clearFollowUp(p) {
    const next = patients.map(x => x.id === p.id
      ? { ...x, followUpDate: '', followUpNote: '', synced: false, updatedAt: new Date().toISOString() }
      : x);
    await persist(next);
  }

  async function simulateSync() {
    if (!networkOn) return;
    setSyncing(true);
    await new Promise(r => setTimeout(r, 1400));
    const pending = patients.filter(p => !p.synced).length;
    const next = patients.map(p => ({ ...p, synced: true }));
    await persist(next);
    await persistLog([
      { id: `s_${Date.now()}`, count: pending, at: new Date().toISOString() },
      ...syncLog,
    ]);
    setSyncing(false);
  }

  const pendingCount = patients.filter(p => !p.synced).length;
  // A nurse only sees requests addressed to their own FAP/qishloq — if their
  // profile has no FAP set, or a request has no target (legacy), fall back to
  // showing it rather than hiding it silently.
  const myRequests = requests.filter(r =>
    !nurse.fap || !r.targetFap || r.targetFap.trim().toLowerCase() === nurse.fap.trim().toLowerCase()
  );
  const pendingRequestsCount = myRequests.filter(r => r.status === 'pending').length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const dueReminders = patients.filter(p => p.followUpDate && p.status !== 'recovered' && p.followUpDate <= todayIso);
  const filtered = patients.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.village || '').toLowerCase().includes(search.toLowerCase());
    const matchesType = filterType === 'all' || p.type === filterType;
    return matchesSearch && matchesType;
  });
  const detailPatient = patients.find(p => p.id === detailId);
  const mappablePatients = patients.filter(p => p.status !== 'recovered' && (p.location || p.geo));
  const unlocatedActive = patients.filter(p => p.status !== 'recovered' && !p.location && !p.geo);
  const geoPatients = mappablePatients.filter(p => p.geo);
  const schematicOnlyPatients = mappablePatients.filter(p => !p.geo && p.location);

  return (
    <div style={{
      minHeight: '100vh', background: T.bg, fontFamily: 'IBM Plex Sans, sans-serif',
      color: T.ink, display: 'flex', justifyContent: 'center',
    }}>
      <style>{FONTS}{`
        * { -webkit-tap-highlight-color: transparent; }
        button { font-family: inherit; cursor: pointer; }
        input:focus, select:focus, textarea:focus { border-color: ${T.primary} !important; box-shadow: 0 0 0 3px rgba(31,111,99,0.12); }
        .chip::-webkit-scrollbar { display: none; }
      `}</style>

      <div style={{ width: '100%', maxWidth: 480, minHeight: '100vh', background: T.bg, display: 'flex', flexDirection: 'column' }}>

        {/* Status bar */}
        <div style={{
          background: T.primaryDark, color: '#fff', padding: '10px 18px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {networkOn ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span style={{ opacity: 0.9 }}>{networkOn ? 'Internet ulangan' : 'Offline rejim'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: 0.9 }}>
            <Clock size={13} />
            <span>{pendingCount > 0 ? `${pendingCount} ta yuborilmagan` : 'Barchasi sinxron'}</span>
          </div>
        </div>

        {/* Logged-in nurse strip */}
        <button onClick={onExitToProfile} style={{
          background: T.surface, border: 'none', borderBottom: `1.5px solid ${T.line}`,
          padding: '9px 18px', display: 'flex', alignItems: 'center', gap: 8,
          fontSize: 12.5, color: T.inkSoft, width: '100%', justifyContent: 'flex-start',
        }}>
          <div style={{
            width: 20, height: 20, borderRadius: '50%', background: T.primary, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10.5, fontWeight: 700, flexShrink: 0,
          }}>
            {(nurse.fullName || '?').slice(0, 1).toUpperCase()}
          </div>
          <span style={{ fontWeight: 600, color: T.ink }}>{nurse.fullName}</span>
          <span>· {nurse.fap || 'FAP koʼrsatilmagan'}</span>
          <span style={{ marginLeft: 'auto', color: T.primary, fontWeight: 600 }}>Profil →</span>
        </button>

        {/* Header */}
        <div style={{ padding: '20px 20px 16px', background: T.bg }}>
          {view === 'list' && (
            <>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                RuralCare
              </div>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, margin: '4px 0 0' }}>
                Bemorlar ro'yxati
              </h1>
            </>
          )}
          {view === 'form' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={() => { setEditing(null); setView('list'); }}
                style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 10, padding: 8, display: 'flex' }}>
                <ChevronLeft size={18} color={T.ink} />
              </button>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 600, margin: 0 }}>
                {editing?.id ? 'Bemorni tahrirlash' : 'Yangi bemor'}
              </h1>
            </div>
          )}
          {view === 'detail' && detailPatient && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={() => { setDetailId(null); setView('list'); }}
                style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 10, padding: 8, display: 'flex' }}>
                <ChevronLeft size={18} color={T.ink} />
              </button>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 600, margin: 0 }}>
                {detailPatient.name}
              </h1>
            </div>
          )}
          {view === 'sync' && (
            <>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                RuralCare
              </div>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, margin: '4px 0 0' }}>
                Sinxronizatsiya
              </h1>
            </>
          )}
          {view === 'map' && (
            <>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                RuralCare
              </div>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, margin: '4px 0 0' }}>
                Bemorlar joylashuvi
              </h1>
            </>
          )}
          {view === 'requests' && (
            <>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                RuralCare
              </div>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, margin: '4px 0 0' }}>
                Murojaatlar
              </h1>
            </>
          )}
          {view === 'requestDetail' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={() => { setRequestDetailId(null); setView('requests'); }}
                style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 10, padding: 8, display: 'flex' }}>
                <ChevronLeft size={18} color={T.ink} />
              </button>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 600, margin: 0 }}>
                Murojaat tafsiloti
              </h1>
            </div>
          )}
        </div>

        {/* Body */}
        <div style={{ flex: 1, padding: '0 20px 100px', overflowY: 'auto' }}>

          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 60, color: T.inkSoft }}>
              <Loader2 size={20} className="spin" style={{ marginRight: 8 }} /> Yuklanmoqda...
            </div>
          )}

          {!loading && view === 'list' && (
            <>
              {dueReminders.length > 0 && (
                <div style={{
                  background: '#F3F0FA', border: `1.5px solid #E1DAF0`, borderRadius: 16,
                  padding: 14, marginBottom: 16,
                }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#6B4FA8', marginBottom: 8 }}>
                    ✨ Bugun tashrif buyurish tavsiya etilgan ({dueReminders.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {dueReminders.map(p => (
                      <button key={p.id} onClick={() => { setDetailId(p.id); setView('detail'); }}
                        style={{
                          background: '#fff', border: 'none', borderRadius: 10, padding: '9px 11px',
                          display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', fontSize: 13,
                        }}>
                        <ZoneRing zone={p.zone} size={26} initials={p.name.slice(0, 1).toUpperCase()} />
                        <span style={{ flex: 1, fontWeight: 600 }}>{p.name}</span>
                        <span style={{ color: '#6B4FA8', fontSize: 11 }}>
                          {new Date(p.followUpDate).toLocaleDateString('uz-UZ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ position: 'relative', marginBottom: 12 }}>
                <Search size={16} color={T.inkSoft} style={{ position: 'absolute', left: 13, top: 13 }} />
                <input
                  placeholder="Ism yoki qishloq bo'yicha qidirish"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ ...inputStyle, paddingLeft: 38 }}
                />
              </div>

              <div className="chip" style={{ display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 16, paddingBottom: 2 }}>
                {[{ key: 'all', label: 'Barchasi' }, ...PATIENT_TYPES].map(t => (
                  <button key={t.key} onClick={() => setFilterType(t.key)}
                    style={{
                      flexShrink: 0, padding: '7px 13px', borderRadius: 999, fontSize: 12.5, fontWeight: 600,
                      border: `1.5px solid ${filterType === t.key ? T.primary : T.line}`,
                      background: filterType === t.key ? T.primary : T.surface,
                      color: filterType === t.key ? '#fff' : T.inkSoft, whiteSpace: 'nowrap',
                    }}>
                    {t.label}
                  </button>
                ))}
              </div>

              {filtered.length === 0 && (
                <div style={{
                  textAlign: 'center', padding: '48px 20px', color: T.inkSoft,
                  background: T.surface, borderRadius: 16, border: `1.5px dashed ${T.line}`,
                }}>
                  <p style={{ fontSize: 14.5, margin: 0 }}>
                    {patients.length === 0
                      ? "Hozircha bemor kiritilmagan. Pastdagi tugma orqali birinchi bemorni qo'shing."
                      : "Qidiruv bo'yicha hech narsa topilmadi."}
                  </p>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filtered.map(p => (
                  <button key={p.id} onClick={() => { setDetailId(p.id); setView('detail'); }}
                    style={{
                      background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16,
                      padding: 14, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', width: '100%',
                      opacity: p.status === 'recovered' ? 0.6 : 1,
                    }}>
                    <ZoneRing zone={p.zone} initials={p.name.slice(0, 1).toUpperCase()} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 600, fontSize: 15.5 }}>{p.name}</span>
                        {!p.synced && <span title="Yuborilmagan" style={{ width: 6, height: 6, borderRadius: '50%', background: T.amber, display: 'inline-block' }} />}
                        {p.location && <MapPin size={12} color={T.inkSoft} />}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        <TypeTag type={p.type} />
                        <span style={{ fontSize: 12.5, color: T.inkSoft }}>· {p.village || 'Qishloq koʼrsatilmagan'}</span>
                      </div>
                    </div>
                    {p.status === 'recovered' ? <StatusPill status={p.status} /> : <ZonePill zone={p.zone} />}
                  </button>
                ))}
              </div>
            </>
          )}

          {!loading && view === 'map' && (
            <div>
              {networkOn ? (
                <>
                  <RealMap
                    height={340}
                    points={geoPatients.map(p => ({
                      lat: p.geo.lat, lng: p.geo.lng, zone: p.zone, label: p.name,
                      onClick: () => { setDetailId(p.id); setView('detail'); },
                    }))}
                  />
                  <p style={{ fontSize: 12, color: T.inkSoft, textAlign: 'center', margin: '12px 0 20px' }}>
                    Haqiqiy xarita (OpenStreetMap). Nuqta rangi bemor zonasini bildiradi — bosib bemor kartasini oching.
                  </p>
                  {schematicOnlyPatients.length > 0 && (
                    <div style={{
                      background: T.amberBg, borderRadius: 12, padding: 12, marginBottom: 16,
                      fontSize: 12, color: T.amber, lineHeight: 1.4,
                    }}>
                      {schematicOnlyPatients.length} ta bemor faqat taxminiy (internetsiz) joylashuvga ega — haqiqiy xaritada ko'rsatib bo'lmaydi. Ularni tahrirlab, GPS bilan yangilashingiz mumkin.
                    </div>
                  )}
                </>
              ) : (
                <>
                  <SchematicMap
                    size={340}
                    points={schematicOnlyPatients.map(p => ({
                      id: p.id, x: p.location.x, y: p.location.y, zone: p.zone,
                      onClick: () => { setDetailId(p.id); setView('detail'); },
                    }))}
                  />
                  <p style={{ fontSize: 12, color: T.inkSoft, textAlign: 'center', margin: '12px 0 20px' }}>
                    Nuqta rangi bemor zonasini bildiradi. Bosib bemor kartasini oching. Bu haqiqiy sputnik xarita emas — FAP markaziga nisbatan taxminiy joylashuv, internetsiz ishlaydi. Internet kelganda haqiqiy xaritaga avtomatik almashadi.
                  </p>
                  {geoPatients.length > 0 && (
                    <div style={{
                      background: T.greenBg, borderRadius: 12, padding: 12, marginBottom: 16,
                      fontSize: 12, color: T.green, lineHeight: 1.4,
                    }}>
                      {geoPatients.length} ta bemor aniq GPS joylashuviga ega — internet kelganda haqiqiy xaritada ko'rinadi.
                    </div>
                  )}
                </>
              )}

              <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Faol bemorlar ({mappablePatients.length})
              </div>
              {mappablePatients.length === 0 && (
                <p style={{ fontSize: 13.5, color: T.inkSoft, marginBottom: 20 }}>Hozircha manzili belgilangan faol bemor yo'q.</p>
              )}

              {unlocatedActive.length > 0 && (
                <>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: T.amber, margin: '18px 0 8px', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                    Manzili belgilanmagan ({unlocatedActive.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {unlocatedActive.map(p => (
                      <button key={p.id} onClick={() => { setDetailId(p.id); setView('detail'); }}
                        style={{
                          background: T.surface, border: `1.5px dashed ${T.line}`, borderRadius: 12,
                          padding: 11, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', fontSize: 13.5,
                        }}>
                        <ZoneRing zone={p.zone} size={30} initials={p.name.slice(0, 1).toUpperCase()} />
                        <span style={{ flex: 1 }}>{p.name}</span>
                        <span style={{ color: T.inkSoft, fontSize: 12 }}>Belgilash →</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {!loading && view === 'detail' && detailPatient && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
                <ZoneRing zone={detailPatient.zone} size={56} initials={detailPatient.name.slice(0, 1).toUpperCase()} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                    <ZonePill zone={detailPatient.zone} />
                    <StatusPill status={detailPatient.status} />
                    <TypeTag type={detailPatient.type} />
                  </div>
                  <div style={{ fontSize: 12.5, color: T.inkSoft }}>
                    Oxirgi yangilanish: {new Date(detailPatient.updatedAt).toLocaleString('uz-UZ')}
                  </div>
                  {detailPatient.createdByName && (
                    <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 2 }}>
                      Mas'ul hamshira: <strong>{detailPatient.createdByName}</strong> (ID: {detailPatient.createdById})
                    </div>
                  )}
                </div>
              </div>

              <button onClick={() => toggleStatus(detailPatient)} style={{
                width: '100%', padding: '11px', borderRadius: 12, marginBottom: 14,
                border: `1.5px solid ${detailPatient.status === 'recovered' ? T.primary : T.line}`,
                background: detailPatient.status === 'recovered' ? T.primary : T.surface,
                color: detailPatient.status === 'recovered' ? '#fff' : T.inkSoft,
                fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
              }}>
                {detailPatient.status === 'recovered'
                  ? <><RotateCcw size={15} /> Qayta faollashtirish</>
                  : <><CheckCircle2 size={15} /> Tuzaldi deb belgilash (xaritadan olib tashlanadi)</>}
              </button>

              <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                  Klinik belgilar
                </div>
                {detailPatient.flags.map((f, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 6, fontSize: 14 }}>
                    {detailPatient.zone === 'green'
                      ? <CheckCircle2 size={16} color={T.green} style={{ marginTop: 1, flexShrink: 0 }} />
                      : <AlertTriangle size={16} color={ZONE_COLOR[detailPatient.zone]} style={{ marginTop: 1, flexShrink: 0 }} />}
                    <span>{f}</span>
                  </div>
                ))}
              </div>

              {(detailPatient.location || detailPatient.geo) && (
                <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                    Joylashuvi
                  </div>
                  {detailPatient.geo && networkOn ? (
                    <>
                      <RealMap height={220} points={[{ lat: detailPatient.geo.lat, lng: detailPatient.geo.lng, zone: detailPatient.zone }]} center={[detailPatient.geo.lat, detailPatient.geo.lng]} zoom={15} />
                      <a href={`https://www.google.com/maps/dir/?api=1&destination=${detailPatient.geo.lat},${detailPatient.geo.lng}`}
                        target="_blank" rel="noopener noreferrer"
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10,
                          width: '100%', padding: '11px', borderRadius: 10, textDecoration: 'none', boxSizing: 'border-box',
                          background: T.primary, color: '#fff', fontWeight: 700, fontSize: 13,
                        }}>
                        <MapPin size={15} /> Yo'nalish olish
                      </a>
                    </>
                  ) : detailPatient.geo && !networkOn ? (
                    <div style={{ padding: 14, background: T.bg, borderRadius: 12, fontSize: 12, color: T.inkSoft, textAlign: 'center' }}>
                      Aniq GPS koordinata bor ({detailPatient.geo.lat.toFixed(4)}, {detailPatient.geo.lng.toFixed(4)}), lekin xaritani ko'rish uchun internet kerak.
                    </div>
                  ) : (
                    <SchematicMap size={220} points={[{ id: detailPatient.id, x: detailPatient.location.x, y: detailPatient.location.y, zone: detailPatient.zone }]} />
                  )}
                </div>
              )}

              {detailPatient.followUpDate && (
                <div style={{ background: '#F3F0FA', border: `1.5px solid #E1DAF0`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#6B4FA8' }}>✨ Keyingi tashrif</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#4A3A73' }}>
                      {new Date(detailPatient.followUpDate).toLocaleDateString('uz-UZ')}
                    </span>
                  </div>
                  {detailPatient.followUpNote && (
                    <p style={{ fontSize: 12.5, color: '#4A3A73', margin: '0 0 10px', lineHeight: 1.4 }}>{detailPatient.followUpNote}</p>
                  )}
                  <button onClick={() => clearFollowUp(detailPatient)} style={{
                    background: 'none', border: 'none', color: '#6B4FA8', fontSize: 12, fontWeight: 600, padding: 0,
                  }}>
                    Tashrif bajarildi — eslatmani tozalash
                  </button>
                </div>
              )}

              <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                  Ko'rsatkichlar
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
                  <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Yosh</div><div style={{ fontWeight: 600 }}>{detailPatient.age || '—'}</div></div>
                  <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Qishloq</div><div style={{ fontWeight: 600 }}>{detailPatient.village || '—'}</div></div>

                  {detailPatient.type === 'mother' && (<>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Homiladorlik</div><div style={{ fontWeight: 600 }}>{detailPatient.week || '—'}-hafta</div></div>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Qon bosimi</div><div style={{ fontWeight: 600 }}>{detailPatient.bpSys || '—'}/{detailPatient.bpDia || '—'}</div></div>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Gemoglobin</div><div style={{ fontWeight: 600 }}>{detailPatient.hemoglobin || '—'} g/dL</div></div>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Harorat</div><div style={{ fontWeight: 600 }}>{detailPatient.temperature || '—'} °C</div></div>
                  </>)}
                  {detailPatient.type === 'newborn' && (<>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Vazn</div><div style={{ fontWeight: 600 }}>{detailPatient.weight || '—'} g</div></div>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Harorat</div><div style={{ fontWeight: 600 }}>{detailPatient.temperature || '—'} °C</div></div>
                  </>)}
                  {detailPatient.type === 'chronic' && (<>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Qon bosimi</div><div style={{ fontWeight: 600 }}>{detailPatient.bpSys || '—'}/{detailPatient.bpDia || '—'}</div></div>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Qon shakar</div><div style={{ fontWeight: 600 }}>{detailPatient.glucose || '—'} mg/dL</div></div>
                  </>)}
                  {detailPatient.type === 'elderly' && (<>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Qon bosimi</div><div style={{ fontWeight: 600 }}>{detailPatient.bpSys || '—'}/{detailPatient.bpDia || '—'}</div></div>
                    <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Harakatchanlik</div><div style={{ fontWeight: 600 }}>{detailPatient.mobility === 'independent' ? 'Erkin' : detailPatient.mobility === 'partial' ? 'Qisman' : 'Yotoq'}</div></div>
                  </>)}
                </div>
                {detailPatient.notes && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>
                    <div style={{ color: T.inkSoft, fontSize: 12, marginBottom: 4 }}>Izoh</div>
                    <div style={{ fontSize: 14 }}>{detailPatient.notes}</div>
                  </div>
                )}
              </div>

              <button onClick={() => openEdit(detailPatient)}
                style={{
                  width: '100%', padding: '13px', borderRadius: 12, border: `1.5px solid ${T.primary}`,
                  background: 'transparent', color: T.primary, fontWeight: 600, fontSize: 15,
                }}>
                Ma'lumotni yangilash
              </button>
            </div>
          )}

          {!loading && view === 'form' && editing && (
            <form onSubmit={savePatient}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 18 }}>
                {PATIENT_TYPES.map(t => {
                  const Icon = t.icon;
                  const active = editing.type === t.key;
                  return (
                    <button key={t.key} type="button" onClick={() => setEditing({ ...emptyPatient(t.key), ...editing, type: t.key })}
                      style={{
                        padding: '10px 8px', borderRadius: 12, fontWeight: 600, fontSize: 13,
                        border: `1.5px solid ${active ? T.primary : T.line}`,
                        background: active ? T.primary : T.surface,
                        color: active ? '#fff' : T.inkSoft,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                      }}>
                      <Icon size={15} /> {t.label}
                    </button>
                  );
                })}
              </div>

              <Field label="To'liq ismi">
                <input style={inputStyle} value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="Masalan: Dilnoza Karimova" />
              </Field>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Field label="Yoshi">
                  <input style={inputStyle} type="number" value={editing.age} onChange={e => setEditing({ ...editing, age: e.target.value })} />
                </Field>
                <Field label="Qishloq/MFY">
                  <input style={inputStyle} value={editing.village} onChange={e => setEditing({ ...editing, village: e.target.value })} />
                </Field>
              </div>

              <Field label="Holati">
                <select style={inputStyle} value={editing.status} onChange={e => setEditing({ ...editing, status: e.target.value })}>
                  <option value="active">Faol — kuzatuvda</option>
                  <option value="recovered">Tuzaldi — kuzatuv yakunlandi</option>
                </select>
              </Field>

              <FieldBlock
                label="Bemor manzili"
                hint={editing.geo
                  ? "✓ Aniq GPS joylashuv belgilandi"
                  : editing.location
                    ? "✓ Taxminiy joylashuv belgilandi (internetsiz)"
                    : "Internet bo'lsa aniq GPS, bo'lmasa FAP markaziga nisbatan taxminiy joy belgilanadi"}
              >
                <LocationPicker
                  pickedGeo={editing.geo}
                  onPickGeo={(geo) => setEditing(prev => ({ ...prev, geo, location: null }))}
                  pickedSchematic={editing.location}
                  onPickSchematic={(location) => setEditing(prev => ({ ...prev, location, geo: null }))}
                />
                {(editing.location || editing.geo) && (
                  <button type="button" onClick={() => setEditing({ ...editing, location: null, geo: null })}
                    style={{ marginTop: 10, fontSize: 12.5, color: T.red, background: 'none', border: 'none', fontWeight: 600, padding: 0 }}>
                    Manzilni tozalash
                  </button>
                )}
              </FieldBlock>

              {editing.type === 'mother' && (<>
                <Field label="Homiladorlik haftasi">
                  <input style={inputStyle} type="number" value={editing.week} onChange={e => setEditing({ ...editing, week: e.target.value })} />
                </Field>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Qon bosimi (sistolik)" hint="mmHg">
                    <input style={inputStyle} type="number" value={editing.bpSys} onChange={e => setEditing({ ...editing, bpSys: e.target.value })} />
                  </Field>
                  <Field label="Qon bosimi (diastolik)" hint="mmHg">
                    <input style={inputStyle} type="number" value={editing.bpDia} onChange={e => setEditing({ ...editing, bpDia: e.target.value })} />
                  </Field>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Gemoglobin" hint="g/dL">
                    <input style={inputStyle} type="number" step="0.1" value={editing.hemoglobin} onChange={e => setEditing({ ...editing, hemoglobin: e.target.value })} />
                  </Field>
                  <Field label="Tana harorati" hint="°C">
                    <input style={inputStyle} type="number" step="0.1" value={editing.temperature} onChange={e => setEditing({ ...editing, temperature: e.target.value })} />
                  </Field>
                </div>
              </>)}

              {editing.type === 'newborn' && (<>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Vazni" hint="gramm">
                    <input style={inputStyle} type="number" value={editing.weight} onChange={e => setEditing({ ...editing, weight: e.target.value })} />
                  </Field>
                  <Field label="Tana harorati" hint="°C">
                    <input style={inputStyle} type="number" step="0.1" value={editing.temperature} onChange={e => setEditing({ ...editing, temperature: e.target.value })} />
                  </Field>
                </div>
                <Field label="Sariqlik holati">
                  <select style={inputStyle} value={editing.jaundice} onChange={e => setEditing({ ...editing, jaundice: e.target.value })}>
                    <option value="none">Yo'q</option>
                    <option value="mild">Yengil</option>
                    <option value="severe">Kuchli</option>
                  </select>
                </Field>
                <Field label="Emizish holati">
                  <select style={inputStyle} value={editing.feeding} onChange={e => setEditing({ ...editing, feeding: e.target.value })}>
                    <option value="ok">Normal</option>
                    <option value="poor">Qiyinchilik bor</option>
                  </select>
                </Field>
              </>)}

              {editing.type === 'chronic' && (<>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Qon bosimi (sistolik)" hint="mmHg">
                    <input style={inputStyle} type="number" value={editing.bpSys} onChange={e => setEditing({ ...editing, bpSys: e.target.value })} />
                  </Field>
                  <Field label="Qon bosimi (diastolik)" hint="mmHg">
                    <input style={inputStyle} type="number" value={editing.bpDia} onChange={e => setEditing({ ...editing, bpDia: e.target.value })} />
                  </Field>
                </div>
                <Field label="Qon shakar darajasi" hint="mg/dL, ochqorin bo'sh qorinda o'lchangan">
                  <input style={inputStyle} type="number" value={editing.glucose} onChange={e => setEditing({ ...editing, glucose: e.target.value })} />
                </Field>
                <Field label="Oyoq/tana shishi">
                  <select style={inputStyle} value={editing.swelling} onChange={e => setEditing({ ...editing, swelling: e.target.value })}>
                    <option value="none">Yo'q</option>
                    <option value="mild">Yengil</option>
                    <option value="severe">Kuchli</option>
                  </select>
                </Field>
                <Field label="Nafas qisilishi">
                  <select style={inputStyle} value={editing.breathlessness} onChange={e => setEditing({ ...editing, breathlessness: e.target.value })}>
                    <option value="none">Yo'q</option>
                    <option value="mild">Harakatda biroz</option>
                    <option value="severe">Tinch holatda ham</option>
                  </select>
                </Field>
              </>)}

              {editing.type === 'elderly' && (<>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Qon bosimi (sistolik)" hint="mmHg">
                    <input style={inputStyle} type="number" value={editing.bpSys} onChange={e => setEditing({ ...editing, bpSys: e.target.value })} />
                  </Field>
                  <Field label="Qon bosimi (diastolik)" hint="mmHg">
                    <input style={inputStyle} type="number" value={editing.bpDia} onChange={e => setEditing({ ...editing, bpDia: e.target.value })} />
                  </Field>
                </div>
                <Field label="Tana harorati" hint="°C">
                  <input style={inputStyle} type="number" step="0.1" value={editing.temperature} onChange={e => setEditing({ ...editing, temperature: e.target.value })} />
                </Field>
                <Field label="Harakatchanlik">
                  <select style={inputStyle} value={editing.mobility} onChange={e => setEditing({ ...editing, mobility: e.target.value })}>
                    <option value="independent">Erkin harakatlanadi</option>
                    <option value="partial">Qisman yordam kerak</option>
                    <option value="bedbound">Yotoq holatda</option>
                  </select>
                </Field>
                <Field label="Yolg'iz yashaydimi?">
                  <select style={inputStyle} value={editing.livesAlone} onChange={e => setEditing({ ...editing, livesAlone: e.target.value })}>
                    <option value="no">Yo'q, oila bilan</option>
                    <option value="yes">Ha, yolg'iz</option>
                  </select>
                </Field>
                <Field label="Dorilarni muntazam qabul qiladimi?">
                  <select style={inputStyle} value={editing.medsAdherence} onChange={e => setEditing({ ...editing, medsAdherence: e.target.value })}>
                    <option value="yes">Ha, muntazam</option>
                    <option value="no">Yo'q, uzilishlar bor</option>
                  </select>
                </Field>
              </>)}

              <Field label="Qo'shimcha izoh">
                <textarea style={{ ...inputStyle, minHeight: 70, resize: 'vertical', fontFamily: 'inherit' }}
                  value={editing.notes} onChange={e => setEditing({ ...editing, notes: e.target.value })}
                  placeholder="Masalan: qizil toshmasi bor, tez-tez bosh ogʼrigʼidan shikoyat qildi..." />
              </Field>

              <div style={{
                background: '#F3F0FA', border: `1.5px solid #E1DAF0`, borderRadius: 14, padding: 14, marginBottom: 16,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#6B4FA8' }}>✨ AI tavsiya</span>
                </div>
                <button type="button" onClick={requestAiSuggestion} disabled={aiLoading}
                  style={{
                    width: '100%', padding: '10px', borderRadius: 10, border: 'none',
                    background: aiLoading ? '#C9BEDD' : '#6B4FA8', color: '#fff', fontWeight: 600, fontSize: 13,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, marginBottom: 8,
                  }}>
                  {aiLoading ? <><Loader2 size={14} className="spin" /> Tahlil qilinmoqda...</> : "Izohni AI'ga tahlil qildirish"}
                </button>
                {aiError && (
                  <div style={{ fontSize: 11.5, color: T.red, marginBottom: 6 }}>{aiError}</div>
                )}
                {aiLastSuggestion && !aiError && (
                  <div style={{ fontSize: 12.5, color: '#4A3A73', marginBottom: 6, lineHeight: 1.4 }}>
                    <strong>Tavsiya:</strong> {aiLastSuggestion}
                  </div>
                )}
                <Field label="Keyingi tashrif sanasi (ixtiyoriy)" hint="AI tavsiyasi asosida avtomatik to'ldiriladi, xohlasangiz qo'lda o'zgartiring">
                  <input type="date" style={inputStyle} value={editing.followUpDate}
                    onChange={e => setEditing({ ...editing, followUpDate: e.target.value })} />
                </Field>
              </div>

              {error && (
                <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={14} /> {error}
                </div>
              )}

              <button type="submit" style={{
                width: '100%', padding: '14px', borderRadius: 12, border: 'none',
                background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
              }}>
                Saqlash (offline)
              </button>
              <p style={{ fontSize: 12, color: T.inkSoft, textAlign: 'center', marginTop: 10 }}>
                Ma'lumot planshetda saqlanadi va zona avtomatik hisoblanadi. Internet bo'lmasa ham ishlaydi.
              </p>
            </form>
          )}

          {!loading && view === 'requests' && (
            <div>
              {myRequests.length === 0 && (
                <div style={{
                  textAlign: 'center', padding: '48px 20px', color: T.inkSoft,
                  background: T.surface, borderRadius: 16, border: `1.5px dashed ${T.line}`,
                }}>
                  <p style={{ fontSize: 14.5, margin: 0 }}>
                    Hozircha fuqarolardan murojaat kelmagan.
                  </p>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {myRequests.map(r => (
                  <button key={r.id} onClick={() => { setRequestDetailId(r.id); setView('requestDetail'); }}
                    style={{
                      background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16,
                      padding: 14, textAlign: 'left', width: '100%',
                      opacity: r.status === 'pending' ? 1 : 0.65,
                    }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ fontWeight: 600, fontSize: 15 }}>
                        {r.citizenName || (r.source === 'quick' ? (TYPE_LABEL[r.quickCategory] || 'Tezkor murojaat') : r.citizenPhone)}
                      </span>
                      {r.status === 'pending' && (
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: T.red, display: 'inline-block' }} />
                      )}
                      {r.source === 'quick' && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: T.red, background: T.redBg, padding: '2px 7px', borderRadius: 999 }}>
                          TEZKOR
                        </span>
                      )}
                      <span style={{
                        marginLeft: 'auto', fontSize: 11.5, fontWeight: 600, padding: '2px 9px', borderRadius: 999,
                        background: SEVERITY_BG[r.severity], color: SEVERITY_COLOR[r.severity],
                      }}>
                        {SEVERITY_LABEL[r.severity]}
                      </span>
                    </div>
                    <p style={{ fontSize: 13, color: T.inkSoft, margin: '0 0 6px', lineHeight: 1.4 }}>
                      {r.complaint.length > 110 ? r.complaint.slice(0, 110) + '…' : r.complaint}
                    </p>
                    <div style={{ fontSize: 11.5, color: '#9AAFA9' }}>
                      {r.village || (r.source === 'quick' ? 'Manzil koʼrsatilmagan' : 'Qishloq koʼrsatilmagan')} · {r.targetFap && `${r.targetFap} · `}{new Date(r.createdAt).toLocaleString('uz-UZ')} · {REQUEST_STATUS_LABEL[r.status]}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && view === 'requestDetail' && (() => {
            const r = requests.find(x => x.id === requestDetailId);
            if (!r) return null;
            return (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
                  <ZoneRing zone={r.severity === 'high' ? 'red' : r.severity === 'medium' ? 'amber' : 'green'} size={56} initials={(r.citizenName || TYPE_LABEL[r.quickCategory] || '?').slice(0, 1).toUpperCase()} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 18 }}>
                      {r.citizenName || (r.source === 'quick' ? `Tezkor murojaat — ${TYPE_LABEL[r.quickCategory] || ''}` : 'Ism koʼrsatilmagan')}
                    </div>
                    <div style={{ fontSize: 12.5, color: T.inkSoft }}>{r.village || 'Qishloq koʼrsatilmagan'} · {r.age ? `${r.age} yosh` : 'Yosh koʼrsatilmagan'}</div>
                  </div>
                </div>

                <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4 }}>Murojaat matni</span>
                    <span style={{
                      fontSize: 11.5, fontWeight: 600, padding: '3px 10px', borderRadius: 999,
                      background: SEVERITY_BG[r.severity], color: SEVERITY_COLOR[r.severity],
                    }}>{SEVERITY_LABEL[r.severity]}</span>
                  </div>
                  <p style={{ fontSize: 14.5, lineHeight: 1.5, margin: 0 }}>{r.complaint}</p>
                </div>

                {(r.citizenPhone || r.age) && (
                  <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                      Aloqa ma'lumotlari
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
                      {r.citizenPhone && <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Telefon</div><div style={{ fontWeight: 600 }}>{r.citizenPhone}</div></div>}
                      <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Yuborilgan vaqt</div><div style={{ fontWeight: 600 }}>{new Date(r.createdAt).toLocaleString('uz-UZ')}</div></div>
                    </div>
                  </div>
                )}

                {r.geo && (
                  <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <MapPin size={16} color={T.red} />
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                        Real GPS joylashuvi
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: T.inkSoft, marginBottom: 12 }}>
                      {r.geo.lat.toFixed(5)}, {r.geo.lng.toFixed(5)}
                      {r.geo.accuracy && <span> · aniqlik ≈{Math.round(r.geo.accuracy)} m</span>}
                    </div>
                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${r.geo.lat},${r.geo.lng}`}
                      target="_blank" rel="noopener noreferrer"
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                        width: '100%', padding: '13px', borderRadius: 12, textDecoration: 'none', boxSizing: 'border-box',
                        background: T.primary, color: '#fff', fontWeight: 700, fontSize: 14.5,
                      }}>
                      <MapPin size={17} /> Xaritada ochish va yo'nalish olish
                    </a>
                  </div>
                )}

                {!r.geo && r.location && (
                  <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 14 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                      Joylashuvi
                    </div>
                    <SchematicMap size={220} points={[{ id: r.id, x: r.location.x, y: r.location.y, zone: r.severity === 'high' ? 'red' : r.severity === 'medium' ? 'amber' : 'green' }]} />
                  </div>
                )}

                {r.status === 'converted' ? (
                  <div style={{
                    background: T.greenBg, borderRadius: 12, padding: 14, textAlign: 'center',
                    color: T.green, fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  }}>
                    <CheckCircle2 size={16} /> Bemorlar ro'yxatiga qo'shilgan
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <button onClick={() => convertRequestToPatient(r)} style={{
                      width: '100%', padding: '14px', borderRadius: 12, border: 'none',
                      background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15,
                    }}>
                      Bemor sifatida qo'shish
                    </button>
                    {r.status !== 'reviewed' && (
                      <button onClick={() => markRequestReviewed(r)} style={{
                        width: '100%', padding: '12px', borderRadius: 12, border: `1.5px solid ${T.line}`,
                        background: 'transparent', color: T.inkSoft, fontWeight: 600, fontSize: 13.5,
                      }}>
                        Ko'rib chiqildi deb belgilash (bemor qo'shmasdan)
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {!loading && view === 'sync' && (
            <div>
              <div style={{
                background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16,
                padding: 16, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {networkOn ? <Wifi size={18} color={T.primary} /> : <WifiOff size={18} color={T.inkSoft} />}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {networkOn ? 'Internet ulangan' : 'Internet yoʼq'}
                    </div>
                    <div style={{ fontSize: 11.5, color: T.inkSoft }}>
                      Planshetning haqiqiy WiFi/mobil aloqasidan avtomatik aniqlanadi
                    </div>
                  </div>
                </div>
                <button onClick={() => setNetworkOn(navigator.onLine)}
                  style={{
                    padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${T.line}`,
                    background: T.bg, color: T.inkSoft, fontSize: 12, fontWeight: 600,
                    display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0,
                  }}>
                  <RefreshCw size={13} /> Tekshirish
                </button>
              </div>

              <div style={{
                background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16,
                padding: 20, textAlign: 'center', marginBottom: 16,
              }}>
                <div style={{ fontFamily: 'Fraunces, serif', fontSize: 40, fontWeight: 600, color: pendingCount > 0 ? T.amber : T.green }}>
                  {pendingCount}
                </div>
                <div style={{ fontSize: 13.5, color: T.inkSoft, marginBottom: 16 }}>
                  yuborilishi kutilayotgan yozuv
                </div>
                <button onClick={simulateSync} disabled={syncing || pendingCount === 0 || !networkOn}
                  style={{
                    width: '100%', padding: '13px', borderRadius: 12, border: 'none',
                    background: (pendingCount === 0 || !networkOn) ? T.line : T.primary,
                    color: (pendingCount === 0 || !networkOn) ? T.inkSoft : '#fff', fontWeight: 700, fontSize: 15,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  }}>
                  {syncing
                    ? <><RefreshCw size={16} className="spin" /> Sinxronlanmoqda...</>
                    : pendingCount === 0 ? 'Barchasi sinxron'
                    : !networkOn ? "Internet kutilmoqda..."
                    : "Hoziroq sinxronlash"}
                </button>
                <p style={{ fontSize: 11, color: T.inkSoft, marginTop: 10, lineHeight: 1.4 }}>
                  {!networkOn
                    ? "Internet ulangan zahoti, hech narsa bosmasdan turib avtomatik sinxronlanadi."
                    : "Internet ulanganda avtomatik sinxronlanadi — bu tugma faqat darhol majburlash uchun."}
                </p>
              </div>

              <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Sinxronizatsiya tarixi
              </div>
              {syncLog.length === 0 && (
                <p style={{ fontSize: 13.5, color: T.inkSoft }}>Hozircha sinxronizatsiya bo'lmagan.</p>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {syncLog.map(l => (
                  <div key={l.id} style={{
                    background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 12,
                    padding: 12, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5,
                  }}>
                    <CheckCircle2 size={16} color={T.green} />
                    <div>
                      <div><strong>{l.count}</strong> ta yozuv markazga yuborildi</div>
                      <div style={{ color: T.inkSoft, fontSize: 12 }}>{new Date(l.at).toLocaleString('uz-UZ')}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Floating add button */}
        <button onClick={openNew} style={{
          position: 'fixed', bottom: 70, left: '50%', transform: 'translateX(-50%)',
          width: 54, height: 54, borderRadius: '50%', background: T.primary, border: '3px solid #fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 14px rgba(31,111,99,0.4)', zIndex: 10,
        }}>
          <Plus size={24} color="#fff" />
        </button>

        {/* Bottom nav */}
        <div style={{
          position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)',
          width: '100%', maxWidth: 480, background: T.surface, borderTop: `1.5px solid ${T.line}`,
          padding: '10px 20px calc(10px + env(safe-area-inset-bottom))',
          display: 'flex', alignItems: 'center', justifyContent: 'space-around',
        }}>
          <button onClick={() => setView('list')} style={{
            background: 'none', border: 'none', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 3, color: (view === 'list' || view === 'detail') ? T.primary : '#9AAFA9', width: 64,
          }}>
            <User size={20} />
            <span style={{ fontSize: 11, fontWeight: 600 }}>{t('patients')}</span>
          </button>
          <button onClick={() => setView('map')} style={{
            background: 'none', border: 'none', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 3, color: view === 'map' ? T.primary : '#9AAFA9', width: 64,
          }}>
            <MapPin size={20} />
            <span style={{ fontSize: 11, fontWeight: 600 }}>{t('map')}</span>
          </button>
          <button onClick={() => setView('requests')} style={{
            background: 'none', border: 'none', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 3, color: (view === 'requests' || view === 'requestDetail') ? T.primary : '#9AAFA9', position: 'relative', width: 64,
          }}>
            <Inbox size={20} />
            <span style={{ fontSize: 11, fontWeight: 600 }}>{t('requests')}</span>
            {pendingRequestsCount > 0 && (
              <span style={{
                position: 'absolute', top: -4, right: 6, background: T.red, color: '#fff',
                fontSize: 10, fontWeight: 700, borderRadius: 999, minWidth: 16, height: 16,
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px',
              }}>{pendingRequestsCount}</span>
            )}
          </button>
          <button onClick={() => setView('sync')} style={{
            background: 'none', border: 'none', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 3, color: view === 'sync' ? T.primary : '#9AAFA9', position: 'relative', width: 64,
          }}>
            <RefreshCw size={20} />
            <span style={{ fontSize: 11, fontWeight: 600 }}>{t('sync')}</span>
            {pendingCount > 0 && (
              <span style={{
                position: 'absolute', top: -4, right: 8, background: T.amber, color: '#fff',
                fontSize: 10, fontWeight: 700, borderRadius: 999, minWidth: 16, height: 16,
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px',
              }}>{pendingCount}</span>
            )}
          </button>
        </div>
      </div>

      <style>{`
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// ---------- Auth: shared form pieces ----------
const authInputStyle = {
  width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 12,
  border: `1.5px solid ${T.line}`, fontSize: 15.5, fontFamily: 'IBM Plex Sans, sans-serif',
  color: T.ink, background: '#fff', outline: 'none',
};

function AuthField({ label, children, hint }) {
  return (
    <label style={{ display: 'block', marginBottom: 16 }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 6 }}>{label}</span>
      {children}
      {hint && <span style={{ display: 'block', fontSize: 11.5, color: '#8CA39C', marginTop: 4 }}>{hint}</span>}
    </label>
  );
}

// ---------- Screen 1: Login ----------
function LoginScreen({ onLogin, error, onBack }) {
  const [personalId, setPersonalId] = useState('');
  const [code, setCode] = useState('');
  const { t } = useTranslation();
  useVoiceRegister(
    "Hamshira kirish sahifasi. Shaxsiy raqam va kodni ekrandan qo'lda kiriting",
    onBack ? [{ label: 'Orqaga', onSelect: onBack }] : [],
    'nurse'
  );

  function submit(e) {
    e.preventDefault();
    if (!personalId.trim() || !code.trim()) return;
    onLogin(personalId.trim(), code.trim());
  }

  return (
    <div style={{
      minHeight: '100vh', background: T.primaryDark, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '80px 24px 32px', fontFamily: 'IBM Plex Sans, sans-serif',
    }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 380 }}>
        {onBack && (
          <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ChevronLeft size={16} /> {t('back')}
          </button>
        )}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, background: 'rgba(255,255,255,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px',
          }}>
            <ShieldCheck size={28} color="#fff" />
          </div>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 34, fontWeight: 600, color: '#fff', margin: 0 }}>
            RuralCare
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14.5, marginTop: 8, lineHeight: 1.5 }}>
            {t('tagline')}
          </p>
        </div>

        <form onSubmit={submit} style={{ background: T.surface, borderRadius: 20, padding: 22 }}>
          <AuthField label={t('personalId')}>
            <div style={{ position: 'relative' }}>
              <User size={17} color={T.inkSoft} style={{ position: 'absolute', left: 14, top: 15 }} />
              <input style={{ ...authInputStyle, paddingLeft: 40 }} inputMode="numeric" placeholder={`${t('example')}: 24-0157`}
                value={personalId} onChange={e => setPersonalId(e.target.value)} />
            </div>
          </AuthField>
          <AuthField label={t('code')} hint={t('codeHint')}>
            <div style={{ position: 'relative' }}>
              <Lock size={17} color={T.inkSoft} style={{ position: 'absolute', left: 14, top: 15 }} />
              <input style={{ ...authInputStyle, paddingLeft: 40 }} type="password" placeholder="••••••"
                value={code} onChange={e => setCode(e.target.value)} />
            </div>
          </AuthField>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            {t('login')}
          </button>
          <p style={{ fontSize: 11.5, color: T.inkSoft, textAlign: 'center', marginTop: 12, lineHeight: 1.5 }}>
            {t('deviceStorageNote')}
          </p>
        </form>
      </div>
    </div>
  );
}

// ---------- Screen 2: Profile setup (first-time registration) ----------
function ProfileSetupScreen({ credentials, onComplete }) {
  const [form, setForm] = useState({
    fullName: '', position: 'patronaj', fap: '', phone: '',
  });
  const [error, setError] = useState('');
  const { t } = useTranslation();
  useVoiceRegister("Profil to'ldirish sahifasi. Ism, lavozim, FAP va telefon raqamini ekrandan qo'lda to'ldiring", [], 'nurse');

  function submit(e) {
    e.preventDefault();
    if (!form.fullName.trim()) { setError(t('enterFullName')); return; }
    onComplete({
      personalId: credentials.personalId,
      code: credentials.code,
      fullName: form.fullName.trim(),
      position: form.position,
      fap: form.fap.trim(),
      phone: form.phone.trim(),
      registeredAt: new Date().toISOString(),
    });
  }

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 40px' }}>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          RuralCare · {t('firstTimeLogin')}
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 26, fontWeight: 600, margin: '4px 0 6px' }}>
          {t('nurseProfileSetupTitle')}
        </h1>
        <p style={{ fontSize: 13.5, color: T.inkSoft, marginBottom: 24, lineHeight: 1.5 }}>
          {t('nurseProfileSetupDesc')}
        </p>

        <form onSubmit={submit} style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 20 }}>
          <AuthField label={t('fullName')}>
            <input style={authInputStyle} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })}
              placeholder="Masalan: Gulnora Yusupova" />
          </AuthField>
          <AuthField label={t('position')}>
            <select style={authInputStyle} value={form.position} onChange={e => setForm({ ...form, position: e.target.value })}>
              <option value="patronaj">{t('positionPatronaj')}</option>
              <option value="doya">{t('positionDoya')}</option>
              <option value="family_doctor">{t('positionFamilyDoctor')}</option>
              <option value="pediatr">{t('positionPediatr')}</option>
              <option value="terapevt">{t('positionTerapevt')}</option>
              <option value="ginekolog">{t('positionGinekolog')}</option>
              <option value="kardiolog">{t('positionKardiolog')}</option>
              <option value="nevrolog">{t('positionNevrolog')}</option>
              <option value="stomatolog">{t('positionStomatolog')}</option>
              <option value="xirurg">{t('positionXirurg')}</option>
              <option value="other">{t('positionOther')}</option>
            </select>
          </AuthField>
          <AuthField label={t('assignedFap')} hint={t('assignedFapHint')}>
            <input style={authInputStyle} value={form.fap} onChange={e => setForm({ ...form, fap: e.target.value })}
              placeholder="Masalan: Konimex FAP" />
          </AuthField>
          <AuthField label={t('yourPhone')}>
            <input style={authInputStyle} type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}
              placeholder="+998 90 123 45 67" />
          </AuthField>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            {t('saveContinue')}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Screen 3: Profile view ----------
const POSITION_LABEL = {
  patronaj: 'Patronaj hamshirasi', doya: 'Doya',
  family_doctor: 'Oilaviy shifokor', pediatr: 'Pediatr', terapevt: 'Terapevt',
  ginekolog: 'Ginekolog', kardiolog: 'Kardiolog', nevrolog: 'Nevrolog',
  stomatolog: 'Stomatolog', xirurg: 'Xirurg', other: 'Tibbiyot xodimi',
};

function ProfileScreen({ nurse, onEnterApp, onLogout, onOpenServiceArea }) {
  const { t } = useTranslation();
  useVoiceRegister(`Xush kelibsiz, ${nurse.fullName}. Tanlovlar bor`, [
    { label: 'Mening bemorlarim', onSelect: onEnterApp },
    { label: 'Chiqish', onSelect: onLogout },
  ], 'nurse');
  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 40px' }}>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          RuralCare
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, margin: '4px 0 24px' }}>
          {t('welcome')}
        </h1>

        <div style={{
          background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 22, marginBottom: 20,
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{
            width: 54, height: 54, borderRadius: '50%', background: T.primary, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <span style={{ fontFamily: 'Fraunces, serif', fontWeight: 600, fontSize: 22 }}>
              {(nurse.fullName || '?').slice(0, 1).toUpperCase()}
            </span>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 17 }}>{nurse.fullName}</div>
            <div style={{ fontSize: 13, color: T.inkSoft, marginTop: 2 }}>
              {{
                patronaj: t('positionPatronaj'), doya: t('positionDoya'), family_doctor: t('positionFamilyDoctor'),
                pediatr: t('positionPediatr'), terapevt: t('positionTerapevt'), ginekolog: t('positionGinekolog'),
                kardiolog: t('positionKardiolog'), nevrolog: t('positionNevrolog'), stomatolog: t('positionStomatolog'),
                xirurg: t('positionXirurg'), other: t('positionOther'),
              }[nurse.position] || nurse.position}
            </div>
            <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 2 }}>{nurse.fap || 'FAP koʼrsatilmagan'}</div>
          </div>
        </div>

        <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 16, marginBottom: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
            <div><div style={{ color: T.inkSoft, fontSize: 12 }}>{t('personalId')}</div><div style={{ fontWeight: 600 }}>{nurse.personalId}</div></div>
            <div><div style={{ color: T.inkSoft, fontSize: 12 }}>{t('phone')}</div><div style={{ fontWeight: 600 }}>{nurse.phone || '—'}</div></div>
            <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Tajriba</div><div style={{ fontWeight: 600 }}>{nurse.yearsExperience ? `${nurse.yearsExperience} yil` : 'Belgilanmagan'}</div></div>
            <div><div style={{ color: T.inkSoft, fontSize: 12 }}>Xizmat hududi</div><div style={{ fontWeight: 600 }}>{nurse.serviceLocation ? '✓ Belgilangan' : 'Belgilanmagan'}</div></div>
          </div>
        </div>

        <button onClick={onOpenServiceArea} style={{
          width: '100%', padding: '15px', borderRadius: 14, border: `1.5px solid ${T.primary}`,
          background: T.greenBg, color: T.primary, fontWeight: 700, fontSize: 15,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12,
        }}>
          <MapPin size={17} /> Xizmat ko'rsatish hududi
        </button>

        <button onClick={onEnterApp} style={{
          width: '100%', padding: '16px', borderRadius: 14, border: 'none',
          background: T.primary, color: '#fff', fontWeight: 700, fontSize: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12,
        }}>
          <Users size={18} /> {t('myPatients')}
        </button>

        <button onClick={onLogout} style={{
          width: '100%', padding: '13px', borderRadius: 14, border: `1.5px solid ${T.line}`,
          background: 'transparent', color: T.inkSoft, fontWeight: 600, fontSize: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        }}>
          <LogOut size={16} /> {t('logout')}
        </button>
      </div>
    </div>
  );
}

// ---------- Nurse: set service area (location + years of experience) ----------
function NurseServiceAreaScreen({ nurse, onSave, onBack }) {
  const [geo, setGeo] = useState(nurse.serviceLocation || null);
  const [years, setYears] = useState(nurse.yearsExperience || '');
  const [error, setError] = useState('');
  useVoiceRegister("Xizmat ko'rsatish hududini belgilash sahifasi", [{ label: 'Orqaga', onSelect: onBack }], 'nurse');

  function submit(e) {
    e.preventDefault();
    if (!geo) { setError("Xaritada joylashuvingizni belgilang."); return; }
    onSave({ serviceLocation: geo, yearsExperience: years });
  }

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 60px' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: T.inkSoft, fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> Orqaga
        </button>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          RuralCare
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, fontWeight: 600, margin: '4px 0 6px' }}>
          Xizmat ko'rsatish hududi
        </h1>
        <p style={{ fontSize: 13.5, color: T.inkSoft, marginBottom: 20, lineHeight: 1.5 }}>
          Joylashuvingiz fuqarolarga "Atrofimdagi hamshiralar" xaritasida ko'rinadi — ular sizni topib, bog'lanishi mumkin.
        </p>

        <form onSubmit={submit} style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 20 }}>
          <AuthField label="Joylashuvingiz (GPS)">
            <LocationPicker
              pickedGeo={geo}
              onPickGeo={setGeo}
              pickedSchematic={null}
              onPickSchematic={() => {}}
            />
          </AuthField>
          <AuthField label="Necha yillik tajribangiz bor?">
            <input style={authInputStyle} type="number" min="0" value={years} onChange={e => setYears(e.target.value)} placeholder="Masalan: 5" />
          </AuthField>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            Saqlash
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Citizen: nearby nurses map + profile + call ----------
function NearbyNursesScreen({ nurses, onBack }) {
  const [selectedId, setSelectedId] = useState(null);
  const [callStep, setCallStep] = useState(null); // null | 'choose' | 'count'
  const [callCount, setCallCount] = useState(3);
  useVoiceRegister("Atrofimdagi hamshiralar xaritasi", [{ label: 'Orqaga', onSelect: onBack }]);

  const nurseList = Object.values(nurses || {}).filter(n => n.serviceLocation);
  const selected = nurseList.find(n => n.personalId === selectedId);

  function startCall(times) {
    if (!selected || !selected.phone) return;
    if (times > 1) {
      alert(`Birinchi qo'ng'iroq hoziroq ochiladi. Yana ${times - 1} marta qo'ng'iroq qilishni unutmang — buni brauzer avtomatik qila olmaydi.`);
    }
    window.location.href = `tel:${selected.phone}`;
    setCallStep(null);
  }

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 60px' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: T.inkSoft, fontSize: 13, marginBottom: 14, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> Orqaga
        </button>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          RuralCare
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, fontWeight: 600, margin: '4px 0 16px' }}>
          Atrofimdagi hamshiralar
        </h1>

        {nurseList.length === 0 ? (
          <div style={{
            textAlign: 'center', padding: '40px 20px', color: T.inkSoft,
            background: T.surface, borderRadius: 16, border: `1.5px dashed ${T.line}`,
          }}>
            <p style={{ fontSize: 14, margin: 0 }}>Hozircha joylashuvini belgilagan hamshira topilmadi.</p>
          </div>
        ) : (
          <RealMap
            height={320}
            points={nurseList.map(n => ({
              lat: n.serviceLocation.lat, lng: n.serviceLocation.lng, zone: 'green', label: n.fullName,
              onClick: () => { setSelectedId(n.personalId); setCallStep(null); },
            }))}
          />
        )}

        {selected && (
          <div style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 16, padding: 18, marginTop: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%', background: T.primary, color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <span style={{ fontFamily: 'Fraunces, serif', fontWeight: 600, fontSize: 19 }}>
                  {(selected.fullName || '?').slice(0, 1).toUpperCase()}
                </span>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{selected.fullName}</div>
                <div style={{ fontSize: 12.5, color: T.inkSoft }}>{POSITION_LABEL[selected.position] || selected.position} · {selected.fap || 'FAP koʼrsatilmagan'}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13, marginBottom: 16 }}>
              <div><div style={{ color: T.inkSoft, fontSize: 11.5 }}>Tajriba</div><div style={{ fontWeight: 600 }}>{selected.yearsExperience ? `${selected.yearsExperience} yil` : 'Koʼrsatilmagan'}</div></div>
              <div><div style={{ color: T.inkSoft, fontSize: 11.5 }}>Telefon</div><div style={{ fontWeight: 600 }}>{selected.phone || 'Koʼrsatilmagan'}</div></div>
            </div>

            {!callStep && (
              <button onClick={() => setCallStep('choose')} disabled={!selected.phone} style={{
                width: '100%', padding: '13px', borderRadius: 12, border: 'none',
                background: selected.phone ? T.primary : T.line, color: selected.phone ? '#fff' : T.inkSoft,
                fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}>
                <Phone size={16} /> Qo'ng'iroq qilish
              </button>
            )}

            {callStep === 'choose' && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => startCall(1)} style={{
                  flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid ${T.primary}`,
                  background: T.greenBg, color: T.primary, fontWeight: 700, fontSize: 12.5,
                }}>
                  Bir martalik
                </button>
                <button onClick={() => setCallStep('count')} style={{
                  flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid ${T.primary}`,
                  background: T.bg, color: T.primary, fontWeight: 700, fontSize: 12.5,
                }}>
                  Ko'p martalik
                </button>
              </div>
            )}

            {callStep === 'count' && (
              <div>
                <div style={{ fontSize: 12.5, color: T.inkSoft, marginBottom: 8 }}>Taxminan necha marta qo'ng'iroq qilmoqchisiz?</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 10 }}>
                  {[2, 3, 5, 10].map(n => (
                    <button key={n} type="button" onClick={() => setCallCount(n)} style={{
                      padding: '10px 0', borderRadius: 10, fontWeight: 700, fontSize: 13,
                      border: `1.5px solid ${callCount === n ? T.primary : T.line}`,
                      background: callCount === n ? T.greenBg : '#fff', color: callCount === n ? T.primary : T.ink,
                    }}>
                      {n}
                    </button>
                  ))}
                </div>
                <button onClick={() => startCall(callCount)} style={{
                  width: '100%', padding: '12px', borderRadius: 12, border: 'none',
                  background: T.primary, color: '#fff', fontWeight: 700, fontSize: 13.5,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}>
                  <Phone size={15} /> Birinchi qo'ng'iroqni boshlash
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Role select (first screen) ----------
function RoleSelectScreen({ onSelectNurse, onSelectCitizen, onSelectQuick }) {
  const { t } = useTranslation();
  useVoiceRegister(t('voiceHomeDesc'), [
    { label: t('quickRequest'), onSelect: onSelectQuick },
    { label: t('nurseOption'), onSelect: onSelectNurse },
    { label: t('citizenOption'), onSelect: onSelectCitizen },
  ]);
  return (
    <div style={{
      minHeight: '100vh', background: T.primaryDark, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '32px 24px', fontFamily: 'IBM Plex Sans, sans-serif',
    }}>
      <style>{FONTS}</style>

      <div style={{ width: '100%', maxWidth: 380 }}>
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, background: 'rgba(255,255,255,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px',
          }}>
            <ShieldCheck size={28} color="#fff" />
          </div>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 34, fontWeight: 600, color: '#fff', margin: 0 }}>
            RuralCare
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: 16, marginTop: 8, fontStyle: 'italic' }}>
            {t('tagline')}
          </p>
        </div>

        <button onClick={onSelectQuick} style={{
          width: '100%', padding: '18px', borderRadius: 16, border: 'none', marginBottom: 12,
          background: T.red, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left',
          boxShadow: '0 4px 14px rgba(192,57,43,0.35)',
        }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <AlertTriangle size={22} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15.5, color: '#fff' }}>{t('quickRequest')}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>{t('quickRequestDesc')}</div>
          </div>
        </button>

        <button onClick={onSelectNurse} style={{
          width: '100%', padding: '18px', borderRadius: 16, border: 'none', marginBottom: 12,
          background: T.surface, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left',
        }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <User size={22} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15.5, color: T.ink }}>{t('nurseOption')}</div>
            <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 2 }}>{t('nurseDesc')}</div>
          </div>
        </button>

        <button onClick={onSelectCitizen} style={{
          width: '100%', padding: '18px', borderRadius: 16, border: '1.5px solid rgba(255,255,255,0.25)',
          background: 'transparent', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left',
        }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Users size={22} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15.5, color: '#fff' }}>{t('citizenOption')}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 2 }}>{t('citizenDesc')}</div>
          </div>
        </button>
      </div>
    </div>
  );
}

// ---------- Quick request: symptom checklists ----------
const QUICK_SYMPTOMS = {
  mother: [
    'Kuchli bosh ogʼrigʼi bor',
    'Qorin ogʼrigʼi bor',
    'Qin orqali qon ketishi bor',
    'Koʼrish xiralashgan',
    'Qoʼl-oyoq kuchli shishgan',
    'Bola harakati kamaygan yoki sezilmayapti',
    'Yuqori isitma bor',
    'Kuchli qusish yoki koʼngil aynishi',
    'Bosh aylanishi yoki hushidan ketish',
    'Nafas olish qiyinlashgan',
  ],
  newborn: [
    'Koʼp yigʼlayapti, tinchlanmayapti',
    'Sut yoki ovqat ichmayapti',
    'Qorni ogʼriyapti, shishgan',
    'Kechasi uxlamayapti',
    'Isitmasi bor',
    'Terisi yoki koʼzi sargʼayib ketgan',
    'Nafas olishi tez yoki qiyin',
    'Qusayapti',
    'Ich ketishi (diareya) bor',
    'Harakatsiz, loxast holatda',
  ],
  elderly: [
    'Koʼkrak qafasida ogʼrigʼi bor',
    'Nafas qisilishi bor',
    'Bosh aylanishi yoki yiqilib tushdi',
    'Qon bosimi koʼtarilgan yoki pasaygandek his qilyapti',
    'Dorilarni qabul qilishda muammo bor',
    'Ovqat yemayapti, ishtahasi yoʼq',
    'Uzoq vaqt yotoqda, harakatlanmayapti',
    'Yotoq yarasi yoki yarasi bor',
    'Xotira yoki ongi loyqalanmoqda',
    'Yiqilishdan keyingi ogʼriq yoki shikast',
  ],
};

// ---------- Quick request: category picker ----------
function QuickCategoryScreen({ onSelect, onBack }) {
  const { t } = useTranslation();
  const cards = [
    { key: 'mother', label: t('motherCat'), icon: User, desc: t('motherCatDesc') },
    { key: 'newborn', label: t('newbornCat'), icon: Baby, desc: t('newbornCatDesc') },
    { key: 'elderly', label: t('elderlyCat'), icon: UserRound, desc: t('elderlyCatDesc') },
  ];
  useVoiceRegister(t('voiceQuickCategoryDesc'), cards.map(c => ({ label: c.label, onSelect: () => onSelect(c.key) })));
  return (
    <div style={{
      minHeight: '100vh', background: T.primaryDark, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '80px 24px 32px', fontFamily: 'IBM Plex Sans, sans-serif',
    }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 26, fontWeight: 600, color: '#fff', margin: 0 }}>
            {t('whoIsThisAbout')}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13.5, marginTop: 8 }}>
            {t('chooseCategory')}
          </p>
        </div>
        {cards.map(c => {
          const Icon = c.icon;
          return (
            <button key={c.key} onClick={() => onSelect(c.key)} style={{
              width: '100%', padding: '18px', borderRadius: 16, border: 'none', marginBottom: 12,
              background: T.surface, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left',
            }}>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={22} color="#fff" />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15.5, color: T.ink }}>{c.label}</div>
                <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 2 }}>{c.desc}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Quick request: symptom checklist form ----------
function QuickRequestFormScreen({ category, fapOptions, onSubmit, onBack }) {
  const [selected, setSelected] = useState([]);
  const [extra, setExtra] = useState('');
  const [targetFap, setTargetFap] = useState(fapOptions && fapOptions.length ? fapOptions[0] : '');
  const [customFap, setCustomFap] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [error, setError] = useState('');
  const [geoStatus, setGeoStatus] = useState('locating'); // locating | ok | denied | unsupported
  const [geo, setGeo] = useState(null);
  useVoiceRegister(
    `${TYPE_LABEL[category] || ''} uchun tezkor murojaat sahifasi. Belgilarni ekrandan qo'lda belgilang, tugagach yuborish tugmasini bosing`,
    [{ label: 'Orqaga', onSelect: onBack }]
  );
  const [manualLocation, setManualLocation] = useState(null);

  const symptoms = QUICK_SYMPTOMS[category] || [];
  const typeLabel = TYPE_LABEL[category] || '';

  // Ask for the device's real GPS coordinates as soon as this screen opens.
  // GPS itself needs no internet — only satellite signal — so this works
  // in areas with zero connectivity. If permission is denied or unavailable
  // (this can also happen inside a sandboxed preview), the person can still
  // mark an approximate spot on the schematic map below — a murojaat must
  // never get stuck unsendable just because GPS didn't work.
  useEffect(() => {
    if (!('geolocation' in navigator)) { setGeoStatus('unsupported'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setGeoStatus('ok');
      },
      () => setGeoStatus('denied'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }, []);

  function retryGeo() {
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setGeoStatus('ok');
      },
      () => setGeoStatus('denied'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  function toggleSymptom(s) {
    setSelected(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  }

  function submit(e) {
    e.preventDefault();
    if (selected.length === 0 && !extra.trim()) { setError('Kamida bitta belgini tanlang yoki yozing.'); return; }
    const finalFap = targetFap === '__other__' ? customFap.trim() : targetFap;
    if (!finalFap) { setError('Qaysi FAP/hamshiraga yuborishni tanlang.'); return; }
    setError('');
    const complaintParts = [...selected];
    if (extra.trim()) complaintParts.push(extra.trim());
    onSubmit({
      citizenName: '', citizenPhone: '', village: '',
      location: geo ? null : manualLocation, geo, targetFap: finalFap, severity,
      complaint: complaintParts.join('; '),
    });
  }

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 60px' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: T.inkSoft, fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> Orqaga
        </button>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.red, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          Tezkor murojaat · {typeLabel}
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, fontWeight: 600, margin: '4px 0 16px' }}>
          Nima bezovta qilyapti?
        </h1>

        <div style={{
          padding: '12px 14px', borderRadius: 12, marginBottom: 18,
          background: geoStatus === 'ok' ? T.greenBg : geoStatus === 'locating' ? T.amberBg : T.redBg,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <MapPin size={18} color={geoStatus === 'ok' ? T.green : geoStatus === 'locating' ? T.amber : T.red} style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, fontSize: 12.5 }}>
              {geoStatus === 'locating' && <span style={{ color: T.amber, fontWeight: 600 }}>Joylashuvingiz aniqlanmoqda...</span>}
              {geoStatus === 'ok' && <span style={{ color: T.green, fontWeight: 600 }}>Joylashuv aniqlandi — hamshira sizni topa oladi</span>}
              {geoStatus === 'denied' && <span style={{ color: T.red, fontWeight: 600 }}>GPS ruxsati yo'q. Pastda xaritaga tegib belgilang.</span>}
              {geoStatus === 'unsupported' && <span style={{ color: T.red, fontWeight: 600 }}>GPS qo'llab-quvvatlanmaydi. Pastda xaritaga tegib belgilang.</span>}
            </div>
            {geoStatus !== 'locating' && geoStatus !== 'ok' && (
              <button type="button" onClick={retryGeo} style={{
                background: '#fff', border: `1.5px solid ${T.red}`, color: T.red, fontSize: 11.5, fontWeight: 700,
                borderRadius: 8, padding: '6px 10px', flexShrink: 0,
              }}>
                Qayta urinish
              </button>
            )}
          </div>
          {(geoStatus === 'denied' || geoStatus === 'unsupported') && (
            <div style={{ marginTop: 12 }}>
              <SchematicMap size={240} pickable onPick={(x, y) => setManualLocation({ x, y })} marker={manualLocation} />
              <p style={{ fontSize: 11, color: T.inkSoft, textAlign: 'center', marginTop: 8 }}>
                {manualLocation ? "✓ Taxminiy joy belgilandi" : "FAP markaziga nisbatan qayerda ekaningizni belgilang (ixtiyoriy)"}
              </p>
            </div>
          )}
        </div>

        <form onSubmit={submit} style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 20 }}>
          <div style={{ marginBottom: 18 }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 10 }}>
              Mos keladigan belgilarni tanlang (bir nechtasi bo'lishi mumkin)
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {symptoms.map(s => {
                const active = selected.includes(s);
                return (
                  <button key={s} type="button" onClick={() => toggleSymptom(s)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '11px 13px',
                      borderRadius: 12, border: `1.5px solid ${active ? T.red : T.line}`,
                      background: active ? T.redBg : '#fff', textAlign: 'left',
                    }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: 6, flexShrink: 0,
                      border: `1.5px solid ${active ? T.red : T.line}`,
                      background: active ? T.red : '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {active && <CheckCircle2 size={14} color="#fff" />}
                    </div>
                    <span style={{ fontSize: 13.5, color: active ? T.red : T.ink, fontWeight: active ? 600 : 400 }}>{s}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AuthField label="Boshqa qo'shimcha izoh (ixtiyoriy)">
            <textarea style={{ ...authInputStyle, minHeight: 70, resize: 'vertical', fontFamily: 'inherit' }}
              value={extra} onChange={e => setExtra(e.target.value)} placeholder="Ro'yxatda yo'q boshqa narsa bo'lsa yozing" />
          </AuthField>

          <AuthField label="Qaysi FAP / hamshiraga yubormoqchisiz?">
            <select style={authInputStyle} value={targetFap} onChange={e => setTargetFap(e.target.value)}>
              {(!fapOptions || fapOptions.length === 0) && <option value="">Roʼyxatdagi FAP topilmadi</option>}
              {fapOptions && fapOptions.map(f => <option key={f} value={f}>{f}</option>)}
              <option value="__other__">Boshqa (qoʼlda kiritish)</option>
            </select>
            {targetFap === '__other__' && (
              <input style={{ ...authInputStyle, marginTop: 10 }} value={customFap} onChange={e => setCustomFap(e.target.value)}
                placeholder="FAP yoki qishloq nomini yozing" />
            )}
          </AuthField>

          <div style={{ marginBottom: 18 }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 8 }}>Qanchalik jiddiy?</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {[
                { key: 'low', label: 'Kam' },
                { key: 'medium', label: "O'rtacha" },
                { key: 'high', label: 'Juda jiddiy' },
              ].map(o => (
                <button key={o.key} type="button" onClick={() => setSeverity(o.key)}
                  style={{
                    padding: '11px 6px', borderRadius: 12, textAlign: 'center', fontWeight: 700, fontSize: 13,
                    border: `1.5px solid ${severity === o.key ? SEVERITY_COLOR[o.key] : T.line}`,
                    background: severity === o.key ? SEVERITY_BG[o.key] : T.bg,
                    color: severity === o.key ? SEVERITY_COLOR[o.key] : T.ink,
                  }}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '15px', borderRadius: 12, border: 'none',
            background: T.red, color: '#fff', fontWeight: 700, fontSize: 15.5,
          }}>
            Murojaatni yuborish
          </button>
          <p style={{ fontSize: 11.5, color: T.inkSoft, textAlign: 'center', marginTop: 10 }}>
            Ro'yxatdan o'tish shart emas. {geo ? "Joylashuvingiz avtomatik biriktirildi." : "Joylashuvsiz ham yuborishingiz mumkin."}
          </p>
        </form>
      </div>
    </div>
  );
}

// ---------- Quick request: confirmation ----------
function QuickDoneScreen({ onDone }) {
  const { t } = useTranslation();
  useVoiceRegister(t('voiceRequestSentDesc'), [
    { label: t('backToHome'), onSelect: onDone },
  ]);
  return (
    <div style={{
      minHeight: '100vh', background: T.primaryDark, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '32px 24px', fontFamily: 'IBM Plex Sans, sans-serif', textAlign: 'center',
    }}>
      <style>{FONTS}</style>
      <div style={{
        width: 64, height: 64, borderRadius: '50%', background: T.green,
        display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
      }}>
        <CheckCircle2 size={32} color="#fff" />
      </div>
      <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 26, fontWeight: 600, color: '#fff', margin: '0 0 10px' }}>
        {t('requestSent')}
      </h1>
      <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14, marginBottom: 30, maxWidth: 320, lineHeight: 1.5 }}>
        {t('requestSentDesc')}
      </p>
      <button onClick={onDone} style={{
        padding: '13px 28px', borderRadius: 12, border: '1.5px solid rgba(255,255,255,0.3)',
        background: 'transparent', color: '#fff', fontWeight: 600, fontSize: 14,
      }}>
        {t('backToHome')}
      </button>
    </div>
  );
}
function CitizenLoginScreen({ onLogin, onGoRegister, onBack, error }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const { t } = useTranslation();
  useVoiceRegister(t('voiceCitizenLoginDesc'), [
    { label: t('noAccount'), onSelect: onGoRegister },
    { label: t('back'), onSelect: onBack },
  ]);

  function submit(e) {
    e.preventDefault();
    if (!phone.trim() || !password.trim()) return;
    onLogin(phone.trim(), password.trim());
  }

  return (
    <div style={{
      minHeight: '100vh', background: T.primaryDark, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '80px 24px 32px', fontFamily: 'IBM Plex Sans, sans-serif',
    }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, color: '#fff', margin: 0 }}>
            {t('citizenPortalTitle')}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13.5, marginTop: 8 }}>
            {t('citizenPortalDesc')}
          </p>
        </div>

        <form onSubmit={submit} style={{ background: T.surface, borderRadius: 20, padding: 22 }}>
          <AuthField label={t('phone')}>
            <input style={authInputStyle} inputMode="tel" placeholder="+998 90 123 45 67"
              value={phone} onChange={e => setPhone(e.target.value)} />
          </AuthField>
          <AuthField label={t('password')}>
            <input style={authInputStyle} type="password" placeholder="••••••"
              value={password} onChange={e => setPassword(e.target.value)} />
          </AuthField>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            {t('login')}
          </button>
          <button type="button" onClick={onGoRegister} style={{
            width: '100%', padding: '12px', border: 'none', background: 'none',
            color: T.primary, fontWeight: 600, fontSize: 13.5, marginTop: 8,
          }}>
            {t('noAccount')}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Citizen: register ----------
function CitizenRegisterScreen({ onRegister, onBack, error }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState('');
  const { t } = useTranslation();
  useVoiceRegister(t('voiceRegisterDesc'), [
    { label: t('back'), onSelect: onBack },
  ]);

  function submit(e) {
    e.preventDefault();
    if (!phone.trim() || !password.trim()) { setLocalError('Telefon va parolni kiriting.'); return; }
    if (password !== confirm) { setLocalError('Parollar mos kelmadi.'); return; }
    setLocalError('');
    onRegister(phone.trim(), password.trim());
  }

  return (
    <div style={{
      minHeight: '100vh', background: T.primaryDark, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '80px 24px 32px', fontFamily: 'IBM Plex Sans, sans-serif',
    }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, color: '#fff', margin: 0 }}>
            {t('registerTitle')}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13.5, marginTop: 8 }}>
            {t('registerDesc')}
          </p>
        </div>

        <form onSubmit={submit} style={{ background: T.surface, borderRadius: 20, padding: 22 }}>
          <AuthField label={t('phone')}>
            <input style={authInputStyle} inputMode="tel" placeholder="+998 90 123 45 67"
              value={phone} onChange={e => setPhone(e.target.value)} />
          </AuthField>
          <AuthField label={t('choosePassword')}>
            <input style={authInputStyle} type="password" value={password} onChange={e => setPassword(e.target.value)} />
          </AuthField>
          <AuthField label={t('confirmPassword')}>
            <input style={authInputStyle} type="password" value={confirm} onChange={e => setConfirm(e.target.value)} />
          </AuthField>

          {(localError || error) && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {localError || error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            {t('continueBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Citizen: profile setup ----------
function CitizenProfileSetupScreen({ onComplete, initial }) {
  const [form, setForm] = useState({
    fullName: initial?.fullName || '',
    age: initial?.age || '',
    village: initial?.village || '',
    location: initial?.location || null,
  });
  const [error, setError] = useState('');
  const { t } = useTranslation();
  useVoiceRegister(t('voiceProfileSetupDesc'), []);

  function submit(e) {
    e.preventDefault();
    if (!form.fullName.trim()) { setError('Toʼliq ismingizni kiriting.'); return; }
    onComplete(form);
  }

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 60px' }}>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          RuralCare · {t('citizenProfileEyebrow')}
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 26, fontWeight: 600, margin: '4px 0 6px' }}>
          {t('profileSetupTitle')}
        </h1>
        <p style={{ fontSize: 13.5, color: T.inkSoft, marginBottom: 24, lineHeight: 1.5 }}>
          {t('profileSetupDesc')}
        </p>

        <form onSubmit={submit} style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 20 }}>
          <AuthField label={t('fullName')}>
            <input style={authInputStyle} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })}
              placeholder="Masalan: Aziz Rahimov" />
          </AuthField>
          <AuthField label={t('age')}>
            <input style={authInputStyle} type="number" value={form.age} onChange={e => setForm({ ...form, age: e.target.value })} />
          </AuthField>
          <AuthField label={t('village')}>
            <input style={authInputStyle} value={form.village} onChange={e => setForm({ ...form, village: e.target.value })}
              placeholder="Masalan: Konimex qishlogʼi" />
          </AuthField>
          <AuthField label={t('homeLocation')} hint={t('homeLocationHint')}>
            <SchematicMap size={260} pickable onPick={(x, y) => setForm(f => ({ ...f, location: { x, y } }))} marker={form.location} />
          </AuthField>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.primary, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            {t('saveContinue')}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Citizen: portal (home) ----------
function CitizenPortalScreen({ citizen, requests, onNewRequest, onOpenAiChat, onLogout, onEditProfile, onEnableNotifications, onDeleteReminder, onOpenNearbyNurses }) {
  const { t } = useTranslation();
  const myRequests = requests.filter(r => r.citizenPhone === citizen.phone).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  useVoiceRegister(`${t('voiceCitizenPortalDesc')}, ${citizen.fullName}`, [
    { label: t('sendRequest'), onSelect: onNewRequest },
    { label: t('aiAdvice'), onSelect: onOpenAiChat },
    { label: t('logout'), onSelect: onLogout },
  ]);
  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 60px' }}>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: T.primary, letterSpacing: 0.5, textTransform: 'uppercase' }}>
          RuralCare
        </div>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 28, fontWeight: 600, margin: '4px 0 20px' }}>
          {t('welcome')}, {citizen.fullName.split(' ')[0]}
        </h1>

        <div style={{
          background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 20, marginBottom: 20,
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{
            width: 50, height: 50, borderRadius: '50%', background: T.primary, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <span style={{ fontFamily: 'Fraunces, serif', fontWeight: 600, fontSize: 20 }}>
              {citizen.fullName.slice(0, 1).toUpperCase()}
            </span>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{citizen.fullName}</div>
            <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 2 }}>{citizen.village || 'Qishloq koʼrsatilmagan'} · {citizen.age ? `${citizen.age} yosh` : ''}</div>
          </div>
          <button onClick={onEditProfile} style={{ background: T.bg, border: `1.5px solid ${T.line}`, borderRadius: 10, padding: '7px 12px', fontSize: 12, fontWeight: 600, color: T.inkSoft, flexShrink: 0 }}>
            {t('edit')}
          </button>
        </div>

        <button onClick={onNewRequest} style={{
          width: '100%', padding: '18px', borderRadius: 16, border: 'none', marginBottom: 12,
          background: T.red, color: '#fff', fontWeight: 700, fontSize: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          boxShadow: '0 4px 14px rgba(192,57,43,0.3)',
        }}>
          <AlertTriangle size={19} /> {t('sendRequest')}
        </button>

        <button onClick={onOpenAiChat} style={{
          width: '100%', padding: '16px', borderRadius: 16, border: `1.5px solid #E1DAF0`, marginBottom: 12,
          background: '#F3F0FA', color: '#6B4FA8', fontWeight: 700, fontSize: 15,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
          ✨ {t('aiAdvice')}
        </button>

        <button onClick={onOpenNearbyNurses} style={{
          width: '100%', padding: '16px', borderRadius: 16, border: `1.5px solid ${T.line}`, marginBottom: 20,
          background: T.surface, color: T.primary, fontWeight: 700, fontSize: 15,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
          <MapPin size={17} /> Atrofimdagi hamshiralar
        </button>

        {(citizen.medicationReminders && citizen.medicationReminders.length > 0) && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                {t('myReminders')}
              </span>
              <button onClick={onEnableNotifications} style={{
                fontSize: 11, fontWeight: 600, color: '#6B4FA8', background: 'none', border: 'none', padding: 0,
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <Bell size={12} /> Bildirishnomani yoqish
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {citizen.medicationReminders.map(r => (
                <div key={r.id} style={{ background: '#F3F0FA', border: `1.5px solid #E1DAF0`, borderRadius: 12, padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#6B4FA8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Bell size={16} color="#fff" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#4A3A73' }}>{r.medicine}</div>
                    <div style={{ fontSize: 11.5, color: '#6B4FA8' }}>{(r.times || []).join(', ')} · {r.days}</div>
                  </div>
                  <button onClick={() => onDeleteReminder(r.id)} style={{ background: 'none', border: 'none', color: '#9AAFA9', flexShrink: 0 }}>
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ fontSize: 12.5, fontWeight: 600, color: T.inkSoft, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 }}>
          {t('myRequests')}
        </div>
        {myRequests.length === 0 && (
          <div style={{
            textAlign: 'center', padding: '32px 20px', color: T.inkSoft,
            background: T.surface, borderRadius: 16, border: `1.5px dashed ${T.line}`,
          }}>
            <p style={{ fontSize: 13.5, margin: 0 }}>Hali murojaat yubormagansiz.</p>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {myRequests.map(r => (
            <div key={r.id} style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 14, padding: 13 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: SEVERITY_BG[r.severity], color: SEVERITY_COLOR[r.severity],
                }}>{SEVERITY_LABEL[r.severity]}</span>
                <span style={{ fontSize: 11, color: T.inkSoft, marginLeft: 'auto' }}>{REQUEST_STATUS_LABEL[r.status]}</span>
              </div>
              <p style={{ fontSize: 13, margin: '0 0 4px', color: T.ink, lineHeight: 1.4 }}>{r.complaint}</p>
              <div style={{ fontSize: 11, color: '#9AAFA9' }}>{new Date(r.createdAt).toLocaleString('uz-UZ')}</div>
            </div>
          ))}
        </div>

        <button onClick={onLogout} style={{
          width: '100%', padding: '13px', borderRadius: 14, border: `1.5px solid ${T.line}`,
          background: 'transparent', color: T.inkSoft, fontWeight: 600, fontSize: 14, marginTop: 24,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        }}>
          <LogOut size={16} /> Chiqish
        </button>
      </div>
    </div>
  );
}

// ---------- Citizen: AI health chat ----------
function CitizenAiChatScreen({ onBack, onGoRequest, onSaveReminders }) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState([
    { role: 'assistant', text: "Assalomu alaykum! Sog'ligingiz haqida savolingiz bo'lsa, so'rang. Men umumiy yo'nalish bera olaman, lekin tashxis qo'ymayman — jiddiy holatda albatta murojaat yuboring." },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [lastFailedText, setLastFailedText] = useState('');
  useVoiceRegister(t('voiceAiChatDesc'), [
    { label: t('back'), onSelect: onBack },
    { label: t('sendRequest'), onSelect: onGoRequest },
  ]);
  const [foundReminders, setFoundReminders] = useState(null);
  const [saved, setSaved] = useState(false);

  async function send(e, retryText) {
    if (e && e.preventDefault) e.preventDefault();
    const text = retryText || input.trim();
    if (!text || loading) return;
    const nextHistory = retryText ? messages : [...messages, { role: 'user', text }];
    if (!retryText) setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError('');
    try {
      const reply = await getAiChatReply(nextHistory);
      setMessages([...nextHistory, { role: 'assistant', text: reply || "Kechirasiz, javob bera olmadim." }]);
      setLastFailedText('');
    } catch (err) {
      console.error('AI chat failed', err);
      setLastFailedText(text);
      setError("AI xizmati hozir javob berolmadi. Internetga ulanish yoki AI-powered artifacts sozlamasini tekshiring, so'ng qayta urinib ko'ring.");
    } finally {
      setLoading(false);
    }
  }

  async function checkForReminders() {
    setExtracting(true);
    setError('');
    setSaved(false);
    try {
      const reminders = await extractMedicationReminders(messages);
      if (reminders.length === 0) {
        setError("Hozircha aniq dori-eslatma topilmadi. Dori nomi, soati va necha kun ichishingiz kerakligini yozing.");
        setFoundReminders(null);
      } else {
        setFoundReminders(reminders.map((r, i) => ({ ...r, id: `med_${Date.now()}_${i}`, enabled: true })));
      }
    } catch (err) {
      console.error('Reminder extraction failed', err);
      setError("AI xizmati hozir ishlamayapti (bu faqat Claude preview ichida ishlaydi).");
    } finally {
      setExtracting(false);
    }
  }

  function toggleReminder(id) {
    setFoundReminders(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));
  }

  function confirmSave() {
    const toSave = foundReminders.filter(r => r.enabled);
    onSaveReminders(toSave);
    setSaved(true);
    setFoundReminders(null);
  }

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}{`.spin { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <div style={{ width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <div style={{ padding: '72px 20px 16px' }}>
          <button onClick={onBack} style={{ background: 'none', border: 'none', color: T.inkSoft, fontSize: 13, marginBottom: 14, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ChevronLeft size={16} /> {t('back')}
          </button>
          <div style={{ fontFamily: 'Fraunces, serif', fontSize: 13, fontWeight: 600, color: '#6B4FA8', letterSpacing: 0.5, textTransform: 'uppercase' }}>
            ✨ {t('aiChatTitle')}
          </div>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 600, margin: '4px 0 0' }}>
            {t('aiChatSubtitle')}
          </h1>
        </div>

        <div style={{ flex: 1, padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
          {messages.map((m, i) => (
            <div key={i} style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '85%', padding: '12px 14px', borderRadius: 14,
              background: m.role === 'user' ? T.primary : '#F3F0FA',
              color: m.role === 'user' ? '#fff' : '#4A3A73',
              fontSize: 13.5, lineHeight: 1.5,
            }}>
              {m.text}
            </div>
          ))}
          {loading && (
            <div style={{ alignSelf: 'flex-start', padding: '12px 14px', borderRadius: 14, background: '#F3F0FA', color: '#6B4FA8' }}>
              <Loader2 size={16} className="spin" />
            </div>
          )}
          {error && (
            <div style={{ color: T.red, fontSize: 12.5, padding: '10px 14px', background: T.redBg, borderRadius: 12 }}>
              {error}
              {lastFailedText && (
                <button type="button" onClick={() => send(null, lastFailedText)} style={{
                  display: 'block', marginTop: 8, background: T.red, color: '#fff', border: 'none',
                  borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 700,
                }}>
                  Qayta yuborish
                </button>
              )}
            </div>
          )}
          {saved && (
            <div style={{ color: T.green, fontSize: 12.5, padding: '10px 14px', background: T.greenBg, borderRadius: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} /> Eslatma(lar) saqlandi. Profilingizda ko'rasiz.
            </div>
          )}

          {foundReminders && (
            <div style={{ background: '#F3F0FA', border: `1.5px solid #E1DAF0`, borderRadius: 14, padding: 14 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#6B4FA8', marginBottom: 10 }}>
                Topilgan dori eslatmalari — kerakli(lar)ini belgilang
              </div>
              {foundReminders.map(r => (
                <button key={r.id} type="button" onClick={() => toggleReminder(r.id)} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', marginBottom: 8,
                  borderRadius: 10, border: `1.5px solid ${r.enabled ? '#6B4FA8' : T.line}`,
                  background: r.enabled ? '#fff' : '#F7F5FB', textAlign: 'left', width: '100%',
                }}>
                  <div style={{
                    width: 18, height: 18, borderRadius: 5, flexShrink: 0, marginTop: 2,
                    border: `1.5px solid ${r.enabled ? '#6B4FA8' : T.line}`,
                    background: r.enabled ? '#6B4FA8' : '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {r.enabled && <CheckCircle2 size={12} color="#fff" />}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#4A3A73' }}>{r.medicine}</div>
                    <div style={{ fontSize: 11.5, color: '#6B4FA8', marginTop: 2 }}>
                      {(r.times || []).join(', ')} · {r.days}{r.durationDays ? ` · ${r.durationDays} kun` : ''}
                    </div>
                  </div>
                </button>
              ))}
              <button onClick={confirmSave} style={{
                width: '100%', padding: '11px', borderRadius: 10, border: 'none',
                background: '#6B4FA8', color: '#fff', fontWeight: 700, fontSize: 13, marginTop: 4,
              }}>
                Eslatmalarni saqlash
              </button>
            </div>
          )}
        </div>

        <div style={{ padding: '16px 20px', background: T.bg }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <button onClick={onGoRequest} style={{
              flex: 1, padding: '11px', borderRadius: 12, border: `1.5px solid ${T.red}`,
              background: T.redBg, color: T.red, fontWeight: 700, fontSize: 12,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <AlertTriangle size={13} /> {t('sendRequest')}
            </button>
            <button onClick={checkForReminders} disabled={extracting || messages.length < 2} style={{
              flex: 1, padding: '11px', borderRadius: 12, border: `1.5px solid #6B4FA8`,
              background: '#F3F0FA', color: '#6B4FA8', fontWeight: 700, fontSize: 12,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              {extracting ? <Loader2 size={13} className="spin" /> : '💊'} Dori eslatmasini saqlash
            </button>
          </div>
          <form onSubmit={send} style={{ display: 'flex', gap: 8 }}>
            <input
              value={input} onChange={e => setInput(e.target.value)}
              placeholder={t('askQuestion')}
              style={{ ...authInputStyle, flex: 1 }}
            />
            <button type="submit" disabled={loading} style={{
              background: T.primary, border: 'none', borderRadius: 12, padding: '0 18px',
              color: '#fff', fontWeight: 700, flexShrink: 0,
            }}>
              {t('sendBtn')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// ---------- Citizen: submit a request ----------
function CitizenRequestFormScreen({ onSubmit, onBack, fapOptions }) {
  const [complaint, setComplaint] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [targetFap, setTargetFap] = useState(fapOptions && fapOptions.length ? fapOptions[0] : '');
  const [customFap, setCustomFap] = useState('');
  const [error, setError] = useState('');
  const { t } = useTranslation();
  useVoiceRegister(t('voiceRequestFormDesc'), [
    { label: t('back'), onSelect: onBack },
  ]);

  function submit(e) {
    e.preventDefault();
    if (!complaint.trim()) { setError('Nima bezovta qilayotganini yozing.'); return; }
    const finalFap = targetFap === '__other__' ? customFap.trim() : targetFap;
    if (!finalFap) { setError('Qaysi FAP/hamshiraga yuborishni tanlang.'); return; }
    onSubmit({ complaint: complaint.trim(), severity, targetFap: finalFap });
  }

  const severityOptions = [
    { key: 'low', label: t('severityLow'), desc: "Shoshilinch emas" },
    { key: 'medium', label: t('severityMedium'), desc: 'Tez orada koʼrilsa yaxshi' },
    { key: 'high', label: t('severityHigh'), desc: 'Darhol yordam kerak' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', justifyContent: 'center', fontFamily: 'IBM Plex Sans, sans-serif' }}>
      <style>{FONTS}</style>
      <div style={{ width: '100%', maxWidth: 480, padding: '72px 20px 60px' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: T.inkSoft, fontSize: 13, marginBottom: 18, padding: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 26, fontWeight: 600, margin: '0 0 6px' }}>
          {t('sendRequest')}
        </h1>
        <p style={{ fontSize: 13.5, color: T.inkSoft, marginBottom: 24, lineHeight: 1.5 }}>
          Sizning ismingiz, manzilingiz va telefon raqamingiz avtomatik biriktiriladi — patronaj hamshirasi kim ekanligingizni darhol biladi.
        </p>

        <form onSubmit={submit} style={{ background: T.surface, border: `1.5px solid ${T.line}`, borderRadius: 20, padding: 20 }}>
          <AuthField label="Qaysi FAP / hamshiraga yubormoqchisiz?" hint="Boshqa qishloqda boʼlsangiz ham, toʼgʼri manzilga yetib borishi uchun tanlang">
            <select style={authInputStyle} value={targetFap} onChange={e => setTargetFap(e.target.value)}>
              {(!fapOptions || fapOptions.length === 0) && <option value="">Roʼyxatdagi FAP topilmadi</option>}
              {fapOptions && fapOptions.map(f => <option key={f} value={f}>{f}</option>)}
              <option value="__other__">Boshqa (qoʼlda kiritish)</option>
            </select>
            {targetFap === '__other__' && (
              <input style={{ ...authInputStyle, marginTop: 10 }} value={customFap} onChange={e => setCustomFap(e.target.value)}
                placeholder="FAP yoki qishloq nomini yozing" />
            )}
          </AuthField>

          <AuthField label={t('whatBothers')}>
            <textarea
              style={{ ...authInputStyle, minHeight: 110, resize: 'vertical', fontFamily: 'inherit' }}
              value={complaint} onChange={e => setComplaint(e.target.value)}
              placeholder="Masalan: onamning boshi qattiq aylanmoqda va yura olmayapti..."
            />
          </AuthField>

          <div style={{ marginBottom: 18 }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 8 }}>{t('severity')}</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {severityOptions.map(o => (
                <button key={o.key} type="button" onClick={() => setSeverity(o.key)}
                  style={{
                    padding: '12px 6px', borderRadius: 12, textAlign: 'center',
                    border: `1.5px solid ${severity === o.key ? SEVERITY_COLOR[o.key] : T.line}`,
                    background: severity === o.key ? SEVERITY_BG[o.key] : T.bg,
                  }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: severity === o.key ? SEVERITY_COLOR[o.key] : T.ink }}>{o.label}</div>
                  <div style={{ fontSize: 10, color: T.inkSoft, marginTop: 2 }}>{o.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div style={{ color: T.red, fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          <button type="submit" style={{
            width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: T.red, color: '#fff', fontWeight: 700, fontSize: 15.5, marginTop: 4,
          }}>
            {t('sendRequestBtn')}
          </button>
          <p style={{ fontSize: 11.5, color: T.inkSoft, textAlign: 'center', marginTop: 10 }}>
            {t('noRegNeeded')} Internet bo'lmasa ham saqlanadi, signal kelganda hamshiraga avtomatik yetib boradi.
          </p>
        </form>
      </div>
    </div>
  );
}

// ---------- Root: auth flow + patient app ----------
function AppInner() {
  const [stage, setStage] = useState('loading');
  // loading | roleSelect
  // nurse: login | setup | profile | app
  // citizen: citizenLogin | citizenRegister | citizenSetup | citizenPortal | citizenRequestForm
  // quick: quickCategory | quickForm | quickDone
  const [nurses, setNurses] = useState({});
  const [nurse, setNurse] = useState(null);
  const [pendingCredentials, setPendingCredentials] = useState(null);
  const [loginError, setLoginError] = useState('');

  const [citizens, setCitizens] = useState({});
  const [citizen, setCitizen] = useState(null);
  const [pendingCitizenCreds, setPendingCitizenCreds] = useState(null);
  const [citizenError, setCitizenError] = useState('');
  const [requests, setRequests] = useState([]);
  const [quickCategory, setQuickCategory] = useState(null);

  useEffect(() => {
    (async () => {
      let nursesMap = {};
      try {
        const res = await storage.get('ruralcare:nurses');
        nursesMap = res ? JSON.parse(res.value) : {};
      } catch (e) { nursesMap = {}; }
      setNurses(nursesMap);

      let citizensMap = {};
      try {
        const res = await storage.get('ruralcare:citizens');
        citizensMap = res ? JSON.parse(res.value) : {};
      } catch (e) { citizensMap = {}; }
      setCitizens(citizensMap);

      try {
        const req = await storage.get('ruralcare:requests');
        setRequests(req ? JSON.parse(req.value) : []);
      } catch (e) { setRequests([]); }

      let sessionId = null;
      try {
        const s = await storage.get('ruralcare:session');
        sessionId = s ? JSON.parse(s.value).personalId : null;
      } catch (e) { sessionId = null; }

      let citizenPhone = null;
      try {
        const cs = await storage.get('ruralcare:citizenSession');
        citizenPhone = cs ? JSON.parse(cs.value).phone : null;
      } catch (e) { citizenPhone = null; }

      if (sessionId && nursesMap[sessionId]) {
        setNurse(nursesMap[sessionId]);
        setStage('profile');
      } else if (citizenPhone && citizensMap[citizenPhone]) {
        setCitizen(citizensMap[citizenPhone]);
        setStage('citizenPortal');
      } else {
        setStage('roleSelect');
      }
    })();
  }, []);

  // Keep the citizen's own request list fresh too (e.g. status changing to
  // "Koʼrib chiqildi" once the nurse reviews it), polling every few seconds.
  useEffect(() => {
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const req = await storage.get('ruralcare:requests');
        const fresh = req ? JSON.parse(req.value) : [];
        if (!cancelled) {
          setRequests(prev => JSON.stringify(prev) === JSON.stringify(fresh) ? prev : fresh);
        }
      } catch (e) { /* keep last known state on transient failure */ }
    }, 3000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  async function saveNurses(next) {
    setNurses(next);
    try { await storage.set('ruralcare:nurses', JSON.stringify(next)); } catch (e) {}
  }

  async function saveSession(personalId) {
    try {
      await storage.set('ruralcare:session', JSON.stringify({ personalId }));
    } catch (e) {}
  }

  function handleLogin(personalId, code) {
    setLoginError('');
    const existing = nurses[personalId];
    if (existing) {
      if (existing.code !== code) {
        setLoginError('Shaxsiy raqam yoki kod notoʼgʼri.');
        return;
      }
      setNurse(existing);
      saveSession(personalId);
      setStage('profile');
    } else {
      setPendingCredentials({ personalId, code });
      setStage('setup');
    }
  }

  async function handleProfileComplete(profile) {
    const next = { ...nurses, [profile.personalId]: profile };
    await saveNurses(next);
    await saveSession(profile.personalId);
    setNurse(profile);
    setStage('profile');
  }

  async function handleSaveNurseServiceArea({ serviceLocation, yearsExperience }) {
    const updated = { ...nurse, serviceLocation, yearsExperience };
    const next = { ...nurses, [nurse.personalId]: updated };
    await saveNurses(next);
    setNurse(updated);
    setStage('profile');
  }

  async function handleLogout() {
    try { await storage.set('ruralcare:session', JSON.stringify({ personalId: null })); } catch (e) {}
    setNurse(null);
    setLoginError('');
    setStage('roleSelect');
  }

  // ---------- Citizen handlers ----------
  async function saveCitizens(next) {
    setCitizens(next);
    try { await storage.set('ruralcare:citizens', JSON.stringify(next)); } catch (e) {}
  }

  async function saveCitizenSession(phone) {
    try { await storage.set('ruralcare:citizenSession', JSON.stringify({ phone })); } catch (e) {}
  }

  async function persistRequests(next) {
    setRequests(next);
    try { await storage.set('ruralcare:requests', JSON.stringify(next)); } catch (e) {}
  }

  function handleCitizenLogin(phone, password) {
    setCitizenError('');
    const existing = citizens[phone];
    if (!existing) {
      setCitizenError("Bu raqam roʼyxatdan oʼtmagan. Avval roʼyxatdan oʼting.");
      return;
    }
    if (existing.password !== password) {
      setCitizenError('Telefon yoki parol notoʼgʼri.');
      return;
    }
    setCitizen(existing);
    saveCitizenSession(phone);
    setStage('citizenPortal');
  }

  function handleCitizenRegister(phone, password) {
    setCitizenError('');
    if (citizens[phone]) {
      setCitizenError("Bu raqam allaqachon roʼyxatdan oʼtgan. Kirish qiling.");
      return;
    }
    setPendingCitizenCreds({ phone, password });
    setStage('citizenSetup');
  }

  async function handleCitizenProfileComplete(form) {
    const profile = {
      phone: pendingCitizenCreds.phone,
      password: pendingCitizenCreds.password,
      fullName: form.fullName.trim(),
      age: form.age,
      village: form.village.trim(),
      location: form.location,
      medicationReminders: [],
      registeredAt: new Date().toISOString(),
    };
    const next = { ...citizens, [profile.phone]: profile };
    await saveCitizens(next);
    await saveCitizenSession(profile.phone);
    setCitizen(profile);
    setStage('citizenPortal');
  }

  async function handleSaveMedicationReminders(newReminders) {
    if (!citizen) return;
    const granted = await ensureNotificationPermission();
    const updated = {
      ...citizen,
      medicationReminders: [...(citizen.medicationReminders || []), ...newReminders],
    };
    const next = { ...citizens, [citizen.phone]: updated };
    await saveCitizens(next);
    setCitizen(updated);
    if (granted) notifyBrowser('RuralCare', 'Dori eslatmasi yoqildi — vaqti kelganda sizga signal beramiz.');
  }

  async function handleDeleteReminder(reminderId) {
    if (!citizen) return;
    const updated = { ...citizen, medicationReminders: (citizen.medicationReminders || []).filter(r => r.id !== reminderId) };
    const next = { ...citizens, [citizen.phone]: updated };
    await saveCitizens(next);
    setCitizen(updated);
  }

  async function handleEnableNotifications() {
    const granted = await ensureNotificationPermission();
    notifyBrowser('RuralCare', granted ? "Bildirishnomalar yoqildi." : "Ruxsat berilmadi — brauzer sozlamalaridan yoqishingiz mumkin.");
  }

  // Check every 30s whether any medication reminder is due right now (same
  // minute) and fire a local notification + alarm sound. Only works while
  // this tab/app is open — see the note near ensureNotificationPermission.
  useEffect(() => {
    if (!citizen) return;
    const interval = setInterval(() => {
      const now = new Date();
      const hhmm = now.toTimeString().slice(0, 5);
      (citizen.medicationReminders || []).forEach(r => {
        if ((r.times || []).includes(hhmm)) {
          notifyBrowser(`💊 ${r.medicine}`, `Dori ichish vaqti keldi (${hhmm})`);
          playAlarmSound();
        }
      });
    }, 30000);
    return () => clearInterval(interval);
  }, [citizen]);

  async function handleCitizenLogout() {
    try { await storage.set('ruralcare:citizenSession', JSON.stringify({ phone: null })); } catch (e) {}
    setCitizen(null);
    setCitizenError('');
    setStage('roleSelect');
  }

  async function handleSubmitRequest({ complaint, severity, targetFap }) {
    const record = {
      id: `req_${Date.now()}`,
      citizenPhone: citizen.phone,
      citizenName: citizen.fullName,
      age: citizen.age,
      village: citizen.village,
      location: citizen.location,
      complaint, severity, targetFap,
      status: 'pending',
      source: 'citizen',
      createdAt: new Date().toISOString(),
    };
    await persistRequests([record, ...requests]);
    setStage('citizenPortal');
  }

  async function handleQuickSubmit(data) {
    const record = {
      id: `req_${Date.now()}`,
      citizenPhone: data.citizenPhone,
      citizenName: data.citizenName,
      age: '',
      village: data.village,
      location: data.location,
      geo: data.geo || null,
      complaint: data.complaint,
      severity: data.severity,
      targetFap: data.targetFap,
      status: 'pending',
      source: 'quick',
      quickCategory,
      createdAt: new Date().toISOString(),
    };
    await persistRequests([record, ...requests]);
    setStage('quickDone');
  }

  if (stage === 'loading') {
    return (
      <div style={{
        minHeight: '100vh', background: T.primaryDark, display: 'flex',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <Loader2 size={22} color="#fff" className="spin" />
        <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (stage === 'roleSelect') {
    return <RoleSelectScreen onSelectNurse={() => setStage('login')} onSelectCitizen={() => setStage('citizenLogin')} onSelectQuick={() => setStage('quickCategory')} />;
  }

  // ----- Quick request flow (no registration) -----
  if (stage === 'quickCategory') {
    return <QuickCategoryScreen onSelect={(cat) => { setQuickCategory(cat); setStage('quickForm'); }} onBack={() => setStage('roleSelect')} />;
  }
  if (stage === 'quickForm' && quickCategory) {
    const fapOptions = [...new Set(Object.values(nurses).map(n => n.fap).filter(Boolean))];
    return <QuickRequestFormScreen category={quickCategory} fapOptions={fapOptions} onSubmit={handleQuickSubmit} onBack={() => setStage('quickCategory')} />;
  }
  if (stage === 'quickDone') {
    return <QuickDoneScreen onDone={() => { setQuickCategory(null); setStage('roleSelect'); }} />;
  }

  // ----- Nurse flow -----
  if (stage === 'login') {
    return <LoginScreen onLogin={handleLogin} error={loginError} onBack={() => setStage('roleSelect')} />;
  }
  if (stage === 'setup') {
    return <ProfileSetupScreen credentials={pendingCredentials} onComplete={handleProfileComplete} />;
  }
  if (stage === 'profile' && nurse) {
    return <ProfileScreen nurse={nurse} onEnterApp={() => setStage('app')} onLogout={handleLogout} onOpenServiceArea={() => setStage('nurseServiceArea')} />;
  }
  if (stage === 'nurseServiceArea' && nurse) {
    return <NurseServiceAreaScreen nurse={nurse} onSave={handleSaveNurseServiceArea} onBack={() => setStage('profile')} />;
  }
  if (stage === 'app' && nurse) {
    return <PatronajApp nurse={nurse} onExitToProfile={() => setStage('profile')} />;
  }

  // ----- Citizen flow -----
  if (stage === 'citizenLogin') {
    return <CitizenLoginScreen onLogin={handleCitizenLogin} onGoRegister={() => { setCitizenError(''); setStage('citizenRegister'); }} onBack={() => setStage('roleSelect')} error={citizenError} />;
  }
  if (stage === 'citizenRegister') {
    return <CitizenRegisterScreen onRegister={handleCitizenRegister} onBack={() => { setCitizenError(''); setStage('citizenLogin'); }} error={citizenError} />;
  }
  if (stage === 'citizenSetup') {
    return <CitizenProfileSetupScreen onComplete={handleCitizenProfileComplete} initial={citizen && citizen.phone === pendingCitizenCreds?.phone ? citizen : null} />;
  }
  if (stage === 'citizenPortal' && citizen) {
    return (
      <CitizenPortalScreen
        citizen={citizen}
        requests={requests}
        onNewRequest={() => setStage('citizenRequestForm')}
        onOpenAiChat={() => setStage('citizenAiChat')}
        onLogout={handleCitizenLogout}
        onEditProfile={() => { setPendingCitizenCreds({ phone: citizen.phone, password: citizen.password }); setStage('citizenSetup'); }}
        onEnableNotifications={handleEnableNotifications}
        onDeleteReminder={handleDeleteReminder}
        onOpenNearbyNurses={() => setStage('nearbyNurses')}
      />
    );
  }
  if (stage === 'nearbyNurses' && citizen) {
    return <NearbyNursesScreen nurses={nurses} onBack={() => setStage('citizenPortal')} />;
  }
  if (stage === 'citizenRequestForm' && citizen) {
    const fapOptions = [...new Set(Object.values(nurses).map(n => n.fap).filter(Boolean))];
    return <CitizenRequestFormScreen onSubmit={handleSubmitRequest} onBack={() => setStage('citizenPortal')} fapOptions={fapOptions} />;
  }
  if (stage === 'citizenAiChat' && citizen) {
    return (
      <CitizenAiChatScreen
        onBack={() => setStage('citizenPortal')}
        onGoRequest={() => setStage('citizenRequestForm')}
        onSaveReminders={handleSaveMedicationReminders}
      />
    );
  }

  return <RoleSelectScreen onSelectNurse={() => setStage('login')} onSelectCitizen={() => setStage('citizenLogin')} onSelectQuick={() => setStage('quickCategory')} />;
}

// ================================================================
// Voice navigation for visually impaired users
// ================================================================
// Uses the browser's built-in Web Speech API:
//   - speechSynthesis (text-to-speech) works fully offline on most devices.
//   - SpeechRecognition (speech-to-text) typically sends audio to the
//     browser vendor's cloud servers to transcribe (e.g. Google on Chrome)
//     — this one part is NOT offline, unlike the rest of RuralCare. It is
//     documented here rather than hidden.
// Screens register what's on them (a short description + a list of
// selectable options) via useVoiceRegister(); once voice mode is turned
// on from the floating button, every new screen is announced and listened
// to automatically — the button does not need to be pressed again.
// ----------------------------------------------------------------

const VoiceContext = createContext(null);

function normalizeSpeech(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[ʼ’‘'.,!?—-]/g, '')
    .trim();
}

function scoreMatch(transcriptNorm, labelNorm) {
  const words = labelNorm.split(/\s+/).filter(w => w.length > 2);
  if (words.length === 0) return transcriptNorm.includes(labelNorm) ? 1 : 0;
  let hits = 0;
  words.forEach(w => { if (transcriptNorm.includes(w)) hits++; });
  return hits / words.length;
}

function VoiceProvider({ children }) {
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [audience, setAudience] = useState('public'); // 'public' | 'nurse'
  const screenRef = useRef({ description: '', options: [] });
  const recognitionRef = useRef(null);
  const announceTimerRef = useRef(null);
  const retryCountRef = useRef(0);
  const voicesRef = useRef([]);
  const langCtx = useContext(LanguageContext);
  const currentLang = (langCtx && langCtx.lang) || 'uz';
  const currentLangRef = useRef(currentLang);
  currentLangRef.current = currentLang;

  const RETRY_MSG = { uz: "Tushunmadim, qaytadan ayting.", ru: 'Не поняла, повторите, пожалуйста.', en: "I didn't catch that, please repeat." };
  const GIVEUP_MSG = { uz: "Kechirasiz, hali tushunolmadim. Xohlasangiz ekrandan qo'lda tanlang.", ru: 'Извините, не удалось распознать. Выберите вручную на экране.', en: "Sorry, I still couldn't understand. Please choose manually on screen." };
  const UNSUPPORTED_MSG = { uz: "Kechirasiz, bu qurilmada ovozni tanish ishlamaydi. Ekrandagi tugmalarni qo'lda bosing.", ru: 'К сожалению, распознавание голоса не поддерживается на этом устройстве.', en: "Sorry, voice recognition isn't supported on this device." };
  const RECOGNITION_LANG = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' };

  // Browsers load available TTS voices asynchronously — grab them now and
  // whenever the list changes, so we can pick the closest match.
  useEffect(() => {
    function loadVoices() { voicesRef.current = window.speechSynthesis ? window.speechSynthesis.getVoices() : []; }
    loadVoices();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // Hide the whole widget (and stop it) whenever a nurse-only screen is
  // showing — patronage nurses aren't the target audience for this.
  useEffect(() => {
    if (audience === 'nurse' && voiceOn) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
      try { recognitionRef.current && recognitionRef.current.abort(); } catch (e) {}
      setVoiceOn(false);
      setListening(false);
    }
  }, [audience]);

  function pickVoice(langCode) {
    const voices = voicesRef.current || [];
    if (langCode === 'ru') {
      return voices.find(v => v.lang && v.lang.toLowerCase().startsWith('ru')) || null;
    }
    if (langCode === 'en') {
      return voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en')) || null;
    }
    // No browser ships a native Uzbek voice yet, so this is a best-effort
    // fallback chain: Uzbek → Turkish/Russian (phonetically closer to
    // Uzbek than English) → whatever the device defaults to.
    return voices.find(v => v.lang && v.lang.toLowerCase().startsWith('uz'))
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('tr'))
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('ru'))
      || null;
  }

  function speak(text, onEnd) {
    try {
      if (!('speechSynthesis' in window)) { if (onEnd) onEnd(); return; }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const langCode = currentLangRef.current;
      const v = pickVoice(langCode);
      if (v) { utter.voice = v; utter.lang = v.lang; } else { utter.lang = RECOGNITION_LANG[langCode] || 'uz-UZ'; }
      utter.rate = 0.92;
      utter.pitch = 1;
      if (onEnd) utter.onend = onEnd;
      window.speechSynthesis.speak(utter);
    } catch (e) { if (onEnd) onEnd(); }
  }

  function listenOnce() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const langCode = currentLangRef.current;
    if (!SR) { speak(UNSUPPORTED_MSG[langCode] || UNSUPPORTED_MSG.uz); return; }
    try {
      const rec = new SR();
      recognitionRef.current = rec;
      rec.lang = RECOGNITION_LANG[langCode] || 'uz-UZ';
      rec.maxAlternatives = 3;
      rec.interimResults = false;
      rec.onstart = () => setListening(true);
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      rec.onresult = (event) => {
        const alts = event.results[0];
        const opts = screenRef.current.options || [];
        let best = null, bestScore = 0, heardText = '';
        for (let i = 0; i < alts.length; i++) {
          const transcript = alts[i].transcript || '';
          if (i === 0) heardText = transcript;
          const norm = normalizeSpeech(transcript);
          opts.forEach(o => {
            const sc = scoreMatch(norm, normalizeSpeech(o.label));
            if (sc > bestScore) { bestScore = sc; best = o; }
          });
        }
        setLastHeard(heardText);
        if (best && bestScore >= 0.34) {
          retryCountRef.current = 0;
          speak(best.label, () => { best.onSelect && best.onSelect(); });
        } else if (retryCountRef.current < 2) {
          retryCountRef.current += 1;
          speak(RETRY_MSG[langCode] || RETRY_MSG.uz, () => listenOnce());
        } else {
          retryCountRef.current = 0;
          speak(GIVEUP_MSG[langCode] || GIVEUP_MSG.uz);
        }
      };
      rec.start();
    } catch (e) { setListening(false); }
  }

  function announceCurrentScreen() {
    const { description, options } = screenRef.current;
    const optionText = (options || []).map(o => o.label).join(', ');
    const langCode = currentLangRef.current;
    const optionsPrompt = { uz: 'Tanlovlar', ru: 'Варианты', en: 'Options' };
    const sayOne = { uz: 'Birini ayting.', ru: 'Назовите один из них.', en: 'Say one of them.' };
    retryCountRef.current = 0;
    if (optionText) {
      speak(`${description}. ${optionsPrompt[langCode] || optionsPrompt.uz}: ${optionText}. ${sayOne[langCode] || sayOne.uz}`, () => listenOnce());
    } else {
      speak(description);
    }
  }

  const registerScreen = useCallback((description, options, screenAudience) => {
    screenRef.current = { description, options: options || [] };
    setAudience(screenAudience || 'public');
    if (voiceOn && (screenAudience || 'public') !== 'nurse') {
      clearTimeout(announceTimerRef.current);
      announceTimerRef.current = setTimeout(() => announceCurrentScreen(), 450);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOn]);

  function toggleVoice() {
    setVoiceOn(prev => {
      const next = !prev;
      if (next) {
        setTimeout(() => announceCurrentScreen(), 150);
      } else {
        try { window.speechSynthesis.cancel(); } catch (e) {}
        try { recognitionRef.current && recognitionRef.current.abort(); } catch (e) {}
        setListening(false);
      }
      return next;
    });
  }

  return (
    <VoiceContext.Provider value={{ voiceOn, registerScreen, speak }}>
      {children}
      {audience !== 'nurse' && (
        <div style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          {voiceOn && (
            <div style={{
              background: '#123F38', color: '#fff', borderRadius: 12, padding: '8px 12px',
              fontSize: 11.5, maxWidth: 220, fontFamily: 'IBM Plex Sans, sans-serif', textAlign: 'right',
              boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
            }}>
              {listening ? "🎤 Tinglayapman..." : (lastHeard ? `Eshitdim: “${lastHeard}”` : "Ovozli yordam yoqilgan")}
            </div>
          )}
          <button
            onClick={toggleVoice}
            aria-label="Ovozli yordam"
            style={{
              width: 58, height: 58, borderRadius: '50%', border: 'none',
              background: voiceOn ? '#C0392B' : '#123F38', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 6px 18px rgba(0,0,0,0.3)', cursor: 'pointer',
            }}>
            {listening ? <Mic size={24} /> : <Volume2 size={24} />}
          </button>
        </div>
      )}
    </VoiceContext.Provider>
  );
}

// Call inside any screen: announces + lists options whenever voice mode is
// on and this screen is showing. `options` is an array of { label, onSelect }.
// `audience` is 'public' (default, button visible) or 'nurse' (button
// hidden entirely — patronage nurses aren't the target for this feature).
function useVoiceRegister(description, options, audience) {
  const ctx = useContext(VoiceContext);
  const optionsKey = (options || []).map(o => o.label).join('|');
  useEffect(() => {
    if (ctx) ctx.registerScreen(description, options, audience);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [description, optionsKey, ctx, audience]);
}

// ================================================================
// Language switching (uz / ru / en)
// ================================================================
// Covers the highest-traffic screens fully: role select, login/register
// (nurse + citizen), main navigation, common buttons. Deeper form fields
// and the symptom checklists remain Uzbek-only for now — the dictionary
// below is the place to extend that coverage screen by screen.
const LanguageContext = createContext(null);

const TR = {
  uz: {
    tagline: "Barcha aholi birdek muhim",
    quickRequest: 'Tezkor murojaat', quickRequestDesc: "Ro'yxatdan o'tmasdan, hoziroq yordam so'rash",
    nurseOption: 'Men hamshiraman', nurseDesc: 'Patronaj hamshirasi yoki tibbiyot xodimi',
    citizenOption: 'Men fuqaroman', citizenDesc: "O'zim yoki oilam haqida murojaat yubormoqchiman",
    back: 'Orqaga', save: 'Saqlash', login: 'Kirish', logout: 'Chiqish', cancel: 'Bekor qilish',
    phone: 'Telefon raqami', password: 'Parol', fullName: "To'liq ism", village: 'Qishloq / MFY', age: 'Yosh',
    personalId: 'Shaxsiy raqamingiz', code: 'Kod', noAccount: "Hisobim yo'q — ro'yxatdan o'tish",
    patients: 'Bemorlar', map: 'Xarita', requests: 'Murojaatlar', sync: 'Sinxron',
    sendRequest: 'Murojaat yuborish', aiAdvice: "AI'dan maslahat so'rash", myRequests: 'Mening murojaatlarim',
    welcome: 'Xush kelibsiz', myPatients: 'Mening bemorlarim', edit: 'Tahrirlash',
    langLabel: 'Til',
    whoIsThisAbout: 'Kim haqida murojaat?', chooseCategory: "Toifani tanlang — shunga mos savollar chiqadi",
    motherCat: 'Homilador ayol', motherCatDesc: "O'zi yoki homilador yaqinlari uchun",
    newbornCat: 'Chaqaloq / bola', newbornCatDesc: 'Kichik bolalar uchun',
    elderlyCat: 'Keksa / umumiy', elderlyCatDesc: 'Kattalar va keksalar uchun',
    requestSent: 'Murojaatingiz yuborildi', requestSentDesc: "Patronaj hamshirasi signal kelganda ko'radi va siz bilan bog'lanadi.",
    backToHome: 'Bosh sahifaga qaytish',
    citizenPortalTitle: 'Fuqaro kabineti', citizenPortalDesc: "O'zingiz yoki yaqiningiz haqida patronaj hamshirasiga murojaat yuboring",
    continueBtn: 'Davom etish', registerTitle: "Ro'yxatdan o'tish", registerDesc: "Hech kim oldindan biriktirmaydi — o'zingiz erkin ro'yxatdan o'tasiz",
    choosePassword: "Parol o'ylab toping", confirmPassword: 'Parolni takrorlang',
    profileSetupTitle: "Profilingizni to'ldiring", profileSetupDesc: "Bu ma'lumot ahvolingiz yomonlashsa, sizga eng yaqin patronaj hamshirasiga yetib borishi uchun kerak.",
    saveContinue: "Saqlash va davom etish",
    whatBothers: 'Nima bezovta qilyapti?', severity: 'Qanchalik jiddiy?',
    severityLow: 'Kam', severityMedium: "O'rtacha", severityHigh: 'Juda jiddiy',
    sendRequestBtn: 'Murojaatni yuborish', noRegNeeded: "Ro'yxatdan o'tish shart emas.",
    aiChatTitle: 'AI maslahat', aiChatSubtitle: "Sog'liq bo'yicha savol", askQuestion: 'Savolingizni yozing...', sendBtn: 'Yuborish',
    myReminders: 'Dori eslatmalarim',
    codeHint: 'Sizga tuman poliklinikasi tomonidan berilgan shaxsiy kod',
    deviceStorageNote: "Ma'lumotlar shu qurilmada saqlanadi — internet bo'lmasa ham kirish mumkin.",
    example: 'Masalan',
    voiceHomeDesc: "RuralCare bosh sahifasi. Uchta tanlov bor",
    voiceQuickCategoryDesc: "Kim haqida murojaat? Toifani tanlang",
    voiceRequestSentDesc: "Murojaatingiz yuborildi. Bosh sahifaga qaytish uchun ayting",
    voiceCitizenLoginDesc: "Fuqaro kirish sahifasi. Telefon va parolni ekrandan qo'lda kiriting",
    voiceRegisterDesc: "Ro'yxatdan o'tish sahifasi. Telefon va parolni ekrandan qo'lda kiriting",
    voiceProfileSetupDesc: "Profil to'ldirish sahifasi. Ism, yosh va qishloq nomini ekrandan qo'lda kiriting",
    voiceCitizenPortalDesc: "Fuqaro profili. Tanlovlar bor",
    voiceAiChatDesc: "AI maslahat suhbati. Savolni ekrandan yozing, yoki orqaga qayting",
    voiceRequestFormDesc: "Murojaat yuborish sahifasi. Nima bezovta qilayotganini ekrandan yozing",
    firstTimeLogin: 'Birinchi marta kirish', nurseProfileSetupTitle: "Profilingizni to'ldiring",
    nurseProfileSetupDesc: "Bu ma'lumot bemor yozuvlariga biriktiriladi — sinxronlanganda tuman poliklinikasi har bir bemorga kim qaraganini aniq bilib oladi.",
    position: 'Lavozimingiz', positionPatronaj: 'Patronaj hamshirasi', positionDoya: 'Doya',
    positionFamilyDoctor: 'Oilaviy shifokor', positionOther: 'Boshqa',
    positionPediatr: 'Pediatr', positionTerapevt: 'Terapevt', positionGinekolog: 'Ginekolog',
    positionKardiolog: 'Kardiolog', positionNevrolog: 'Nevrolog', positionStomatolog: 'Stomatolog',
    positionXirurg: 'Xirurg',
    assignedFap: 'Biriktirilgan FAP / qishloq', assignedFapHint: 'Bemorlar shu markazga nisbatan xaritada belgilanadi',
    yourPhone: 'Telefon raqamingiz', enterFullName: "To'liq ismingizni kiriting.",
    citizenProfileEyebrow: 'Fuqaro profili', homeLocation: 'Uyingiz joylashuvi (ixtiyoriy)',
    homeLocationHint: 'FAP markaziga nisbatan xaritaga tegib belgilang',
  },
  ru: {
    tagline: 'Каждый человек одинаково важен',
    quickRequest: 'Быстрое обращение', quickRequestDesc: 'Без регистрации, получить помощь прямо сейчас',
    nurseOption: 'Я патронажная медсестра', nurseDesc: 'Патронажная медсестра или медицинский работник',
    citizenOption: 'Я гражданин', citizenDesc: 'Хочу отправить обращение о себе или своей семье',
    back: 'Назад', save: 'Сохранить', login: 'Войти', logout: 'Выйти', cancel: 'Отмена',
    phone: 'Номер телефона', password: 'Пароль', fullName: 'Полное имя', village: 'Село / махалля', age: 'Возраст',
    personalId: 'Ваш личный номер', code: 'Код', noAccount: 'Нет аккаунта — зарегистрироваться',
    patients: 'Пациенты', map: 'Карта', requests: 'Обращения', sync: 'Синхронизация',
    sendRequest: 'Отправить обращение', aiAdvice: 'Спросить совет у ИИ', myRequests: 'Мои обращения',
    welcome: 'Добро пожаловать', myPatients: 'Мои пациенты', edit: 'Изменить',
    langLabel: 'Язык',
    whoIsThisAbout: 'О ком обращение?', chooseCategory: 'Выберите категорию — появятся подходящие вопросы',
    motherCat: 'Беременная женщина', motherCatDesc: 'Для себя или беременных близких',
    newbornCat: 'Новорождённый / ребёнок', newbornCatDesc: 'Для маленьких детей',
    elderlyCat: 'Пожилой / общее', elderlyCatDesc: 'Для взрослых и пожилых',
    requestSent: 'Ваше обращение отправлено', requestSentDesc: 'Патронажная медсестра увидит его при появлении сигнала и свяжется с вами.',
    backToHome: 'Вернуться на главную',
    citizenPortalTitle: 'Кабинет гражданина', citizenPortalDesc: 'Отправьте обращение о себе или близком патронажной медсестре',
    continueBtn: 'Продолжить', registerTitle: 'Регистрация', registerDesc: 'Никто заранее не закрепляет — вы регистрируетесь свободно сами',
    choosePassword: 'Придумайте пароль', confirmPassword: 'Повторите пароль',
    profileSetupTitle: 'Заполните профиль', profileSetupDesc: 'Эта информация нужна, чтобы ближайшая патронажная медсестра могла найти вас, если состояние ухудшится.',
    saveContinue: 'Сохранить и продолжить',
    whatBothers: 'Что вас беспокоит?', severity: 'Насколько серьёзно?',
    severityLow: 'Немного', severityMedium: 'Средне', severityHigh: 'Очень серьёзно',
    sendRequestBtn: 'Отправить обращение', noRegNeeded: 'Регистрация не требуется.',
    aiChatTitle: 'Совет ИИ', aiChatSubtitle: 'Вопрос о здоровье', askQuestion: 'Напишите свой вопрос...', sendBtn: 'Отправить',
    myReminders: 'Мои напоминания о лекарствах',
    codeHint: 'Код, выданный вам районной поликлиникой',
    deviceStorageNote: 'Данные сохраняются на этом устройстве — можно войти даже без интернета.',
    example: 'Например',
    voiceHomeDesc: 'Главная страница RuralCare. Есть три варианта',
    voiceQuickCategoryDesc: 'О ком обращение? Выберите категорию',
    voiceRequestSentDesc: 'Ваше обращение отправлено. Скажите, чтобы вернуться на главную',
    voiceCitizenLoginDesc: 'Страница входа гражданина. Введите телефон и пароль вручную на экране',
    voiceRegisterDesc: 'Страница регистрации. Введите телефон и пароль вручную на экране',
    voiceProfileSetupDesc: 'Страница заполнения профиля. Введите имя, возраст и название села вручную на экране',
    voiceCitizenPortalDesc: 'Профиль гражданина. Есть варианты',
    voiceAiChatDesc: 'Чат с ИИ-советником. Напишите вопрос на экране или вернитесь назад',
    voiceRequestFormDesc: 'Страница отправки обращения. Опишите проблему на экране',
    firstTimeLogin: 'Первый вход', nurseProfileSetupTitle: 'Заполните профиль',
    nurseProfileSetupDesc: 'Эта информация привязывается к записям пациентов — при синхронизации районная поликлиника точно узнает, кто ухаживал за каждым пациентом.',
    position: 'Ваша должность', positionPatronaj: 'Патронажная медсестра', positionDoya: 'Акушерка',
    positionFamilyDoctor: 'Семейный врач', positionOther: 'Другое',
    positionPediatr: 'Педиатр', positionTerapevt: 'Терапевт', positionGinekolog: 'Гинеколог',
    positionKardiolog: 'Кардиолог', positionNevrolog: 'Невролог', positionStomatolog: 'Стоматолог',
    positionXirurg: 'Хирург',
    assignedFap: 'Закреплённый ФАП / село', assignedFapHint: 'Пациенты будут отмечаться на карте относительно этого центра',
    yourPhone: 'Ваш номер телефона', enterFullName: 'Введите ваше полное имя.',
    citizenProfileEyebrow: 'Профиль гражданина', homeLocation: 'Местоположение дома (по желанию)',
    homeLocationHint: 'Отметьте на карте относительно центра ФАП',
  },
  en: {
    tagline: 'Every person matters equally',
    quickRequest: 'Quick request', quickRequestDesc: 'Get help right now, no registration needed',
    nurseOption: "I'm a patronage nurse", nurseDesc: 'Patronage nurse or healthcare worker',
    citizenOption: "I'm a citizen", citizenDesc: 'I want to send a request about myself or my family',
    back: 'Back', save: 'Save', login: 'Log in', logout: 'Log out', cancel: 'Cancel',
    phone: 'Phone number', password: 'Password', fullName: 'Full name', village: 'Village / MFY', age: 'Age',
    personalId: 'Your personal ID', code: 'Code', noAccount: "Don't have an account — Sign up",
    patients: 'Patients', map: 'Map', requests: 'Requests', sync: 'Sync',
    sendRequest: 'Send request', aiAdvice: 'Ask AI for advice', myRequests: 'My requests',
    welcome: 'Welcome', myPatients: 'My patients', edit: 'Edit',
    langLabel: 'Language',
    whoIsThisAbout: 'Who is this request about?', chooseCategory: 'Choose a category — matching questions will appear',
    motherCat: 'Pregnant woman', motherCatDesc: 'For yourself or a pregnant relative',
    newbornCat: 'Newborn / child', newbornCatDesc: 'For young children',
    elderlyCat: 'Elderly / general', elderlyCatDesc: 'For adults and the elderly',
    requestSent: 'Your request has been sent', requestSentDesc: 'The patronage nurse will see it once signal is available and contact you.',
    backToHome: 'Return to home',
    citizenPortalTitle: 'Citizen portal', citizenPortalDesc: 'Send a request about yourself or a family member to the patronage nurse',
    continueBtn: 'Continue', registerTitle: 'Sign up', registerDesc: "No one assigns you in advance — you register freely yourself",
    choosePassword: 'Choose a password', confirmPassword: 'Confirm password',
    profileSetupTitle: 'Complete your profile', profileSetupDesc: 'This information helps the nearest patronage nurse reach you if your condition worsens.',
    saveContinue: 'Save and continue',
    whatBothers: "What's bothering you?", severity: 'How serious is it?',
    severityLow: 'Mild', severityMedium: 'Moderate', severityHigh: 'Very serious',
    sendRequestBtn: 'Send request', noRegNeeded: 'No registration needed.',
    aiChatTitle: 'AI advice', aiChatSubtitle: 'Health question', askQuestion: 'Type your question...', sendBtn: 'Send',
    myReminders: 'My medication reminders',
    codeHint: 'The personal code given to you by the district polyclinic',
    deviceStorageNote: 'Data is stored on this device — you can log in even without internet.',
    example: 'Example',
    voiceHomeDesc: 'RuralCare home screen. There are three options',
    voiceQuickCategoryDesc: 'Who is this request about? Choose a category',
    voiceRequestSentDesc: 'Your request has been sent. Say this to return to the home screen',
    voiceCitizenLoginDesc: 'Citizen login screen. Enter your phone and password manually on screen',
    voiceRegisterDesc: 'Sign-up screen. Enter your phone and password manually on screen',
    voiceProfileSetupDesc: 'Profile setup screen. Enter your name, age, and village manually on screen',
    voiceCitizenPortalDesc: 'Citizen profile. There are options',
    voiceAiChatDesc: 'AI advice chat. Type your question on screen, or go back',
    voiceRequestFormDesc: "Send request screen. Describe what's bothering you on screen",
    firstTimeLogin: 'First-time login', nurseProfileSetupTitle: 'Complete your profile',
    nurseProfileSetupDesc: "This information is attached to patient records — once synced, the district polyclinic will know exactly who cared for each patient.",
    position: 'Your position', positionPatronaj: 'Patronage nurse', positionDoya: 'Midwife',
    positionFamilyDoctor: 'Family doctor', positionOther: 'Other',
    positionPediatr: 'Pediatrician', positionTerapevt: 'General physician', positionGinekolog: 'Gynecologist',
    positionKardiolog: 'Cardiologist', positionNevrolog: 'Neurologist', positionStomatolog: 'Dentist',
    positionXirurg: 'Surgeon',
    assignedFap: 'Assigned FAP / village', assignedFapHint: "Patients will be marked on the map relative to this center",
    yourPhone: 'Your phone number', enterFullName: 'Please enter your full name.',
    citizenProfileEyebrow: 'Citizen profile', homeLocation: 'Your home location (optional)',
    homeLocationHint: 'Tap the map relative to the FAP center',
  },
};

function LanguageProvider({ children }) {
  const [lang, setLang] = useState('uz');

  useEffect(() => {
    (async () => {
      try {
        const saved = await storage.get('ruralcare:lang');
        if (saved && TR[JSON.parse(saved.value)]) setLang(JSON.parse(saved.value));
      } catch (e) { /* default uz */ }
    })();
  }, []);

  function changeLang(next) {
    setLang(next);
    try { storage.set('ruralcare:lang', JSON.stringify(next)); } catch (e) {}
  }

  function t(key) {
    return (TR[lang] && TR[lang][key]) || TR.uz[key] || key;
  }

  return (
    <LanguageContext.Provider value={{ lang, changeLang, t }}>
      {children}
      <div style={{
        position: 'fixed', left: 18, top: 18, zIndex: 9999, display: 'flex', gap: 4,
        background: 'rgba(18,63,56,0.92)', borderRadius: 999, padding: 4,
        boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
      }}>
        {['uz', 'ru', 'en'].map(code => (
          <button key={code} onClick={() => changeLang(code)} style={{
            width: 34, height: 30, borderRadius: 999, border: 'none',
            background: lang === code ? '#fff' : 'transparent',
            color: lang === code ? '#123F38' : '#fff',
            fontFamily: 'IBM Plex Sans, sans-serif', fontSize: 11.5, fontWeight: 700,
            textTransform: 'uppercase', cursor: 'pointer',
          }}>
            {code}
          </button>
        ))}
      </div>
    </LanguageContext.Provider>
  );
}

function useTranslation() {
  const ctx = useContext(LanguageContext);
  return ctx || { lang: 'uz', t: (k) => (TR.uz[k] || k) };
}

export default function App() {
  return (
    <LanguageProvider>
      <VoiceProvider>
        <AppInner />
      </VoiceProvider>
    </LanguageProvider>
  );
}
