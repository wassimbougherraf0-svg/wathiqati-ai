module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير مضاف في إعدادات Vercel.' });
  }

  try {
    const { docType, lang, fullName, wilaya, contact, recipient, details } = req.body;
    const today = new Date().toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ');

    const docNames = {
      demande_emploi: lang === 'ar' ? 'طلب خطي للمشاركة في مسابقة أو منصب عمل' : "Demande manuscrite d'emploi",
      demande_stage: lang === 'ar' ? 'طلب تربص ميداني للطلبة' : 'Demande de stage pratique',
      declaration_honneur: lang === 'ar' ? 'تصريح شرفي' : "Déclaration sur l'honneur",
      cv: lang === 'ar' ? 'سيرة ذاتية احترافية (CV)' : 'Curriculum Vitae (CV)'
    };

    const systemInstruction = `
أنت خبير في تحرير الوثائق الإدارية والسير الذاتية المعتمدة في الإدارات والشركات الجزائرية.
المطلوب: توليد محتوى HTML نظيف وجاهز للطباعة على ورقة A4 بدون أي علامات Markdown مثل \`\`\`html.
القواعد الصارمة:
1. اللغة المطلوبة: ${lang === 'ar' ? 'العربية الإدارية الجزائرية الرسمية الفصحى' : 'الفرنسية الإدارية الرسمية المعتمدة في الجزائر (Français administratif algérien)'}.
2. نوع الوثيقة: ${docNames[docType] || docType}.
3. إذا كانت الوثيقة إدارية (طلب خطي / طلب تربص / تصريح شرفي):
   - ابدأ في أعلى الوسط بعبارة: "${lang === 'ar' ? 'الجمهورية الجزائرية الديمقراطية الشعبية' : 'République Algérienne Démocratique et Populaire'}" بخط عريض.
   - ضع بيانات المرسل في جهة والولاية والتاريخ (${wilaya} في ${today}) في الجهة المقابلة باستخدام Flexbox.
   - ضع الجهة المرسل إليها في الوسط بخط عريض (${recipient || 'الجهة المعنية'}).
   - اكتب سطر الموضوع (الموضوع / Objet) بوضوح.
   - استخدم الديباجة الإدارية الجزائرية المعتمدة ("لي الشرف العظيم أن أتقدم إلى سيادتكم الموقرة..." أو "J'ai l'honneur de solliciter de votre haute bienveillance...") وعبارة الختام الرسمية.
   - اختم في الأسفل بعبارة "${lang === 'ar' ? 'إمضاء المعني' : 'Signature de l’intéressé(e)'}".
4. إذا كانت الوثيقة سيرة ذاتية (CV):
   - صممها بهيكل HTML أنيق ومنظم بأقسام واضحة: المعلومات الشخصية، الهدف المهني، المؤهلات العلمية، الخبرات والتربصات، المهارات، واللغات.
5. استعمل تنسيقات Tailwind CSS أو Inline CSS بسيطة وواضحة للطباعة باللون الأسود على خلفية بيضاء.
`;

    const userPrompt = `
بيانات المستخدم:
- الاسم واللقب: ${fullName}
- الولاية: ${wilaya}
- معلومات الاتصال: ${contact}
- الجهة المرسل إليها: ${recipient || 'غير محدد'}
- التفاصيل والمعطيات الإضافية: ${details}
`;

    const models = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.0-flash'];
    let generatedHtml = null;
    let lastError = null;

    for (const model of models) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.4 }
          })
        }
      );

      const result = await response.json();
      if (response.ok && result.candidates?.[0]?.content?.parts?.[0]?.text) {
        generatedHtml = result.candidates[0].content.parts[0].text;
        break;
      } else {
        lastError = result.error?.message || 'فشل الاتصال بنموذج الذكاء الاصطناعي';
      }
    }

    if (!generatedHtml) {
      return res.status(500).json({ error: lastError });
    }

    const cleanHtml = generatedHtml
      .replace(/^```html\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    return res.status(200).json({ html: cleanHtml });
  } catch (error) {
    return res.status(500).json({ error: 'حدث خطأ داخلي في الخادم: ' + error.message });
  }
};
