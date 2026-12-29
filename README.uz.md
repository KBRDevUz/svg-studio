# SVG Studio — O‘zbekcha

<img src="frontend/public/logo.webp" alt="SVG Studio logosi" width="112">

**Ochiq kodli vektor dizayn, illyustratsiya, animatsiya va ijodiy avtomatlashtirish muhiti.**

SVG Studio KBRDevUz tomonidan yuritiladigan Rust, React, TypeScript va Tauri 2 asosidagi loyiha. Brauzer hamda desktop muharriri umumiy koddan foydalanadi. [v0.1.0](https://github.com/KBRDevUz/svg-studio/releases/tag/v0.1.0) — 2026-12-29 e’lon qilingan birinchi sinov relizi. QA va paketlash muvaffaqiyatli tugagan; Windows x64, Linux x64, macOS ARM64/x64, web va source ZIP yuklash uchun mavjud. Paketlar developer-imzo/notarizatsiyaga ega emas; barqaror ishlab chiqarish relizi emas.

[To‘liq inglizcha README](README.md) · [Yo‘l xaritasi](docs/roadmap.md) · [Format mosligi](docs/compatibility.md) · [AI/MCP/plugin qo‘llanmasi](docs/automation.md) · [Interfeys va Windows](docs/custom-ui.md) · [Motion qo‘llanmasi](docs/motion-workflow.md) · [Arxitektura](docs/architecture.md)

## Amaldagi imkoniyatlar

- Shakllar, qalam, Bézier pen, vektor nuqtalari, anchor va handle tahriri, shaklni pathga aylantirish, bo‘lish, ulash va soddalashtirish.
- Union, subtract, intersect, XOR, compound path, tekislash va taqsimlash.
- Bir nechta artboard, guruhlar, qatlamlarni qidirish, yashirish, qulflash, tartiblash, undo/redo, lokal tiklash.
- 48 ta procedural vektor brush preset; bosim, qiyalik, o‘lcham, shaffoflik, spacing, grain, scatter, taper va custom presetlar.
- Rang konvertatsiyasi, palitralar, rang uyg‘unligi, gradientlar, kontrast, rang almashtirish va rasmdan palitra olish.
- Timeline: FPS bo‘yicha aniq kadrlar, playhead, tezlik, Auto-key, keyframe drag va klaviatura tahriri, marker, saqlanadigan In/Out, Bézier curve editor (overshoot, hold), Retime/Reverse va animatsiyani nusxalash. Animated SVG, haqiqiy GIF, vaqt manifestli PNG frame ZIP, WebM va tizim H.264 encoder’ni qo‘llasa MP4 eksporti.
- Maxsus grafik interfeys: grafik checkbox/radio/range, dropdown, modal, color picker; brush preview, kategoriyalar, qidiruv va test maydoni; original qorong‘i va yorug‘ mavzular.
- TTF, OTF, WOFF, WOFF2 mahalliy shriftlar: 20 MB/fayl, 50 tagacha, IndexedDB orqali saqlash. SVG ichiga shriftni joylash standartda o‘chiq; faqat litsenziya ruxsati va foydalanuvchi roziligi bilan.
- Geometriya o‘lchovlari: aylantirilgan va akslantirilgan kontur chegaralari, egri chiziq uzunligi va yuzasi; o‘lcham o‘zgarganda qarama-qarshi burchakni saqlash. Bular maska, soya va stroke bilan chizilgan yakuniy piksel o‘lchovi emas.
- SVG, .svgstudio, raster rasmlar va Sketch importi; tahrirlanadigan .sketch ZIP eksporti, sahifa/artboardlar, guruhlar, path, matn, rasmlar va moslik hisoboti. Sketch v146 sxemasi bo‘yicha avtomatik test mavjud; macOS Sketch dasturida ochilishi hali tekshirilmagan.
- SVG, Canvas2D, WebGL2 va WebGPU grafik rejimlari: GLSL/WGSL shaderlar, oddiy kontur tessellation, rang gradientlari, bitmap texture keshi, murakkab qatlamlar uchun Canvas2D fallback; spatial index, adaptive Bézier tessellation, Rust geometriya moduli, SVG arc/path parsing.
- Design/Motion/Paint ish muhiti, Project Hub, Ctrl+K buyruq qidiruvi, lokal shablon va asset/style token kutubxonasi, sozlanadigan panellar.
- Raster Paint Studio: 45 ta haqiqiy piksel asbobi, havo/mo‘yqalam, chalk/spray, retush, healing, clone, gradientlar, shakllar, lasso/ellipse/magic wand maskalari, tanlangan pikselni ko‘chirish, filtrlar, tile undo/redo, 12 tagacha raster qatlam, 12 blend mode, opacity, lock, hide, reorder, duplicate, merge va xar bir qatlamni import qilish. Akvarel, moybo‘yoq, guash, wet blend, dry brush, suv va pigmentni ko‘tarish; namlik, qalinlik, viskozlik, pigment diffuziyasi, qurish, qog‘oz singdirishi, granulyatsiya, ikki o‘qli qiyalik va RGB pigment modeli. 1536 × 1536 ishchi limit va xotira budjeti; native faylda qatlamlar/material xaritalari saqlanadi.
- Live Components: master, variant, bog‘langan instance, lokal override, reset, detach, master update va har ikki o‘qda scale/start/end/center/stretch constraint. Mos Sketch symbol master/instance yozuvlari va matn/ko‘rinish/bitmap va mos shared layer/text style override import/eksporti; oddiy native responsive resize flaglari.
- Sketch outline hamda gradient/bitmap alpha maskalari va mask chain, artboard X/Y, shared style reference, nested override, mixed text ranges, bitmap deduplication. SVG/PNG batch ZIP.
- Fill/stroke alpha, gradient geometriyasi, soya, blur, blend mode, flip, dash, cap/join va kengaytirilgan matn sozlamalari.
- AI Studio: 15 provayder konfiguratsiyasi, model ro‘yxati, streaming, 34 prompt, o‘zgarishlarni tasdiqlash yoki rad etish.
- MCP HTTP client va Rust stdio snapshot server; xavfsiz izolyatsiyalangan WASM plugin muhiti.

## Professional workspace

Ilova odatda **Home** ekranidan boshlanadi: joriy hujjatni davom ettirish, yangi loyiha yaratish, 12 ta artboard shabloni, fayl ochish va lokal loyihalar tarixini qidirish/saralash mumkin.

Studio ichida Layers, Properties/AI va Timeline mustaqil dock panellariga ega. Divider’ni sudrab yoki klaviatura bilan o‘lchamni o‘zgartiring; panelni yig‘ing, butunlay yoping yoki doim ko‘rinadigan boshqaruv qatoridan tiklang. **Focus canvas** chalg‘ituvchi panellarni vaqtincha yashiradi. AI endi alohida modal emas; Properties yonidagi tab orqali artboard bilan birga ishlaydi.

Settings alohida sahifa: 12 ta tema, tizim temasi, custom accent, UI zichligi, shrift o‘lchami, startup, panel o‘lchamlari, grid/nudge/zoom, renderer, yangi hujjat standartlari, recovery intervali va JSON sozlamalar import/eksporti. [Workspace qo‘llanmasi](docs/workspace.md). Bu bosqich uchun yangi build va reliz qilinmagan.

## Icon Studio — oflayn ikona kutubxonasi

**Studio → Icon Studio** menyusidan 1 544 ta Lucide vektor ikonani oching. Nom yoki toifa bo‘yicha qidiring, sevimlilarga saqlang, rang, o‘lcham, chiziq qalinligi, uchlari, burchaklari va oraliqni sozlang. Bir vaqtda 100 tagacha ikonani artboardga alohida tahrirlanadigan Bézier guruhlari sifatida qo‘shing. SVG va ZIP + sprite eksportida litsenziya izohlari ham saqlanadi. [Qo‘llanma](docs/icon-studio.md).

## Ishga tushirish

Node.js 22+ va npm:

```sh
npm ci
npm run dev
```

Desktop uchun stable Rust va [Tauri 2 talablari](https://v2.tauri.app/start/prerequisites/) ham kerak:

```sh
npm run desktop
```

Loyihani .svgstudio holatida saqlang; SVG/PNG va animatsiya eksporti alohida ishlaydi. Mahalliy shrift fayllari native loyihaga joylanmaydi; boshqa kompyuterda ayni shriftni qayta import qiling. API kalitlar sessiyada saqlanadi, loyiha fayliga yozilmaydi.

## Holati va litsenziyasi

RGB matrix ICC/ICM profillari va rang gamutini tekshiruvchi artboard soft-proof, kontur bo‘ylab matn (offset/reverse), alpha maskalar, 10 ming obyektli spatial index testi va 1440 vektorli software WebGPU stress sinovi qo‘shildi. Spektral pigment/fluid solver, murakkab maskalar, to‘liq Sketch round-trip va zamonaviy format versiyalari, jismoniy GPU driver stress-testlari, CMYK/LUT ICC, professional font shaping, native desktop video encoder matritsasi, Lottie, audio va tahrirlanadigan animatsiya importi, mobil platformalar va hamkorlik hali yakunlanmagan. Amaldagi va rejalangan imkoniyatlar [roadmap](docs/roadmap.md)da aniq ajratilgan.

**GPL-3.0-only** — GNU General Public License v3. To‘liq matn [LICENSE](LICENSE) faylida. Tarqatiladigan o‘zgartirilgan GPL kodi uchun litsenziyaning manba kodiga doir shartlariga rioya qilish kerak. Ilovada yaratgan original dizaynlaringiz avtomatik ravishda GPL bo‘lib qolmaydi.

### Yangi ish jarayoni

- **View → GPU WebGPU renderer** — mos vektorlarni WGSL GPU shaderlarida, bitmaplarni 64 MiB / 48 teksturali LRU kesh orqali chizadi; raster matn, murakkab kontur va effektlar qatlam tartibida Canvas2D orqali kompozit qilinadi. GPU mavjud bo‘lmasa yoki qurilma yo‘qolsa, Canvas2D rejimi va qayta urinish tugmasi ishlaydi.
- **Studio → New raster paint layer** — besh toifadagi 45 asbob, umumiy qatlam/piksel tarixi, 12 blend mode, foreground/secondary, tanlash maskalari, nam bo‘yoqni simulyatsiya qilish va editable stack + PNG Apply. Maksimal ishchi o‘lcham 1536 × 1536.
- **Studio → Live Components** — ketma-ket joylashgan qatlamlardan master yarating, instance qo‘shing, lokal o‘zgarishlarni saqlang, variant yarating yoki almashtiring, master’ni yangilang. Gorizontal/vertikal constraint bilan instance o‘lchamini boshqaring. Oddiy nusxalash mustaqil qatlamlar yaratadi.
- Sketch eksportida mos symbol master va instance natijalari rasmiy v146 sxemasiga mos yoziladi. Ayrim murakkab override/transformlar tahrirlanadigan guruhga aylantiriladi; variantlar maxsus metadata, beshta resize mode native flaglar orqali saqlanadi. Raster stack Sketch ZIP ichidagi PNG assetlar va metadata orqali qayta tiklanadi; boshqa muharrirlar composite bitmapni ko‘radi. Mos bir rangli, gradient va bitmap alpha masklar mustaqil snapshot sifatida import qilinadi va native Sketch mask guruhlariga eksport qilinadi. Bitta qatlamga to‘rttagacha alpha mask; murakkab/shear maskalar haqida hisobot beriladi. Text-on-path Sketch eksportida oddiy matnga o‘tkaziladi va ogohlantiriladi. macOS Sketch runtime testi hali talab etiladi.


## Animatsiya va eksport

1. Qatlamni tanlang va kerakli kanal uchun keyframe qo‘shing. Curve orqali easing grafigini tahrirlang, Retime orqali vaqtlarni o‘zgartiring.
2. Timeline'da In/Out belgilang; tanlangan vaqt oralig‘i saqlanadi va Undo/Redo bilan boshqariladi.
3. Export menyusida butun animatsiya yoki saqlangan oralig‘ini SVG, GIF yoki PNG ketma-ketligi sifatida chiqaring.
4. Video export oynasida WebM (VP8/VP9) yoki MP4 (H.264), FPS, o‘lcham, aspect ratio, bitrate, fon rangi va vaqt oralig‘ini tanlang. Encoder mavjud bo‘lmasa, dastur bu haqda xabar beradi. Video audiosiz va shaffof emas; 1 800 kadr, 4 096 piksel/axis, 8,4 MP/kadr, 1,8 milliard jami piksel va 128 MiB encoded limit bor.

## Windows va sifat nazorati

Windows NSIS setup.exe va o‘rnatuvchi yaratadigan uninstall.exe brendlangan custom sahifalardan foydalanadi. MSI uchun grafiklar brendlangan; OS xavfsizlik va Windows Installer tizim oynalari native qoladi. Ma’lumotlarni o‘chirish faqat alohida tasdiq bilan. Linux va macOS paketlari CI orqali yig‘iladi. Yangi ishlab chiqish buildlarida Windows setup.exe va MSI ichiga WebView2 oflayn o‘rnatuvchisi qo‘shiladi; CI har bir paketning hajmini kamida 100 MB bo‘lishini tekshiradi. Bu v0.1.0 reliziga taalluqli emas.

```sh
npm run check
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e -- --workers=2
cargo test --locked -p svgstudio-document-model -p svgstudio-mcp -p svgstudio-geometry
```

[GitHub Actions](https://github.com/KBRDevUz/svg-studio/actions) har bir commit bo‘yicha real natijani ko‘rsatadi. Avtomatik paketlash va Windows silent install/uninstall testi interaktiv installer dizayni, real GPU driver yoki Windows H.264 kodlashni to‘liq sertifikatlamaydi. [0.1.0 sinov relizi](https://github.com/KBRDevUz/svg-studio/releases/tag/v0.1.0), [release izohlari](docs/release-0.1.0.md) va [release gate](docs/roadmap.md)ga qarang.

### Kengaytirilgan import va animatsiya (development)
Fayllar va qatlamlarni drag-and-drop qilish, raster crop/rangni o‘chirish, vektor trace, GIF kadrlarini tahrirlanadigan SVG animatsiyaga aylantirish, SVG kodini nusxalash, SVG Paste veb-kod muharriri, SVG JavaScript manbasi, effekt presetlari va ko‘p keyframe bilan ishlash qo‘shildi. Batafsil: [Advanced workflows](docs/advanced-workflows.md). JavaScript ilovada bajarilmaydi; interaktiv eksport alohida tasdiqlanadi.

**Takomillashtirish:** adaptiv rang palitrasi, aniq va silliq konturlar, bekor qilinadigan trace preview, GIF takrorlanish soni, timeline keyframe clipboard, kod draftlari va lokal CSS preview qo‘shildi.

**Aniq tahrirlash:** teshikli compound path konturlari, anchor va Bézier handle tahriri, SVG Paste uchun qo‘lda saqlanadigan mahalliy recovery, hamda barcha artboard va markerlarni qamrab oluvchi Insert time / Ripple delete amallari qo‘shildi. Recovery faylga yozish huquqlarini saqlamaydi; asl fayl qayta tanlanganda uning original mazmuni tekshiriladi. [Qo‘shimcha ish jarayonlari](docs/advanced-workflows.md).
