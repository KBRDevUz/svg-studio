# SVG Studio — O‘zbekcha

<img src="frontend/public/logo.webp" alt="SVG Studio logosi" width="112">

**Ochiq kodli vektor dizayn, illyustratsiya, animatsiya va ijodiy avtomatlashtirish muhiti.**

SVG Studio KBRDevUz tomonidan yuritiladigan Rust, React, TypeScript va Tauri 2 asosidagi loyiha. Brauzer hamda desktop muharriri umumiy koddan foydalanadi. Hozirgi 0.1.0 manba kodi rivojlantirish bosqichida: final build va reliz hali tasdiqlanmagan.

[To‘liq inglizcha README](README.md) · [Yo‘l xaritasi](docs/roadmap.md) · [Format mosligi](docs/compatibility.md) · [AI/MCP/plugin qo‘llanmasi](docs/automation.md)

## Amaldagi imkoniyatlar

- Shakllar, qalam, Bézier pen, vektor nuqtalari, anchor va handle tahriri, shaklni pathga aylantirish, bo‘lish, ulash va soddalashtirish.
- Union, subtract, intersect, XOR, compound path, tekislash va taqsimlash.
- Bir nechta artboard, guruhlar, qatlamlarni qidirish, yashirish, qulflash, tartiblash, undo/redo, lokal tiklash.
- 48 ta procedural vektor brush preset; bosim, qiyalik, o‘lcham, shaffoflik, spacing, grain, scatter, taper va custom presetlar.
- Rang konvertatsiyasi, palitralar, rang uyg‘unligi, gradientlar, kontrast, rang almashtirish va rasmdan palitra olish.
- Timeline, keyframe, easing, animatsiya preview, animated SVG (mos xususiyatlar) va PNG frame ZIP.
- SVG, .svgstudio, raster rasmlar va Sketch importi; tahrirlanadigan .sketch ZIP eksporti, sahifa/artboardlar, guruhlar, path, matn, rasmlar va moslik hisoboti. Sketch v146 sxemasi bo‘yicha avtomatik test mavjud; macOS Sketch dasturida ochilishi hali tekshirilmagan.
- SVG va Canvas2D grafik rejimlari, spatial index, adaptive Bézier tessellation, Rust geometriya moduli, SVG arc/path parsing.
- Design/Motion/Paint ish muhiti, Project Hub, Ctrl+K buyruq qidiruvi, lokal shablon va asset/style token kutubxonasi, sozlanadigan panellar.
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

Professional raster bo‘yoq simulyatsiyasi, to‘liq Sketch round-trip, ICC rang profillari, ilg‘or tipografiya, video eksport, mobil platformalar, hamkorlik va boshqa tizimlar hali yakunlanmagan. Amaldagi va rejalangan imkoniyatlar [roadmap](docs/roadmap.md)da aniq ajratilgan.

**GPL-3.0-only** — GNU General Public License v3. To‘liq matn [LICENSE](LICENSE) faylida. Tarqatiladigan o‘zgartirilgan GPL kodi uchun litsenziyaning manba kodiga doir shartlariga rioya qilish kerak. Ilovada yaratgan original dizaynlaringiz avtomatik ravishda GPL bo‘lib qolmaydi.
