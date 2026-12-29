# SVG Studio — O‘zbekcha

<img src="frontend/public/logo.webp" alt="SVG Studio logosi" width="112">

**Ochiq kodli vektor dizayn, illyustratsiya, animatsiya va ijodiy avtomatlashtirish muhiti.**

SVG Studio KBRDevUz tomonidan yuritiladigan Rust, React, TypeScript va Tauri 2 asosidagi loyiha. Brauzer hamda desktop muharriri umumiy koddan foydalanadi. 0.1.0 — birinchi sinov relizi uchun nomzod. QA va paketlash muvaffaqiyatli tugagandagina [GitHub Releases](https://github.com/KBRDevUz/svg-studio/releases) sahifasida Windows x64, Linux x64, macOS ARM64/x64 va web paketlari e’lon qilinadi. Paketlar developer-imzo/notarizatsiyaga ega emas; barqaror ishlab chiqarish relizi emas.

[To‘liq inglizcha README](README.md) · [Yo‘l xaritasi](docs/roadmap.md) · [Format mosligi](docs/compatibility.md) · [AI/MCP/plugin qo‘llanmasi](docs/automation.md)

## Amaldagi imkoniyatlar

- Shakllar, qalam, Bézier pen, vektor nuqtalari, anchor va handle tahriri, shaklni pathga aylantirish, bo‘lish, ulash va soddalashtirish.
- Union, subtract, intersect, XOR, compound path, tekislash va taqsimlash.
- Bir nechta artboard, guruhlar, qatlamlarni qidirish, yashirish, qulflash, tartiblash, undo/redo, lokal tiklash.
- 48 ta procedural vektor brush preset; bosim, qiyalik, o‘lcham, shaffoflik, spacing, grain, scatter, taper va custom presetlar.
- Rang konvertatsiyasi, palitralar, rang uyg‘unligi, gradientlar, kontrast, rang almashtirish va rasmdan palitra olish.
- Timeline, keyframe, easing, animatsiya preview, animated SVG (mos xususiyatlar) va PNG frame ZIP.
- SVG, .svgstudio, raster rasmlar va Sketch importi; tahrirlanadigan .sketch ZIP eksporti, sahifa/artboardlar, guruhlar, path, matn, rasmlar va moslik hisoboti. Sketch v146 sxemasi bo‘yicha avtomatik test mavjud; macOS Sketch dasturida ochilishi hali tekshirilmagan.
- SVG, Canvas2D, WebGL2 va WebGPU grafik rejimlari: GLSL/WGSL shaderlar, oddiy kontur tessellation, rang gradientlari, bitmap texture keshi, murakkab qatlamlar uchun Canvas2D fallback; spatial index, adaptive Bézier tessellation, Rust geometriya moduli, SVG arc/path parsing.
- Design/Motion/Paint ish muhiti, Project Hub, Ctrl+K buyruq qidiruvi, lokal shablon va asset/style token kutubxonasi, sozlanadigan panellar.
- Raster Paint Studio: 45 ta haqiqiy piksel asbobi, havo/mo‘yqalam, chalk/spray, retush, healing, clone, gradientlar, shakllar, lasso/ellipse/magic wand maskalari, tanlangan pikselni ko‘chirish, filtrlar, tile undo/redo, 12 tagacha raster qatlam, 12 blend mode, opacity, lock, hide, reorder, duplicate, merge va xar bir qatlamni import qilish. Akvarel, moybo‘yoq, guash, wet blend, dry brush, suv va pigmentni ko‘tarish; namlik, qalinlik, viskozlik, pigment diffuziyasi, qurish, qog‘oz singdirishi, granulyatsiya, ikki o‘qli qiyalik va RGB pigment modeli. 1536 × 1536 ishchi limit va xotira budjeti; native faylda qatlamlar/material xaritalari saqlanadi.
- Live Components: master, variant, bog‘langan instance, lokal override, reset, detach, master update va har ikki o‘qda scale/start/end/center/stretch constraint. Mos Sketch symbol master/instance yozuvlari va matn/ko‘rinish/bitmap va mos shared layer/text style override import/eksporti; oddiy native responsive resize flaglari.
- Sketch outline hamda gradient/bitmap alpha maskalari va mask chain, artboard X/Y, shared style reference, nested override, mixed text ranges, bitmap deduplication. SVG/PNG batch ZIP.
- Fill/stroke alpha, gradient geometriyasi, soya, blur, blend mode, flip, dash, cap/join va kengaytirilgan matn sozlamalari.
- AI Studio: 15 provayder konfiguratsiyasi, model ro‘yxati, streaming, 34 prompt, o‘zgarishlarni tasdiqlash yoki rad etish.
- MCP HTTP client va Rust stdio snapshot server; xavfsiz izolyatsiyalangan WASM plugin muhiti.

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

Loyihani .svgstudio holatida saqlang; SVG/PNG eksporti alohida ishlaydi. API kalitlar sessiyada saqlanadi, loyiha fayliga yozilmaydi.

## Holati va litsenziyasi

RGB matrix ICC/ICM profillari va rang gamutini tekshiruvchi artboard soft-proof, kontur bo‘ylab matn (offset/reverse), alpha maskalar, 10 ming obyektli spatial index testi va 1440 vektorli software WebGPU stress sinovi qo‘shildi. Spektral pigment/fluid solver, murakkab maskalar, to‘liq Sketch round-trip va zamonaviy format versiyalari, jismoniy GPU driver stress-testlari, CMYK/LUT ICC, professional font shaping, video eksport, mobil platformalar va hamkorlik hali yakunlanmagan. Amaldagi va rejalangan imkoniyatlar [roadmap](docs/roadmap.md)da aniq ajratilgan.

**GPL-3.0-only** — GNU General Public License v3. To‘liq matn [LICENSE](LICENSE) faylida. Tarqatiladigan o‘zgartirilgan GPL kodi uchun litsenziyaning manba kodiga doir shartlariga rioya qilish kerak. Ilovada yaratgan original dizaynlaringiz avtomatik ravishda GPL bo‘lib qolmaydi.

### Yangi ish jarayoni

- **View → GPU WebGPU renderer** — mos vektorlarni WGSL GPU shaderlarida, bitmaplarni 64 MiB / 48 teksturali LRU kesh orqali chizadi; raster matn, murakkab kontur va effektlar qatlam tartibida Canvas2D orqali kompozit qilinadi. GPU mavjud bo‘lmasa yoki qurilma yo‘qolsa, Canvas2D rejimi va qayta urinish tugmasi ishlaydi.
- **Studio → New raster paint layer** — besh toifadagi 45 asbob, umumiy qatlam/piksel tarixi, 12 blend mode, foreground/secondary, tanlash maskalari, nam bo‘yoqni simulyatsiya qilish va editable stack + PNG Apply. Maksimal ishchi o‘lcham 1536 × 1536.
- **Studio → Live Components** — ketma-ket joylashgan qatlamlardan master yarating, instance qo‘shing, lokal o‘zgarishlarni saqlang, variant yarating yoki almashtiring, master’ni yangilang. Gorizontal/vertikal constraint bilan instance o‘lchamini boshqaring. Oddiy nusxalash mustaqil qatlamlar yaratadi.
- Sketch eksportida mos symbol master va instance natijalari rasmiy v146 sxemasiga mos yoziladi. Ayrim murakkab override/transformlar tahrirlanadigan guruhga aylantiriladi; variantlar maxsus metadata, beshta resize mode native flaglar orqali saqlanadi. Raster stack Sketch ZIP ichidagi PNG assetlar va metadata orqali qayta tiklanadi; boshqa muharrirlar composite bitmapni ko‘radi. Mos bir rangli, gradient va bitmap alpha masklar mustaqil snapshot sifatida import qilinadi va native Sketch mask guruhlariga eksport qilinadi. Bitta qatlamga to‘rttagacha alpha mask; murakkab/shear maskalar haqida hisobot beriladi. Text-on-path Sketch eksportida oddiy matnga o‘tkaziladi va ogohlantiriladi. macOS Sketch runtime testi hali talab etiladi.
