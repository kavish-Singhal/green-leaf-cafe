# Setup checklist (TO CONFIRM items)

Nothing here was guessed. Fill these in from the Supabase Dashboard / admin panel.

| Item | Value | Status |
|---|---|---|
| Name | GREEN LEAF CAFE AND RESTAURANT | Verified (Google Maps + owner) |
| Address | Gate no. 9, Landmark City Rd, Kunadi, Electricity Board Area, Kota, Rajasthan 324008 | Verified from Google Maps |
| Phone | 098875 91295 | Verified from Google Maps |
| Coordinates | 25.2004759, 75.8278613 | Verified (owner-provided) |
| Maps link | see business_settings seed | Verified (owner-provided) |
| Opening hours | Same for all days: 11:30 AM – 9:30 PM | Set by owner instruction |
| Cuisine / type | Multi-cuisine (pure veg): North Indian, Chinese, Italian, Fast Food, Desserts & Beverages | Derived from menu categories; confirm in admin |
| Tagline | empty | TO CONFIRM — add in admin Settings |
| Logo | empty | TO CONFIRM — upload in admin (future field) |
| Tax % | 0 | Default, confirm in admin |
| Service charge % | 0 | Default, confirm in admin |
| Accepting orders | on | Default |
| Online payments | off | Per requirement; do not enable |
| Owner admin email | kavishsinghal321@gmail.com | Done — owner row created |
| Owner password | given in chat | Done — can be reset in Supabase Auth dashboard |
| Number of tables for QR | default 10 | TO CONFIRM — can change in admin QR tab |
| Item with no price in source | Mineral Water | TO CONFIRM — seeded hidden; set a price in admin |
| Veg / non-veg markers | blank for all items | TO CONFIRM — menu file had no markers |
| Reference photos | copied into `public/reference/` and used for theme | Done |
| Menu photos per item | empty (placeholder used) | TO CONFIRM — upload from admin |

## Design choices (from the reference photos)
- Palette: deep leaf green `#1f4429`, leaf mid-green `#2f6b3f`, warm cream
  `#fbf7ee`, amber `#d9922b`. Extracted from the photos' warm brown/olive
  average (`#6E6047`) and the café name.
- Typography: native system sans-serif for speed on 4G (no web font download).
- Mood: warm, simple, food-first cards with lazy-loaded images and rounded
  corners; sticky category chips for one-handed mobile browsing.
