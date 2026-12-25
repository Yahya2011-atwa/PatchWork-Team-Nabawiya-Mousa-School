HTTPS/TLS PROJECT — تشغيل المساعد الذكي Gemini
================================================

مهم جداً
- الموقع نفسه يظل ملف HTML واحداً ويعمل على GitHub Pages.
- الاتصال الذكي يحتاج Worker صغيراً منفصلاً؛ GitHub Pages لا يشغّل خوادم خلفية.
- لا تضع Gemini API key داخل HTML أو GitHub أو ترسله في محادثة.
- لأن المفتاح يخص حساباً وقد يترتب عليه استهلاك الحصة، خلي ولي أمر أو مدرس مسؤولاً عن إنشاء المفتاح وضبطه ومراجعة الاستخدام.

الملفات
- HTTPS_TLS_Project_GitHub_Ready.html : ملف الموقع. ارفعه باسم index.html.
- worker.js : كود الخادم الوسيط الآمن الذي يتصل بـ Gemini.

الخطوات
1) يقوم ولي الأمر/المدرس بفتح Google AI Studio وإنشاء مفتاح Gemini API من صفحة API keys:
   https://aistudio.google.com/apikey
   يراجع صفحة Rate limits لمعرفة الحصة الفعلية المتاحة للمشروع؛ لا يوجد رقم مجاني موحد مضمون لكل الحسابات أو النماذج:
   https://aistudio.google.com/rate-limit

2) إنشاء Worker مجاني في Cloudflare:
   https://dash.cloudflare.com/  ثم Workers & Pages ثم Create Worker.
   افتح Quick Edit، واستبدل الكود الافتراضي بالكامل بمحتوى worker.js، ثم Save and Deploy.

3) من Worker > Settings > Variables and Secrets:
   - أضف Secret باسم GEMINI_API_KEY، والصق المفتاح هناك.
   - أضف Text variable باسم ALLOWED_ORIGIN، وقيمته أصل موقع GitHub Pages فقط، مثال:
     https://USERNAME.github.io
     لا تضف اسم المستودع أو / في النهاية. استخدم الدومين الفعلي لموقعك.

4) انسخ رابط Worker، وسيكون شكله قريباً من:
   https://worker-name.account-subdomain.workers.dev

5) افتح ملف HTML وابحث عن السطر:
   const AI_API_ENDPOINT = '';
   وضع رابط Worker بين علامتي الاقتباس، مثال:
   const AI_API_ENDPOINT = 'https://worker-name.account-subdomain.workers.dev';
   احفظ الملف ثم ارفعه إلى GitHub باسم index.html.

6) اختبر الموقع من رابط GitHub Pages. يجب أن تظهر حالة Gemini AI • متصل بعد أول سؤال ناجح.
   إذا فشل الاتصال، سيحاول المساعد الرجوع إلى قاعدة المعرفة المحلية.

الحصص والتكلفة
- Cloudflare Workers Free يذكر حالياً 100,000 طلب يومياً، مع حد CPU قدره 10ms لكل طلب. هذا حد Cloudflare وليس حصة Gemini.
- Gemini API Free Tier متاح لبعض النماذج، لكن عدد الطلبات/الدقيقة واليوم يتغير حسب النموذج والمشروع والحساب؛ راجع Rate limits في AI Studio.
- إذا انتهت حصة Gemini المجانية، ستظهر رسالة حد الاستخدام ويتوقف الرد الذكي مؤقتاً حتى تجدد الحصة.
- Worker يحتوي على حد مؤقت best-effort قدره 12 طلباً في الدقيقة لكل عنوان IP داخل نسخة التشغيل، لكنه ليس نظام حسابات أو حماية مطلقة من إساءة الاستخدام.

الخصوصية
- عند استخدام Gemini، يتم إرسال نص السؤال، وآخر رسائل المحادثة، ونصوص أقسام المشروع إلى Google لمعالجة الإجابة.
- لا تجمع الصفحة كلمات مرور أو مفاتيح API من الطلاب. لا تكتب بيانات شخصية في المحادثة.
- مفتاح Gemini محفوظ كـ Secret في Cloudflare، ولا يظهر في HTML أو متصفح الطلاب.

مراجع رسمية
- Gemini API: https://ai.google.dev/gemini-api/docs
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
