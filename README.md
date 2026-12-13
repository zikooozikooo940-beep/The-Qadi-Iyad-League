# دوري القاضي عياض

موقع البطولة مبني بـReact وVite، ويستخدم Supabase للمصادقة وقاعدة البيانات. لا يحتاج الزوار إلى حساب؛ قراءة الفرق واللاعبين والمباريات عامة. صلاحيات التعديل محمية بسياسات PostgreSQL Row Level Security، وتُمنح فقط للحسابات الموجودة في `league_admins`.

## إعداد Supabase

1. أنشئ مشروعاً في [Supabase](https://supabase.com/).
2. من SQL Editor شغّل `supabase/schema.sql` ثم `supabase/seed.sql`.
3. من Authentication > Users أنشئ حساب المدير باستخدام بريد إلكتروني وكلمة مرور، وأكّد البريد.
4. انسخ معرّف المستخدم UUID من قائمة المستخدمين. ضعه بدلاً من `PASTE-ADMIN-USER-UUID-HERE` في `supabase/bootstrap-admin.sql` وشغّل الاستعلام.
5. عطّل التسجيل العام للمستخدمين من إعدادات Authentication؛ لا توجد صفحة تسجيل في الموقع.
6. من Project Connect انسخ Project URL وPublishable key.
7. لتفعيل فيديوهات المباريات، شغّل `supabase/match-videos-migration.sql` مرة واحدة. يستطيع المدير رفع MP4 أو WebM أو MOV حتى 50 ميغابايت، ويشاهده الزوار من ملف المباراة.

## ربطه بـGitHub Pages

في مستودع GitHub افتح Settings > Secrets and variables > Actions > Variables، وأنشئ:

- `VITE_SUPABASE_URL`: رابط المشروع.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: مفتاح النشر العام.

هذه القيم مخصصة للمتصفح. سياسات RLS تمنع تعديل البيانات من دون دخول المدير، ولا تضع أبداً Secret key أو service_role key في الواجهة. بعد إضافة القيم، شغّل workflow **Deploy website to GitHub Pages** من تبويب Actions. كل دفع لاحق إلى `main` يعيد النشر تلقائياً.

للتطوير محلياً انسخ `.env.example` إلى `client/.env.local` واملأ القيمتين نفسيهما، ثم شغّل `pnpm install` و`pnpm --filter al-qadi-iyad-league-web run dev`.

## الملفات المهمة

- `supabase/schema.sql`: الجداول وسياسات القراءة العامة وتعديل المدير.
- `supabase/seed.sql`: الفرق واللاعبون الـ115.
- `supabase/bootstrap-admin.sql`: ربط مستخدم Auth بدور مدير.
- `supabase/match-videos-migration.sql`: مساحة تخزين فيديوهات المباريات وسياسات الرفع والعرض.
- `client/src/lib/supabaseRest.js`: تسجيل الدخول وإدارة الجلسة وطلبات Data API.

تسجيل الدخول يستخدم البريد وكلمة المرور التي أعددتها في Supabase. أسماء الفرق واللاعبون تُحمّل عند أول تشغيل من قاعدة البيانات؛ أضف المباريات من لوحة المدير بعد تهيئة القرعة.
