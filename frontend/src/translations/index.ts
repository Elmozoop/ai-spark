export type Language = 'en' | 'hi';

export const translations = {
  en: {
    navbar: {
      preview: 'Preview',
      features: 'Features',
      startFree: 'Try it now',
    },
    hero: {
      badge: 'Document fraud screening for India',
      headline: 'The operating system for',
      headlineAccent: 'modern Indian KYC',
      headlineSuffix: ' & Fraud Detection',
      subheadline: 'Satya KYC reads a document, looks for signs of editing and compares its QR code with the printed text. You get a risk score and the reasons behind it.',
      ctaPrimary: 'Verify a document',
    },
    features: {
      badge: 'Platform Capabilities',
      title: 'Six checks on every document.',
      description: 'Each check reports what it found, and says so when it could not run.',
      items: [
        { title: 'Image quality', description: 'Turns away damaged, blurry or very small images before they are analysed.' },
        { title: 'Document type', description: 'Recognises Aadhaar, PAN, passport, salary slip and utility bill from the printed text.' },
        { title: 'Tamper detection', description: 'Finds pasted regions from JPEG compression history, and traces of editing software.' },
        { title: 'QR cross-validation', description: 'Compares the name, date of birth and number in the QR code with the printed text.' },
        { title: 'Number rules', description: 'Checks Aadhaar checksums, PAN format, passport check digits and salary slip totals.' },
        { title: 'Clear reasons', description: 'Gives a 0–100 risk score, a heatmap and a plain explanation for every verdict.' },
      ]
    }
  },
  hi: {
    navbar: {
      preview: 'झलक',
      features: 'विशेषताएं',
      startFree: 'अभी आज़माएं',
    },
    hero: {
      badge: 'भारत के लिए दस्तावेज़ धोखाधड़ी जांच',
      headline: 'आधुनिक ',
      headlineAccent: 'भारतीय KYC',
      headlineSuffix: ' और धोखाधड़ी की पहचान के लिए ऑपरेटिंग सिस्टम',
      subheadline: 'Satya KYC दस्तावेज़ पढ़ता है, बदलाव के संकेत खोजता है और QR कोड की तुलना छपे हुए विवरण से करता है। आपको जोखिम स्कोर और उसके कारण मिलते हैं।',
      ctaPrimary: 'दस्तावेज़ जांचें',
    },
    features: {
      badge: 'प्लेटफॉर्म की क्षमताएं',
      title: 'हर दस्तावेज़ पर छह जांच।',
      description: 'हर जांच बताती है कि उसे क्या मिला, और यह भी कि वह कब नहीं हो सकी।',
      items: [
        { title: 'छवि गुणवत्ता', description: 'खराब, धुंधली या बहुत छोटी छवियों को जांच से पहले ही लौटा देता है।' },
        { title: 'दस्तावेज़ का प्रकार', description: 'छपे हुए टेक्स्ट से आधार, PAN, पासपोर्ट, वेतन पर्ची और बिल की पहचान करता है।' },
        { title: 'छेड़छाड़ की पहचान', description: 'JPEG कंप्रेशन से चिपकाए गए हिस्से और एडिटिंग सॉफ़्टवेयर के निशान खोजता है।' },
        { title: 'QR मिलान', description: 'QR कोड के नाम, जन्मतिथि और नंबर की तुलना छपे हुए विवरण से करता है।' },
        { title: 'नंबर के नियम', description: 'आधार चेकसम, PAN प्रारूप, पासपोर्ट चेक अंक और वेतन पर्ची का जोड़ जांचता है।' },
        { title: 'स्पष्ट कारण', description: 'हर नतीजे के साथ 0–100 जोखिम स्कोर, हीटमैप और सरल व्याख्या देता है।' },
      ]
    }
  }
};
