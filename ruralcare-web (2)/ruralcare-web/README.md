# RuralCare — joylashtirish (deploy) qo'llanmasi

Bu loyiha Claude'da tayyorlangan demo (`ruralcare-app.jsx`) asosida qurilgan,
haqiqiy internetda ishlaydigan versiyasi. Kodning aksariyati bir xil — faqat
ma'lumotlar endi Claude ichidagi vaqtinchalik xotira o'rniga **Firebase
Firestore** (bepul bulutli baza) da saqlanadi, shu bilan bir nechta planshet
va shahar poliklinikasi bazasi o'rtasida haqiqiy sinxronizatsiya mumkin bo'ladi.

Dasturchi bo'lmasa ham bajarish mumkin — har bir qadam aniq ko'rsatilgan.

---

## 1-bosqich: Firebase loyihasini yaratish (10 daqiqa)

1. https://console.firebase.google.com ga kiring (Google hisobingiz bilan)
2. **"Add project"** (Loyiha qo'shish) tugmasini bosing, nomini kiriting
   (masalan `ruralcare`), keyingi qadamlarda default sozlamalarni qoldiring
3. Chap menyudan **Build > Firestore Database** ni tanlang
4. **"Create database"** tugmasini bosing
5. **"Start in test mode"** ni tanlang (keyinroq xavfsizlik qoidalarini
   qattiqlashtiramiz — pastdagi "Xavfsizlik" bo'limiga qarang)
6. Serverni tanlang (Yevropa yoki Osiyo, masalan `europe-west1` yoki
   `asia-south1` — O'zbekistonga eng yaqinini tanlang)
7. Chap menyudan tishli g'ildirak (Project settings) > **General** bo'limiga
   o'ting, pastga tushing, **"Your apps"** ostida **`</>` (Web)** belgisini
   bosing
8. Ilova nomini kiriting (masalan `ruralcare-web`), **"Register app"**
9. Sizga `firebaseConfig` obyekti ko'rsatiladi — bu qiymatlarni saqlab qo'ying,
   ular 3-bosqichda kerak bo'ladi

## 2-bosqich: Loyihani kompyuterda sinash (ixtiyoriy, lekin tavsiya etiladi)

Agar kompyuteringizda Node.js o'rnatilgan bo'lsa:

```bash
cd ruralcare-web
npm install
cp .env.example .env
# .env faylini ochib, Firebase'dan olingan qiymatlarni joylashtiring
npm run dev
```

Brauzerda `http://localhost:5173` manzilini oching — ilova ishlashi kerak.

Node.js yo'q bo'lsa, bu bosqichni o'tkazib yuborib, to'g'ridan-to'g'ri
3-bosqichga o'ting — Vercel hammasini o'zi qiladi.

## 3-bosqich: GitHub'ga yuklash

1. https://github.com da yangi bo'sh repository yarating (masalan
   `ruralcare-web`), **"Add a README"** ni BELGILAMANG (bizda allaqachon bor)
2. Ushbu papkadagi barcha fayllarni shu repository'ga yuklang:
   - GitHub Desktop ilovasi orqali (eng oson, dasturchisiz), yoki
   - GitHub'ning "Upload files" (brauzer orqali fayl tortib tashlash)
     funksiyasi orqali

**MUHIM:** `.env` faylini hech qachon GitHub'ga yuklamang — u sizning
maxfiy kalitlaringizni o'z ichiga oladi. `.gitignore` fayli buni avtomatik
oldini oladi, agar GitHub Desktop ishlatsangiz.

## 3.5-bosqich: Offline ishlashni sozlash (PWA) — ENG MUHIM QADAM

Bu loyiha endi **Progressive Web App (PWA)** sifatida qurilgan. Bu degani:

- Birinchi marta sayt ochilganda, brauzer barcha kerakli fayllarni (HTML,
  CSS, JS) planshetning o'z xotirasiga saqlab qoladi ("service worker"
  orqali)
- Shundan keyin, internet bo'lmasa ham, sayt **darhol keshdan** ochiladi —
  hech qanday tarmoq so'rovi yuborilmaydi

**Har bir planshetda birinchi marta ishga tushirish tartibi:**

1. Planshetni internetga ulang (WiFi yoki mobil internet)
2. Brauzerda (Chrome yoki Safari) sayt manzilini oching
   (`ruralcare.uz` yoki Vercel manzili)
3. Sahifa to'liq yuklanguncha kuting (bir necha soniya)
4. Brauzer menyusidan **"Bosh ekranga qo'shish"** (Add to Home Screen /
   Install App) ni tanlang
5. Endi planshetda RuralCare belgichasi paydo bo'ladi — shu belgichani
   bossa, internet bo'lmasa ham ilova ochiladi

**Eslatma:** Agar dastur kodi yangilansa (masalan yangi funksiya
qo'shilsa), hamshira keyingi safar internetga ulanganida service worker
avtomatik yangi versiyani orqa fonda yuklab oladi — hech qanday qo'lda
harakat kerak emas.

**Ma'lumotlar bilan farqi:** Yuqoridagi PWA faqat ilovaning o'zini
(kodini) offline ochiladigan qiladi. Bemor ma'lumotlari alohida
mexanizm — Firestore'ning offline-kesh tizimi (`src/firebase.js` dagi
`enableIndexedDbPersistence`) orqali saqlanadi va sinxronlanadi. Ikkalasi
birga ishlaganda, ilova to'liq offline-first bo'ladi: kod ham, ma'lumot
ham qurilmaning o'zida.



## 4-bosqich: Vercel orqali joylashtirish (deploy)

1. https://vercel.com ga kiring, **"Sign up"** — GitHub hisobingiz bilan
   ro'yxatdan o'ting (eng tez yo'l)
2. **"Add New... > Project"** tugmasini bosing
3. GitHub'dagi `ruralcare-web` repository'ni tanlang, **"Import"**
4. Vercel avtomatik ravishda buni Vite loyihasi deb taniydi — sozlamalarni
   o'zgartirish shart emas
5. **"Environment Variables"** bo'limini oching, 1-bosqichdagi
   `firebaseConfig` qiymatlarini quyidagi nomlar bilan qo'shing:

   | Nomi | Qiymati |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | `apiKey` qiymati |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` qiymati |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` qiymati |
   | `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` qiymati |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` qiymati |
   | `VITE_FIREBASE_APP_ID` | `appId` qiymati |

6. **"Deploy"** tugmasini bosing — 1-2 daqiqada tayyor bo'ladi
7. Sizga `ruralcare-xxxx.vercel.app` shaklidagi ishlaydigan manzil beriladi
   — bu allaqachon haqiqiy, internetda ishlaydigan sayt

## 5-bosqich: O'z domeningizni ulash (ixtiyoriy)

1. `ruralcare.uz` (yoki boshqa nom) ni ro'yxatdan o'tkazing:
   - `.uz` uchun: https://www.uzinfocom.uz orqali akkreditlangan
     registratorlardan birini tanlang
   - `.com`/`.app` uchun: Namecheap, GoDaddy kabi xizmatlar
2. Vercel loyihangizda **Settings > Domains** bo'limiga o'ting
3. Domeningizni kiriting, Vercel sizga DNS sozlamalarini (odatda bitta
   CNAME yozuvi) ko'rsatadi
4. Domen ro'yxatdan o'tkazilgan joyda (registrator sayti) shu DNS
   yozuvini qo'shing — odatda 15 daqiqadan bir necha soatgacha vaqt oladi

## Ko'p tillilik (o'zbek / rus / ingliz) haqida

Ekranning yuqori chap burchagida **UZ / RU / EN** tugmalari bor —
bosilgan til qurilmada saqlanadi.

**To'liq tarjima qilingan:** bosh sahifa (rol tanlash), hamshira va
fuqaro kirish/ro'yxatdan o'tish sahifalari, hamshira profili, hamshira
ilovasining asosiy navigatsiyasi, fuqaro profilining asosiy tugmalari,
tezkor murojaat toifa tanlash va yakunlash sahifalari, fuqaro murojaat
formasi (jiddiylik darajasi, tugmalar), AI-chat sahifa sarlavhalari.

**Ovozli yordam ham tilga bog'langan:** rus tili tanlansa AI ruscha,
ingliz tili tanlansa ingliz tilida gapiradi va tinglaydi.

**Hali o'zbekcha qolgan qism:** bemor ma'lumotlari kiritish formasi
(hamshira ilovasi ichida — ko'rsatkichlar, tibbiy maydonlar), tezkor
murojaat belgilari ro'yxati (30 ta simptom), AI-chat'ning o'zi
(suhbat matnlari doim o'zbek tilida javob beradi — buni ham tilga
bog'lash uchun AI'ga yuborilayotgan tizim ko'rsatmasini tilga qarab
o'zgartirish kerak bo'ladi). Bu — ilovaning hajmi juda katta bo'lgani
uchun qolgan.

**Kengaytirish naqshi:** `TR` lug'atiga (`App.jsx` faylida, "Language
switching" bo'limida) yangi kalit-qiymat qo'shing, so'ng kerakli
ekranda `const { t } = useTranslation();` chaqirib, matn o'rniga
`{t('kalitNomi')}` yozing — uchala tilda ham qiymat bering.

## Ovozli navigatsiya (ko'zi ojizlar uchun) haqida

Ekranning pastki o'ng burchagida doimiy ko'rinadigan tugma bor.
Bosilganda brauzerning o'z texnologiyasi orqali ishlaydi:

- **Ovozda o'qish** (`speechSynthesis`) — internetsiz ham ishlaydi,
  qurilmadagi mavjud ovoz dvigateli orqali. Endi qurilmada mavjud
  ovozlar orasidan iloji boricha yaqinini tanlaydi (o'zbekcha topilmasa
  turkcha, undan keyin ruscha, aks holda standart ovoz).
- **Ovozni tanish** (`SpeechRecognition`) — bu qism, RuralCare'ning
  qolgan qismidan farqli o'laroq, **internetga muhtoj** (Chrome'da
  Google serverlariga yuboriladi). Bu — brauzer texnologiyasining o'zi
  shunday ishlagani uchun, biz o'zgartira olmaymiz.

**Muhim va halol eslatma:** hech bir brauzer hozircha o'zbek tilida
sifatli, tabiiy ovoz dvigatel(TTS)iga ega emas. Shuning uchun talaffuz
ba'zan sun'iy/robotsimon eshitilishi mumkin — bu bizning kamchiligimiz
emas, brauzerlarning o'zbek tiliga hali to'liq qo'llab-quvvatlash
bermaganidan. Haqiqiy tabiiy ovoz kerak bo'lsa, keyingi bosqichda
ElevenLabs yoki Google Cloud Text-to-Speech kabi maxsus (pullik)
o'zbekcha ovoz xizmatiga ulanish kerak bo'ladi.

Endi ilovadagi **barcha asosiy ekranlar** (kirish, ro'yxatdan o'tish,
profil, formalar, hamshira ilovasi) ovozli tizimga ro'yxatdan
o'tkazilgan — sahifadan sahifaga o'tganda eski ma'lumot o'qilib
qolmaydi. Matn kiritish talab qiladigan formalarda (masalan ism,
telefon) tizim shunchaki "ekrandan qo'lda kiriting" deb aytadi va
tinglashga o'tmaydi, chunki uzun matnni ovozdan yozib olish (dictation)
alohida, ancha murakkab keyingi bosqich.

## Xarita tuzatildi: CDN manzili muammosi

Avvalgi versiyada xarita kutubxonasi (Leaflet) `unpkg.com`dan
yuklanardi — bu Claude preview muhitida ishlamadi (faqat
`cdnjs.cloudflare.com` ga ruxsat berilgan xavfsizlik siyosati tufayli).
Endi `cdnjs.cloudflare.com`dan yuklanadi — bu haqiqiy deploy qilingan
saytda ham, Claude preview'da ham ishlaydi. Vaqt chegarasi (10 soniya)
va "Qayta urinish" tugmasi ham qo'shildi; xarita hech qanday sabab
bilan yuklanmasa, nuqtalar ro'yxati + "Google Maps'da ochish" havolalari
ko'rinadi — funksionallik hech qachon butunlay yo'qolmaydi.

## Atrofimdagi hamshiralar va qo'ng'iroq qilish haqida

Hamshira profilida **"Xizmat ko'rsatish hududi"** tugmasi bilan o'z
joylashuvini (haqiqiy GPS) va tajriba yilini belgilaydi. Fuqaro
profilida **"Atrofimdagi hamshiralar"** tugmasi shu joylashuvlarni
haqiqiy xaritada ko'rsatadi — nuqtani bosib hamshira profilini
(tajriba, telefon) ko'rish va **qo'ng'iroq qilish** mumkin.

**Muhim texnik chegara — "ko'p martalik chaqiruv" haqida:** brauzer
JavaScript orqali telefon dialerini avtomatik boshqarib, bir necha
marta qayta qo'ng'iroq qilib bo'lmaydi — bu OS darajasidagi funksiya,
veb-saytga ochiq emas. Shuning uchun "ko'p martalik" tanlanganda,
ilova **faqat birinchi qo'ng'iroqni** `tel:` havolasi orqali ochadi va
foydalanuvchiga "yana N marta qo'ng'iroq qiling" deb eslatma beradi —
qolganini inson o'zi qo'lda amalga oshiradi.

## Haqiqiy xarita (internet bo'lganda) haqida

Endi ilova **internet bor bo'lsa** haqiqiy xaritani (OpenStreetMap
orqali, Google Maps kabi ko'cha va joy nomlari bilan) ko'rsatadi.
**Internet yo'q bo'lsa**, avtomatik ravishda avvalgi sxematik xaritaga
qaytadi. Hech qanday API kalit kerak emas — OpenStreetMap bepul.

**Muhim texnik izoh:** haqiqiy xaritada aniq joy ko'rsatish uchun
**haqiqiy GPS koordinata** (kenglik/uzunlik) kerak, sxematik xaritadagi
"FAP markaziga nisbatan taxminiy nuqta" bunga yetarli emas. Shuning
uchun:

- Bemor formasida manzil belgilashda endi tizim internet bo'lsa **avval
  haqiqiy GPS so'raydi** (yoki xaritani bosib aniq joy tanlash mumkin);
  internet yo'q bo'lsa, eski sxematik usul ishlaydi
- Eski (bu yangilanishdan oldin) qo'shilgan bemorlarda faqat sxematik
  koordinata bor — ular haqiqiy xaritada ko'rinmaydi, toki ularni qayta
  tahrirlab, internet bilan GPS yangilanmaguncha. Bu haqda "Xarita"
  bo'limida sariq/yashil eslatma bannerlar orqali ochiq aytiladi

`RealMap` komponenti Leaflet kutubxonasini CDN orqali ishga tushirish
vaqtida yuklaydi (`unpkg.com`) — bu `package.json`ga alohida qo'shilgan
bog'liqlik emas, shuning uchun internet talab qiladi (mantiqan ham
to'g'ri, chunki xarita rasmlarining o'zi ham internetdan keladi).

## Avtomatik sinxronizatsiya haqida

Endi hamshira "Sinxronlash" tugmasini bosishi shart emas — internet
ulangan zahoti (qurilma haqiqiy tarmoq holatini kuzatadi), ilova
avtomatik ravishda barcha kutilayotgan bemor yozuvlarini sinxronlaydi.
"Sinxron" bo'limidagi tugma endi faqat **darhol majburlash** uchun
qoldirilgan (masalan, hamshira signalni tekshirib ko'rmoqchi bo'lsa).

**Muhim va halol texnik chegara — "ilovaga kirmasdan turib" haqida:**

Bu avtomatik sinxronizatsiya **ilova ochiq turgan paytda** (old fonda
yoki fon rejimidagi tab holatida) ishonchli ishlaydi. Lekin agar telefon
**butunlay yopiq** yoki ilova/brauzer tabi **to'liq yopilgan** bo'lsa —
hech qanday veb-sayt (shu jumladan bizniki ham) fon rejimida ishlay
olmaydi, bu brauzer texnologiyasining tabiiy cheklovi.

**Yaxshi xabar:** haqiqiy production saytda (Firebase Firestore bilan)
buning yechimi allaqachon qisman **o'zi ishlab turibdi** — Firestore'ning
o'z offline-kesh tizimi (`enableIndexedDbPersistence`, `src/firebase.js`
faylida) internetsiz paytda qilingan yozuvlarni avtomatik navbatga
qo'yadi va **ilova keyingi safar ochilgan zahoti** (hatto foydalanuvchi
hech narsa bosmasa ham) ularni serverga jo'natadi — bu allaqachon
qo'shimcha kodsiz ishlaydi.

**To'liq "telefon qulflangan holatda ham" ishlashi uchun** esa haqiqiy
Background Sync API (Android Chrome'da qisman qo'llab-quvvatlanadi, iOS
Safari'da deyarli yo'q) yoki alohida native mobil ilova kerak bo'ladi —
bu veb-sayt doirasidan tashqariga chiqadigan, alohida katta loyiha.

## Bildirishnomalar haqida — muhim texnik chegara

Ilova endi dori-eslatmalar va murojaatlar uchun brauzer bildirishnomasi
(`Notification` API) va signal ovozini ishlatadi. Bu **ilova/tab ochiq
turgan paytda** (fonda bo'lsa ham) ishonchli ishlaydi.

**Lekin qurilma butunlay o'chirilgan yoki brauzer to'liq yopilgan holatda
bildirishnoma yubormaydi.** Buning uchun haqiqiy **Web Push** kerak:

1. Firebase Cloud Messaging (FCM) yoqiladi
2. Alohida **Cloud Function** yoziladi — u belgilangan vaqtda (masalan
   dori ichish soati) Firestore'dagi eslatmalarni tekshirib, FCM orqali
   push yuboradi (buning uchun Cloud Scheduler bilan har daqiqada
   ishlaydigan trigger kerak bo'ladi)
3. Frontendda `firebase-messaging-sw.js` service worker qo'shiladi

Bu — keyingi bosqichda qo'shilishi kerak bo'lgan qism, hozircha ilova
"ochiq turganda ishonchli, yopiq bo'lsa ishlamaydi" darajasida.

## AI tavsiya va fuqaro AI-chat xususiyatlari haqida

Bemor formasidagi **"Izohni AI'ga tahlil qildirish"** tugmasi va fuqaro
kabinetidagi **"AI'dan maslahat so'rash"** chat oynasi hozircha
faqat Claude ichidagi preview'da ishlaydi (u Anthropic API'ga maxsus
ulanish orqali ishlaydi). Bu deploy qilingan saytda **ishlamaydi**,
chunki bu yerda API kaliti yo'q va uni frontend kodida to'g'ridan-to'g'ri
saqlash xavfsiz emas (har kim uni ko'rib, o'zi ishlatib, hisobingizga
xarajat solishi mumkin).

Buni real saytda ham ishlashi uchun kerak bo'lgan qadam:
1. Anthropic'dan API kalit oling (console.anthropic.com)
2. Firebase **Cloud Function** yarating — u kalitni xavfsiz serverda
   saqlaydi va frontend undan so'rov qabul qilib, Anthropic'ga
   yuboradi (frontend hech qachon kalitni ko'rmaydi)
3. `src/App.jsx` dagi `getAiFollowUpSuggestion` funksiyasini
   to'g'ridan-to'g'ri `api.anthropic.com`ga emas, shu Cloud
   Function manziliga so'rov yuboradigan qilib o'zgartirasiz

Hozircha bu funksiya ishlamasa ham, hamshira "Keyingi tashrif sanasi"ni
qo'lda tanlashi mumkin — ilova buzilmaydi, faqat AI qismi sokin
o'chirilgan holda ishlaydi.

## Xavfsizlik — ishga tushirishdan oldin albatta o'qing

Hozirgi holatda Firestore "test mode" da — bu degani, **har kim** (agar
loyiha manzilini bilsa) ma'lumotlarni o'qishi yoki o'zgartirishi mumkin.
Bu faqat demo/hackathon ko'rsatish uchun yaroqli.

Haqiqiy bemor ma'lumotlari kiritilishidan oldin:
1. Firebase Authentication'ni yoqing
2. `firestore.rules` faylidagi qoidalarni cheklang (fayl ichida namuna va
   izohlar bor)
3. Firebase Console > Firestore Database > Rules bo'limiga shu qoidalarni
   joylashtiring

## Ikki telefonda hakamlarga demo qilish

Bu loyihada endi fuqaro va hamshira o'rtasida **murojaat** oqimi bor. Buni
ikki telefonda ko'rsatish uchun:

1. Ikkala telefonda ham **shu deploy qilingan sayt manzilini** oching
   (`ruralcare.uz` yoki Vercel manzili) \u2014 Claude ichidagi preview'da EMAS,
   chunki u faqat bitta Claude hisobida ishlaydi va ikkinchi qurilmaga
   ko'rinmaydi. Haqiqiy deploy qilingan sayt esa istalgan qurilma va
   tarmoqdan ishlaydi.
2. 1-telefon: "Men fuqaroman" \u2192 ro'yxatdan o'tish \u2192 murojaat yuboring
3. 2-telefon: "Men hamshiraman" \u2192 kirish (fuqaro tanlagan FAP nomi bilan
   bir xil FAP kiritilgan profil bilan) \u2192 "Murojaatlar" bo'limini oching
4. Murojaat **3 soniya ichida** avtomatik paydo bo'ladi (ilova orqa fonda
   har 3 soniyada yangilanishlarni tekshirib turadi) \u2014 hech qanday qo'lda
   "yangilash" kerak emas

**Texnik eslatma:** Hozircha bu oddiy "polling" (davriy so'rov) orqali
ishlaydi, chinakam real-vaqt (WebSocket/Firestore onSnapshot) emas \u2014
lekin 3 soniyalik kechikish demo uchun sezilmaydi. Keyingi bosqichda buni
Firestore'ning `onSnapshot` funksiyasi orqali haqiqiy real-vaqtga
o'tkazish mumkin (bir necha qatordagi o'zgarish bilan).

## Google qidiruvida topilishi haqida



"RuralCare" nomi bilan boshqa mamlakatlarda ham loyihalar mavjud, shuning
uchun Google'da bu so'zni qidirganda darhol birinchi o'rinda chiqish tezkor
bo'lmaydi — bu SEO vaqt va ish talab qiladigan jarayon (Google Search
Console'ga saytni qo'shish, kontent yaratish va h.k.). Hackathon taqdimoti
uchun to'g'ridan-to'g'ri havolani (`ruralcare.uz` yoki Vercel manzili)
baham ko'rish yetarli va ishonchli.

## Fayllar tuzilishi

```
ruralcare-web/
├── index.html          # Sayt sarlavhasi, meta ma'lumotlar, PWA bog'lanishi
├── package.json        # Bog'liqliklar ro'yxati
├── vite.config.js       # Build sozlamalari + PWA/service worker
├── firestore.rules      # Baza xavfsizlik qoidalari namunasi
├── .env.example         # Firebase kalitlari namunasi
├── public/
│   ├── pwa-192.png       # Ilova belgichasi (kichik)
│   ├── pwa-512.png       # Ilova belgichasi (katta)
│   └── apple-touch-icon.png  # iOS uchun belgicha
└── src/
    ├── main.jsx          # Kirish nuqtasi
    ├── App.jsx           # Butun ilova (bemorlar, xarita, sinxron, login)
    ├── firebase.js       # Firebase ulanishi + ma'lumot offline keshi
    └── storage.js        # Eski window.storage o'rnini bosuvchi qatlam
```
